package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// ==================== 2. МИНЫ (RTP 94%) ====================

func minesMultiplier(minesCount, revealedCount int) float64 {
	if revealedCount == 0 {
		return 1.0
	}
	prob := 1.0
	for i := 0; i < revealedCount; i++ {
		prob *= float64(25-minesCount-i) / float64(25-i)
	}
	m := round2(0.94 / prob)
	if m < 1.02 {
		return 1.02
	}
	return m
}

type minesStartReq struct {
	Bet        float64 `json:"bet"`
	MinesCount int     `json:"mines_count"`
}

type minesRevealReq struct {
	Cell *int `json:"cell"`
}

func (s *Server) handleMinesStart(w http.ResponseWriter, r *http.Request) {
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
		writeError(w, http.StatusBadRequest, "Мин должно быть от 1 до 24")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var bal int64
	err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&bal)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bal < betCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств. Пополните баланс в Кассе!")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var active int
	err = tx.QueryRow(ctx, `SELECT active FROM mines_games WHERE user_id = $1 AND active = 1 FOR UPDATE`, u.UserID).Scan(&active)
	if err == nil {
		writeError(w, http.StatusBadRequest, "Завершите текущую игру в Мины")
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		writeHandledError(w, err)
		return
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1
		 WHERE user_id = $2
		 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "mines_bet", -betCents, newBal, fmt.Sprintf("mines=%d", req.MinesCount)); err != nil {
		writeHandledError(w, err)
		return
	}

	cells := make([]int, 25)
	for i := 0; i < 25; i++ {
		cells[i] = i
	}
	mines := cryptoSampleInts(cells, req.MinesCount)
	minesJSON, _ := json.Marshal(mines)

	_, err = tx.Exec(
		ctx,
		`INSERT INTO mines_games (user_id, bet_cents, mines_count, mines_positions, revealed, active)
		 VALUES ($1, $2, $3, $4, '[]', 1)
		 ON CONFLICT (user_id) DO UPDATE SET
		     bet_cents = EXCLUDED.bet_cents,
		     mines_count = EXCLUDED.mines_count,
		     mines_positions = EXCLUDED.mines_positions,
		     revealed = EXCLUDED.revealed,
		     active = 1`,
		u.UserID, betCents, req.MinesCount, string(minesJSON),
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":     toDollars(newBal),
		"bet":         toDollars(betCents),
		"mines_count": req.MinesCount,
	})
}

func (s *Server) handleMinesReveal(w http.ResponseWriter, r *http.Request) {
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
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Cell == nil || *req.Cell < -1 || *req.Cell > 24 {
		writeError(w, http.StatusBadRequest, "Некорректная клетка")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var minesCount int
	var minesRaw, revealedRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, mines_count, mines_positions, revealed FROM mines_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &minesCount, &minesRaw, &revealedRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var mines, revealed []int
	if err := json.Unmarshal([]byte(minesRaw), &mines); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние игры")
		return
	}
	if err := json.Unmarshal([]byte(revealedRaw), &revealed); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние игры")
		return
	}
	if revealed == nil {
		revealed = make([]int, 0)
	}

	cell := *req.Cell
	if cell == -1 {
		unopened := make([]int, 0, 25-len(revealed))
		for i := 0; i < 25; i++ {
			if !containsInt(revealed, i) {
				unopened = append(unopened, i)
			}
		}
		if len(unopened) == 0 {
			writeError(w, http.StatusBadRequest, "Нет закрытых клеток")
			return
		}
		cell = cryptoChoiceInt(unopened)
	} else if containsInt(revealed, cell) {
		writeError(w, http.StatusBadRequest, "Клетка уже открыта")
		return
	}

	if containsInt(mines, cell) {
		if _, err := tx.Exec(ctx, `UPDATE mines_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":   "boom",
			"cell":     cell,
			"mines":    mines,
			"revealed": revealed,
			"balance":  toDollars(userBal),
		})
		return
	}

	revealed = append(revealed, cell)
	mult := minesMultiplier(minesCount, len(revealed))
	potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	st := s.getSettings()
	if len(revealed) == 25-minesCount || (st.MaxWinEnabled && potCents >= st.MaxWinCents) {
		var newBal int64
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			potCents, u.UserID,
		).Scan(&newBal)
		if err != nil {
			writeHandledError(w, err)
			return
		}
		if err := logTransaction(ctx, tx, u.UserID, "mines_win", potCents, newBal, fmt.Sprintf("mult=%.2f", mult)); err != nil {
			writeHandledError(w, err)
			return
		}
		if _, err := tx.Exec(ctx, `UPDATE mines_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "win_all",
			"cell":       cell,
			"multiplier": mult,
			"win":        toDollars(potCents),
			"mines":      mines,
			"revealed":   revealed,
			"balance":    toDollars(newBal),
		})
		return
	}

	revJSON, _ := json.Marshal(revealed)
	if _, err := tx.Exec(ctx, `UPDATE mines_games SET revealed = $1 WHERE user_id = $2`, string(revJSON), u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "safe",
		"cell":          cell,
		"multiplier":    mult,
		"potential_win": toDollars(potCents),
		"revealed":      revealed,
	})
}

