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

func generateSharedCrashPoint(hardEdge bool) float64 {
	u := float64(cryptoRandInt(1000000)+1) / 1000000.0
	if hardEdge {
		if u < 0.50 {
			return 1.00
		}
		cp := 0.50 / u
		if cp < 1.01 {
			cp = 1.01
		}
		if cp > 100.0 {
			cp = 100.0
		}
		return round2(cp)
	}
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
	ticker := time.NewTicker(50 * time.Millisecond)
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
			h.phaseStart = now
			h.crashPoint = generateSharedCrashPoint(s.isHardEdge())
			h.currentMult = 1.00
			if h.crashPoint <= 1.00 {
				h.phase = "crashed"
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
				h.phase = "flying"
			}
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
		winCents := s.capWin(int64(math.Floor(float64(b.BetCents) * b.CashoutMult)))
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

	now := time.Now()
	h := s.mpCrash
	h.mu.RLock()
	elapsed := now.Sub(h.phaseStart).Seconds()
	if elapsed < 0 {
		elapsed = 0
	}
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
		"round_id":       h.roundID,
		"phase":          h.phase,
		"mult":           h.currentMult,
		"elapsed":        round2(elapsed),
		"time_left_ms":   timeLeftMs,
		"server_time_ms": now.UnixMilli(),
		"phase_start_ms": h.phaseStart.UnixMilli(),
		"crash_speed":    crashSpeed,
		"betting_sec":    6.0,
		"crashed_sec":    3.5,
		"crash_point":    revealedCrash,
		"history":        histCopy,
		"bets":           betsList,
		"my_bets":        myBets,
		"players_cnt":    len(betsList),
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
	if math.IsNaN(req.AutoCashout) || math.IsInf(req.AutoCashout, 0) || req.AutoCashout < 0 || req.AutoCashout > 1000.0 || (req.AutoCashout > 0 && req.AutoCashout < 1.05) {
		writeError(w, http.StatusBadRequest, "Авто-вывод должен быть от 1.05x до 1000x (или 0)")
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
	nowMult := math.Exp(crashSpeed * time.Since(h.phaseStart).Seconds())
	if h.crashPoint <= 1.00 || nowMult >= h.crashPoint {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Ракета уже улетела!")
		return
	}
	mult := round2(nowMult)
	if mult < 1.01 {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Подождите достижения 1.01x")
		return
	}
	b.CashedOut = true
	b.CashoutMult = mult
	winCents := s.capWin(int64(math.Floor(float64(b.BetCents) * mult)))
	b.Win = toDollars(winCents)
	h.mu.Unlock()

	newBal, err := s.creditAsyncWin(ctx, u.UserID, winCents, fmt.Sprintf("mp_crash:slot%d@%.2fx", req.Slot, mult))
	if err != nil {
		h.mu.Lock()
		b.CashedOut = false
		b.CashoutMult = 0
		b.Win = 0
		h.mu.Unlock()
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

// ==================== 2. STREET CHASE (2 ВЕРТИКАЛЬНЫЕ МАШИНЫ + НЕЗАВИСИМОЕ ЗАДЕРЖАНИЕ ПОЛИЦИЕЙ) ====================

const raceSpeed = 0.09

type raceBet struct {
	UserID      int64   `json:"user_id"`
	Username    string  `json:"username"`
	Car         int     `json:"car"`
	Pick        string  `json:"pick"`
	BetCents    int64   `json:"-"`
	Bet         float64 `json:"bet"`
	AutoCashout float64 `json:"auto_cashout"`
	CashedOut   bool    `json:"cashed_out"`
	CashoutMult float64 `json:"cashout_mult"`
	Win         float64 `json:"win"`
	Lost        bool    `json:"lost"`
}

type raceBetKey struct {
	UserID int64
	Car    int
}

type raceHistoryItem struct {
	Car1 float64 `json:"car1"`
	Car2 float64 `json:"car2"`
}

type GlobalRaceHub struct {
	mu              sync.RWMutex
	roundID         int64
	phase           string
	phaseStart      time.Time
	car1Bust        float64
	car2Bust        float64
	car1Mult        float64
	car2Mult        float64
	car1Busted      bool
	car2Busted      bool
	car1BustElapsed float64
	car2BustElapsed float64
	bets            map[raceBetKey]*raceBet
	history         []raceHistoryItem
}

func newGlobalRaceHub() *GlobalRaceHub {
	return &GlobalRaceHub{
		roundID:    1,
		phase:      "betting",
		phaseStart: time.Now(),
		car1Mult:   1.00,
		car2Mult:   1.00,
		bets:       make(map[raceBetKey]*raceBet),
		history: []raceHistoryItem{
			{Car1: 2.35, Car2: 1.42},
			{Car1: 1.12, Car2: 4.80},
			{Car1: 3.18, Car2: 1.95},
			{Car1: 1.00, Car2: 2.64},
			{Car1: 6.10, Car2: 1.28},
		},
	}
}

func generateRaceBustPoint(hardEdge bool) float64 {
	u := float64(cryptoRandInt(1000000)+1) / 1000000.0
	if hardEdge {
		if u < 0.50 {
			return 1.00
		}
		cp := 0.50 / u
		if cp < 1.01 {
			cp = 1.01
		}
		if cp > 100.0 {
			cp = 100.0
		}
		return round2(cp)
	}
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

func parseRaceCar(car int, pick string) int {
	if car == 1 || pick == "car1" {
		return 1
	}
	if car == 2 || pick == "car2" {
		return 2
	}
	return 0
}

func (s *Server) startGlobalRaceLoop(ctx context.Context) {
	ticker := time.NewTicker(50 * time.Millisecond)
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
	var autoPayouts []*raceBet

	h.mu.Lock()
	elapsed := now.Sub(h.phaseStart).Seconds()
	switch h.phase {
	case "betting":
		if elapsed >= 6.0 {
			h.phase = "racing"
			h.phaseStart = now
			h.car1Bust = generateRaceBustPoint(s.isHardEdge())
			h.car2Bust = generateRaceBustPoint(s.isHardEdge())
			h.car1Mult = 1.00
			h.car2Mult = 1.00
			h.car1Busted = h.car1Bust <= 1.00
			h.car2Busted = h.car2Bust <= 1.00
			h.car1BustElapsed = 0
			h.car2BustElapsed = 0
			if h.car1Busted || h.car2Busted {
				for _, b := range h.bets {
					if !b.CashedOut && ((b.Car == 1 && h.car1Busted) || (b.Car == 2 && h.car2Busted)) {
						b.Lost = true
					}
				}
			}
		}
	case "racing":
		m := math.Exp(raceSpeed * elapsed)

		// Авто #1 — независимая проверка задержания и авто-вывода
		if !h.car1Busted {
			if m >= h.car1Bust {
				h.car1Mult = h.car1Bust
				h.car1Busted = true
				h.car1BustElapsed = elapsed
				for _, b := range h.bets {
					if b.Car == 1 && !b.CashedOut {
						b.Lost = true
					}
				}
			} else {
				h.car1Mult = round2(m)
				for _, b := range h.bets {
					if b.Car == 1 && !b.CashedOut && !b.Lost && b.AutoCashout >= 1.05 && h.car1Mult >= b.AutoCashout {
						b.CashedOut = true
						b.CashoutMult = b.AutoCashout
						autoPayouts = append(autoPayouts, b)
					}
				}
			}
		}

		// Авто #2 — независимая проверка задержания и авто-вывода
		if !h.car2Busted {
			if m >= h.car2Bust {
				h.car2Mult = h.car2Bust
				h.car2Busted = true
				h.car2BustElapsed = elapsed
				for _, b := range h.bets {
					if b.Car == 2 && !b.CashedOut {
						b.Lost = true
					}
				}
			} else {
				h.car2Mult = round2(m)
				for _, b := range h.bets {
					if b.Car == 2 && !b.CashedOut && !b.Lost && b.AutoCashout >= 1.05 && h.car2Mult >= b.AutoCashout {
						b.CashedOut = true
						b.CashoutMult = b.AutoCashout
						autoPayouts = append(autoPayouts, b)
					}
				}
			}
		}

		if h.car1Busted && h.car2Busted {
			h.phase = "finished"
			h.phaseStart = now
			h.history = append([]raceHistoryItem{{Car1: h.car1Bust, Car2: h.car2Bust}}, h.history...)
			if len(h.history) > 14 {
				h.history = h.history[:14]
			}
		}
	case "finished":
		if elapsed >= 3.5 {
			h.roundID++
			h.phase = "betting"
			h.phaseStart = now
			h.car1Mult = 1.00
			h.car2Mult = 1.00
			h.car1Bust = 0
			h.car2Bust = 0
			h.car1Busted = false
			h.car2Busted = false
			h.car1BustElapsed = 0
			h.car2BustElapsed = 0
			h.bets = make(map[raceBetKey]*raceBet)
		}
	}
	h.mu.Unlock()

	for _, b := range autoPayouts {
		winCents := s.capWin(int64(math.Floor(float64(b.BetCents) * b.CashoutMult)))
		_, _ = s.creditAsyncWin(ctx, b.UserID, winCents, fmt.Sprintf("race:car%d:auto@%.2fx", b.Car, b.CashoutMult))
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

	now := time.Now()
	h := s.mpRace
	h.mu.RLock()
	elapsed := now.Sub(h.phaseStart).Seconds()
	if elapsed < 0 {
		elapsed = 0
	}
	timeLeftMs := 0
	if h.phase == "betting" {
		rem := 6.0 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
	} else if h.phase == "finished" {
		rem := 3.5 - elapsed
		if rem > 0 {
			timeLeftMs = int(rem * 1000)
		}
	}

	betsList := make([]raceBet, 0, len(h.bets))
	myBets := map[string]*raceBet{"1": nil, "2": nil}
	for _, b := range h.bets {
		cp := *b
		betsList = append(betsList, cp)
		if uid != 0 && b.UserID == uid {
			k := fmt.Sprintf("%d", b.Car)
			c2 := cp
			myBets[k] = &c2
		}
	}

	var c1Reveal, c2Reveal float64
	if h.car1Busted || h.phase == "finished" {
		c1Reveal = h.car1Bust
	}
	if h.car2Busted || h.phase == "finished" {
		c2Reveal = h.car2Bust
	}

	histCopy := make([]raceHistoryItem, len(h.history))
	copy(histCopy, h.history)

	resp := map[string]any{
		"round_id":       h.roundID,
		"phase":          h.phase,
		"elapsed":        round2(elapsed),
		"time_left_ms":   timeLeftMs,
		"server_time_ms": now.UnixMilli(),
		"phase_start_ms": h.phaseStart.UnixMilli(),
		"race_speed":     raceSpeed,
		"betting_sec":    6.0,
		"finished_sec":   3.5,
		"car1": map[string]any{
			"mult":         h.car1Mult,
			"busted":       h.car1Busted,
			"bust_point":   c1Reveal,
			"bust_elapsed": round2(h.car1BustElapsed),
		},
		"car2": map[string]any{
			"mult":         h.car2Mult,
			"busted":       h.car2Busted,
			"bust_point":   c2Reveal,
			"bust_elapsed": round2(h.car2BustElapsed),
		},
		"bets":        betsList,
		"my_bets":     myBets,
		"players_cnt": len(betsList),
		"history":     histCopy,
	}
	h.mu.RUnlock()

	writeJSON(w, http.StatusOK, resp)
}

type mpRaceBetReq struct {
	Bet         float64 `json:"bet"`
	Car         int     `json:"car"`
	Pick        string  `json:"pick"`
	AutoCashout float64 `json:"auto_cashout"`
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
	car := parseRaceCar(req.Car, req.Pick)
	if car == 0 {
		writeError(w, http.StatusBadRequest, "Выберите авто: 1 или 2")
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if math.IsNaN(req.AutoCashout) || math.IsInf(req.AutoCashout, 0) || req.AutoCashout < 0 || req.AutoCashout > 1000.0 || (req.AutoCashout > 0 && req.AutoCashout < 1.05) {
		writeError(w, http.StatusBadRequest, "Авто-вывод должен быть от 1.05x до 1000x (или 0)")
		return
	}

	h := s.mpRace
	key := raceBetKey{UserID: u.UserID, Car: car}

	h.mu.RLock()
	if h.phase != "betting" {
		h.mu.RUnlock()
		writeError(w, http.StatusBadRequest, "Погоня уже идёт — дождитесь следующего заезда")
		return
	}
	if _, exists := h.bets[key]; exists {
		h.mu.RUnlock()
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Ставка на Авто #%d уже принята в этом заезде", car))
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
	pickStr := fmt.Sprintf("car%d", car)
	_ = logTransaction(ctx, tx, u.UserID, "bet", -betCents, newBal, fmt.Sprintf("race:r%d:%s", roundID, pickStr))

	h.mu.Lock()
	if h.phase != "betting" || h.roundID != roundID {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Заезд уже стартовал, ставка отменена")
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
	rb := &raceBet{
		UserID:      u.UserID,
		Username:    name,
		Car:         car,
		Pick:        pickStr,
		BetCents:    betCents,
		Bet:         toDollars(betCents),
		AutoCashout: round2(req.AutoCashout),
	}
	rbCopy := *rb
	h.bets[key] = rb
	h.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"round_id": roundID,
		"car":      car,
		"bet":      rbCopy,
		"balance":  toDollars(newBal),
	})
}

type mpRaceCashoutReq struct {
	Car  int    `json:"car"`
	Pick string `json:"pick"`
}

func (s *Server) handleMPRaceCashout(w http.ResponseWriter, r *http.Request) {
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
	var req mpRaceCashoutReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	car := parseRaceCar(req.Car, req.Pick)
	if car == 0 {
		writeError(w, http.StatusBadRequest, "Укажите авто 1 или 2")
		return
	}

	h := s.mpRace
	key := raceBetKey{UserID: u.UserID, Car: car}

	h.mu.Lock()
	if h.phase != "racing" {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Сейчас нельзя забрать ставку")
		return
	}
	if (car == 1 && h.car1Busted) || (car == 2 && h.car2Busted) {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Авто #%d уже задержано полицией!", car))
		return
	}
	b, ok := h.bets[key]
	if !ok || b.CashedOut || b.Lost {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Нет активной ставки на это авто")
		return
	}
	carBust := h.car1Bust
	if car == 2 {
		carBust = h.car2Bust
	}
	nowMult := math.Exp(raceSpeed * time.Since(h.phaseStart).Seconds())
	if carBust <= 1.00 || nowMult >= carBust {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Авто #%d уже задержано полицией!", car))
		return
	}
	mult := round2(nowMult)
	if mult < 1.01 {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Подождите достижения 1.01x")
		return
	}
	b.CashedOut = true
	b.CashoutMult = mult
	winCents := s.capWin(int64(math.Floor(float64(b.BetCents) * mult)))
	b.Win = toDollars(winCents)
	h.mu.Unlock()

	newBal, err := s.creditAsyncWin(ctx, u.UserID, winCents, fmt.Sprintf("race:car%d@%.2fx", car, mult))
	if err != nil {
		h.mu.Lock()
		b.CashedOut = false
		b.CashoutMult = 0
		b.Win = 0
		h.mu.Unlock()
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "cashed_out",
		"car":        car,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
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
	uid, err := s.authUserIDOnly(r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("pvp_list", uid, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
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

	var incoming, outgoing *pvpRematchOffer
	if s.pvpRematch != nil {
		incoming, outgoing = s.pvpRematch.getForUser(uid)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"open":             openRooms,
		"recent":           recentRooms,
		"rematch_incoming": incoming,
		"rematch_outgoing": outgoing,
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
		if !s.getSettings().PvPEnabled {
		writeError(w, http.StatusServiceUnavailable, "PvP-арена временно отключена администрацией")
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
		if !s.getSettings().PvPEnabled {
		writeError(w, http.StatusServiceUnavailable, "PvP-арена временно отключена администрацией")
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
	pvpMult := 1.90
	if s.isHardEdge() {
		pvpMult = 1.00
	}
	payoutCents := int64(math.Floor(float64(betCents) * pvpMult))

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
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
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

// refundActiveMultiplayerBets возвращает активные нерассчитанные ставки MP Crash и Street Chase при graceful shutdown.
func (s *Server) refundActiveMultiplayerBets(ctx context.Context) {
	type refundItem struct {
		userID int64
		amount int64
		meta   string
	}
	var refunds []refundItem

	if s.mpCrash != nil {
		h := s.mpCrash
		h.mu.Lock()
		if h.phase == "betting" || h.phase == "flying" {
			for _, b := range h.bets {
				if !b.CashedOut && !b.Lost && b.BetCents > 0 {
					b.Lost = true
					refunds = append(refunds, refundItem{
						userID: b.UserID,
						amount: b.BetCents,
						meta:   fmt.Sprintf("mp_crash_shutdown_refund:r%d:slot%d", h.roundID, b.Slot),
					})
				}
			}
		}
		h.mu.Unlock()
	}

	if s.mpRace != nil {
		h := s.mpRace
		h.mu.Lock()
		if h.phase == "betting" || h.phase == "racing" {
			for _, b := range h.bets {
				if !b.CashedOut && !b.Lost && b.BetCents > 0 {
					b.Lost = true
					refunds = append(refunds, refundItem{
						userID: b.UserID,
						amount: b.BetCents,
						meta:   fmt.Sprintf("race_shutdown_refund:r%d:car%d", h.roundID, b.Car),
					})
				}
			}
		}
		h.mu.Unlock()
	}

	for _, rf := range refunds {
		tx, err := s.pool.Begin(ctx)
		if err != nil {
			continue
		}
		var newBal int64
		err = tx.QueryRow(ctx,
			`UPDATE users SET balance_cents = balance_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			rf.amount, rf.userID,
		).Scan(&newBal)
		if err == nil {
			_ = logTransaction(ctx, tx, rf.userID, "refund", rf.amount, newBal, rf.meta)
			_ = tx.Commit(ctx)
		} else {
			_ = tx.Rollback(ctx)
		}
	}
}


// ==================== 4. PvP REMATCH CHALLENGE HUB ====================

type pvpRematchOffer struct {
	ID           int64     `json:"id"`
	FromID       int64     `json:"from_id"`
	FromName     string    `json:"from_name"`
	ToID         int64     `json:"to_id"`
	ToName       string    `json:"to_name"`
	GameType     string    `json:"game_type"`
	BetCents     int64     `json:"-"`
	Bet          float64   `json:"bet"`
	Status       string    `json:"status"` // "pending", "accepted", "declined", "expired"
	WinnerID     int64     `json:"winner_id"`
	Payout       float64   `json:"payout"`
	ResultDetail string    `json:"result_detail"`
	RoomID       int64     `json:"room_id"`
	CreatedAt    time.Time `json:"-"`
	ExpiresAt    time.Time `json:"-"`
}

type pvpRematchHub struct {
	mu     sync.RWMutex
	nextID int64
	offers map[int64]*pvpRematchOffer
}

func newPvPRematchHub() *pvpRematchHub {
	return &pvpRematchHub{
		nextID: 1,
		offers: make(map[int64]*pvpRematchOffer),
	}
}

func (h *pvpRematchHub) getForUser(uid int64) (incoming *pvpRematchOffer, outgoing *pvpRematchOffer) {
	now := time.Now()
	h.mu.Lock()
	defer h.mu.Unlock()
	for id, o := range h.offers {
		if o.Status == "pending" && now.After(o.ExpiresAt) {
			o.Status = "expired"
		}
		if now.Sub(o.CreatedAt) > 120*time.Second {
			delete(h.offers, id)
			continue
		}
		if o.ToID == uid && o.Status == "pending" {
			if incoming == nil || o.ID > incoming.ID {
				cp := *o
				incoming = &cp
			}
		}
		if o.FromID == uid && now.Sub(o.CreatedAt) <= 65*time.Second {
			if outgoing == nil || o.ID > outgoing.ID {
				cp := *o
				outgoing = &cp
			}
		}
	}
	return incoming, outgoing
}

type pvpRematchOfferReq struct {
	OpponentID int64   `json:"opponent_id"`
	GameType   string  `json:"game_type"`
	Bet        float64 `json:"bet"`
}

func (s *Server) handlePvPRematchOffer(w http.ResponseWriter, r *http.Request) {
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
		if !s.getSettings().PvPEnabled {
		writeError(w, http.StatusServiceUnavailable, "PvP-арена временно отключена администрацией")
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	var req pvpRematchOfferReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.OpponentID <= 0 || req.OpponentID == u.UserID {
		writeError(w, http.StatusBadRequest, "Некорректный соперник для реванша")
		return
	}
	if req.GameType != "coinflip" && req.GameType != "dice" && req.GameType != "rps" {
		writeError(w, http.StatusBadRequest, "Выберите игру: coinflip, dice или rps")
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if u.BalanceCents < betCents {
		writeError(w, http.StatusBadRequest, "Недостаточно средств для реванша")
		return
	}

	var oppName string
	_ = s.pool.QueryRow(ctx, `SELECT COALESCE(username, '') FROM users WHERE user_id = $1`, req.OpponentID).Scan(&oppName)
	if oppName == "" {
		oppName = fmt.Sprintf("Игрок %d", req.OpponentID%10000)
	}
	fromName := u.Username
	if fromName == "" {
		fromName = fmt.Sprintf("Игрок %d", u.UserID%10000)
	}

	now := time.Now()
	h := s.pvpRematch
	h.mu.Lock()
	// Cancel any old pending offers from this user
	for _, old := range h.offers {
		if old.FromID == u.UserID && old.Status == "pending" {
			old.Status = "declined"
		}
	}
	id := h.nextID
	h.nextID++
	offer := &pvpRematchOffer{
		ID:        id,
		FromID:    u.UserID,
		FromName:  fromName,
		ToID:      req.OpponentID,
		ToName:    oppName,
		GameType:  req.GameType,
		BetCents:  betCents,
		Bet:       toDollars(betCents),
		Status:    "pending",
		CreatedAt: now,
		ExpiresAt: now.Add(45 * time.Second),
	}
	h.offers[id] = offer
	h.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]any{
		"rematch_id": id,
		"status":     "pending",
		"to_name":    oppName,
	})
}

type pvpRematchRespondReq struct {
	RematchID int64 `json:"rematch_id"`
	Accept    bool  `json:"accept"`
}

func (s *Server) handlePvPRematchRespond(w http.ResponseWriter, r *http.Request) {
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
	var req pvpRematchRespondReq
	if err := decodeJSON(r, &req); err != nil || req.RematchID <= 0 {
		writeError(w, http.StatusBadRequest, "Некорректный ID реванша")
		return
	}

	h := s.pvpRematch
	h.mu.Lock()
	offer, ok := h.offers[req.RematchID]
	if !ok || offer.Status != "pending" {
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Предложение реванша уже неактивно")
		return
	}
	if time.Now().After(offer.ExpiresAt) {
		offer.Status = "expired"
		h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Время на реванш истекло")
		return
	}
	// Either the target can decline/accept, OR the proposer can cancel (accept=false)
	if !req.Accept {
		if u.UserID != offer.ToID && u.UserID != offer.FromID {
			h.mu.Unlock()
			writeError(w, http.StatusForbidden, "Нет доступа к этому реваншу")
			return
		}
		offer.Status = "declined"
		h.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"status": "declined"})
		return
	}
	if u.UserID != offer.ToID {
		h.mu.Unlock()
		writeError(w, http.StatusForbidden, "Принять реванш может только приглашённый соперник")
		return
	}
	// Reserve offer while settling DB
	offer.Status = "settling"
	cp := *offer
	h.mu.Unlock()

	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		h.mu.Lock()
		offer.Status = "declined"
		h.mu.Unlock()
		writeHandledError(w, err)
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		h.mu.Lock()
		offer.Status = "pending"
		h.mu.Unlock()
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	// Lock both users in deterministic ascending ID order to avoid deadlocks
	firstID, secondID := cp.FromID, cp.ToID
	if firstID > secondID {
		firstID, secondID = secondID, firstID
	}
	var b1, b2 int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, firstID).Scan(&b1); err != nil {
		h.mu.Lock(); offer.Status = "declined"; h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Игрок не найден")
		return
	}
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, secondID).Scan(&b2); err != nil {
		h.mu.Lock(); offer.Status = "declined"; h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "Игрок не найден")
		return
	}
	fromBal, toBal := b1, b2
	if firstID != cp.FromID {
		fromBal, toBal = b2, b1
	}
	if fromBal < cp.BetCents {
		h.mu.Lock(); offer.Status = "declined"; h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "У соперника недостаточно средств для реванша")
		return
	}
	if toBal < cp.BetCents {
		h.mu.Lock(); offer.Status = "declined"; h.mu.Unlock()
		writeError(w, http.StatusBadRequest, "У вас недостаточно средств для реванша")
		return
	}

	var fromAfter, toAfter int64
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1 WHERE user_id = $2 RETURNING balance_cents`, cp.BetCents, cp.FromID).Scan(&fromAfter)
	_ = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents - $1, total_wagered_cents = total_wagered_cents + $1, games_played = games_played + 1 WHERE user_id = $2 RETURNING balance_cents`, cp.BetCents, cp.ToID).Scan(&toAfter)

	fromWins := cryptoRandInt(2) == 0
	var detail string
	switch cp.GameType {
	case "dice":
		r1 := 1 + cryptoRandInt(6)
		r2 := 1 + cryptoRandInt(6)
		for r1 == r2 {
			r1 = 1 + cryptoRandInt(6)
			r2 = 1 + cryptoRandInt(6)
		}
		fromWins = r1 > r2
		detail = fmt.Sprintf("Реванш • Кубики: %s [%d] vs %s [%d]", cp.FromName, r1, cp.ToName, r2)
	case "rps":
		moves := []string{"Камень", "Ножницы", "Бумага"}
		if fromWins {
			m1 := cryptoRandInt(3)
			m2 := (m1 + 1) % 3
			detail = fmt.Sprintf("Реванш: %s (%s) победил %s (%s)", cp.FromName, moves[m1], cp.ToName, moves[m2])
		} else {
			m2 := cryptoRandInt(3)
			m1 := (m2 + 1) % 3
			detail = fmt.Sprintf("Реванш: %s (%s) победил %s (%s)", cp.ToName, moves[m2], cp.FromName, moves[m1])
		}
	default:
		if fromWins {
			detail = fmt.Sprintf("Реванш • Монетка: Орёл — победил %s", cp.FromName)
		} else {
			detail = fmt.Sprintf("Реванш • Монетка: Решка — победил %s", cp.ToName)
		}
	}

	winnerID := cp.ToID
	if fromWins {
		winnerID = cp.FromID
	}
	pvpMult := 1.90
	if s.isHardEdge() {
		pvpMult = 1.00
	}
	payoutCents := int64(math.Floor(float64(cp.BetCents) * pvpMult))

	var newRoomID int64
	_ = tx.QueryRow(ctx,
		`INSERT INTO pvp_rooms (game_type, creator_id, creator_name, opponent_id, opponent_name, bet_cents, winner_id, status, result_detail)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, 'finished', $8) RETURNING id`,
		cp.GameType, cp.FromID, cp.FromName, cp.ToID, cp.ToName, cp.BetCents, winnerID, detail,
	).Scan(&newRoomID)

	_ = logTransaction(ctx, tx, cp.FromID, "bet", -cp.BetCents, fromAfter, fmt.Sprintf("pvp_rematch:%d", newRoomID))
	_ = logTransaction(ctx, tx, cp.ToID, "bet", -cp.BetCents, toAfter, fmt.Sprintf("pvp_rematch:%d", newRoomID))

	var winNewBal int64
	_ = tx.QueryRow(ctx,
		`UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
		payoutCents, winnerID,
	).Scan(&winNewBal)
	_ = logTransaction(ctx, tx, winnerID, "win", payoutCents, winNewBal, fmt.Sprintf("pvp_rematch_win:%d", newRoomID))

	if err := tx.Commit(ctx); err != nil {
		h.mu.Lock(); offer.Status = "declined"; h.mu.Unlock()
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	payoutUSD := toDollars(payoutCents)
	h.mu.Lock()
	offer.Status = "accepted"
	offer.WinnerID = winnerID
	offer.Payout = payoutUSD
	offer.ResultDetail = detail
	offer.RoomID = newRoomID
	h.mu.Unlock()

	myBal := toAfter
	if winnerID == u.UserID {
		myBal = winNewBal
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "accepted",
		"room_id":       newRoomID,
		"i_won":         winnerID == u.UserID,
		"winner_id":     winnerID,
		"payout":        payoutUSD,
		"result_detail": detail,
		"opponent_id":   cp.FromID,
		"opponent_name": cp.FromName,
		"game_type":     cp.GameType,
		"bet":           cp.Bet,
		"balance":       toDollars(myBal),
	})
}
