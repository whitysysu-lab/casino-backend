package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// ==================== 1. CRYPTO MINES (5×5, Токены vs Рагпулы) ====================

func (s *Server) handleCryptoMinesStart(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req minesStartReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.MinesCount < 2 || req.MinesCount > 24 {
		writeError(w, http.StatusBadRequest, "Рагпулов должно быть от 1 до 24")
		return
	}

	pool := make([]int, 25)
	for i := 0; i < 25; i++ {
		pool[i] = i
	}
	mines := cryptoSampleInts(pool, req.MinesCount)
	minesJSON, _ := json.Marshal(mines)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var active int
	if err := tx.QueryRow(ctx, `SELECT active FROM cryptomines_games WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&active); err == nil && active == 1 {
		writeError(w, http.StatusBadRequest, "Завершите текущую игру Crypto Mines")
		return
	}

	var newBal int64
	err = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1
		 WHERE user_id = $2 AND balance_cents >= $1 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	_, err = tx.Exec(ctx,
		`INSERT INTO cryptomines_games (user_id, bet_cents, mines_count, mines, revealed, multiplier, active)
		 VALUES ($1, $2, $3, $4, '[]', 1.0, 1)
		 ON CONFLICT (user_id) DO UPDATE SET bet_cents = $2, mines_count = $3, mines = $4, revealed = '[]', multiplier = 1.0, active = 1`,
		u.UserID, betCents, req.MinesCount, string(minesJSON),
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, fmt.Sprintf("cryptomines:%d", req.MinesCount))
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":     toDollars(newBal),
		"bet":         toDollars(betCents),
		"mines_count": req.MinesCount,
		"multiplier":  1.0,
		"next_mult":   minesMultiplier(req.MinesCount, 1),
	})
}

func (s *Server) handleCryptoMinesReveal(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 60, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req minesRevealReq
	if err := decodeJSON(r, &req); err != nil || req.Cell == nil || *req.Cell < 0 || *req.Cell > 24 {
		writeError(w, http.StatusBadRequest, "Некорректная клетка")
		return
	}
	cell := *req.Cell

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var minesCount, active int
	var minesStr, revStr string
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, mines_count, mines, revealed, active FROM cryptomines_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &minesCount, &minesStr, &revStr, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной игры Crypto Mines")
		return
	}

	var mines, revealed []int
	_ = json.Unmarshal([]byte(minesStr), &mines)
	_ = json.Unmarshal([]byte(revStr), &revealed)
	if containsInt(revealed, cell) {
		writeError(w, http.StatusBadRequest, "Клетка уже открыта")
		return
	}

	if len(revealed) == 0 && !containsInt(mines, cell) && len(mines) > 0 && s.hardEdgeFlip() {
		mines[0] = cell
	}
	if containsInt(mines, cell) {
		_, _ = tx.Exec(ctx, `UPDATE cryptomines_games SET active = 0 WHERE user_id = $1`, u.UserID)
		var bal int64
		_ = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1`, u.UserID).Scan(&bal)
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":  "boom",
			"cell":    cell,
			"mines":   mines,
			"balance": toDollars(bal),
		})
		return
	}

	revealed = append(revealed, cell)
	mult := minesMultiplier(minesCount, len(revealed))
	revJSON, _ := json.Marshal(revealed)

	if len(revealed) >= 25-minesCount {
		winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
		_, _ = tx.Exec(ctx, `UPDATE cryptomines_games SET revealed = $1, multiplier = $2, active = 0 WHERE user_id = $3`, string(revJSON), mult, u.UserID)
		var newBal int64
		_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
		_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "cryptomines:full")
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "won",
			"cell":       cell,
			"revealed":   revealed,
			"mines":      mines,
			"multiplier": mult,
			"win":        toDollars(winCents),
			"balance":    toDollars(newBal),
		})
		return
	}

	_, _ = tx.Exec(ctx, `UPDATE cryptomines_games SET revealed = $1, multiplier = $2 WHERE user_id = $3`, string(revJSON), mult, u.UserID)
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "safe",
		"cell":          cell,
		"revealed":      revealed,
		"multiplier":    mult,
		"next_mult":     minesMultiplier(minesCount, len(revealed)+1),
		"potential_win": toDollars(s.capWin(int64(math.Floor(float64(betCents) * mult)))),
	})
}