func (s *Server) handleMinesCashout(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var dummyBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&dummyBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var minesCount int
	var minesRaw, revealedRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, mines_count, mines_positions, revealed FROM mines_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &minesCount, &minesRaw, &revealedRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var mines, revealed []int
	if err := json.Unmarshal([]byte(minesRaw), &mines); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние игры")
		return
	}
	if err := json.Unmarshal([]byte(revealedRaw), &revealed); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние игры")
		return
	}
	if len(revealed) == 0 {
		writeError(w, http.StatusBadRequest, "Откройте хотя бы одну клетку")
		return
	}

	mult := minesMultiplier(minesCount, len(revealed))
	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		winCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "mines_win", winCents, newBal, fmt.Sprintf("mult=%.2f", mult)); err != nil {
		writeHandledError(w, err)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE mines_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"win":        toDollars(winCents),
		"multiplier": mult,
		"mines":      mines,
		"revealed":   revealed,
		"balance":    toDollars(newBal),
	})
}

// ==================== 5. ЖИВОЙ КРАШ (RTP 94%) ====================

type crashGameRow struct {
	UserID      int64
	BetCents    int64
	CrashPoint  float64
	AutoCashout float64
	StartedAt   float64
}

func nowFloatSec() float64 {
	return float64(time.Now().UnixNano()) / 1e9
}

func crashMultAt(startedAt, atSec float64) float64 {
	elapsed := atSec - startedAt
	if elapsed < 0 {
		elapsed = 0
	}
	return round2(math.Exp(crashSpeed * elapsed))
}

func crashCurrentMult(startedAt float64) float64 {
	return crashMultAt(startedAt, nowFloatSec())
}

func drawCrashPoint() float64 {
	r := float64(cryptoRandInt(999999)+1) / 1000000.0
	val := 0.94 / r
	if val < 1.01 {
		return 1.0
	}
	if val > 1000.0 {
		val = 1000.0
	}
	return round2(val)
}

func (s *Server) settleCrashIfEndedAt(ctx context.Context, tx pgx.Tx, g *crashGameRow, curUserBal int64, atSec float64) (map[string]any, error) {
	nowMult := crashMultAt(g.StartedAt, atSec)

	if g.AutoCashout >= 1.05 && nowMult >= g.AutoCashout && g.AutoCashout <= g.CrashPoint {
		winCents := s.capWin(int64(math.Floor(float64(g.BetCents) * g.AutoCashout)))
		var newBal int64
		err := tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			winCents, g.UserID,
		).Scan(&newBal)
		if err != nil {
			return nil, err
		}
		if err := logTransaction(ctx, tx, g.UserID, "crash_auto_win", winCents, newBal, fmt.Sprintf("mult=%.2f", g.AutoCashout)); err != nil {
			return nil, err
		}
		if _, err := tx.Exec(ctx, `UPDATE crash_games SET active = 0 WHERE user_id = $1`, g.UserID); err != nil {
			return nil, err
		}
		s.crashCache.Delete(g.UserID)
		return map[string]any{
			"status":      "cashed_out",
			"multiplier":  g.AutoCashout,
			"crash_point": g.CrashPoint,
			"win":         toDollars(winCents),
			"balance":     toDollars(newBal),
		}, nil
	}

	if nowMult >= g.CrashPoint {
		if _, err := tx.Exec(ctx, `UPDATE crash_games SET active = 0 WHERE user_id = $1`, g.UserID); err != nil {
			return nil, err
		}
		s.crashCache.Delete(g.UserID)
		return map[string]any{
			"status":      "crashed",
			"multiplier":  g.CrashPoint,
			"crash_point": g.CrashPoint,
			"win":         0.0,
			"balance":     toDollars(curUserBal),
		}, nil
	}

	return nil, nil
}

func (s *Server) settleCrashIfEnded(ctx context.Context, tx pgx.Tx, g *crashGameRow, curUserBal int64) (map[string]any, error) {
	return s.settleCrashIfEndedAt(ctx, tx, g, curUserBal, nowFloatSec())
}

type crashStartReq struct {
	Bet         float64 `json:"bet"`
	AutoCashout float64 `json:"auto_cashout"`
}

