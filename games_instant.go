package main

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

// ==================== 1. SUGAR RUSH СЛОТЫ (7×7 Cluster & Tumble, RTP ~94.8%) ====================

var sugarCumWeights = []int{22, 42, 60, 74, 85, 94, 100}

var sugarBasePay = [7][8]float64{
	{0.65, 0.90, 1.30, 1.85, 2.60, 4.20, 7.20, 15.0},   // 0 orange bear
	{0.80, 1.10, 1.60, 2.35, 3.40, 5.50, 9.80, 20.0},   // 1 purple bear
	{1.00, 1.40, 2.10, 3.00, 4.40, 7.20, 13.0, 28.0},   // 2 red bear
	{1.30, 1.90, 2.75, 4.00, 6.00, 9.80, 18.0, 38.0},   // 3 green star
	{1.70, 2.50, 3.65, 5.50, 8.00, 13.5, 26.0, 58.0},   // 4 pink bean
	{2.35, 3.50, 5.20, 7.80, 11.7, 19.5, 39.0, 85.0},   // 5 blue heart
	{3.25, 5.00, 7.50, 11.5, 17.5, 29.0, 58.0, 130.0},  // 6 gold lollipop
}

func drawSugarSymbol() int {
	r := cryptoRandInt(100)
	for i, cw := range sugarCumWeights {
		if r < cw {
			return i
		}
	}
	return 0
}

func sugarPayFor(sym, size int) float64 {
	row := sugarBasePay[sym]
	switch {
	case size <= 5:
		return row[0]
	case size == 6:
		return row[1]
	case size == 7:
		return row[2]
	case size == 8:
		return row[3]
	case size == 9:
		return row[4]
	case size <= 11:
		return row[5]
	case size <= 14:
		return row[6]
	default:
		return row[7]
	}
}

type betReq struct {
	Bet float64 `json:"bet"`
}

type sugarCluster struct {
	Symbol int     `json:"symbol"`
	Cells  []int   `json:"cells"`
	Mult   float64 `json:"mult"`
	SpotX  int     `json:"spot_x"`
}

type sugarStep struct {
	Exploded    []int          `json:"exploded"`
	Clusters    []sugarCluster `json:"clusters"`
	Multipliers []int          `json:"multipliers"`
	StepMult    float64        `json:"step_mult"`
	StepWin     float64        `json:"step_win"`
	NextGrid    []int          `json:"next_grid"`
}

