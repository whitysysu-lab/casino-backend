package main

import (
	"context"
	"errors"
	"fmt"
	"math"
	"net/http"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

// ==================== 1. ОБЩИЙ СИНХРОННЫЙ КРАШ (2 СТАВКИ ОДНОВРЕМЕННО) ====================

type mpCrashBet struct {
	UserID      int64   `json:"user_id"`
	Username    string  `json:"username"`
	Slot        int     `json:"slot"`
	BetCents    int64   `json:"-"`
	Bet         float64 `json:"bet"`
	AutoCashout float64 `json:"auto_cashout"`
	CashedOut   bool    `json:"cashed_out"`
	CashoutMult float64 `json:"cashout_mult"`
	Win         float64 `json:"win"`
	Lost        bool    `json:"lost"`
}

type mpCrashBetKey struct {
	UserID int64
	Slot   int
}

type GlobalCrashHub struct {
	mu          sync.RWMutex
	roundID     int64
	phase       string
	phaseStart  time.Time
	crashPoint  float64
	currentMult float64
	bets        map[mpCrashBetKey]*mpCrashBet
	history     []float64
}

func newGlobalCrashHub() *GlobalCrashHub {
	return &GlobalCrashHub{
		roundID:     1,
		phase:       "betting",
		phaseStart:  time.Now(),
		currentMult: 1.0,
		bets:        make(map[mpCrashBetKey]*mpCrashBet),
		history:     []float64{2.14, 1.32, 4.85, 1.08, 3.41, 1.92, 7.60},
	}
}

func generateSharedCrashPoint() float64 {
	u := float64(cryptoRandInt(1000000)+1) / 1000000.0
	if u < 0.04 {
		return 1.00
	}
	cp := 0.95 / u
	if cp < 1.01 {
		cp = 1.01
	}
	if cp > 100.0 {
		cp = 100.0
	}
	return round2(cp)
}

func (s *Server) startGlobalCrashLoop(ctx context.Context) {
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			s.tickGlobalCrash(ctx, now)
		}
	}
}

func (s *Server) tickGlobalCrash(ctx context.Context, now time.Time) {
	h := s.mpCrash
	var autoPayouts []*mpCrashBet

	h.mu.Lock()
	elapsed := now.Sub(h.phaseStart).Seconds()

	switch h.phase {
	case "betting":
		if elapsed >= 6.0 {
			h.phase = "flying"
			h.phaseStart = now
			h.crashPoint = generateSharedCrashPoint()
			h.currentMult = 1.00
		}
	case "flying":
		m := math.Exp(crashSpeed * elapsed)
		if m >= h.crashPoint {
			h.currentMult = h.crashPoint
			h.phase = "crashed"
			h.phaseStart = now
			for _, b := range h.bets {
				if !b.CashedOut {
					b.Lost = true
				}
			}
			h.history = append([]float64{h.crashPoint}, h.history...)
			if len(h.history) > 16 {
				h.history = h.history[:16]
			}
		} else {
			h.currentMult = round2(m)
			for _, b := range h.bets {
				if !b.CashedOut && !b.Lost && b.AutoCashout >= 1.05 && h.currentMult >= b.AutoCashout {
					b.CashedOut = true
					b.CashoutMult = b.AutoCashout
					autoPayouts = append(autoPayouts, b)
				}
			}
		}
	case "crashed":
		if elapsed >= 3.5 {
			h.roundID++
			h.phase = "betting"
			h.phaseStart = now
			h.currentMult = 1.00
			h.crashPoint = 0
			h.bets = make(map[mpCrashBetKey]*mpCrashBet)
		}
	}
	h.mu.Unlock()

	for _, b := range autoPayouts {
		winCents := s.capWin(int64(math.Round(float64(b.BetCents) * b.CashoutMult)))
		_, _ = s.creditAsyncWin(ctx, b.UserID, winCents, fmt.Sprintf("mp_crash:slot%d:auto@%.2fx", b.Slot, b.CashoutMult))
		h.mu.Lock()
		b.Win = toDollars(winCents)
		h.mu.Unlock()
	}
}