func (s *Server) handleCrashStart(w http.ResponseWriter, r *http.Request) {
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
	var req crashStartReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if math.IsNaN(req.AutoCashout) || math.IsInf(req.AutoCashout, 0) || req.AutoCashout < 0 || req.AutoCashout > 1000.0 {
		writeError(w, http.StatusBadRequest, "Авто-вывод должен быть от 1.05x до 1000x (или 0)")
		return
	}
	if req.AutoCashout != 0.0 && req.AutoCashout < 1.05 {
		writeError(w, http.StatusBadRequest, "Авто-вывод должен быть от 1.05x (или 0 для отключения)")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var curBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&curBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var ex crashGameRow
	ex.UserID = u.UserID
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, crash_point, auto_cashout, started_at FROM crash_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&ex.BetCents, &ex.CrashPoint, &ex.AutoCashout, &ex.StartedAt)
	if err == nil {
		settled, sErr := s.settleCrashIfEnded(ctx, tx, &ex, curBal)
		if sErr != nil {
			writeHandledError(w, sErr)
			return
		}
		if settled == nil {
			writeError(w, http.StatusBadRequest, "Ракета уже в полёте!")
			return
		}
	} else if !errors.Is(err, pgx.ErrNoRows) {
		writeHandledError(w, err)
		return
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1
		 WHERE user_id = $2 AND balance_cents >= $1
		 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "crash_bet", -betCents, newBal, fmt.Sprintf("auto=%.2f", req.AutoCashout)); err != nil {
		writeHandledError(w, err)
		return
	}

	cp := drawCrashPoint()
	now := nowFloatSec()
	activeFlag := 1
	if cp <= 1.00 {
		cp = 1.0
		activeFlag = 0
	}

	_, err = tx.Exec(
		ctx,
		`INSERT INTO crash_games (user_id, bet_cents, crash_point, auto_cashout, started_at, active)
		 VALUES ($1, $2, $3, $4, $5, $6)
		 ON CONFLICT (user_id) DO UPDATE SET
		     bet_cents = EXCLUDED.bet_cents,
		     crash_point = EXCLUDED.crash_point,
		     auto_cashout = EXCLUDED.auto_cashout,
		     started_at = EXCLUDED.started_at,
		     active = EXCLUDED.active`,
		u.UserID, betCents, cp, req.AutoCashout, now, activeFlag,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	if activeFlag == 0 {
		s.crashCache.Delete(u.UserID)
		writeJSON(w, http.StatusOK, map[string]any{
			"status":      "crashed",
			"crash_point": 1.0,
			"balance":     toDollars(newBal),
			"started_at":  now,
			"server_time": nowFloatSec(),
			"speed":       crashSpeed,
		})
		return
	}

	s.crashCache.Store(u.UserID, crashGameRow{
		UserID:      u.UserID,
		BetCents:    betCents,
		CrashPoint:  cp,
		AutoCashout: req.AutoCashout,
		StartedAt:   now,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"status":       "flying",
		"balance":      toDollars(newBal),
		"started_at":   now,
		"server_time":  nowFloatSec(),
		"speed":        crashSpeed,
		"auto_cashout": req.AutoCashout,
	})
}

func (s *Server) handleCrashState(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid, err := s.authUserIDOnly(r)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	if cached, ok := s.crashCache.Load(uid); ok {
		cg := cached.(crashGameRow)
		nowSec := nowFloatSec()
		nowMult := crashMultAt(cg.StartedAt, nowSec)
		autoHit := cg.AutoCashout >= 1.05 && nowMult >= cg.AutoCashout && cg.AutoCashout <= cg.CrashPoint
		if !autoHit && nowMult < cg.CrashPoint {
			writeJSON(w, http.StatusOK, map[string]any{
				"status":      "flying",
				"multiplier":  nowMult,
				"server_time": nowSec,
			})
			return
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var curBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, uid).Scan(&curBal); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeJSON(w, http.StatusOK, map[string]any{"status": "idle"})
			return
		}
		writeHandledError(w, err)
		return
	}

	var g crashGameRow
	g.UserID = uid
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, crash_point, auto_cashout, started_at FROM crash_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		uid,
	).Scan(&g.BetCents, &g.CrashPoint, &g.AutoCashout, &g.StartedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		s.crashCache.Delete(uid)
		writeJSON(w, http.StatusOK, map[string]any{"status": "idle"})
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	settled, err := s.settleCrashIfEnded(ctx, tx, &g, curBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if settled != nil {
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, settled)
		return
	}

	s.crashCache.Store(uid, g)
	writeJSON(w, http.StatusOK, map[string]any{
		"status":      "flying",
		"multiplier":  crashCurrentMult(g.StartedAt),
		"server_time": nowFloatSec(),
	})
}

