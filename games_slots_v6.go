package main

import (
	"fmt"
	"math"
	"net/http"
)

// ==================== ЕДИНАЯ СИСТЕМА БОНУСОК (Normal / 2x Ante / Bonus Buy) ====================

type slotModeReq struct {
	Bet  float64 `json:"bet"`
	Mode string  `json:"mode"` // "normal", "ante" (2x шанс бонуски, +25%), "buy" (покупка бонуски, 50x)
}

func (s *Server) parseSlotCost(req slotModeReq) (baseBetCents int64, costCents int64, mode string, err error) {
	baseBetCents, err = s.validateBetCents(req.Bet)
	if err != nil {
		return 0, 0, "", err
	}
	mode = req.Mode
	if mode == "" {
		mode = "normal"
	}
	switch mode {
	case "normal":
		costCents = baseBetCents
	case "ante":
		costCents = int64(math.Round(float64(baseBetCents) * 1.25))
		if costCents < baseBetCents+1 {
			costCents = baseBetCents + 1
		}
	case "buy":
		costCents = baseBetCents * 50
	default:
		return 0, 0, "", newAPIError(http.StatusBadRequest, "Некорректный режим слота")
	}
	st := s.getSettings()
	if mode == "buy" && !st.BonusBuyEnabled {
		return 0, 0, "", newAPIError(http.StatusForbidden, "Покупка бонусок временно отключена администрацией")
	}
	if st.MaxBetEnabled && costCents > st.MaxBetCents {
		return 0, 0, "", newAPIError(http.StatusBadRequest, fmt.Sprintf("Максимальная стоимость спина/покупки — $%.2f", st.MaxBetUSD))
	}
	return baseBetCents, costCents, mode, nil
}

// ==================== 1. SUGAR RUSH 7×7 ====================