func (s *Server) handleCryptoMinesCashout(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var active int
	var minesStr, revStr string
	var mult float64
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, mines, revealed, multiplier, active FROM cryptomines_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &minesStr, &revStr, &mult, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной игры Crypto Mines")
		return
	}
	var mines, revealed []int
	_ = json.Unmarshal([]byte(minesStr), &mines)
	_ = json.Unmarshal([]byte(revStr), &revealed)
	if len(revealed) == 0 {
		writeError(w, http.StatusBadRequest, "Откройте хотя бы 1 токен")
		return
	}

	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
	_, _ = tx.Exec(ctx, `UPDATE cryptomines_games SET active = 0 WHERE user_id = $1`, u.UserID)
	var newBal int64
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
	_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "cryptomines:cashout")
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "cashed_out",
		"multiplier": mult,
		"win":        toDollars(winCents),
		"mines":      mines,
		"balance":    toDollars(newBal),
	})
}

// ==================== 2. CRYPTO MERGE ====================

var mergeTiers = []struct {
	Name   string
	Mult   float64
	Chance int
}{
	{"DOGE", 1.0, 100},
	{"TON", 1.45, 65},
	{"SOL", 2.25, 60},
	{"BNB", 3.80, 56},
	{"ETH", 6.80, 52},
	{"BTC", 13.50, 48},
	{"SATOSHI", 30.00, 42},
	{"WHALE 85×", 85.00, 34},
}

func (s *Server) handleCryptoMergeStart(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req betReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var active int
	if err := tx.QueryRow(ctx, `SELECT active FROM cryptomerge_games WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&active); err == nil && active == 1 {
		writeError(w, http.StatusBadRequest, "Завершите текущую сессию Crypto Merge")
		return
	}

	var newBal int64
	err = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1
		 WHERE user_id = $2 AND balance_cents >= $1 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	_, err = tx.Exec(ctx,
		`INSERT INTO cryptomerge_games (user_id, bet_cents, tier, multiplier, active)
		 VALUES ($1, $2, 0, 1.0, 1)
		 ON CONFLICT (user_id) DO UPDATE SET bet_cents = $2, tier = 0, multiplier = 1.0, active = 1`,
		u.UserID, betCents,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, "cryptomerge")
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":     toDollars(newBal),
		"bet":         toDollars(betCents),
		"tier":        0,
		"token":       mergeTiers[0].Name,
		"multiplier":  1.0,
		"next_token":  mergeTiers[1].Name,
		"next_mult":   mergeTiers[1].Mult,
		"next_chance": mergeTiers[1].Chance,
	})
}

func (s *Server) handleCryptoMergeFuse(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 60, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var tier, active int
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, tier, active FROM cryptomerge_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &tier, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной игры Crypto Merge")
		return
	}

	nextTier := tier + 1
	if nextTier >= len(mergeTiers) {
		writeError(w, http.StatusBadRequest, "Достигнут максимальный уровень")
		return
	}
	cfg := mergeTiers[nextTier]
	roll := cryptoRandInt(100)
	if roll >= cfg.Chance || (tier == 0 && s.hardEdgeFlip()) {
		_, _ = tx.Exec(ctx, `UPDATE cryptomerge_games SET active = 0 WHERE user_id = $1`, u.UserID)
		var bal int64
		_ = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1`, u.UserID).Scan(&bal)
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":  "burned",
			"tier":    tier,
			"balance": toDollars(bal),
		})
		return
	}

	if nextTier == len(mergeTiers)-1 {
		winCents := s.capWin(int64(math.Floor(float64(betCents) * cfg.Mult)))
		_, _ = tx.Exec(ctx, `UPDATE cryptomerge_games SET tier = $1, multiplier = $2, active = 0 WHERE user_id = $3`, nextTier, cfg.Mult, u.UserID)
		var newBal int64
		_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
		_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "cryptomerge:max")
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "won",
			"tier":       nextTier,
			"token":      cfg.Name,
			"multiplier": cfg.Mult,
			"win":        toDollars(winCents),
			"balance":    toDollars(newBal),
		})
		return
	}

	_, _ = tx.Exec(ctx, `UPDATE cryptomerge_games SET tier = $1, multiplier = $2 WHERE user_id = $3`, nextTier, cfg.Mult, u.UserID)
	_ = tx.Commit(ctx)

	nxt := mergeTiers[nextTier+1]
	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "merged",
		"tier":          nextTier,
		"token":         cfg.Name,
		"multiplier":    cfg.Mult,
		"potential_win": toDollars(s.capWin(int64(math.Floor(float64(betCents) * cfg.Mult)))),
		"next_token":    nxt.Name,
		"next_mult":     nxt.Mult,
		"next_chance":   nxt.Chance,
	})
}