func (s *Server) handleCrashCashout(w http.ResponseWriter, r *http.Request) {
	clickTime := nowFloatSec()
	ctx := r.Context()

	uid, err := s.authUserIDOnly(r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", uid, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}

	if cached, ok := s.crashCache.Load(uid); ok {
		cg := cached.(crashGameRow)
		nowMult := crashMultAt(cg.StartedAt, clickTime)
		autoHit := cg.AutoCashout >= 1.05 && nowMult >= cg.AutoCashout && cg.AutoCashout <= cg.CrashPoint
		if !autoHit && nowMult < cg.CrashPoint {
			if nowMult < 1.01 {
				nowMult = 1.01
			}
			cashMult := nowMult
			if cashMult > cg.CrashPoint {
				cashMult = cg.CrashPoint
			}
			winCents := s.capWin(int64(math.Floor(float64(cg.BetCents) * cashMult)))
			var newBal int64
			err := s.pool.QueryRow(
				ctx,
				`WITH locked AS (
					SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE
				), closed AS (
					UPDATE crash_games SET active = 0
					WHERE user_id = (SELECT user_id FROM locked) AND active = 1
					RETURNING user_id
				), updated AS (
					UPDATE users
					SET balance_cents = balance_cents + $2,
					    total_won_cents = total_won_cents + $2
					WHERE user_id = (SELECT user_id FROM closed)
					RETURNING balance_cents
				)
				INSERT INTO transactions (user_id, kind, amount_cents, balance_after_cents, meta)
				SELECT $1, 'crash_win', $2, balance_cents, $3 FROM updated
				RETURNING balance_after_cents`,
				uid, winCents, fmt.Sprintf("mult=%.2f", cashMult),
			).Scan(&newBal)
			if err == nil {
				s.crashCache.Delete(uid)
				writeJSON(w, http.StatusOK, map[string]any{
					"status":      "cashed_out",
					"multiplier":  cashMult,
					"crash_point": cg.CrashPoint,
					"win":         toDollars(winCents),
					"balance":     toDollars(newBal),
				})
				return
			}
			if errors.Is(err, pgx.ErrNoRows) {
				s.crashCache.Delete(uid)
				writeError(w, http.StatusBadRequest, "Нет активного полёта")
				return
			}
		}
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var curBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, uid).Scan(&curBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var g crashGameRow
	g.UserID = uid
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, crash_point, auto_cashout, started_at FROM crash_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		uid,
	).Scan(&g.BetCents, &g.CrashPoint, &g.AutoCashout, &g.StartedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		s.crashCache.Delete(uid)
		writeError(w, http.StatusBadRequest, "Нет активного полёта")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	settled, err := s.settleCrashIfEndedAt(ctx, tx, &g, curBal, clickTime)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if settled != nil {
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, settled)
		return
	}

	nowMult := crashMultAt(g.StartedAt, clickTime)
	if nowMult < 1.01 {
		nowMult = 1.01
	}
	cashMult := nowMult
	if cashMult > g.CrashPoint {
		cashMult = g.CrashPoint
	}
	winCents := s.capWin(int64(math.Floor(float64(g.BetCents) * cashMult)))

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		winCents, uid,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, uid, "crash_win", winCents, newBal, fmt.Sprintf("mult=%.2f", cashMult)); err != nil {
		writeHandledError(w, err)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE crash_games SET active = 0 WHERE user_id = $1`, uid); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}
	s.crashCache.Delete(uid)

	writeJSON(w, http.StatusOK, map[string]any{
		"status":      "cashed_out",
		"multiplier":  cashMult,
		"crash_point": g.CrashPoint,
		"win":         toDollars(winCents),
		"balance":     toDollars(newBal),
	})
}

// ==================== 10. БАШНЯ / TOWER (8 этажей, RTP 94%) ====================

type towerDiffCfg struct {
	cols  int
	traps int
}

var towerConfigs = map[string]towerDiffCfg{
	"easy":   {cols: 4, traps: 1},
	"medium": {cols: 3, traps: 1},
	"hard":   {cols: 3, traps: 2},
}

func towerMultiplier(diff string, floor int) float64 {
	if floor <= 0 {
		return 1.0
	}
	cfg := towerConfigs[diff]
	safeProb := float64(cfg.cols-cfg.traps) / float64(cfg.cols)
	return round2(0.94 / math.Pow(safeProb, float64(floor)))
}

type towerStartReq struct {
	Bet        float64 `json:"bet"`
	Difficulty string  `json:"difficulty"`
}

type towerClimbReq struct {
	Col *int `json:"col"`
}

func (s *Server) handleTowerStart(w http.ResponseWriter, r *http.Request) {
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
	var req towerStartReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Difficulty == "" {
		req.Difficulty = "medium"
	}
	cfg, ok := towerConfigs[req.Difficulty]
	if !ok {
		writeError(w, http.StatusBadRequest, "Некорректная сложность")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var bal int64
	err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&bal)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bal < betCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var active int
	err = tx.QueryRow(ctx, `SELECT active FROM tower_games WHERE user_id = $1 AND active = 1 FOR UPDATE`, u.UserID).Scan(&active)
	if err == nil {
		writeError(w, http.StatusBadRequest, "Завершите текущую игру в Башне")
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		writeHandledError(w, err)
		return
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1
		 WHERE user_id = $2
		 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "tower_bet", -betCents, newBal, "diff="+req.Difficulty); err != nil {
		writeHandledError(w, err)
		return
	}

	colsPool := make([]int, cfg.cols)
	for i := 0; i < cfg.cols; i++ {
		colsPool[i] = i
	}
	traps := make([][]int, towerFloors)
	for f := 0; f < towerFloors; f++ {
		traps[f] = cryptoSampleInts(colsPool, cfg.traps)
	}
	trapsJSON, _ := json.Marshal(traps)

	_, err = tx.Exec(
		ctx,
		`INSERT INTO tower_games (user_id, bet_cents, difficulty, traps, floor, active)
		 VALUES ($1, $2, $3, $4, 0, 1)
		 ON CONFLICT (user_id) DO UPDATE SET
		     bet_cents = EXCLUDED.bet_cents,
		     difficulty = EXCLUDED.difficulty,
		     traps = EXCLUDED.traps,
		     floor = 0,
		     active = 1`,
		u.UserID, betCents, req.Difficulty, string(trapsJSON),
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":    toDollars(newBal),
		"bet":        toDollars(betCents),
		"difficulty": req.Difficulty,
		"cols":       cfg.cols,
	})
}

func (s *Server) handleTowerClimb(w http.ResponseWriter, r *http.Request) {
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
	var req towerClimbReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Col == nil || *req.Col < -1 || *req.Col > 3 {
		writeError(w, http.StatusBadRequest, "Некорректная ячейка")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var diff, trapsRaw string
	var floor int
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, difficulty, traps, floor FROM tower_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &diff, &trapsRaw, &floor)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры в Башне")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	cfg := towerConfigs[diff]
	col := *req.Col
	if col == -1 {
		col = cryptoRandInt(cfg.cols)
	}
	if col < 0 || col >= cfg.cols {
		writeError(w, http.StatusBadRequest, "Некорректная ячейка")
		return
	}

	var traps [][]int
	if err := json.Unmarshal([]byte(trapsRaw), &traps); err != nil || floor < 0 || floor >= len(traps) {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние башни")
		return
	}

	if containsInt(traps[floor], col) {
		if _, err := tx.Exec(ctx, `UPDATE tower_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":  "boom",
			"floor":   floor,
			"col":     col,
			"traps":   traps,
			"balance": toDollars(userBal),
		})
		return
	}

	nextFloor := floor + 1
	mult := towerMultiplier(diff, nextFloor)
	potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	st := s.getSettings()
	if nextFloor >= towerFloors || (st.MaxWinEnabled && potCents >= st.MaxWinCents) {
		var newBal int64
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			potCents, u.UserID,
		).Scan(&newBal)
		if err != nil {
			writeHandledError(w, err)
			return
		}
		if err := logTransaction(ctx, tx, u.UserID, "tower_win", potCents, newBal, fmt.Sprintf("floor=%d:mult=%.2f", nextFloor, mult)); err != nil {
			writeHandledError(w, err)
			return
		}
		if _, err := tx.Exec(ctx, `UPDATE tower_games SET active = 0, floor = $1 WHERE user_id = $2`, nextFloor, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "win_all",
			"floor":      nextFloor,
			"col":        col,
			"multiplier": mult,
			"win":        toDollars(potCents),
			"traps":      traps,
			"balance":    toDollars(newBal),
		})
		return
	}

	if _, err := tx.Exec(ctx, `UPDATE tower_games SET floor = $1 WHERE user_id = $2`, nextFloor, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "safe",
		"floor":         nextFloor,
		"col":           col,
		"multiplier":    mult,
		"potential_win": toDollars(potCents),
	})
}