func (s *Server) handlePlaySlots(w http.ResponseWriter, r *http.Request) {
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

	grid := make([]int, 49)
	for i := 0; i < 49; i++ {
		grid[i] = drawSugarSymbol()
	}
	initialGrid := make([]int, 49)
	copy(initialGrid, grid)

	hits := make([]int, 49)
	steps := make([]sugarStep, 0, 4)
	totalMult := 0.0
	dirs := [4][2]int{{-1, 0}, {1, 0}, {0, -1}, {0, 1}}

	for cascade := 0; cascade < 15; cascade++ {
		visited := make([]bool, 49)
		stepClusters := make([]sugarCluster, 0)
		explodedMap := make(map[int]bool)

		for idx := 0; idx < 49; idx++ {
			if visited[idx] {
				continue
			}
			sym := grid[idx]
			stack := []int{idx}
			visited[idx] = true
			comp := make([]int, 0, 8)
			for len(stack) > 0 {
				cur := stack[len(stack)-1]
				stack = stack[:len(stack)-1]
				comp = append(comp, cur)
				row, col := cur/7, cur%7
				for _, d := range dirs {
					nr, nc := row+d[0], col+d[1]
					if nr >= 0 && nr < 7 && nc >= 0 && nc < 7 {
						nv := nr*7 + nc
						if !visited[nv] && grid[nv] == sym {
							visited[nv] = true
							stack = append(stack, nv)
						}
					}
				}
			}
			if len(comp) >= 5 {
				base := sugarPayFor(sym, len(comp))
				spotSum := 0
				for _, cell := range comp {
					if hits[cell] >= 2 {
						sp := 1 << (hits[cell] - 1)
						if sp > 128 {
							sp = 128
						}
						spotSum += sp
					}
					explodedMap[cell] = true
				}
				effMult := base
				if spotSum > 0 {
					effMult = base * float64(spotSum)
				}
				stepClusters = append(stepClusters, sugarCluster{
					Symbol: sym,
					Cells:  comp,
					Mult:   round2(effMult),
					SpotX:  spotSum,
				})
			}
		}

		if len(stepClusters) == 0 {
			break
		}

		stepMult := 0.0
		for _, cl := range stepClusters {
			stepMult += cl.Mult
		}
		totalMult = round2(totalMult + stepMult)

		explodedList := make([]int, 0, len(explodedMap))
		for cell := range explodedMap {
			explodedList = append(explodedList, cell)
			if hits[cell] < 8 {
				hits[cell]++
			}
		}
		sort.Ints(explodedList)

		for col := 0; col < 7; col++ {
			kept := make([]int, 0, 7)
			for row := 0; row < 7; row++ {
				cell := row*7 + col
				if !explodedMap[cell] {
					kept = append(kept, grid[cell])
				}
			}
			missing := 7 - len(kept)
			for row := 0; row < missing; row++ {
				grid[row*7+col] = drawSugarSymbol()
			}
			for i, sym := range kept {
				grid[(missing+i)*7+col] = sym
			}
		}

		multSpots := make([]int, 49)
		for i := 0; i < 49; i++ {
			if hits[i] == 1 {
				multSpots[i] = 1
			} else if hits[i] >= 2 {
				sp := 1 << (hits[i] - 1)
				if sp > 128 {
					sp = 128
				}
				multSpots[i] = sp
			}
		}
		nextGrid := make([]int, 49)
		copy(nextGrid, grid)

		stepWinCents := int64(math.Round(float64(betCents) * stepMult))
		steps = append(steps, sugarStep{
			Exploded:    explodedList,
			Clusters:    stepClusters,
			Multipliers: multSpots,
			StepMult:    round2(stepMult),
			StepWin:     toDollars(stepWinCents),
			NextGrid:    nextGrid,
		})
	}

	rawWin := int64(math.Round(float64(betCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "slots", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"initial_grid": initialGrid,
		"steps":        steps,
		"multiplier":   round2(totalMult),
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}

// ==================== 3. КОСТИ (93% RTP, шанс 5–90%) ====================

type diceReq struct {
	Bet       float64 `json:"bet"`
	Target    int     `json:"target"`
	Direction string  `json:"direction"`
}

func (s *Server) handlePlayDice(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req diceReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Target < 6 || req.Target > 95 || (req.Direction != "under" && req.Direction != "over") {
		writeError(w, http.StatusBadRequest, "Некорректные параметры игры Кости")
		return
	}

	chance := 100 - req.Target
	if req.Direction == "under" {
		chance = req.Target - 1
	}
	if chance < 5 || chance > 90 {
		writeError(w, http.StatusBadRequest, "Допустимый шанс победы — от 5% до 90%")
		return
	}

	roll := cryptoRandInt(100) + 1
	isWin := roll > req.Target
	if req.Direction == "under" {
		isWin = roll < req.Target
	}
	mult := round2(93.0 / float64(chance))
	var rawWin int64
	if isWin {
		rawWin = int64(math.Round(float64(betCents) * mult))
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "dice", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"roll":       roll,
		"is_win":     isWin,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 4. МОНЕТКА (1.90x, RTP 95%) ====================

type coinflipReq struct {
	Bet    float64 `json:"bet"`
	Choice string  `json:"choice"`
}

func (s *Server) handlePlayCoinflip(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req coinflipReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Choice != "heads" && req.Choice != "tails" {
		writeError(w, http.StatusBadRequest, "Выберите Орёл или Решка")
		return
	}

	result := cryptoChoiceString([]string{"heads", "tails"})
	var rawWin int64
	if result == req.Choice {
		rawWin = int64(math.Round(float64(betCents) * 1.90))
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "coinflip", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"result":  result,
		"win":     toDollars(winCents),
		"balance": toDollars(newBal),
	})
}

// ==================== 6. ЕВРОПЕЙСКАЯ РУЛЕТКА (0–36) ====================

var redNumbers = map[int]bool{
	1: true, 3: true, 5: true, 7: true, 9: true, 12: true, 14: true, 16: true, 18: true,
	19: true, 21: true, 23: true, 25: true, 27: true, 30: true, 32: true, 34: true, 36: true,
}

type rouletteReq struct {
	Bet     float64 `json:"bet"`
	BetType string  `json:"bet_type"`
	Number  *int    `json:"number"`
}

func (s *Server) handlePlayRoulette(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req rouletteReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	validTypes := map[string]bool{
		"red": true, "black": true, "green": true, "even": true, "odd": true,
		"low": true, "high": true, "dozen1": true, "dozen2": true, "dozen3": true, "number": true,
	}
	if !validTypes[req.BetType] {
		writeError(w, http.StatusBadRequest, "Некорректный тип ставки")
		return
	}
	if req.BetType == "number" {
		if req.Number == nil || *req.Number < 0 || *req.Number > 36 {
			writeError(w, http.StatusBadRequest, "Укажите число от 0 до 36")
			return
		}
	}

	number := cryptoRandInt(37)
	color := "black"
	if number == 0 {
		color = "green"
	} else if redNumbers[number] {
		color = "red"
	}

	isWin := false
	mult := 0.0
	switch req.BetType {
	case "green":
		isWin, mult = number == 0, 34.0
	case "number":
		isWin, mult = number == *req.Number, 34.0
	case "red":
		isWin, mult = color == "red", 1.95
	case "black":
		isWin, mult = color == "black", 1.95
	case "even":
		isWin, mult = number != 0 && number%2 == 0, 1.95
	case "odd":
		isWin, mult = number%2 == 1, 1.95
	case "low":
		isWin, mult = number >= 1 && number <= 18, 1.95
	case "high":
		isWin, mult = number >= 19 && number <= 36, 1.95
	case "dozen1":
		isWin, mult = number >= 1 && number <= 12, 2.85
	case "dozen2":
		isWin, mult = number >= 13 && number <= 24, 2.85
	case "dozen3":
		isWin, mult = number >= 25 && number <= 36, 2.85
	}

	var rawWin int64
	outMult := 0.0
	if isWin {
		rawWin = int64(math.Round(float64(betCents) * mult))
		outMult = mult
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "roulette", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"number":     number,
		"color":      color,
		"is_win":     isWin,
		"multiplier": outMult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 7. КОЛЕСО ФОРТУНЫ (12 секторов, RTP 93.3%) ====================

var wheelSectors = []float64{0.0, 1.5, 0.0, 2.0, 0.5, 0.0, 1.2, 0.0, 2.5, 0.0, 0.5, 3.0}

func (s *Server) handlePlayWheel(w http.ResponseWriter, r *http.Request) {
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

	idx := cryptoRandInt(len(wheelSectors))
	mult := wheelSectors[idx]
	rawWin := int64(math.Round(float64(betCents) * mult))

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "wheel", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"sector_index": idx,
		"multiplier":   mult,
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}

// ==================== 8. КАРТЫ HI-LO (серверная карта в БД) ====================

type hiloReq struct {
	Bet   float64 `json:"bet"`
	Guess string  `json:"guess"`
}

func (s *Server) handlePlayHilo(w http.ResponseWriter, r *http.Request) {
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
	var req hiloReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Guess != "high" && req.Guess != "low" {
		writeError(w, http.StatusBadRequest, "Выберите Выше или Ниже")
		return
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var balCents int64
	var curCard int
	err = tx.QueryRow(
		ctx,
		`SELECT balance_cents, COALESCE(hilo_card, 7) FROM users WHERE user_id = $1 FOR UPDATE`,
		u.UserID,
	).Scan(&balCents, &curCard)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && balCents < betCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств. Пополните баланс в Кассе!")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	if curCard < 2 || curCard > 14 {
		curCard = 7
	}
	count := curCard - 2
	if req.Guess == "high" {
		count = 14 - curCard
	}
	if count <= 0 {
		writeError(w, http.StatusBadRequest, "Невозможный выбор для этой карты")
		return
	}

	mult := round2(11.7 / float64(count))
	if mult < 1.03 {
		mult = 1.03
	}
	nextCard := cryptoRandInt(13) + 2
	isWin := nextCard < curCard
	if req.Guess == "high" {
		isWin = nextCard > curCard
	}
	var winCents int64
	if isWin {
		winCents = s.capWin(int64(math.Round(float64(betCents) * mult)))
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users
		 SET balance_cents = balance_cents - $1 + $2,
		     games_played = games_played + 1,
		     total_wagered_cents = total_wagered_cents + $1,
		     total_won_cents = total_won_cents + $2,
		     hilo_card = $3
		 WHERE user_id = $4
		 RETURNING balance_cents`,
		betCents, winCents, nextCard, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	meta := fmt.Sprintf("cur=%d:next=%d:bet=%d:win=%d", curCard, nextCard, betCents, winCents)
	if err := logTransaction(ctx, tx, u.UserID, "play_hilo", winCents-betCents, newBal, meta); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"previous_card": curCard,
		"next_card":     nextCard,
		"is_win":        isWin,
		"win":           toDollars(winCents),
		"multiplier":    mult,
		"balance":       toDollars(newBal),
	})
}

// ==================== 9. ПЛИНКО (8 рядов, 1–50 шариков, 3 риска) ====================

var plinkoBuckets = map[string][]float64{
	"low":    {4.0, 1.8, 1.1, 0.85, 0.6, 0.85, 1.1, 1.8, 4.0},
	"medium": {10.0, 3.0, 1.4, 0.6, 0.35, 0.6, 1.4, 3.0, 10.0},
	"high":   {22.0, 4.5, 1.3, 0.3, 0.2, 0.3, 1.3, 4.5, 22.0},
}

type plinkoReq struct {
	Bet   float64 `json:"bet"`
	Risk  string  `json:"risk"`
	Balls *int    `json:"balls"`
}

type plinkoDrop struct {
	Path       []int   `json:"path"`
	Bucket     int     `json:"bucket"`
	Multiplier float64 `json:"multiplier"`
	Win        float64 `json:"win"`
}

func (s *Server) handlePlayPlinko(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req plinkoReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Risk == "" {
		req.Risk = "medium"
	}
	bucketsCfg, ok := plinkoBuckets[req.Risk]
	if !ok {
		writeError(w, http.StatusBadRequest, "Некорректный уровень риска")
		return
	}
	balls := 1
	if req.Balls != nil {
		balls = *req.Balls
	}
	if balls < 1 || balls > 50 {
		writeError(w, http.StatusBadRequest, "Количество шариков — от 1 до 50")
		return
	}

	st := s.getSettings()
	totalBetCents := betCents * int64(balls)
	if st.MaxBetEnabled && totalBetCents > st.MaxBetCents {
		writeError(
			w,
			http.StatusBadRequest,
			fmt.Sprintf("Сумма (%d × $%.2f = $%.2f) превышает лимит $%.2f", balls, toDollars(betCents), toDollars(totalBetCents), st.MaxBetUSD),
		)
		return
	}

	drops := make([]plinkoDrop, 0, balls)
	remainingCap := int64(math.MaxInt64 / 2)
	if st.MaxWinEnabled {
		remainingCap = st.MaxWinCents
	}
	var totalWinCents int64

	for i := 0; i < balls; i++ {
		path := make([]int, 8)
		bucket := 0
		for step := 0; step < 8; step++ {
			dir := cryptoRandInt(2)
			path[step] = dir
			bucket += dir
		}
		mult := bucketsCfg[bucket]
		rawWin := int64(math.Round(float64(betCents) * mult))
		dropWin := rawWin
		if dropWin > remainingCap {
			dropWin = remainingCap
		}
		remainingCap -= dropWin
		if remainingCap < 0 {
			remainingCap = 0
		}
		totalWinCents += dropWin
		drops = append(drops, plinkoDrop{
			Path:       path,
			Bucket:     bucket,
			Multiplier: mult,
			Win:        toDollars(dropWin),
		})
	}

	newBal, settledWin, err := s.settleInstantGame(ctx, u.UserID, totalBetCents, totalWinCents, "plinko", balls)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	first := drops[0]
	writeJSON(w, http.StatusOK, map[string]any{
		"balls":        balls,
		"risk":         req.Risk,
		"bet_per_ball": toDollars(betCents),
		"total_bet":    toDollars(totalBetCents),
		"total_win":    toDollars(settledWin),
		"drops":        drops,
		"path":         first.Path,
		"bucket":       first.Bucket,
		"multiplier":   first.Multiplier,
		"win":          toDollars(settledWin),
		"balance":      toDollars(newBal),
	})
}

// ==================== 11. ЛИМБО (RTP 94%) ====================

type limboReq struct {
	Bet    float64 `json:"bet"`
	Target float64 `json:"target"`
}

func (s *Server) handlePlayLimbo(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req limboReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if math.IsNaN(req.Target) || math.IsInf(req.Target, 0) || req.Target < 1.05 || req.Target > 1000.0 {
		writeError(w, http.StatusBadRequest, "Целевой множитель — от 1.05x до 1000x")
		return
	}

	result := drawCrashPoint()
	isWin := result >= req.Target
	var rawWin int64
	if isWin {
		rawWin = int64(math.Round(float64(betCents) * req.Target))
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "limbo", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"result":  result,
		"is_win":  isWin,
		"win":     toDollars(winCents),
		"balance": toDollars(newBal),
	})
}

// ==================== 12. КЕНО (5x5, выбор 1–8 чисел) ====================

var kenoPayouts = map[int]map[int]float64{
	1: {1: 2.85},
	2: {1: 0.5, 2: 7.4},
	3: {2: 2.5, 3: 16.5},
	4: {2: 1.5, 3: 4.5, 4: 25.0},
	5: {2: 0.65, 3: 2.6, 4: 11.5, 5: 48.0},
	6: {2: 0.25, 3: 1.75, 4: 5.8, 5: 23.0, 6: 90.0},
	7: {3: 1.2, 4: 3.4, 5: 12.5, 6: 50.0, 7: 160.0},
	8: {3: 0.85, 4: 2.2, 5: 6.5, 6: 24.0, 7: 80.0, 8: 250.0},
}

type kenoReq struct {
	Bet   float64 `json:"bet"`
	Picks []int   `json:"picks"`
}

func (s *Server) handlePlayKeno(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req kenoReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if len(req.Picks) < 1 || len(req.Picks) > 8 {
		writeError(w, http.StatusBadRequest, "Выберите от 1 до 8 уникальных чисел (1–25)")
		return
	}
	pickSet := make(map[int]bool, len(req.Picks))
	for _, p := range req.Picks {
		if p < 1 || p > 25 || pickSet[p] {
			writeError(w, http.StatusBadRequest, "Выберите от 1 до 8 уникальных чисел (1–25)")
			return
		}
		pickSet[p] = true
	}

	pool := make([]int, 25)
	for i := 0; i < 25; i++ {
		pool[i] = i + 1
	}
	drawn := cryptoSampleInts(pool, 8)
	sort.Ints(drawn)

	hits := make([]int, 0, len(req.Picks))
	for _, n := range drawn {
		if pickSet[n] {
			hits = append(hits, n)
		}
	}

	mult := kenoPayouts[len(req.Picks)][len(hits)]
	rawWin := int64(math.Round(float64(betCents) * mult))

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "keno", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"drawn":      drawn,
		"hits":       hits,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 13. КЕЙСЫ (RTP ~90.8%) ====================

type caseItem struct {
	Label  string  `json:"label"`
	Mult   float64 `json:"mult"`
	Weight int     `json:"weight"`
	Rarity string  `json:"rarity"`
	Icon   string  `json:"icon"`
}

var casePrices = map[string]int64{
	"bronze": 100,
	"silver": 500,
	"gold":   2000,
	"royal":  5000,
}

var caseItems = []caseItem{
	{Label: "0.2x", Mult: 0.2, Weight: 400, Rarity: "common", Icon: "🪙"},
	{Label: "0.5x", Mult: 0.5, Weight: 260, Rarity: "common", Icon: "💵"},
	{Label: "1.0x", Mult: 1.0, Weight: 150, Rarity: "uncommon", Icon: "💰"},
	{Label: "1.5x", Mult: 1.5, Weight: 90, Rarity: "rare", Icon: "💍"},
	{Label: "2.5x", Mult: 2.5, Weight: 55, Rarity: "epic", Icon: "💎"},
	{Label: "5.0x", Mult: 5.0, Weight: 35, Rarity: "legendary", Icon: "👑"},
	{Label: "10.0x", Mult: 10.0, Weight: 10, Rarity: "mythic", Icon: "🏆"},
}

type casesReq struct {
	Tier string `json:"tier"`
}

func (s *Server) handlePlayCases(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req casesReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	priceCents, ok := casePrices[req.Tier]
	if !ok {
		writeError(w, http.StatusBadRequest, "Некорректный тип кейса")
		return
	}
	betCents, err := s.validateBetCents(toDollars(priceCents))
	if err != nil {
		writeHandledError(w, err)
		return
	}

	roll := cryptoRandInt(1000)
	acc := 0
	picked := caseItems[0]
	for _, item := range caseItems {
		acc += item.Weight
		if roll < acc {
			picked = item
			break
		}
	}

	rawWin := int64(math.Round(float64(betCents) * picked.Mult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "cases", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"tier":    req.Tier,
		"cost":    toDollars(betCents),
		"item":    picked,
		"win":     toDollars(winCents),
		"balance": toDollars(newBal),
	})
}

// ==================== 15. БАККАРА ====================

func bacVal(card string) int {
	rk := parseCardRank(card)
	switch rk {
	case "10", "J", "Q", "K":
		return 0
	case "A":
		return 1
	default:
		v, _ := strconv.Atoi(rk)
		return v
	}
}

func bacSum(cards []string) int {
	tot := 0
	for _, c := range cards {
		tot += bacVal(c)
	}
	return tot % 10
}

type baccaratReq struct {
	Bet    float64 `json:"bet"`
	Choice string  `json:"choice"`
}

func (s *Server) handlePlayBaccarat(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req baccaratReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Choice != "player" && req.Choice != "banker" && req.Choice != "tie" {
		writeError(w, http.StatusBadRequest, "Некорректный выбор в Баккаре")
		return
	}

	deck := makeBJDeck()
	pop := func() string {
		c := deck[len(deck)-1]
		deck = deck[:len(deck)-1]
		return c
	}

	pCards := []string{pop(), pop()}
	bCards := []string{pop(), pop()}
	pSc := bacSum(pCards)
	bSc := bacSum(bCards)

	if pSc < 8 && bSc < 8 {
		var pThird string
		if pSc <= 5 {
			pThird = pop()
			pCards = append(pCards, pThird)
			pSc = bacSum(pCards)
		}
		if pThird == "" {
			if bSc <= 5 {
				bCards = append(bCards, pop())
			}
		} else {
			tv := bacVal(pThird)
			drawB := bSc <= 2 ||
				(bSc == 3 && tv != 8) ||
				(bSc == 4 && tv >= 2 && tv <= 7) ||
				(bSc == 5 && tv >= 4 && tv <= 7) ||
				(bSc == 6 && (tv == 6 || tv == 7))
			if drawB {
				bCards = append(bCards, pop())
			}
		}
		bSc = bacSum(bCards)
	}

	winner := "tie"
	if pSc > bSc {
		winner = "player"
	} else if bSc > pSc {
		winner = "banker"
	}

	mults := map[string]float64{"player": 1.95, "banker": 1.90, "tie": 8.0}
	var rawWin int64
	if req.Choice == winner {
		rawWin = int64(math.Round(float64(betCents) * mults[winner]))
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "baccarat", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"player_cards": pCards,
		"banker_cards": bCards,
		"player_score": pSc,
		"banker_score": bSc,
		"winner":       winner,
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}

// ==================== 16. НАПЁРСТКИ (RTP 93.3%) ====================

type thimblesReq struct {
	Bet   float64 `json:"bet"`
	Cup   *int    `json:"cup"`
	Balls *int    `json:"balls"`
}

func (s *Server) handlePlayThimbles(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req thimblesReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Cup == nil || *req.Cup < 0 || *req.Cup > 2 {
		writeError(w, http.StatusBadRequest, "Выберите стакан (0–2)")
		return
	}
	balls := 1
	if req.Balls != nil {
		balls = *req.Balls
	}
	if balls < 1 || balls > 2 {
		writeError(w, http.StatusBadRequest, "Допустимо 1 или 2 шарика")
		return
	}

	ballPositions := cryptoSampleInts([]int{0, 1, 2}, balls)
	isWin := containsInt(ballPositions, *req.Cup)
	mult := 2.80
	if balls == 2 {
		mult = 1.40
	}
	var rawWin int64
	outMult := 0.0
	if isWin {
		rawWin = int64(math.Round(float64(betCents) * mult))
		outMult = mult
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "thimbles", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ball_positions": ballPositions,
		"is_win":         isWin,
		"multiplier":     outMult,
		"win":            toDollars(winCents),
		"balance":        toDollars(newBal),
	})
}

// ==================== 17. КАМЕНЬ-НОЖНИЦЫ-БУМАГА (RTP 95%) ====================

type rpsReq struct {
	Bet    float64 `json:"bet"`
	Choice string  `json:"choice"`
}

func (s *Server) handlePlayRPS(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req rpsReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Choice != "rock" && req.Choice != "paper" && req.Choice != "scissors" {
		writeError(w, http.StatusBadRequest, "Некорректный выбор в КНБ")
		return
	}

	botChoice := cryptoChoiceString([]string{"rock", "paper", "scissors"})
	outcome := "lose"
	mult := 0.0
	if req.Choice == botChoice {
		outcome, mult = "draw", 1.0
	} else if (req.Choice == "rock" && botChoice == "scissors") ||
		(req.Choice == "scissors" && botChoice == "paper") ||
		(req.Choice == "paper" && botChoice == "rock") {
		outcome, mult = "win", 1.85
	}

	rawWin := int64(math.Round(float64(betCents) * mult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "rps", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"bot_choice": botChoice,
		"outcome":    outcome,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 18. ПЕНАЛЬТИ (RTP 92–93%) ====================

type penaltyReq struct {
	Bet        float64 `json:"bet"`
	Zone       *int    `json:"zone"`
	Difficulty string  `json:"difficulty"`
}

func (s *Server) handlePlayPenalty(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req penaltyReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Zone == nil || *req.Zone < 0 || *req.Zone > 4 {
		writeError(w, http.StatusBadRequest, "Выберите зону удара (0–4)")
		return
	}
	if req.Difficulty == "" {
		req.Difficulty = "normal"
	}
	if req.Difficulty != "normal" && req.Difficulty != "hard" {
		writeError(w, http.StatusBadRequest, "Некорректная сложность")
		return
	}

	blocks := 2
	mult := 1.55
	if req.Difficulty == "hard" {
		blocks = 3
		mult = 2.30
	}
	keeperZones := cryptoSampleInts([]int{0, 1, 2, 3, 4}, blocks)
	isGoal := !containsInt(keeperZones, *req.Zone)

	var rawWin int64
	outMult := 0.0
	if isGoal {
		rawWin = int64(math.Round(float64(betCents) * mult))
		outMult = mult
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "penalty", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"keeper_zones": keeperZones,
		"is_goal":      isGoal,
		"multiplier":   outMult,
		"win":          toDollars(winCents),
		"balance":      toDollars(newBal),
	})
}

// ==================== 19. СКРЕТЧ-КАРТА (3x3, RTP 91.7%) ====================

type scratchOutcome struct {
	weight int
	symbol string
	mult   float64
}

var scratchOutcomes = []scratchOutcome{
	{620, "", 0.0},
	{160, "🍋", 1.2},
	{110, "🍒", 2.0},
	{60, "🔔", 3.0},
	{35, "💎", 5.0},
	{15, "👑", 10.0},
}

var scratchFillers = []string{"🍋", "🍒", "🔔", "💎", "👑", "🍀"}

func (s *Server) handlePlayScratch(w http.ResponseWriter, r *http.Request) {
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

	roll := cryptoRandInt(1000)
	acc := 0
	var winSym string
	mult := 0.0
	for _, o := range scratchOutcomes {
		acc += o.weight
		if roll < acc {
			winSym = o.symbol
			mult = o.mult
			break
		}
	}

	grid := make([]string, 0, 9)
	if winSym != "" {
		grid = append(grid, winSym, winSym, winSym)
		pool := make([]string, 0, 10)
		for _, sym := range scratchFillers {
			if sym != winSym {
				pool = append(pool, sym, sym)
			}
		}
		cryptoShuffleStrings(pool)
		grid = append(grid, pool[:6]...)
	} else {
		pool := make([]string, 0, 12)
		for _, sym := range scratchFillers {
			pool = append(pool, sym, sym)
		}
		cryptoShuffleStrings(pool)
		grid = append(grid, pool[:9]...)
	}
	cryptoShuffleStrings(grid)

	rawWin := int64(math.Round(float64(betCents) * mult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "scratch", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var winSymPtr *string
	if winSym != "" {
		winSymPtr = &winSym
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"grid":       grid,
		"win_symbol": winSymPtr,
		"multiplier": mult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}

// ==================== 20. 2 КУБИКА / БОЛЬШЕ-МЕНЬШЕ 7 (RTP 91.7%) ====================

type dice7Req struct {
	Bet    float64 `json:"bet"`
	Choice string  `json:"choice"`
}

func (s *Server) handlePlayDice7(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req dice7Req
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	betCents, err := s.validateBetCents(req.Bet)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Choice != "under" && req.Choice != "over" && req.Choice != "exact7" && req.Choice != "double" {
		writeError(w, http.StatusBadRequest, "Некорректный выбор в 2 Кубиках")
		return
	}

	d1 := cryptoRandInt(6) + 1
	d2 := cryptoRandInt(6) + 1
	total := d1 + d2

	isWin := false
	mult := 0.0
	switch req.Choice {
	case "under":
		isWin, mult = total < 7, 2.20
	case "over":
		isWin, mult = total > 7, 2.20
	case "exact7":
		isWin, mult = total == 7, 5.50
	case "double":
		isWin, mult = d1 == d2, 5.50
	}

	var rawWin int64
	outMult := 0.0
	if isWin {
		rawWin = int64(math.Round(float64(betCents) * mult))
		outMult = mult
	}

	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, betCents, rawWin, "dice7", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"d1":         d1,
		"d2":         d2,
		"total":      total,
		"is_win":     isWin,
		"multiplier": outMult,
		"win":        toDollars(winCents),
		"balance":    toDollars(newBal),
	})
}