var sugarCumWeights = []int{22, 42, 60, 74, 85, 94, 100}
var sugarBasePay = [7][8]float64{
	{0.47, 0.66, 0.98, 1.40, 1.95, 3.12, 5.46, 10.92},
	{0.59, 0.82, 1.21, 1.76, 2.54, 4.06, 7.18, 14.82},
	{0.74, 1.05, 1.56, 2.26, 3.28, 5.30, 9.75, 20.28},
	{0.98, 1.40, 2.07, 3.00, 4.52, 7.41, 13.65, 28.08},
	{1.29, 1.87, 2.77, 4.13, 6.08, 10.14, 19.50, 42.12},
	{1.76, 2.65, 3.90, 5.85, 8.74, 14.66, 28.86, 62.40},
	{2.42, 3.74, 5.62, 8.58, 13.10, 21.84, 42.90, 97.50},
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

type sugarSpinResult struct {
	InitialGrid []int       `json:"initial_grid"`
	Steps       []sugarStep `json:"steps"`
	Mult        float64     `json:"mult"`
	Win         float64     `json:"win"`
}

func runSugarSpin(baseBetCents int64, hits []int) sugarSpinResult {
	grid := make([]int, 49)
	for i := 0; i < 49; i++ {
		grid[i] = drawSugarSymbol()
	}
	initialGrid := make([]int, 49)
	copy(initialGrid, grid)

	steps := make([]sugarStep, 0, 4)
	totalMult := 0.0
	dirs := [4][2]int{{-1, 0}, {1, 0}, {0, -1}, {0, 1}}

	for cascade := 0; cascade < 12; cascade++ {
		visited := make([]bool, 49)
		stepClusters := make([]sugarCluster, 0)
		explodedMap := make(map[int]bool)

		for idx := 0; idx < 49; idx++ {
			if visited[idx] {
				continue
			}
			sym := grid[idx]
			queue := []int{idx}
			visited[idx] = true
			comp := make([]int, 0, 8)
			for len(queue) > 0 {
				cur := queue[0]
				queue = queue[1:]
				comp = append(comp, cur)
				r0, c0 := cur/7, cur%7
				for _, d := range dirs {
					nr, nc := r0+d[0], c0+d[1]
					if nr >= 0 && nr < 7 && nc >= 0 && nc < 7 {
						ni := nr*7 + nc
						if !visited[ni] && grid[ni] == sym {
							visited[ni] = true
							queue = append(queue, ni)
						}
					}
				}
			}
			if len(comp) >= 5 {
				spotSum := 0
				for _, ci := range comp {
					explodedMap[ci] = true
					if hits[ci] >= 2 {
						m := 1 << (hits[ci] - 1)
						if m > 128 {
							m = 128
						}
						spotSum += m
					}
				}
				if spotSum == 0 {
					spotSum = 1
				}
				base := sugarPayFor(sym, len(comp))
				cMult := round2(base * float64(spotSum))
				stepClusters = append(stepClusters, sugarCluster{
					Symbol: sym,
					Cells:  comp,
					Mult:   cMult,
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
		stepMult = round2(stepMult)
		totalMult = round2(totalMult + stepMult)

		exploded := make([]int, 0, len(explodedMap))
		for ci := range explodedMap {
			exploded = append(exploded, ci)
			hits[ci]++
		}

		for col := 0; col < 7; col++ {
			survivors := make([]int, 0, 7)
			for row := 6; row >= 0; row-- {
				idx := row*7 + col
				if !explodedMap[idx] {
					survivors = append(survivors, grid[idx])
				}
			}
			for len(survivors) < 7 {
				survivors = append(survivors, drawSugarSymbol())
			}
			for row := 6; row >= 0; row-- {
				grid[row*7+col] = survivors[6-row]
			}
		}

		multSnap := make([]int, 49)
		for i := 0; i < 49; i++ {
			if hits[i] >= 2 {
				m := 1 << (hits[i] - 1)
				if m > 128 {
					m = 128
				}
				multSnap[i] = m
			} else if hits[i] == 1 {
				multSnap[i] = 1
			}
		}
		gridSnap := make([]int, 49)
		copy(gridSnap, grid)

		stepWinCents := int64(math.Floor(float64(baseBetCents) * stepMult))
		steps = append(steps, sugarStep{
			Exploded:    exploded,
			Clusters:    stepClusters,
			Multipliers: multSnap,
			StepMult:    stepMult,
			StepWin:     toDollars(stepWinCents),
			NextGrid:    gridSnap,
		})
	}

	winCents := int64(math.Floor(float64(baseBetCents) * totalMult))
	return sugarSpinResult{
		InitialGrid: initialGrid,
		Steps:       steps,
		Mult:        totalMult,
		Win:         toDollars(winCents),
	}
}

func (s *Server) handlePlaySlots(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req slotModeReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	baseBetCents, costCents, mode, err := s.parseSlotCost(req)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	hits := make([]int, 49)
	baseSpin := runSugarSpin(baseBetCents, hits)

	bonusTriggered := false
	switch mode {
	case "buy":
		bonusTriggered = true
	case "ante":
		bonusTriggered = cryptoRandInt(1000) < 10
	default:
		bonusTriggered = cryptoRandInt(1000) < 5
	}

	var freeSpins []sugarSpinResult
	totalMult := baseSpin.Mult
	if mode == "buy" {
		baseSpin = sugarSpinResult{InitialGrid: baseSpin.InitialGrid, Steps: []sugarStep{}, Mult: 0, Win: 0}
		totalMult = 0
		hits = make([]int, 49)
	}
	if bonusTriggered {
		// В бонуске все клетки стартуют с базовой отметкой, а центральная 2×2 зона — с ×2
		for i := 0; i < 49; i++ {
			if hits[i] < 1 {
				hits[i] = 1
			}
		}
		for _, ci := range []int{16, 17, 23, 24} {
			if hits[ci] < 2 {
				hits[ci] = 2
			}
		}
		freeSpins = make([]sugarSpinResult, 0, 8)
		for fs := 0; fs < 8; fs++ {
			res := runSugarSpin(baseBetCents, hits)
			freeSpins = append(freeSpins, res)
			totalMult = round2(totalMult + res.Mult)
		}
	}

	if s.isHardEdge() {
		totalMult = round2(totalMult * s.hardEdgeFactor())
	}
	rawWin := int64(math.Floor(float64(baseBetCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, costCents, rawWin, "slots", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"mode":            mode,
		"cost":            toDollars(costCents),
		"initial_grid":    baseSpin.InitialGrid,
		"steps":           baseSpin.Steps,
		"bonus_triggered": bonusTriggered,
		"free_spins":      freeSpins,
		"cascades":        len(baseSpin.Steps),
		"multiplier":      totalMult,
		"win":             toDollars(winCents),
		"balance":         toDollars(newBal),
	})
}

// ==================== 2. SWEET BONANZA 6×5 ====================

var bonanzaCumWeights = []int{17, 33, 48, 62, 74, 84, 92, 97, 100}
var bonanzaPay = [9][3]float64{
	{0.18, 0.53, 1.40},
	{0.28, 0.63, 2.80},
	{0.35, 0.70, 3.50},
	{0.56, 0.84, 5.60},
	{0.70, 1.05, 7.00},
	{1.05, 1.40, 8.40},
	{1.40, 3.50, 10.50},
	{1.75, 7.00, 17.50},
	{7.00, 17.50, 35.00},
}
var bonanzaBombPool = []int{2, 2, 2, 3, 3, 4, 5, 5, 8, 10, 15, 25, 50, 100}

func drawBonanzaSym() int {
	r := cryptoRandInt(100)
	for i, cw := range bonanzaCumWeights {
		if r < cw {
			return i
		}
	}
	return 0
}

type payAnywhereStep struct {
	WinningSyms []int   `json:"winning_syms"`
	Exploded    []int   `json:"exploded"`
	StepMult    float64 `json:"step_mult"`
	NextGrid    []int   `json:"next_grid"`
}

type bonanzaSpinResult struct {
	InitialGrid []int             `json:"initial_grid"`
	Steps       []payAnywhereStep `json:"steps"`
	Bombs       []int             `json:"bombs"`
	BombMult    int               `json:"bomb_mult"`
	BaseMult    float64           `json:"base_mult"`
	TotalMult   float64           `json:"total_mult"`
	Win         float64           `json:"win"`
}

func runPayAnywhereSpin(baseBetCents int64, bombChance int, maxBombs int, drawFn func() int, payTable [9][3]float64, bombPool []int) bonanzaSpinResult {
	grid := make([]int, 30)
	for i := 0; i < 30; i++ {
		grid[i] = drawFn()
	}
	initial := make([]int, 30)
	copy(initial, grid)

	steps := make([]payAnywhereStep, 0, 5)
	baseMult := 0.0

	for tumble := 0; tumble < 10; tumble++ {
		counts := make([]int, 9)
		for _, s := range grid {
			counts[s]++
		}
		winSyms := make([]int, 0)
		stepM := 0.0
		explodedMap := make(map[int]bool)
		for sym := 0; sym < 9; sym++ {
			c := counts[sym]
			if c >= 8 {
				winSyms = append(winSyms, sym)
				tier := 0
				if c >= 12 {
					tier = 2
				} else if c >= 10 {
					tier = 1
				}
				stepM += payTable[sym][tier]
				for idx, gs := range grid {
					if gs == sym {
						explodedMap[idx] = true
					}
				}
			}
		}
		if len(winSyms) == 0 {
			break
		}
		stepM = round2(stepM)
		baseMult = round2(baseMult + stepM)

		exploded := make([]int, 0, len(explodedMap))
		for idx := range explodedMap {
			exploded = append(exploded, idx)
		}
		for col := 0; col < 6; col++ {
			surv := make([]int, 0, 5)
			for row := 4; row >= 0; row-- {
				idx := row*6 + col
				if !explodedMap[idx] {
					surv = append(surv, grid[idx])
				}
			}
			for len(surv) < 5 {
				surv = append(surv, drawFn())
			}
			for row := 4; row >= 0; row-- {
				grid[row*6+col] = surv[4-row]
			}
		}
		snap := make([]int, 30)
		copy(snap, grid)
		steps = append(steps, payAnywhereStep{
			WinningSyms: winSyms,
			Exploded:    exploded,
			StepMult:    stepM,
			NextGrid:    snap,
		})
	}

	bombs := make([]int, 0)
	bombSum := 0
	if baseMult > 0 && bombChance > 0 && maxBombs > 0 {
		if cryptoRandInt(100) < bombChance {
			nb := 1 + cryptoRandInt(maxBombs)
			for i := 0; i < nb; i++ {
				b := bombPool[cryptoRandInt(len(bombPool))]
				bombs = append(bombs, b)
				bombSum += b
			}
		}
	}
	effMult := baseMult
	if bombSum > 0 {
		effMult = round2(baseMult * float64(bombSum))
	}
	return bonanzaSpinResult{
		InitialGrid: initial,
		Steps:       steps,
		Bombs:       bombs,
		BombMult:    bombSum,
		BaseMult:    baseMult,
		TotalMult:   effMult,
		Win:         toDollars(int64(math.Floor(float64(baseBetCents) * effMult))),
	}
}

func (s *Server) handlePlaySweetBonanza(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req slotModeReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	baseBetCents, costCents, mode, err := s.parseSlotCost(req)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	baseSpin := runPayAnywhereSpin(baseBetCents, 10, 1, drawBonanzaSym, bonanzaPay, bonanzaBombPool)
	bonusTriggered := mode == "buy" || (mode == "ante" && cryptoRandInt(1000) < 10) || (mode == "normal" && cryptoRandInt(1000) < 5)

	totalMult := baseSpin.TotalMult
	var freeSpins []bonanzaSpinResult
	if mode == "buy" {
		baseSpin = bonanzaSpinResult{InitialGrid: baseSpin.InitialGrid, Steps: []payAnywhereStep{}, Bombs: []int{}}
		totalMult = 0
	}
	if bonusTriggered {
		freeSpins = make([]bonanzaSpinResult, 0, 10)
		for i := 0; i < 10; i++ {
			fs := runPayAnywhereSpin(baseBetCents, 50, 3, drawBonanzaSym, bonanzaPay, bonanzaBombPool)
			freeSpins = append(freeSpins, fs)
			totalMult = round2(totalMult + fs.TotalMult)
		}
	}

	if s.isHardEdge() {
		totalMult = round2(totalMult * s.hardEdgeFactor())
	}
	rawWin := int64(math.Floor(float64(baseBetCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, costCents, rawWin, "sweetbonanza", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"mode":            mode,
		"cost":            toDollars(costCents),
		"base_spin":       baseSpin,
		"bonus_triggered": bonusTriggered,
		"free_spins":      freeSpins,
		"multiplier":      totalMult,
		"win":             toDollars(winCents),
		"balance":         toDollars(newBal),
	})
}

// ==================== 3. ZEUS / GATES OF OLYMPUS 6×5 ====================

var zeusOrbPool = []int{2, 2, 3, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 50}

type zeusFreeSpin struct {
	bonanzaSpinResult
	GlobalMult int `json:"global_mult"`
}

func (s *Server) handlePlayZeus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req slotModeReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	baseBetCents, costCents, mode, err := s.parseSlotCost(req)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	baseSpin := runPayAnywhereSpin(baseBetCents, 13, 1, drawBonanzaSym, bonanzaPay, zeusOrbPool)
	bonusTriggered := mode == "buy" || (mode == "ante" && cryptoRandInt(1000) < 10) || (mode == "normal" && cryptoRandInt(1000) < 5)

	totalMult := baseSpin.TotalMult
	var freeSpins []zeusFreeSpin
	globalMult := 0
	if mode == "buy" {
		baseSpin = bonanzaSpinResult{InitialGrid: baseSpin.InitialGrid, Steps: []payAnywhereStep{}, Bombs: []int{}}
		totalMult = 0
	}
	if bonusTriggered {
		freeSpins = make([]zeusFreeSpin, 0, 10)
		for i := 0; i < 10; i++ {
			fs := runPayAnywhereSpin(baseBetCents, 50, 2, drawBonanzaSym, bonanzaPay, zeusOrbPool)
			if fs.BaseMult > 0 && fs.BombMult > 0 {
				globalMult += fs.BombMult
				if globalMult > 150 {
					globalMult = 150
				}
				fs.TotalMult = round2(fs.BaseMult * float64(globalMult))
				fs.Win = toDollars(int64(math.Floor(float64(baseBetCents) * fs.TotalMult)))
			}
			freeSpins = append(freeSpins, zeusFreeSpin{
				bonanzaSpinResult: fs,
				GlobalMult:        globalMult,
			})
			totalMult = round2(totalMult + fs.TotalMult)
		}
	}

	if s.isHardEdge() {
		totalMult = round2(totalMult * s.hardEdgeFactor())
	}
	rawWin := int64(math.Floor(float64(baseBetCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, costCents, rawWin, "zeus", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"mode":            mode,
		"cost":            toDollars(costCents),
		"base_spin":       baseSpin,
		"bonus_triggered": bonusTriggered,
		"free_spins":      freeSpins,
		"global_mult":     globalMult,
		"multiplier":      totalMult,
		"win":             toDollars(winCents),
		"balance":         toDollars(newBal),
	})
}

// ==================== 4. THE DOG HOUSE 5×3 ====================

var dogCumWeights = []int{17, 33, 48, 62, 74, 83, 90, 95, 100}
var dogPay = [9][3]float64{
	{0.09, 0.22, 0.86},
	{0.09, 0.22, 0.86},
	{0.13, 0.30, 1.08},
	{0.17, 0.43, 1.51},
	{0.30, 0.77, 2.58},
	{0.43, 1.08, 3.87},
	{0.65, 1.72, 6.45},
	{0.86, 2.58, 10.32},
	{1.29, 4.30, 18.92},
}
var dogPaylines = [][5]int{
	{1, 1, 1, 1, 1}, {0, 0, 0, 0, 0}, {2, 2, 2, 2, 2}, {0, 1, 2, 1, 0}, {2, 1, 0, 1, 2},
	{0, 0, 1, 0, 0}, {2, 2, 1, 2, 2}, {1, 0, 0, 0, 1}, {1, 2, 2, 2, 1}, {1, 0, 1, 0, 1},
	{1, 2, 1, 2, 1}, {0, 1, 0, 1, 0}, {2, 1, 2, 1, 2}, {0, 1, 1, 1, 0}, {2, 1, 1, 1, 2},
	{1, 1, 0, 1, 1}, {1, 1, 2, 1, 1}, {0, 2, 0, 2, 0}, {2, 0, 2, 0, 2}, {0, 2, 2, 2, 0},
}

func drawDogSym(col int, isFreeSpin bool) (int, int) {
	if col >= 1 && col <= 3 {
		wildChance := 8
		if isFreeSpin {
			wildChance = 5
		}
		if cryptoRandInt(100) < wildChance {
			wm := 2
			if cryptoRandInt(100) < 35 {
				wm = 3
			}
			return 9, wm
		}
	}
	r := cryptoRandInt(100)
	for i, cw := range dogCumWeights {
		if r < cw {
			return i, 1
		}
	}
	return 0, 1
}

type dogSpinResult struct {
	Grid      []int   `json:"grid"`
	WildMults []int   `json:"wild_mults"`
	WinCells  []int   `json:"win_cells"`
	Mult      float64 `json:"mult"`
	Win       float64 `json:"win"`
}

func runDogHouseSpin(baseBetCents int64, isFreeSpin bool, stickyWilds []int) dogSpinResult {
	grid := make([]int, 15)
	wildMults := make([]int, 15)
	for row := 0; row < 3; row++ {
		for col := 0; col < 5; col++ {
			idx := row*5 + col
			if isFreeSpin && stickyWilds[idx] > 0 {
				grid[idx] = 9
				wildMults[idx] = stickyWilds[idx]
			} else {
				sym, wm := drawDogSym(col, isFreeSpin)
				grid[idx] = sym
				if sym == 9 {
					wildMults[idx] = wm
					if isFreeSpin {
						stickyWilds[idx] = wm
					}
				}
			}
		}
	}

	totalMult := 0.0
	winCellSet := make(map[int]bool)

	for _, line := range dogPaylines {
		target := grid[line[0]*5+0]
		if target == 9 {
			continue
		}
		count := 1
		wildBonus := 0
		lineIndices := []int{line[0]*5 + 0}
		for col := 1; col < 5; col++ {
			idx := line[col]*5 + col
			sym := grid[idx]
			if sym == target || sym == 9 {
				count++
				lineIndices = append(lineIndices, idx)
				if sym == 9 {
					wildBonus += wildMults[idx]
				}
			} else {
				break
			}
		}
		if count >= 3 {
			pay := dogPay[target][count-3]
			if wildBonus > 0 {
				pay *= float64(wildBonus)
			}
			totalMult += pay
			for _, ci := range lineIndices {
				winCellSet[ci] = true
			}
		}
	}

	totalMult = round2(totalMult)
	winCells := make([]int, 0, len(winCellSet))
	for ci := range winCellSet {
		winCells = append(winCells, ci)
	}
	return dogSpinResult{
		Grid:      grid,
		WildMults: wildMults,
		WinCells:  winCells,
		Mult:      totalMult,
		Win:       toDollars(int64(math.Floor(float64(baseBetCents) * totalMult))),
	}
}

func (s *Server) handlePlayDogHouse(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	var req slotModeReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	baseBetCents, costCents, mode, err := s.parseSlotCost(req)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	sticky := make([]int, 15)
	baseSpin := runDogHouseSpin(baseBetCents, false, sticky)
	bonusTriggered := mode == "buy" || (mode == "ante" && cryptoRandInt(1000) < 10) || (mode == "normal" && cryptoRandInt(1000) < 5)

	totalMult := baseSpin.Mult
	var freeSpins []dogSpinResult
	if mode == "buy" {
		baseSpin = dogSpinResult{Grid: baseSpin.Grid, WildMults: baseSpin.WildMults, WinCells: []int{}}
		totalMult = 0
		sticky = make([]int, 15)
	}
	if bonusTriggered {
		freeSpins = make([]dogSpinResult, 0, 9)
		for i := 0; i < 9; i++ {
			fs := runDogHouseSpin(baseBetCents, true, sticky)
			freeSpins = append(freeSpins, fs)
			totalMult = round2(totalMult + fs.Mult)
		}
	}

	if s.isHardEdge() {
		totalMult = round2(totalMult * s.hardEdgeFactor())
	}
	rawWin := int64(math.Floor(float64(baseBetCents) * totalMult))
	newBal, winCents, err := s.settleInstantGame(ctx, u.UserID, costCents, rawWin, "doghouse", 1)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"mode":            mode,
		"cost":            toDollars(costCents),
		"base_spin":       baseSpin,
		"bonus_triggered": bonusTriggered,
		"free_spins":      freeSpins,
		"multiplier":      totalMult,
		"win":             toDollars(winCents),
		"balance":         toDollars(newBal),
		"note":            fmt.Sprintf("doghouse:%s", mode),
	})
}