func (s *Server) handleTowerCashout(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var dummyBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&dummyBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var diff, trapsRaw string
	var floor int
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, difficulty, traps, floor FROM tower_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &diff, &trapsRaw, &floor)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if floor <= 0 {
		writeError(w, http.StatusBadRequest, "Пройдите хотя бы первый этаж")
		return
	}

	var traps [][]int
	if err := json.Unmarshal([]byte(trapsRaw), &traps); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние башни")
		return
	}
	mult := towerMultiplier(diff, floor)
	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		winCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "tower_win", winCents, newBal, fmt.Sprintf("floor=%d:mult=%.2f", floor, mult)); err != nil {
		writeHandledError(w, err)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE tower_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"win":        toDollars(winCents),
		"multiplier": mult,
		"traps":      traps,
		"balance":    toDollars(newBal),
	})
}

// ==================== 14. БЛЭКДЖЕК 21 ====================

var bjRanks = []string{"2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"}
var bjSuits = []string{"♠️", "♥️", "♦️", "♣️"}

func makeBJDeck() []string {
	deck := make([]string, 0, 52)
	for _, r := range bjRanks {
		for _, suit := range bjSuits {
			deck = append(deck, r+suit)
		}
	}
	cryptoShuffleStrings(deck)
	return deck
}

func bjScore(hand []string) int {
	total := 0
	aces := 0
	for _, c := range hand {
		rk := parseCardRank(c)
		switch rk {
		case "J", "Q", "K", "10":
			total += 10
		case "A":
			total += 11
			aces++
		default:
			v, _ := strconv.Atoi(rk)
			total += v
		}
	}
	for total > 21 && aces > 0 {
		total -= 10
		aces--
	}
	return total
}