func (s *Server) creditAsyncWin(ctx context.Context, userID, winCents int64, meta string) (int64, error) {
	if winCents <= 0 {
		return 0, nil
	}
	c, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	tx, err := s.pool.Begin(c)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback(c)
	var newBal int64
	err = tx.QueryRow(c,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1
		 WHERE user_id = $2 RETURNING balance_cents`,
		winCents, userID,
	).Scan(&newBal)
	if err != nil {
		return 0, err
	}
	_ = logTransaction(c, tx, userID, "win", winCents, newBal, meta)
	if err := tx.Commit(c); err != nil {
		return 0, err
	}
	return newBal, nil
}

func (s *Server) handleMPCrashState(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var uid int64
	if u, err := s.getCurrentUser(ctx, r); err == nil && u != nil {
		uid = u.UserID
	}

	h := s.mpCrash
	h.mu.RLock()
	elapsed := time.Since(h.phaseStart).Seconds()
	timeLeftMs := 0
	if h.phase == "betting" {
		rem := 6.0 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
	} else if h.phase == "crashed" {
		rem := 3.5 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
	}

	betsList := make([]mpCrashBet, 0, len(h.bets))
	myBets := map[string]*mpCrashBet{"1": nil, "2": nil}
	for _, b := range h.bets {
		cp := *b
		betsList = append(betsList, cp)
		if uid != 0 && b.UserID == uid {
			slotKey := fmt.Sprintf("%d", b.Slot)
			copyPtr := cp
			myBets[slotKey] = &copyPtr
		}
	}
	var revealedCrash float64
	if h.phase == "crashed" {
		revealedCrash = h.crashPoint
	}
	histCopy := make([]float64, len(h.history))
	copy(histCopy, h.history)
	resp := map[string]any{
		"round_id":     h.roundID,
		"phase":        h.phase,
		"mult":         h.currentMult,
		"elapsed":      round2(elapsed),
		"time_left_ms": timeLeftMs,
		"crash_point":  revealedCrash,
		"history":      histCopy,
		"bets":         betsList,
		"my_bets":      myBets,
		"players_cnt":  len(betsList),
	}
	h.mu.RUnlock()

	writeJSON(w, http.StatusOK, resp)
}

type mpCrashBetReq struct {
	Bet         float64 `json:"bet"`
	Slot        int     `json:"slot"`
	AutoCashout float64 `json:"auto_cashout"`
}

func (s *Server) handleMPCrashBet(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var req mpCrashBetReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Slot != 1 && req.Slot != 2 {
		writeError(w, http.StatusBadRequest, "Слот ставки должен быть 1 или 2")
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.AutoCashout > 0 && req.AutoCashout < 1.05 {
		writeError(w, http.StatusBadRequest, "Авто-вывод минимум 1.05x")
		return
	}

	h := s.mpCrash
	key := mpCrashBetKey{UserID: u.UserID, Slot: req.Slot}

	h.mu.RLock()
	if h.phase != "betting" {
		h.mu.RUnlock()
		writeError(w, http.StatusBadRequest, "Ставки принимаются только до старта ракеты — дождитесь следующего раунда")
		return
	}
	if _, exists := h.bets[key]; exists {
		h.mu.RUnlock()
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Ставка #%d уже принята в этом раунде", req.Slot))
		return
	}
	roundID := h.roundID
	h.mu.RUnlock()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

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
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, fmt.Sprintf("mp_crash:r%d:slot%d", roundID, req.Slot))

	h.mu.Lock()
	if h.phase != "betting" || h.roundID != roundID {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Ракета уже взлетела, ставка отменена")
		return
	}
	if _, exists := h.bets[key]; exists {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Ставка уже принята")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		h.mu.Unlock()
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	name := u.Username
	if name == "" {
		name = fmt.Sprintf("Игрок %d", u.UserID%10000)
	}
	betObj := &mpCrashBet{
		UserID:      u.UserID,
		Username:    name,
		Slot:        req.Slot,
		BetCents:    betCents,
		Bet:         toDollars(betCents),
		AutoCashout: round2(req.AutoCashout),
	}
	betCopy := *betObj
	h.bets[key] = betObj
	h.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"round_id": roundID,
		"slot":     req.Slot,
		"bet":      betCopy,
		"balance":  toDollars(newBal),
	})
}

type mpCrashCashoutReq struct {
	Slot int `json:"slot"`
}

func (s *Server) handleMPCrashCashout(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req mpCrashCashoutReq
	if err := decodeJSON(r, &req); err != nil || (req.Slot != 1 && req.Slot != 2) {
		writeError(w, http.StatusBadRequest, "Укажите слот 1 или 2")
		return
	}

	h := s.mpCrash
	key := mpCrashBetKey{UserID: u.UserID, Slot: req.Slot}

	h.mu.Lock()
	if h.phase != "flying" {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Сейчас нельзя забрать ставку")
		return
	}
	b, ok := h.bets[key]
	if !ok || b.CashedOut || b.Lost {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Нет активной ставки в этом слоте")
		return
	}
	mult := h.currentMult
	if mult < 1.01 {
		mult = 1.01
	}
	b.CashedOut = true
	b.CashoutMult = mult
	winCents := s.capWin(int64(math.Round(float64(b.BetCents) * mult)))
	b.Win = toDollars(winCents)
	h.mu.Unlock()

	newBal, err := s.creditAsyncWin(ctx, u.UserID, winCents, fmt.Sprintf("mp_crash:slot%d@%.2fx", req.Slot, mult))
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "cashed_out",
		"slot":       req.Slot,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 2. STREET CHASE (ГОНКА 2 МАШИН + ПОЛИЦИЯ) ====================

type raceBet struct {
	UserID   int64   `json:"user_id"`
	Username string  `json:"username"`
	Pick     string  `json:"pick"`
	BetCents int64   `json:"-"`
	Bet      float64 `json:"bet"`
	Won      bool    `json:"won"`
	Win      float64 `json:"win"`
}

type GlobalRaceHub struct {
	mu         sync.RWMutex
	roundID    int64
	phase      string
	phaseStart time.Time
	outcome    string
	bustAt     float64
	seed1      float64
	seed2      float64
	bets       []*raceBet
	history    []string
}

func newGlobalRaceHub() *GlobalRaceHub {
	return &GlobalRaceHub{
		roundID:    1,
		phase:      "betting",
		phaseStart: time.Now(),
		bets:       make([]*raceBet, 0),
		history:    []string{"car1", "car2", "police", "car1", "car2", "car1"},
	}
}

func raceOddsFor(pick string) float64 {
	switch pick {
	case "car1", "car2":
		return 2.35
	case "police":
		return 4.80
	default:
		return 0
	}
}

func (s *Server) startGlobalRaceLoop(ctx context.Context) {
	ticker := time.NewTicker(150 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			s.tickGlobalRace(ctx, now)
		}
	}
}

func (s *Server) tickGlobalRace(ctx context.Context, now time.Time) {
	h := s.mpRace
	var winners []*raceBet
	var mult float64

	h.mu.Lock()
	elapsed := now.Sub(h.phaseStart).Seconds()
	switch h.phase {
	case "betting":
		if elapsed >= 7.0 {
			h.phase = "racing"
			h.phaseStart = now
			r := cryptoRandInt(1000)
			if r < 195 {
				h.outcome = "police"
				h.bustAt = 0.65 + float64(cryptoRandInt(20))/100.0
			} else if r < 598 {
				h.outcome = "car1"
				h.bustAt = 1.0
			} else {
				h.outcome = "car2"
				h.bustAt = 1.0
			}
			h.seed1 = 0.5 + float64(cryptoRandInt(100))/100.0
			h.seed2 = 0.5 + float64(cryptoRandInt(100))/100.0
		}
	case "racing":
		if elapsed >= 7.5 {
			h.phase = "finished"
			h.phaseStart = now
			mult = raceOddsFor(h.outcome)
			for _, b := range h.bets {
				if b.Pick == h.outcome {
					b.Won = true
					winners = append(winners, b)
				}
			}
			h.history = append([]string{h.outcome}, h.history...)
			if len(h.history) > 15 {
				h.history = h.history[:15]
			}
		}
	case "finished":
		if elapsed >= 4.0 {
			h.roundID++
			h.phase = "betting"
			h.phaseStart = now
			h.outcome = ""
			h.bets = make([]*raceBet, 0)
		}
	}
	h.mu.Unlock()

	for _, b := range winners {
		winCents := s.capWin(int64(math.Round(float64(b.BetCents) * mult)))
		_, _ = s.creditAsyncWin(ctx, b.UserID, winCents, fmt.Sprintf("race:%s@%.2fx", b.Pick, mult))
		h.mu.Lock()
		b.Win = toDollars(winCents)
		h.mu.Unlock()
	}
}

func (s *Server) handleMPRaceState(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var uid int64
	if u, err := s.getCurrentUser(ctx, r); err == nil && u != nil {
		uid = u.UserID
	}

	h := s.mpRace
	h.mu.RLock()
	elapsed := time.Since(h.phaseStart).Seconds()
	timeLeftMs := 0
	var p1, p2, pPolice float64
	busted := false

	switch h.phase {
	case "betting":
		rem := 7.0 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
	case "racing":
		t := elapsed / 7.5
		if t > 1.0 {
			t = 1.0
		}
		wobble1 := math.Sin(t*math.Pi*3.0+h.seed1) * 0.045 * (1.0 - t)
		wobble2 := math.Sin(t*math.Pi*3.2+h.seed2) * 0.045 * (1.0 - t)
		switch h.outcome {
		case "car1":
			p1 = math.Min(1.0, t*1.02+wobble1)
			p2 = math.Min(0.93, t*0.92+wobble2)
			pPolice = math.Min(0.55, t*0.58)
		case "car2":
			p1 = math.Min(0.93, t*0.92+wobble1)
			p2 = math.Min(1.0, t*1.02+wobble2)
			pPolice = math.Min(0.55, t*0.58)
		case "police":
			if t >= h.bustAt {
				busted = true
				p1 = h.bustAt
				p2 = h.bustAt - 0.02
				pPolice = h.bustAt + 0.03
			} else {
				p1 = t + wobble1
				p2 = t + wobble2
				pPolice = t * 1.04
			}
		}
	case "finished":
		rem := 4.0 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
		if h.outcome == "police" {
			busted = true
			p1, p2, pPolice = h.bustAt, h.bustAt-0.02, h.bustAt+0.03
		} else if h.outcome == "car1" {
			p1, p2, pPolice = 1.0, 0.91, 0.55
		} else {
			p1, p2, pPolice = 0.91, 1.0, 0.55
		}
	}

	betsCopy := make([]raceBet, 0, len(h.bets))
	var myBet *raceBet
	for _, b := range h.bets {
		cp := *b
		betsCopy = append(betsCopy, cp)
		if uid != 0 && b.UserID == uid {
			c2 := cp
			myBet = &c2
		}
	}
	revealedOutcome := ""
	if h.phase == "finished" || busted {
		revealedOutcome = h.outcome
	}
	histCopy := make([]string, len(h.history))
	copy(histCopy, h.history)
	resp := map[string]any{
		"round_id":     h.roundID,
		"phase":        h.phase,
		"time_left_ms": timeLeftMs,
		"car1_pos":     round2(math.Max(0, p1*100)),
		"car2_pos":     round2(math.Max(0, p2*100)),
		"police_pos":   round2(math.Max(0, pPolice*100)),
		"busted":       busted,
		"outcome":      revealedOutcome,
		"bets":         betsCopy,
		"my_bet":       myBet,
		"history":      histCopy,
	}
	h.mu.RUnlock()

	writeJSON(w, http.StatusOK, resp)
}

type mpRaceBetReq struct {
	Bet  float64 `json:"bet"`
	Pick string  `json:"pick"`
}

func (s *Server) handleMPRaceBet(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var req mpRaceBetReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if raceOddsFor(req.Pick) == 0 {
		writeError(w, http.StatusBadRequest, "Выберите: car1, car2 или police")
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	h := s.mpRace
	h.mu.RLock()
	if h.phase != "betting" {
		h.mu.RUnlock()
		writeError(w, http.StatusBadRequest, "Гонка уже идёт — дождитесь следующего заезда")
		return
	}
	for _, b := range h.bets {
		if b.UserID == u.UserID {
			h.mu.RUnlock()
			writeError(w, http.StatusBadRequest, "Вы уже сделали ставку в этом заезде")
			return
		}
	}
	roundID := h.roundID
	h.mu.RUnlock()

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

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
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, fmt.Sprintf("race:r%d:%s", roundID, req.Pick))

	h.mu.Lock()
	if h.phase != "betting" || h.roundID != roundID {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Заезд уже стартовал")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		h.mu.Unlock()
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	name := u.Username
	if name == "" {
		name = fmt.Sprintf("Игрок %d", u.UserID%10000)
	}
	rb := &raceBet{
		UserID:   u.UserID,
		Username: name,
		Pick:     req.Pick,
		BetCents: betCents,
		Bet:      toDollars(betCents),
	}
	rbCopy := *rb
	h.bets = append(h.bets, rb)
	h.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"round_id": roundID,
		"bet":      rbCopy,
		"balance":  toDollars(newBal),
	})
}

// ==================== 3. PvP-КОМНАТЫ ====================

type pvpRoomItem struct {
	ID           int64   `json:"id"`
	GameType     string  `json:"game_type"`
	CreatorID    int64   `json:"creator_id"`
	CreatorName  string  `json:"creator_name"`
	OpponentID   int64   `json:"opponent_id"`
	OpponentName string  `json:"opponent_name"`
	Bet          float64 `json:"bet"`
	WinnerID     int64   `json:"winner_id"`
	Status       string  `json:"status"`
	ResultDetail string  `json:"result_detail"`
}

func (s *Server) handlePvPList(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rows, err := s.pool.Query(ctx,
		`SELECT id, game_type, creator_id, creator_name, opponent_id, opponent_name, bet_cents, winner_id, status, result_detail
		 FROM pvp_rooms
		 WHERE status IN ('open', 'finished')
		 ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, id DESC
		 LIMIT 30`,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer rows.Close()

	openRooms := make([]pvpRoomItem, 0)
	recentRooms := make([]pvpRoomItem, 0)
	for rows.Next() {
		var it pvpRoomItem
		var betCents int64
		if err := rows.Scan(&it.ID, &it.GameType, &it.CreatorID, &it.CreatorName, &it.OpponentID, &it.OpponentName, &betCents, &it.WinnerID, &it.Status, &it.ResultDetail); err == nil {
			it.Bet = toDollars(betCents)
			if it.Status == "open" {
				openRooms = append(openRooms, it)
			} else {
				recentRooms = append(recentRooms, it)
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"open":   openRooms,
		"recent": recentRooms,
	})
}

type pvpCreateReq struct {
	GameType string  `json:"game_type"`
	Bet      float64 `json:"bet"`
}

func (s *Server) handlePvPCreate(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var req pvpCreateReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.GameType != "coinflip" && req.GameType != "dice" && req.GameType != "rps" {
		writeError(w, http.StatusBadRequest, "Доступные PvP игры: coinflip, dice, rps")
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

	var openCnt int
	_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM pvp_rooms WHERE creator_id = $1 AND status = 'open'`, u.UserID).Scan(&openCnt)
	if openCnt >= 3 {
		writeError(w, http.StatusBadRequest, "Максимум 3 открытые PvP-комнаты одновременно")
		return
	}

	var newBal int64
	err = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1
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

	name := u.Username
	if name == "" {
		name = fmt.Sprintf("Игрок %d", u.UserID%10000)
	}
	var roomID int64
	err = tx.QueryRow(ctx,
		`INSERT INTO pvp_rooms (game_type, creator_id, creator_name, bet_cents, status)
		 VALUES ($1, $2, $3, $4, 'open') RETURNING id`,
		req.GameType, u.UserID, name, betCents,
	).Scan(&roomID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, fmt.Sprintf("pvp_create:%d", roomID))
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"room_id": roomID,
		"balance": toDollars(newBal),
	})
}