func (s *Server) handleCryptoMergeCashout(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var tier, active int
	var mult float64
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, tier, multiplier, active FROM cryptomerge_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &tier, &mult, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной игры Crypto Merge")
		return
	}
	if tier < 1 {
		writeError(w, http.StatusBadRequest, "Сделайте хотя бы 1 слияние")
		return
	}

	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
	_, _ = tx.Exec(ctx, `UPDATE cryptomerge_games SET active = 0 WHERE user_id = $1`, u.UserID)
	var newBal int64
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
	_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "cryptomerge:cashout")
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "cashed_out",
		"tier":       tier,
		"token":      mergeTiers[tier].Name,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 3. MINECRAFT (КИРКА ЛОМАЕТ БЛОКИ, АПГРЕЙД + ВЕРСТАК, RTP ~94%) ====================

type mcPickaxeTier struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	Mult   float64 `json:"mult"`
	MaxDur int     `json:"max_dur"`
}

var mcPickaxeTiers = []mcPickaxeTier{
	{ID: "wood", Name: "Деревянная", Mult: 1.0, MaxDur: 14},
	{ID: "stone", Name: "Каменная", Mult: 1.6, MaxDur: 18},
	{ID: "iron", Name: "Железная", Mult: 2.6, MaxDur: 22},
	{ID: "gold", Name: "Золотая", Mult: 4.2, MaxDur: 24},
	{ID: "diamond", Name: "Алмазная", Mult: 7.5, MaxDur: 28},
	{ID: "netherite", Name: "Незеритовая", Mult: 15.0, MaxDur: 34},
}

type mcBlockDef struct {
	ID      string
	Name    string
	Weight  int
	BasePay float64
	DurCost int
	HP      int
}

var mcBlockPool = []mcBlockDef{
	{ID: "dirt", Name: "Земля", Weight: 24, BasePay: 0.014, DurCost: 1, HP: 2},
	{ID: "stone", Name: "Камень", Weight: 22, BasePay: 0.024, DurCost: 2, HP: 3},
	{ID: "coal", Name: "Уголь", Weight: 16, BasePay: 0.033, DurCost: 2, HP: 3},
	{ID: "iron", Name: "Железная руда", Weight: 11, BasePay: 0.057, DurCost: 2, HP: 4},
	{ID: "gold", Name: "Золотая руда", Weight: 6, BasePay: 0.119, DurCost: 2, HP: 4},
	{ID: "diamond", Name: "Алмаз", Weight: 3, BasePay: 0.277, DurCost: 3, HP: 5},
	{ID: "obsidian", Name: "Обсидиан", Weight: 8, BasePay: 0.048, DurCost: 4, HP: 7},
	{ID: "upgrade", Name: "Блок апгрейда", Weight: 6, BasePay: 0.00, DurCost: 0, HP: 2},
	{ID: "workbench", Name: "Верстак", Weight: 4, BasePay: 0.00, DurCost: 0, HP: 2},
}

func drawMCBlock() mcBlockDef {
	r := cryptoRandInt(100)
	acc := 0
	for _, b := range mcBlockPool {
		acc += b.Weight
		if r < acc {
			return b
		}
	}
	return mcBlockPool[0]
}