func (s *Server) handleBlackjackStart(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var bal int64
	err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&bal)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bal < betCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var active int
	err = tx.QueryRow(ctx, `SELECT active FROM blackjack_games WHERE user_id = $1 AND active = 1 FOR UPDATE`, u.UserID).Scan(&active)
	if err == nil {
		writeError(w, http.StatusBadRequest, "Завершите текущую раздачу Блэкджека")
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		writeHandledError(w, err)
		return
	}

	var balCents int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1
		 WHERE user_id = $2
		 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&balCents)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "bj_bet", -betCents, balCents, ""); err != nil {
		writeHandledError(w, err)
		return
	}

	deck := makeBJDeck()
	pop := func() string {
		c := deck[len(deck)-1]
		deck = deck[:len(deck)-1]
		return c
	}
	pHand := []string{pop(), pop()}
	dHand := []string{pop(), pop()}
	pSc := bjScore(pHand)
	dSc := bjScore(dHand)

	if pSc == 21 || dSc == 21 {
		var winCents int64
		outcome := "lose"
		if pSc == 21 && dSc == 21 {
			winCents = betCents
			outcome = "push"
		} else if pSc == 21 {
			winCents = s.capWin(int64(math.Floor(float64(betCents) * 2.30)))
			outcome = "blackjack"
		}
		newBal := balCents
		if winCents > 0 {
			err = tx.QueryRow(
				ctx,
				`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
				winCents, u.UserID,
			).Scan(&newBal)
			if err != nil {
				writeHandledError(w, err)
				return
			}
			if err := logTransaction(ctx, tx, u.UserID, "bj_"+outcome, winCents, newBal, ""); err != nil {
				writeHandledError(w, err)
				return
			}
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       "finished",
			"outcome":      outcome,
			"player_hand":  pHand,
			"player_score": pSc,
			"dealer_hand":  dHand,
			"dealer_score": dSc,
			"win":          toDollars(winCents),
			"balance":      toDollars(newBal),
		})
		return
	}

	deckJSON, _ := json.Marshal(deck)
	pJSON, _ := json.Marshal(pHand)
	dJSON, _ := json.Marshal(dHand)
	_, err = tx.Exec(
		ctx,
		`INSERT INTO blackjack_games (user_id, bet_cents, deck, player_hand, dealer_hand, active)
		 VALUES ($1, $2, $3, $4, $5, 1)
		 ON CONFLICT (user_id) DO UPDATE SET
		     bet_cents = EXCLUDED.bet_cents,
		     deck = EXCLUDED.deck,
		     player_hand = EXCLUDED.player_hand,
		     dealer_hand = EXCLUDED.dealer_hand,
		     active = 1`,
		u.UserID, betCents, string(deckJSON), string(pJSON), string(dJSON),
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":               "playing",
		"player_hand":          pHand,
		"player_score":         pSc,
		"dealer_visible":       []string{dHand[0], "🂠"},
		"dealer_visible_score": bjScore([]string{dHand[0]}),
		"balance":              toDollars(balCents),
	})
}

func (s *Server) handleBlackjackHit(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var deckRaw, pRaw, dRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, deck, player_hand, dealer_hand FROM blackjack_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &deckRaw, &pRaw, &dRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры в Блэкджек")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var deck, pHand, dHand []string
	if err := json.Unmarshal([]byte(deckRaw), &deck); err != nil || len(deck) == 0 {
		writeError(w, http.StatusInternalServerError, "Повреждена колода Блэкджека")
		return
	}
	if err := json.Unmarshal([]byte(pRaw), &pHand); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние руки")
		return
	}
	if err := json.Unmarshal([]byte(dRaw), &dHand); err != nil || len(dHand) == 0 {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние дилера")
		return
	}

	pop := func() string {
		c := deck[len(deck)-1]
		deck = deck[:len(deck)-1]
		return c
	}

	pHand = append(pHand, pop())
	pSc := bjScore(pHand)

	if pSc > 21 {
		if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       "finished",
			"outcome":      "bust",
			"player_hand":  pHand,
			"player_score": pSc,
			"dealer_hand":  dHand,
			"dealer_score": bjScore(dHand),
			"win":          0.0,
			"balance":      toDollars(userBal),
		})
		return
	}

	if pSc == 21 {
		for bjScore(dHand) < 17 && len(deck) > 0 {
			dHand = append(dHand, pop())
		}
		dSc := bjScore(dHand)
		dealerNatural := len(dHand) == 2 && dSc == 21
		var winCents int64
		outcome := "lose"
		if dealerNatural {
			winCents, outcome = 0, "lose"
		} else if dSc > 21 || pSc > dSc {
			winCents, outcome = s.capWin(int64(math.Floor(float64(betCents)*1.90))), "win"
		} else if pSc == dSc {
			winCents, outcome = betCents, "push"
		}

		newBal := userBal
		if winCents > 0 {
			err = tx.QueryRow(
				ctx,
				`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
				winCents, u.UserID,
			).Scan(&newBal)
			if err != nil {
				writeHandledError(w, err)
				return
			}
			if err := logTransaction(ctx, tx, u.UserID, "bj_"+outcome, winCents, newBal, ""); err != nil {
				writeHandledError(w, err)
				return
			}
		}
		if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":       "finished",
			"outcome":      outcome,
			"player_hand":  pHand,
			"player_score": pSc,
			"dealer_hand":  dHand,
			"dealer_score": dSc,
			"win":          toDollars(winCents),
			"balance":      toDollars(newBal),
		})
		return
	}

	deckJSON, _ := json.Marshal(deck)
	pJSON, _ := json.Marshal(pHand)
	if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET deck = $1, player_hand = $2 WHERE user_id = $3`, string(deckJSON), string(pJSON), u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":               "playing",
		"player_hand":          pHand,
		"player_score":         pSc,
		"dealer_visible":       []string{dHand[0], "🂠"},
		"dealer_visible_score": bjScore([]string{dHand[0]}),
	})
}

func (s *Server) handleBlackjackStand(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var deckRaw, pRaw, dRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, deck, player_hand, dealer_hand FROM blackjack_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &deckRaw, &pRaw, &dRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры в Блэкджек")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var deck, pHand, dHand []string
	if err := json.Unmarshal([]byte(deckRaw), &deck); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждена колода Блэкджека")
		return
	}
	if err := json.Unmarshal([]byte(pRaw), &pHand); err != nil {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние руки")
		return
	}
	if err := json.Unmarshal([]byte(dRaw), &dHand); err != nil || len(dHand) == 0 {
		writeError(w, http.StatusInternalServerError, "Повреждено состояние дилера")
		return
	}

	for bjScore(dHand) < 17 && len(deck) > 0 {
		dHand = append(dHand, deck[len(deck)-1])
		deck = deck[:len(deck)-1]
	}

	pSc := bjScore(pHand)
	dSc := bjScore(dHand)
	dealerNatural := len(dHand) == 2 && dSc == 21
	playerNatural := len(pHand) == 2 && pSc == 21

	var winCents int64
	outcome := "lose"
	if dealerNatural && !playerNatural {
		winCents, outcome = 0, "lose"
	} else if dSc > 21 || pSc > dSc {
		winCents, outcome = s.capWin(int64(math.Floor(float64(betCents)*1.90))), "win"
	} else if pSc == dSc {
		winCents, outcome = betCents, "push"
	}

	newBal := userBal
	if winCents > 0 {
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			winCents, u.UserID,
		).Scan(&newBal)
		if err != nil {
			writeHandledError(w, err)
			return
		}
		if err := logTransaction(ctx, tx, u.UserID, "bj_"+outcome, winCents, newBal, ""); err != nil {
			writeHandledError(w, err)
			return
		}
	}
	if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":       "finished",
		"outcome":      outcome,
		"player_hand":  pHand,
		"player_score": pSc,
		"dealer_hand":  dHand,
		"dealer_score": dSc,
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}


func (s *Server) handleBlackjackDouble(w http.ResponseWriter, r *http.Request) {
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

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var deckRaw, pRaw, dRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, deck, player_hand, dealer_hand FROM blackjack_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &deckRaw, &pRaw, &dRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var deck, pHand, dHand []string
	if err := json.Unmarshal([]byte(deckRaw), &deck); err != nil || len(deck) == 0 {
		writeError(w, http.StatusBadRequest, "Колода пуста")
		return
	}
	_ = json.Unmarshal([]byte(pRaw), &pHand)
	_ = json.Unmarshal([]byte(dRaw), &dHand)

	if len(pHand) != 2 {
		writeError(w, http.StatusBadRequest, "Удвоение доступно только на первых двух картах")
		return
	}
	if userBal < betCents {
		writeError(w, http.StatusBadRequest, "Недостаточно средств для удвоения ставки")
		return
	}
	st := s.getSettings()
	totalBet := betCents * 2
	if st.MaxBetEnabled && totalBet > st.MaxBetCents {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Удвоенная ставка превышает лимит $%.2f", st.MaxBetUSD))
		return
	}

	if err := tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	pHand = append(pHand, deck[len(deck)-1])
	deck = deck[:len(deck)-1]
	pSc := bjScore(pHand)

	var winCents int64
	outcome := "lose"
	if pSc > 21 {
		outcome = "bust"
	} else {
		for bjScore(dHand) < 17 && len(deck) > 0 {
			dHand = append(dHand, deck[len(deck)-1])
			deck = deck[:len(deck)-1]
		}
		dSc := bjScore(dHand)
		if dSc > 21 || pSc > dSc {
			winCents, outcome = s.capWin(int64(math.Floor(float64(totalBet)*1.90))), "win"
		} else if pSc == dSc {
			winCents, outcome = totalBet, "push"
		}
	}

	if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET active = 0, bet_cents = $1 WHERE user_id = $2`, totalBet, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	newBal := userBal
	if winCents > 0 {
		if err := tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			winCents, u.UserID,
		).Scan(&newBal); err != nil {
			writeHandledError(w, err)
			return
		}
	}
	_ = logTransaction(ctx, tx, u.UserID, "blackjack_double", winCents-betCents, newBal, fmt.Sprintf("outcome=%s:bet=%d:win=%d", outcome, totalBet, winCents))
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":       "finished",
		"outcome":      outcome,
		"doubled":      true,
		"bet":          toDollars(totalBet),
		"player_hand":  pHand,
		"dealer_hand":  dHand,
		"player_score": pSc,
		"dealer_score": bjScore(dHand),
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}