type pvpRoomIDReq struct {
	RoomID int64 `json:"room_id"`
}

func (s *Server) handlePvPJoin(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var req pvpRoomIDReq
	if err := decodeJSON(r, &req); err != nil || req.RoomID <= 0 {
		writeError(w, http.StatusBadRequest, "Некорректный ID комнаты")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var gameType, creatorName, status string
	var creatorID, betCents int64
	err = tx.QueryRow(ctx,
		`SELECT game_type, creator_id, creator_name, bet_cents, status FROM pvp_rooms WHERE id = $1 FOR UPDATE`,
		req.RoomID,
	).Scan(&gameType, &creatorID, &creatorName, &betCents, &status)
	if err != nil || status != "open" {
		writeError(w, http.StatusBadRequest, "Комната уже закрыта или не найдена")
		return
	}
	if creatorID == u.UserID {
		writeError(w, http.StatusBadRequest, "Нельзя играть против самого себя")
		return
	}

	var oppBal int64
	err = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1
		 WHERE user_id = $2 AND balance_cents >= $1 RETURNING balance_cents`,
		betCents, u.UserID,
	).Scan(&oppBal)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств для входа в комнату")
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, oppBal, fmt.Sprintf("pvp_join:%d", req.RoomID))

	oppName := u.Username
	if oppName == "" {
		oppName = fmt.Sprintf("Игрок %d", u.UserID%10000)
	}

	creatorWins := cryptoRandInt(2) == 0
	var detail string
	switch gameType {
	case "dice":
		r1 := 1 + cryptoRandInt(6)
		r2 := 1 + cryptoRandInt(6)
		for r1 == r2 {
			r1 = 1 + cryptoRandInt(6)
			r2 = 1 + cryptoRandInt(6)
		}
		creatorWins = r1 > r2
		detail = fmt.Sprintf("Кубики: %s [%d] vs %s [%d]", creatorName, r1, oppName, r2)
	case "rps":
		moves := []string{"Камень", "Ножницы", "Бумага"}
		if creatorWins {
			m1 := cryptoRandInt(3)
			m2 := (m1 + 1) % 3
			detail = fmt.Sprintf("%s (%s) победил %s (%s)", creatorName, moves[m1], oppName, moves[m2])
		} else {
			m2 := cryptoRandInt(3)
			m1 := (m2 + 1) % 3
			detail = fmt.Sprintf("%s (%s) победил %s (%s)", oppName, moves[m2], creatorName, moves[m1])
		}
	default:
		if creatorWins {
			detail = fmt.Sprintf("Монетка: Орёл — победил %s", creatorName)
		} else {
			detail = fmt.Sprintf("Монетка: Решка — победил %s", oppName)
		}
	}

	winnerID := u.UserID
	if creatorWins {
		winnerID = creatorID
	}
	payoutCents := int64(math.Round(float64(betCents) * 1.90))

	_, _ = tx.Exec(ctx,
		`UPDATE pvp_rooms SET opponent_id = $1, opponent_name = $2, winner_id = $3, status = 'finished', result_detail = $4 WHERE id = $5`,
		u.UserID, oppName, winnerID, detail, req.RoomID,
	)

	var winNewBal int64
	_ = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1, games_played = games_played + 1
		 WHERE user_id = $2 RETURNING balance_cents`,
		payoutCents, winnerID,
	).Scan(&winNewBal)
	_ = logTransaction(ctx, tx, winnerID, "win", payoutCents, winNewBal, fmt.Sprintf("pvp_win:%d", req.RoomID))
	_ = tx.Commit(ctx)

	myBal := oppBal
	if winnerID == u.UserID {
		myBal = winNewBal
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"room_id":       req.RoomID,
		"winner_id":     winnerID,
		"i_won":         winnerID == u.UserID,
		"payout":        toDollars(payoutCents),
		"result_detail": detail,
		"balance":       toDollars(myBal),
	})
}

func (s *Server) handlePvPCancel(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req pvpRoomIDReq
	if err := decodeJSON(r, &req); err != nil || req.RoomID <= 0 {
		writeError(w, http.StatusBadRequest, "Некорректный ID комнаты")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var creatorID, betCents int64
	var status string
	err = tx.QueryRow(ctx, `SELECT creator_id, bet_cents, status FROM pvp_rooms WHERE id = $1 FOR UPDATE`, req.RoomID).Scan(&creatorID, &betCents, &status)
	if err != nil || status != "open" || creatorID != u.UserID {
		writeError(w, http.StatusBadRequest, "Комнату нельзя отменить")
		return
	}
	_, _ = tx.Exec(ctx, `UPDATE pvp_rooms SET status = 'cancelled' WHERE id = $1`, req.RoomID)
	var newBal int64
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, betCents, u.UserID).Scan(&newBal)
	_ = logTransaction(ctx, tx, u.UserID, "refund", betCents, newBal, fmt.Sprintf("pvp_cancel:%d", req.RoomID))
	_ = tx.Commit(ctx)

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"balance": toDollars(newBal),
	})
}