type mcHitEvent struct {
	Step       int     `json:"step"`
	BlockID    string  `json:"block_id"`
	BlockName  string  `json:"block_name"`
	BlockHP    int     `json:"block_hp"`
	Event      string  `json:"event"` // "mine", "upgrade", "repair", "broken"
	Tier       int     `json:"tier"`
	TierID     string  `json:"tier_id"`
	TierName   string  `json:"tier_name"`
	TierMult   float64 `json:"tier_mult"`
	Durability int     `json:"durability"`
	MaxDur     int     `json:"max_dur"`
	PayoutMult float64 `json:"payout_mult"`
	Payout     float64 `json:"payout"`
	TotalWin   float64 `json:"total_win"`
}

func (s *Server) handlePlayMinecraft(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req betReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	tier := 0
	dur := mcPickaxeTiers[0].MaxDur
	maxTier := 0
	repairs := 0
	totalMult := 0.0
	events := make([]mcHitEvent, 0, 12)

	for step := 1; step <= 80 && dur > 0; step++ {
		blk := drawMCBlock()
		evType := "mine"
		payMult := 0.0

		switch blk.ID {
		case "upgrade":
			if tier < len(mcPickaxeTiers)-1 {
				tier++
				if tier > maxTier {
					maxTier = tier
				}
				dur += 4
				if dur > mcPickaxeTiers[tier].MaxDur {
					dur = mcPickaxeTiers[tier].MaxDur
				}
				evType = "upgrade"
			} else {
				// Уже Незеритовая кирка — бонусная добыча
				payMult = round2(0.215 * mcPickaxeTiers[tier].Mult * s.hardEdgeFactor())
				totalMult = round2(totalMult + payMult)
				dur -= 2
				if dur < 0 { dur = 0 }
			}
		case "workbench":
			dur = mcPickaxeTiers[tier].MaxDur
			repairs++
			evType = "repair"
		default:
			payMult = round2(blk.BasePay * mcPickaxeTiers[tier].Mult * s.hardEdgeFactor())
			totalMult = round2(totalMult + payMult)
			dur -= blk.DurCost
			if dur < 0 {
				dur = 0
			}
		}

		if dur == 0 {
			evType = "broken"
		}

		curTier := mcPickaxeTiers[tier]
		payCents := int64(math.Floor(float64(betCents) * payMult))
		cumWinCents := s.capWin(int64(math.Floor(float64(betCents) * totalMult)))

		events = append(events, mcHitEvent{
			Step:       step,
			BlockID:    blk.ID,
			BlockName:  blk.Name,
			BlockHP:    blk.HP,
			Event:      evType,
			Tier:       tier,
			TierID:     curTier.ID,
			TierName:   curTier.Name,
			TierMult:   curTier.Mult,
			Durability: dur,
			MaxDur:     curTier.MaxDur,
			PayoutMult: payMult,
			Payout:     toDollars(payCents),
			TotalWin:   toDollars(cumWinCents),
		})
	}

	rawWin := int64(math.Floor(float64(betCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "minecraft", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"bet":           toDollars(betCents),
		"events":        events,
		"blocks_broken": len(events),
		"max_tier":      mcPickaxeTiers[maxTier].Name,
		"repairs":       repairs,
		"multiplier":    totalMult,
		"win":           toDollars(winCents),
		"balance":       toDollars(newBal),
	})
}

// ==================== 4. ПЕНАЛЬТИ PRO ====================

var penaltySeriesMults = []float64{1.40, 2.10, 3.15, 5.65, 10.20}

func (s *Server) handlePenaltySeriesStart(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req betReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var active int
	if err := tx.QueryRow(ctx, `SELECT active FROM penalty_games WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&active); err == nil && active == 1 {
		writeError(w, http.StatusBadRequest, "Завершите текущую серию пенальти")
		return
	}

	var newBal int64
	err = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1
		 WHERE user_id = $2 AND balance_cents >= $1 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	_, err = tx.Exec(ctx,
		`INSERT INTO penalty_games (user_id, bet_cents, step, max_steps, multiplier, history, active)
		 VALUES ($1, $2, 0, 5, 1.0, '[]', 1)
		 ON CONFLICT (user_id) DO UPDATE SET bet_cents = $2, step = 0, max_steps = 5, multiplier = 1.0, history = '[]', active = 1`,
		u.UserID, betCents,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, "penalty_series")
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":    toDollars(newBal),
		"bet":        toDollars(betCents),
		"step":       0,
		"max_steps":  5,
		"multiplier": 1.0,
		"next_mult":  penaltySeriesMults[0],
	})
}

type penaltyKickReq struct {
	Zone *int `json:"zone"`
}

func (s *Server) handlePenaltySeriesKick(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 60, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req penaltyKickReq
	if err := decodeJSON(r, &req); err != nil || req.Zone == nil || *req.Zone < 0 || *req.Zone > 8 {
		writeError(w, http.StatusBadRequest, "Выберите зону ворот от 0 до 8")
		return
	}
	zone := *req.Zone

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var step, maxSteps, active int
	var histStr string
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, step, max_steps, history, active FROM penalty_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &step, &maxSteps, &histStr, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной серии пенальти")
		return
	}

	keeperZonesCount := 3
	if step >= 3 {
		keeperZonesCount = 4
	}
	keeperZones := cryptoSampleInts([]int{0, 1, 2, 3, 4, 5, 6, 7, 8}, keeperZonesCount)
	keeperMain := keeperZones[0]
	saved := containsInt(keeperZones, zone)
	if !saved && step == 0 && s.hardEdgeFlip() {
		saved = true
	}
	if saved {
		keeperMain = zone
	}

	var hist []map[string]any
	_ = json.Unmarshal([]byte(histStr), &hist)
	hist = append(hist, map[string]any{"zone": zone, "keeper": keeperMain, "goal": !saved})
	histJSON, _ := json.Marshal(hist)

	if saved {
		_, _ = tx.Exec(ctx, `UPDATE penalty_games SET history = $1, active = 0 WHERE user_id = $2`, string(histJSON), u.UserID)
		var bal int64
		_ = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1`, u.UserID).Scan(&bal)
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       "saved",
			"zone":         zone,
			"keeper":       keeperMain,
			"keeper_zones": keeperZones,
			"step":         step,
			"history":      hist,
			"balance":      toDollars(bal),
		})
		return
	}

	mult := penaltySeriesMults[step]
	newStep := step + 1
	if newStep >= maxSteps {
		winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
		_, _ = tx.Exec(ctx, `UPDATE penalty_games SET step = $1, multiplier = $2, history = $3, active = 0 WHERE user_id = $4`, newStep, mult, string(histJSON), u.UserID)
		var newBal int64
		_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
		_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "penalty_series:5of5")
		_ = tx.Commit(ctx)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       "won",
			"zone":         zone,
			"keeper":       keeperMain,
			"keeper_zones": keeperZones,
			"step":         newStep,
			"multiplier":   mult,
			"win":          toDollars(winCents),
			"history":      hist,
			"balance":      toDollars(newBal),
		})
		return
	}

	_, _ = tx.Exec(ctx, `UPDATE penalty_games SET step = $1, multiplier = $2, history = $3 WHERE user_id = $4`, newStep, mult, string(histJSON), u.UserID)
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "goal",
		"zone":          zone,
		"keeper":        keeperMain,
		"keeper_zones":  keeperZones,
		"step":          newStep,
		"multiplier":    mult,
		"next_mult":     penaltySeriesMults[newStep],
		"potential_win": toDollars(s.capWin(int64(math.Floor(float64(betCents) * mult)))),
		"history":       hist,
	})
}

func (s *Server) handlePenaltySeriesCashout(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

		var _lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&_lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	var betCents int64
	var step, active int
	var mult float64
	err = tx.QueryRow(ctx,
		`SELECT bet_cents, step, multiplier, active FROM penalty_games WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &step, &mult, &active)
	if err != nil || active != 1 {
		writeError(w, http.StatusBadRequest, "Нет активной серии пенальти")
		return
	}
	if step < 1 {
		writeError(w, http.StatusBadRequest, "Забейте хотя бы 1 гол")
		return
	}

	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
	_, _ = tx.Exec(ctx, `UPDATE penalty_games SET active = 0 WHERE user_id = $1`, u.UserID)
	var newBal int64
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, winCents, u.UserID).Scan(&newBal)
	_ = logTransaction(ctx, tx, u.UserID, "win", winCents, newBal, "penalty_series:cashout")
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "cashed_out",
		"step":       step,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}