func (s *Server) handleBlackjackSurrender(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var pRaw, dRaw string
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, player_hand, dealer_hand FROM blackjack_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &pRaw, &dRaw)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активной игры")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var pHand, dHand []string
	_ = json.Unmarshal([]byte(pRaw), &pHand)
	_ = json.Unmarshal([]byte(dRaw), &dHand)
	if len(pHand) != 2 {
		writeError(w, http.StatusBadRequest, "Сдаться можно только на первых двух картах")
		return
	}

	refundCents := int64(math.Floor(float64(betCents) * 0.50))
	if _, err := tx.Exec(ctx, `UPDATE blackjack_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var newBal int64
	if err := tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		refundCents, u.UserID,
	).Scan(&newBal); err != nil {
		writeHandledError(w, err)
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "blackjack_surrender", refundCents, newBal, fmt.Sprintf("bet=%d:refund=%d", betCents, refundCents))
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":       "finished",
		"outcome":      "surrender",
		"player_hand":  pHand,
		"dealer_hand":  dHand,
		"player_score": bjScore(pHand),
		"dealer_score": bjScore(dHand),
		"win":          toDollars(refundCents),
		"balance":      toDollars(newBal),
	})
}

// ==================== 21. CHICKEN ROAD (RTP 94%) ====================

type chickenDiffCfg struct {
	hazardProb float64
	maxSteps   int
}

var chickenConfigs = map[string]chickenDiffCfg{
	"easy":      {hazardProb: 0.10, maxSteps: 15},
	"medium":    {hazardProb: 0.20, maxSteps: 12},
	"hard":      {hazardProb: 1.0 / 3.0, maxSteps: 10},
	"daredevil": {hazardProb: 0.50, maxSteps: 8},
}

func chickenMultiplier(diff string, step int) float64 {
	if step <= 0 {
		return 1.0
	}
	cfg, ok := chickenConfigs[diff]
	if !ok {
		cfg = chickenConfigs["medium"]
	}
	safeProb := 1.0 - cfg.hazardProb
	m := round2(0.94 / math.Pow(safeProb, float64(step)))
	if m < 1.02 {
		return 1.02
	}
	return m
}

func drawChickenCrashStep(diff string) int {
	cfg := chickenConfigs[diff]
	for step := 1; step <= cfg.maxSteps; step++ {
		r := float64(cryptoRandInt(1000000)) / 1000000.0
		if r < cfg.hazardProb {
			return step
		}
	}
	return cfg.maxSteps + 1
}

type chickenStartReq struct {
	Bet        float64 `json:"bet"`
	Difficulty string  `json:"difficulty"`
}

func (s *Server) handleChickenStart(w http.ResponseWriter, r *http.Request) {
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
	var req chickenStartReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Difficulty == "" {
		req.Difficulty = "medium"
	}
	cfg, ok := chickenConfigs[req.Difficulty]
	if !ok {
		writeError(w, http.StatusBadRequest, "Некорректная сложность")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var bal int64
	err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&bal)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bal < betCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var active int
	err = tx.QueryRow(ctx, `SELECT active FROM chicken_games WHERE user_id = $1 AND active = 1 FOR UPDATE`, u.UserID).Scan(&active)
	if err == nil {
		writeError(w, http.StatusBadRequest, "Завершите текущий забег в Chicken Road")
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		writeHandledError(w, err)
		return
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1
		 WHERE user_id = $2
		 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "chicken_bet", -betCents, newBal, "diff="+req.Difficulty); err != nil {
		writeHandledError(w, err)
		return
	}

	crashStep := drawChickenCrashStep(req.Difficulty)
	_, err = tx.Exec(
		ctx,
		`INSERT INTO chicken_games (user_id, bet_cents, difficulty, step, crash_step, active)
		 VALUES ($1, $2, $3, 0, $4, 1)
		 ON CONFLICT (user_id) DO UPDATE SET
		     bet_cents = EXCLUDED.bet_cents,
		     difficulty = EXCLUDED.difficulty,
		     step = 0,
		     crash_step = EXCLUDED.crash_step,
		     active = 1`,
		u.UserID, betCents, req.Difficulty, crashStep,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"balance":    toDollars(newBal),
		"bet":        toDollars(betCents),
		"difficulty": req.Difficulty,
		"max_steps":  cfg.maxSteps,
		"step":       0,
		"multiplier": 1.0,
	})
}

func (s *Server) handleChickenStep(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var userBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&userBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var diff string
	var step, crashStep int
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, difficulty, step, crash_step FROM chicken_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &diff, &step, &crashStep)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активного забега в Chicken Road")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	cfg, ok := chickenConfigs[diff]
	if !ok {
		cfg = chickenConfigs["medium"]
	}

	nextStep := step + 1
	if nextStep >= crashStep {
		if _, err := tx.Exec(ctx, `UPDATE chicken_games SET active = 0, step = $1 WHERE user_id = $2`, nextStep, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "boom",
			"step":       nextStep,
			"crash_step": crashStep,
			"balance":    toDollars(userBal),
		})
		return
	}

	mult := chickenMultiplier(diff, nextStep)
	potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	st := s.getSettings()
	if nextStep >= cfg.maxSteps || (st.MaxWinEnabled && potCents >= st.MaxWinCents) {
		var newBal int64
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			potCents, u.UserID,
		).Scan(&newBal)
		if err != nil {
			writeHandledError(w, err)
			return
		}
		if err := logTransaction(ctx, tx, u.UserID, "chicken_win", potCents, newBal, fmt.Sprintf("step=%d:mult=%.2f", nextStep, mult)); err != nil {
			writeHandledError(w, err)
			return
		}
		if _, err := tx.Exec(ctx, `UPDATE chicken_games SET active = 0, step = $1 WHERE user_id = $2`, nextStep, u.UserID); err != nil {
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":     "win_all",
			"step":       nextStep,
			"crash_step": crashStep,
			"multiplier": mult,
			"win":        toDollars(potCents),
			"balance":    toDollars(newBal),
		})
		return
	}

	if _, err := tx.Exec(ctx, `UPDATE chicken_games SET step = $1 WHERE user_id = $2`, nextStep, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "safe",
		"step":          nextStep,
		"multiplier":    mult,
		"potential_win": toDollars(potCents),
	})
}

func (s *Server) handleChickenCashout(w http.ResponseWriter, r *http.Request) {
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
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var dummyBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&dummyBal); err != nil {
		writeHandledError(w, err)
		return
	}

	var betCents int64
	var diff string
	var step, crashStep int
	err = tx.QueryRow(
		ctx,
		`SELECT bet_cents, difficulty, step, crash_step FROM chicken_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
		u.UserID,
	).Scan(&betCents, &diff, &step, &crashStep)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Нет активного забега")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if step <= 0 {
		writeError(w, http.StatusBadRequest, "Сделайте хотя бы один шаг по дороге")
		return
	}

	mult := chickenMultiplier(diff, step)
	winCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		winCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, u.UserID, "chicken_win", winCents, newBal, fmt.Sprintf("step=%d:mult=%.2f", step, mult)); err != nil {
		writeHandledError(w, err)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE chicken_games SET active = 0 WHERE user_id = $1`, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"win":        toDollars(winCents),
		"multiplier": mult,
		"step":       step,
		"crash_step": crashStep,
		"balance":    toDollars(newBal),
	})
}
