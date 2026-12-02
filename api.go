package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

func (s *Server) handleIndex(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-cache")
	http.ServeFile(w, r, "static/index.html")
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var one int
	if err := s.pool.QueryRow(ctx, `SELECT 1`).Scan(&one); err != nil {
		log.Printf("[ERROR] health check DB failure: %v", err)
		writeError(w, http.StatusServiceUnavailable, "Database unavailable")
		return
	}
	if r.Method == http.MethodHead {
		w.WriteHeader(http.StatusOK)
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	uid := u.UserID

	// Проверяем наличие активного Краша без блокировки строки пользователя
	var activeCrash map[string]any
	var hasActiveCrash bool
	_ = s.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM crash_games WHERE user_id = $1 AND active = 1)`, uid).Scan(&hasActiveCrash)

	if hasActiveCrash {
		tx, err := s.pool.Begin(ctx)
		if err != nil {
			writeHandledError(w, err)
			return
		}
		var curBal int64
		if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, uid).Scan(&curBal); err != nil {
			_ = tx.Rollback(ctx)
			writeHandledError(w, err)
			return
		}
		var cg crashGameRow
		cg.UserID = uid
		err = tx.QueryRow(
			ctx,
			`SELECT bet_cents, crash_point, auto_cashout, started_at FROM crash_games WHERE user_id = $1 AND active = 1 FOR UPDATE`,
			uid,
		).Scan(&cg.BetCents, &cg.CrashPoint, &cg.AutoCashout, &cg.StartedAt)
		if err == nil {
			settled, sErr := s.settleCrashIfEnded(ctx, tx, &cg, curBal)
			if sErr != nil {
				_ = tx.Rollback(ctx)
				writeHandledError(w, sErr)
				return
			}
			if settled == nil {
				activeCrash = map[string]any{
					"bet":          toDollars(cg.BetCents),
					"auto_cashout": cg.AutoCashout,
					"started_at":   cg.StartedAt,
					"multiplier":   crashCurrentMult(cg.StartedAt),
				}
			}
		} else if !errors.Is(err, pgx.ErrNoRows) {
			_ = tx.Rollback(ctx)
			writeHandledError(w, err)
			return
		}
		if err := tx.Commit(ctx); err != nil {
			writeHandledError(w, err)
			return
		}
	}

	freshUser, err := s.fetchUserByID(ctx, uid)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	// Active Mines
	var activeMines map[string]any
	{
		var betCents int64
		var minesCount int
		var revealedRaw string
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, mines_count, revealed FROM mines_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &minesCount, &revealedRaw)
		if err == nil {
			var revealed []int
			_ = json.Unmarshal([]byte(revealedRaw), &revealed)
			if revealed == nil {
				revealed = make([]int, 0)
			}
			mult := minesMultiplier(minesCount, len(revealed))
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activeMines = map[string]any{
				"bet":           toDollars(betCents),
				"mines_count":   minesCount,
				"revealed":      revealed,
				"multiplier":    mult,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Active Tower
	var activeTower map[string]any
	{
		var betCents int64
		var diff string
		var floor int
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, difficulty, floor FROM tower_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &diff, &floor)
		if err == nil {
			mult := towerMultiplier(diff, floor)
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activeTower = map[string]any{
				"bet":           toDollars(betCents),
				"difficulty":    diff,
				"floor":         floor,
				"multiplier":    mult,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Active Chicken Road
	var activeChicken map[string]any
	{
		var betCents int64
		var diff string
		var step int
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, difficulty, step FROM chicken_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &diff, &step)
		if err == nil {
			cfg, ok := chickenConfigs[diff]
			if !ok {
				cfg = chickenConfigs["medium"]
			}
			mult := chickenMultiplier(diff, step)
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activeChicken = map[string]any{
				"bet":           toDollars(betCents),
				"difficulty":    diff,
				"step":          step,
				"max_steps":     cfg.maxSteps,
				"multiplier":    mult,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Active Blackjack
	var activeBJ map[string]any
	{
		var betCents int64
		var pRaw, dRaw string
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, player_hand, dealer_hand FROM blackjack_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &pRaw, &dRaw)
		if err == nil {
			var pHand, dHand []string
			_ = json.Unmarshal([]byte(pRaw), &pHand)
			_ = json.Unmarshal([]byte(dRaw), &dHand)
			dealerFirst := "🂠"
			if len(dHand) > 0 {
				dealerFirst = dHand[0]
			}
			activeBJ = map[string]any{
				"bet":                  toDollars(betCents),
				"player_hand":          pHand,
				"player_score":         bjScore(pHand),
				"dealer_visible":       []string{dealerFirst, "🂠"},
				"dealer_visible_score": bjScore([]string{dealerFirst}),
			}
		}
	}

	// Active Crypto Mines
	var activeCryptoMines map[string]any
	{
		var betCents int64
		var minesCount int
		var revRaw string
		var mult float64
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, mines_count, revealed, multiplier FROM cryptomines_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &minesCount, &revRaw, &mult)
		if err == nil {
			var revealed []int
			_ = json.Unmarshal([]byte(revRaw), &revealed)
			if revealed == nil {
				revealed = make([]int, 0)
			}
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activeCryptoMines = map[string]any{
				"bet":           toDollars(betCents),
				"mines_count":   minesCount,
				"revealed":      revealed,
				"multiplier":    mult,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Active Crypto Merge
	var activeCryptoMerge map[string]any
	{
		var betCents int64
		var tier int
		var mult float64
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, tier, multiplier FROM cryptomerge_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &tier, &mult)
		if err == nil {
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activeCryptoMerge = map[string]any{
				"bet":           toDollars(betCents),
				"tier":          tier,
				"multiplier":    mult,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Active Penalty Pro
	var activePenalty map[string]any
	{
		var betCents int64
		var step int
		var mult float64
		var histRaw string
		err := s.pool.QueryRow(
			ctx,
			`SELECT bet_cents, step, multiplier, history FROM penalty_games WHERE user_id = $1 AND active = 1`,
			uid,
		).Scan(&betCents, &step, &mult, &histRaw)
		if err == nil {
			var hist []map[string]any
			_ = json.Unmarshal([]byte(histRaw), &hist)
			if hist == nil {
				hist = make([]map[string]any, 0)
			}
			potCents := s.capWin(int64(math.Floor(float64(betCents) * mult)))
			activePenalty = map[string]any{
				"bet":           toDollars(betCents),
				"step":          step,
				"multiplier":    mult,
				"history":       hist,
				"potential_win": toDollars(potCents),
			}
		}
	}

	// Recent Withdrawals
	withdrawals := make([]map[string]any, 0)
	wdRows, err := s.pool.Query(
		ctx,
		`SELECT id, amount_cents, status FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 10`,
		uid,
	)
	if err == nil {
		defer wdRows.Close()
		for wdRows.Next() {
			var id, amt int64
			var status string
			if scanErr := wdRows.Scan(&id, &amt, &status); scanErr == nil {
				withdrawals = append(withdrawals, map[string]any{
					"id":     id,
					"amount": toDollars(amt),
					"status": status,
				})
			}
		}
	}

	hiloCard := freshUser.HiloCard
	if hiloCard < 2 || hiloCard > 14 {
		hiloCard = 7
	}

	perms := s.getUserPermissions(ctx, uid)
	st := s.getSettings()
	writeJSON(w, http.StatusOK, map[string]any{
		"user_id":          uid,
		"username":         freshUser.Username,
		"balance":           toDollars(freshUser.BalanceCents),
		"semi_demo_balance": toDollars(freshUser.SemiDemoCents),
		"games_played":      freshUser.GamesPlayed,
		"total_won":        toDollars(freshUser.TotalWonCents),
		"hilo_card":        hiloCard,
		"limits": map[string]any{
			"max_bet":                 st.MaxBetUSD,
			"max_win":                 st.MaxWinUSD,
			"max_bet_enabled":         st.MaxBetEnabled,
			"max_win_enabled":         st.MaxWinEnabled,
			"withdrawals_enabled":     st.WithdrawalsEnabled,
			"min_withdraw":            st.MinWithdrawUSD,
			"max_pending_withdrawals": st.MaxPendingWithdrawals,
			"min_bet":                 st.MinBetUSD,
			"zero_sound_enabled":      st.ZeroSoundEnabled,
			"bonus_buy_enabled":       st.BonusBuyEnabled,
			"pvp_enabled":             st.PvPEnabled,
			"announcement_text":       st.AnnouncementText,
			"live_feed_enabled":       st.LiveFeedEnabled,
			"maintenance_mode":        st.MaintenanceMode,
		},
		"active_mines":     activeMines,
		"active_crash":     activeCrash,
		"active_tower":     activeTower,
		"active_blackjack": activeBJ,
		"active_chicken":     activeChicken,
		"active_cryptomines": activeCryptoMines,
		"active_cryptomerge": activeCryptoMerge,
		"active_penalty":     activePenalty,
		"withdrawals":      withdrawals,
		"is_admin":         len(perms) > 0,
		"is_owner":         s.isOwner(uid),
		"permissions":      perms,
	})
}

func (s *Server) handleLeaderboard(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if _, err := s.getCurrentUser(ctx, r); err != nil {
		writeHandledError(w, err)
		return
	}

	rows, err := s.pool.Query(
		ctx,
		`SELECT COALESCE(username, 'Игрок'), total_won_cents, games_played
		 FROM users
		 WHERE games_played > 0 OR total_won_cents > 0
		 ORDER BY total_won_cents DESC, games_played DESC
		 LIMIT 15`,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer rows.Close()

	leaders := make([]map[string]any, 0, 15)
	for rows.Next() {
		var uname string
		var totalWon int64
		var gamesPlayed int
		if err := rows.Scan(&uname, &totalWon, &gamesPlayed); err != nil {
			continue
		}
		leaders = append(leaders, map[string]any{
			"username":     uname,
			"total_won":    toDollars(totalWon),
			"games_played": gamesPlayed,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{"leaders": leaders})
}

type withdrawReq struct {
	Amount  float64 `json:"amount"`
	Details string  `json:"details"`
}

func (s *Server) handleWithdraw(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("withdraw", u.UserID, 5, time.Minute); err != nil {
		writeHandledError(w, err)
		return
	}

	var req withdrawReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	st := s.getSettings()
	if !st.WithdrawalsEnabled {
		writeError(w, http.StatusServiceUnavailable, "Вывод средств временно приостановлен администрацией")
		return
	}
	minWD := st.MinWithdrawUSD
	if minWD < 0.1 {
		minWD = 1.0
	}
	if math.IsNaN(req.Amount) || math.IsInf(req.Amount, 0) || req.Amount < minWD || req.Amount > 100000.0 {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Минимальная сумма вывода — $%.2f", minWD))
		return
	}
	details := strings.TrimSpace(req.Details)
	if len([]rune(details)) < 3 || len([]rune(details)) > 200 {
		writeError(w, http.StatusBadRequest, "Укажите реквизиты (от 3 до 200 символов)")
		return
	}

	amountCents := toCents(req.Amount)
	if amountCents < toCents(minWD) {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Минимальная сумма вывода — $%.2f", minWD))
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
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && bal < amountCents) {
		writeError(w, http.StatusBadRequest, "Недостаточно средств на балансе")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var pendingCnt int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM withdrawals WHERE user_id = $1 AND status = 'pending'`, u.UserID).Scan(&pendingCnt); err != nil {
		writeHandledError(w, err)
		return
	}
	if pendingCnt >= st.MaxPendingWithdrawals {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("У вас уже есть %d активные заявки на вывод. Дождитесь их обработки.", pendingCnt))
		return
	}

	var newBal int64
	err = tx.QueryRow(
		ctx,
		`UPDATE users SET balance_cents = balance_cents - $1 WHERE user_id = $2 RETURNING balance_cents`,
		amountCents, u.UserID,
	).Scan(&newBal)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var wdID int64
	err = tx.QueryRow(
		ctx,
		`INSERT INTO withdrawals (user_id, username, amount_cents, details, status) VALUES ($1, $2, $3, $4, 'pending') RETURNING id`,
		u.UserID, u.Username, amountCents, details,
	).Scan(&wdID)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	if err := logTransaction(ctx, tx, u.UserID, "withdraw_request", -amountCents, newBal, fmt.Sprintf("wd:%d", wdID)); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	s.runAsync(func() {
		s.notifyAdminWithdrawal(wdID, u.UserID, u.Username, amountCents, details)
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"id":      wdID,
		"balance": toDollars(newBal),
		"status":  "pending",
	})
}

type starsInvoiceReq struct {
	Stars int    `json:"stars"`
	Mode  string `json:"mode"`
}

func (s *Server) handleStarsInvoice(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("invoice", u.UserID, 10, time.Minute); err != nil {
		writeHandledError(w, err)
		return
	}

	var req starsInvoiceReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.Stars < 1 || req.Stars > maxStarsBuy {
		writeError(w, http.StatusBadRequest, "Укажите от 1 до 10000 Stars")
		return
	}

	var invoiceURL string
	if req.Mode == "semi" {
		invoiceURL, err = s.createSemiStarsInvoiceLink(ctx, u.UserID, req.Stars)
	} else {
		invoiceURL, err = s.createStarsInvoiceLink(ctx, u.UserID, req.Stars)
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"invoice_url": invoiceURL})
}

// ==================== АДМИН-ПАНЕЛЬ И ПЕРСОНАЛ (RBAC) ====================

func (s *Server) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	_, perms, err := s.requirePermission(ctx, r, "")
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var statsObj map[string]any
	usersList := make([]map[string]any, 0)
	pendingList := make([]map[string]any, 0)

	if containsString(perms, "view_stats") {
		var usersCount, totalGames int64
		var totalBalCents, totalWageredCents, totalWonCents int64
		err := s.pool.QueryRow(
			ctx,
			`SELECT
				COUNT(*)::BIGINT,
				COALESCE(SUM(balance_cents), 0)::BIGINT,
				COALESCE(SUM(games_played), 0)::BIGINT,
				COALESCE(SUM(total_wagered_cents), 0)::BIGINT,
				COALESCE(SUM(total_won_cents), 0)::BIGINT
			 FROM users`,
		).Scan(&usersCount, &totalBalCents, &totalGames, &totalWageredCents, &totalWonCents)
		if err != nil {
			writeHandledError(w, err)
			return
		}

		var totalStars, totalDepCents int64
		if err := s.pool.QueryRow(ctx, `SELECT COALESCE(SUM(stars), 0)::BIGINT, COALESCE(SUM(amount_cents), 0)::BIGINT FROM payments`).Scan(&totalStars, &totalDepCents); err != nil {
			writeHandledError(w, err)
			return
		}

		var approvedCents, pendingCents int64
		if err := s.pool.QueryRow(
			ctx,
			`SELECT
				COALESCE(SUM(CASE WHEN status = 'approved' THEN amount_cents ELSE 0 END), 0)::BIGINT,
				COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_cents ELSE 0 END), 0)::BIGINT
			 FROM withdrawals`,
		).Scan(&approvedCents, &pendingCents); err != nil {
			writeHandledError(w, err)
			return
		}

		statsObj = map[string]any{
			"users_count":          usersCount,
			"total_balance":        toDollars(totalBalCents),
			"total_games":          totalGames,
			"total_wagered":        toDollars(totalWageredCents),
			"total_won":            toDollars(totalWonCents),
			"house_profit":         toDollars(totalWageredCents - totalWonCents),
			"total_stars":          totalStars,
			"total_deposited":      toDollars(totalDepCents),
			"total_withdrawn":      toDollars(approvedCents),
			"pending_withdraw_sum": toDollars(pendingCents),
		}

		uRows, err := s.pool.Query(
			ctx,
			`SELECT user_id, COALESCE(username, 'Игрок'), balance_cents, COALESCE(semi_demo_cents, 100000), games_played, total_won_cents
			 FROM users ORDER BY balance_cents DESC LIMIT 50`,
		)
		if err == nil {
			defer uRows.Close()
			for uRows.Next() {
				var uid, bal, semiBal, won int64
				var uname string
				var gp int
				if uRows.Scan(&uid, &uname, &bal, &semiBal, &gp, &won) == nil {
					usersList = append(usersList, map[string]any{
						"user_id":           uid,
						"username":          uname,
						"balance":           toDollars(bal),
						"semi_demo_balance": toDollars(semiBal),
						"games_played":      gp,
						"total_won":         toDollars(won),
					})
				}
			}
		}
	}

	if containsString(perms, "manage_withdrawals") {
		pRows, err := s.pool.Query(
			ctx,
			`SELECT id, user_id, COALESCE(username, 'Игрок'), amount_cents, details, status
			 FROM withdrawals WHERE status = 'pending' ORDER BY id DESC LIMIT 30`,
		)
		if err == nil {
			defer pRows.Close()
			for pRows.Next() {
				var id, uid, amt int64
				var uname, details, status string
				if pRows.Scan(&id, &uid, &uname, &amt, &details, &status) == nil {
					pendingList = append(pendingList, map[string]any{
						"id":       id,
						"user_id":  uid,
						"username": uname,
						"amount":   toDollars(amt),
						"details":  details,
						"status":   status,
					})
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"permissions":         perms,
		"stats":               statsObj,
		"pending_withdrawals": pendingList,
		"users":               usersList,
	})
}

type adminBalanceReq struct {
	TargetUserID int64   `json:"target_user_id"`
	Amount       float64 `json:"amount"`
	Mode         string  `json:"mode"`
	BalanceType  string  `json:"balance_type"`
}

func (s *Server) handleAdminBalance(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	admin, _, err := s.requirePermission(ctx, r, "manage_balance")
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var req adminBalanceReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.TargetUserID <= 0 || math.IsNaN(req.Amount) || math.IsInf(req.Amount, 0) || req.Amount < 0 || req.Amount > 1000000 {
		writeError(w, http.StatusBadRequest, "Некорректные параметры изменения баланса")
		return
	}
	if req.Mode != "add" && req.Mode != "sub" && req.Mode != "set" {
		writeError(w, http.StatusBadRequest, "Некорректный режим изменения баланса")
		return
	}

	amountCents := toCents(req.Amount)
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer tx.Rollback(ctx)

	var cur int64
	isSemiEdit := req.BalanceType == "semi"
	if isSemiEdit {
		err = tx.QueryRow(ctx, `SELECT COALESCE(semi_demo_cents, 100000) FROM users WHERE user_id = $1 FOR UPDATE`, req.TargetUserID).Scan(&cur)
	} else {
		err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, req.TargetUserID).Scan(&cur)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "Игрок с таким ID не найден в базе")
		return
	}
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var newBal int64
	switch req.Mode {
	case "add":
		newBal = cur + amountCents
	case "sub":
		newBal = cur - amountCents
		if newBal < 0 {
			newBal = 0
		}
	case "set":
		newBal = amountCents
	}
	delta := newBal - cur

	balCol := "balance_cents"
	if isSemiEdit {
		balCol = "semi_demo_cents"
	}
	if _, err := tx.Exec(ctx, "UPDATE users SET "+balCol+" = $1 WHERE user_id = $2", newBal, req.TargetUserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if !isSemiEdit {
		if err := logTransaction(ctx, tx, req.TargetUserID, "admin_"+req.Mode, delta, newBal, fmt.Sprintf("by_staff:%d", admin.UserID)); err != nil {
		writeHandledError(w, err)
		return
	}
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

	s.logStaffAction(
		ctx,
		admin.UserID,
		admin.Username,
		"balance_"+req.Mode,
		req.TargetUserID,
		fmt.Sprintf("Сумма $%.2f: $%.2f → $%.2f", toDollars(amountCents), toDollars(cur), toDollars(newBal)),
	)

	writeJSON(w, http.StatusOK, map[string]any{
		"user_id": req.TargetUserID,
		"balance": toDollars(newBal),
	})
}

type adminWithdrawHandleReq struct {
	WDID   int64  `json:"wd_id"`
	Action string `json:"action"`
}

func (s *Server) handleAdminWithdraw(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	actor, _, err := s.requirePermission(ctx, r, "manage_withdrawals")
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var req adminWithdrawHandleReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.WDID <= 0 || (req.Action != "approve" && req.Action != "reject") {
		writeError(w, http.StatusBadRequest, "Некорректные параметры заявки")
		return
	}

	res, err := s.handleWithdrawalDecision(ctx, req.WDID, req.Action)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	s.logStaffAction(
		ctx,
		actor.UserID,
		actor.Username,
		"withdraw_"+req.Action,
		res.UserID,
		fmt.Sprintf("Заявка #%d на $%.2f (%s)", res.WDID, res.USD, req.Action),
	)

	s.runAsync(func() {
		s.tgSendMessage(res.UserID, res.UserMsg, "", nil)
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"wd_id":  req.WDID,
		"action": req.Action,
	})
}

func (s *Server) handleAdminStaffList(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if _, _, err := s.requirePermission(ctx, r, "manage_staff"); err != nil {
		writeHandledError(w, err)
		return
	}

	list := make([]map[string]any, 0)
	if s.cfg.AdminID != 0 {
		ownerName := "Владелец"
		var dbName string
		if s.pool.QueryRow(ctx, `SELECT COALESCE(username, '') FROM users WHERE user_id = $1`, s.cfg.AdminID).Scan(&dbName) == nil && dbName != "" {
			ownerName = dbName
		}
		list = append(list, map[string]any{
			"user_id":     s.cfg.AdminID,
			"username":    ownerName,
			"role_name":   "Владелец",
			"permissions": allAdminPermissions,
			"is_owner":    true,
		})
	}

	rows, err := s.pool.Query(
		ctx,
		`SELECT st.user_id, COALESCE(u.username, ''), st.role_name, st.permissions
		 FROM staff st
		 LEFT JOIN users u ON u.user_id = st.user_id
		 ORDER BY st.created_at ASC`,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer rows.Close()

	for rows.Next() {
		var uid int64
		var uname, roleName, permsRaw string
		if rows.Scan(&uid, &uname, &roleName, &permsRaw) != nil {
			continue
		}
		if s.isOwner(uid) {
			continue
		}
		var perms []string
		_ = json.Unmarshal([]byte(permsRaw), &perms)
		perms = sanitizePermissions(perms)
		if uname == "" {
			uname = fmt.Sprintf("ID %d", uid)
		}
		list = append(list, map[string]any{
			"user_id":     uid,
			"username":    uname,
			"role_name":   roleName,
			"permissions": perms,
			"is_owner":    false,
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"staff":           list,
		"all_permissions": allAdminPermissions,
	})
}

type adminStaffSaveReq struct {
	UserID      int64    `json:"user_id"`
	RoleName    string   `json:"role_name"`
	Permissions []string `json:"permissions"`
}

func (s *Server) handleAdminStaffSave(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	actor, actorPerms, err := s.requirePermission(ctx, r, "manage_staff")
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var req adminStaffSaveReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.UserID <= 0 {
		writeError(w, http.StatusBadRequest, "Укажите корректный Telegram ID")
		return
	}
	if s.isOwner(req.UserID) {
		writeError(w, http.StatusBadRequest, "Нельзя изменить права владельца")
		return
	}
	if !s.isOwner(actor.UserID) && req.UserID == actor.UserID {
		writeError(w, http.StatusForbidden, "Нельзя изменять собственные права доступа")
		return
	}
	roleName := strings.TrimSpace(req.RoleName)
	if roleName == "" {
		roleName = "Модератор"
	}
	runes := []rune(roleName)
	if len(runes) > 40 {
		roleName = string(runes[:40])
	}
	perms := sanitizePermissions(req.Permissions)
	if len(perms) == 0 {
		writeError(w, http.StatusBadRequest, "Выберите хотя бы одну функцию для сотрудника")
		return
	}
	if !s.isOwner(actor.UserID) {
		for _, p := range perms {
			if !containsString(actorPerms, p) {
				writeError(w, http.StatusForbidden, "Нельзя выдать право, которого нет у вас")
				return
			}
		}
	}
	permsJSON, _ := json.Marshal(perms)

	_, err = s.pool.Exec(
		ctx,
		`INSERT INTO staff (user_id, role_name, permissions, added_by)
		 VALUES ($1, $2, $3, $4)
		 ON CONFLICT (user_id) DO UPDATE SET
		     role_name = EXCLUDED.role_name,
		     permissions = EXCLUDED.permissions,
		     added_by = EXCLUDED.added_by`,
		req.UserID, roleName, string(permsJSON), actor.UserID,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	s.logStaffAction(
		ctx,
		actor.UserID,
		actor.Username,
		"staff_save",
		req.UserID,
		fmt.Sprintf("Роль: %s • Права: %s", roleName, strings.Join(perms, ", ")),
	)

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"user_id":     req.UserID,
		"role_name":   roleName,
		"permissions": perms,
	})
}

type adminStaffDeleteReq struct {
	UserID int64 `json:"user_id"`
}

func (s *Server) handleAdminStaffDelete(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	actor, _, err := s.requirePermission(ctx, r, "manage_staff")
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var req adminStaffDeleteReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	if req.UserID <= 0 {
		writeError(w, http.StatusBadRequest, "Укажите корректный Telegram ID")
		return
	}
	if s.isOwner(req.UserID) {
		writeError(w, http.StatusBadRequest, "Нельзя удалить владельца")
		return
	}
	if !s.isOwner(actor.UserID) && req.UserID == actor.UserID {
		writeError(w, http.StatusForbidden, "Нельзя удалить самого себя")
		return
	}

	if _, err := s.pool.Exec(ctx, `DELETE FROM staff WHERE user_id = $1`, req.UserID); err != nil {
		writeHandledError(w, err)
		return
	}

	s.logStaffAction(ctx, actor.UserID, actor.Username, "staff_delete", req.UserID, "Удалён из персонала")

	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user_id": req.UserID})
}


// ==================== ПАНЕЛЬ УПРАВЛЕНИЯ ГЛАВНОГО АДМИНА (OWNER + PIN) ====================

type ownerVerifyReq struct {
	Pin string `json:"pin"`
}

func (s *Server) handleOwnerVerify(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if !s.isOwner(u.UserID) {
		writeError(w, http.StatusForbidden, "Доступ только для главного администратора")
		return
	}

	var req ownerVerifyReq
	_ = decodeJSON(r, &req)
	pin := strings.TrimSpace(req.Pin)
	if pin == "" {
		pin = strings.TrimSpace(r.Header.Get("X-Owner-Pin"))
	}
	if err := s.verifyOwnerPinValue(u.UserID, pin); err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"settings": s.getSettings(),
	})
}

func (s *Server) handleOwnerGetSettings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if _, err := s.requireOwnerWithPin(ctx, r); err != nil {
		writeHandledError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"settings": s.getSettings(),
	})
}

func (s *Server) handleOwnerUpdateSettings(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	owner, err := s.requireOwnerWithPin(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	var req RuntimeSettings
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}

	if math.IsNaN(req.MaxBetUSD) || math.IsInf(req.MaxBetUSD, 0) || req.MaxBetUSD < 0.1 || req.MaxBetUSD > 1000000 {
		writeError(w, http.StatusBadRequest, "Макс. ставка должна быть от $0.10 до $1 000 000")
		return
	}
	if math.IsNaN(req.MaxWinUSD) || math.IsInf(req.MaxWinUSD, 0) || req.MaxWinUSD < 1.0 || req.MaxWinUSD > 10000000 {
		writeError(w, http.StatusBadRequest, "Макс. выигрыш должен быть от $1.00 до $10 000 000")
		return
	}
	if math.IsNaN(req.MinWithdrawUSD) || math.IsInf(req.MinWithdrawUSD, 0) || req.MinWithdrawUSD < 0.1 || req.MinWithdrawUSD > 100000 {
		writeError(w, http.StatusBadRequest, "Мин. вывод должен быть от $0.10 до $100 000")
		return
	}
	if req.MaxPendingWithdrawals < 1 || req.MaxPendingWithdrawals > 20 {
		writeError(w, http.StatusBadRequest, "Лимит активных заявок на вывод — от 1 до 20")
		return
	}

	if math.IsNaN(req.MinBetUSD) || math.IsInf(req.MinBetUSD, 0) || req.MinBetUSD < 0.1 || req.MinBetUSD > 100.0 {
		req.MinBetUSD = 0.10
	}
	req.MinBetUSD = round2(req.MinBetUSD)
	req.AnnouncementText = strings.TrimSpace(req.AnnouncementText)
	if len([]rune(req.AnnouncementText)) > 140 {
		req.AnnouncementText = string([]rune(req.AnnouncementText)[:140])
	}
	req.MaxBetUSD = round2(req.MaxBetUSD)
	req.MaxWinUSD = round2(req.MaxWinUSD)
	req.MinWithdrawUSD = round2(req.MinWithdrawUSD)

	if err := s.saveRuntimeSettings(ctx, req); err != nil {
		writeHandledError(w, err)
		return
	}

	summary := fmt.Sprintf(
		"MaxBet:%v($%.2f) • MaxWin:%v($%.2f) • Выводы:%v(мин $%.2f, лимит %d) • Техработы:%v",
		req.MaxBetEnabled, req.MaxBetUSD,
		req.MaxWinEnabled, req.MaxWinUSD,
		req.WithdrawalsEnabled, req.MinWithdrawUSD, req.MaxPendingWithdrawals,
		req.MaintenanceMode,
	) + fmt.Sprintf(" • МинСтавка:$%.2f • МемЗвук:%v • BonusBuy:%v • PvP:%v • HardEdge50:%v", req.MinBetUSD, req.ZeroSoundEnabled, req.BonusBuyEnabled, req.PvPEnabled, req.HardEdgeMode)
	s.logStaffAction(ctx, owner.UserID, owner.Username, "settings_update", 0, summary)

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"settings": s.getSettings(),
	})
}

func (s *Server) handleOwnerAuditLogs(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if _, err := s.requireOwnerWithPin(ctx, r); err != nil {
		writeHandledError(w, err)
		return
	}

	rows, err := s.pool.Query(
		ctx,
		`SELECT id, actor_id, actor_name, action, target_id, details, created_at
		 FROM staff_audit_logs
		 ORDER BY id DESC
		 LIMIT 100`,
	)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	defer rows.Close()

	logs := make([]map[string]any, 0, 50)
	for rows.Next() {
		var id, actorID, targetID int64
		var actorName, action, details string
		var createdAt time.Time
		if rows.Scan(&id, &actorID, &actorName, &action, &targetID, &details, &createdAt) != nil {
			continue
		}
		logs = append(logs, map[string]any{
			"id":         id,
			"actor_id":   actorID,
			"actor_name": actorName,
			"action":     action,
			"target_id":  targetID,
			"details":    details,
			"created_at": createdAt.Format("02.01 15:04:05"),
		})
	}

	writeJSON(w, http.StatusOK, map[string]any{"logs": logs})
}


// ==================== ЖИВАЯ ЛЕНТА ПОСЛЕДНИХ ИГР (ДЛЯ ВСЕХ ИГРОКОВ) ====================

func (s *Server) handleLiveFeed(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid, err := s.authUserIDOnly(r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("live_feed", uid, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	if !s.getSettings().LiveFeedEnabled {
		writeJSON(w, http.StatusOK, map[string]any{"enabled": false, "items": []any{}})
		return
	}
	rows, err := s.pool.Query(
		ctx,
		`SELECT t.id, COALESCE(u.username, 'Игрок'), t.kind, t.amount_cents, t.meta, t.created_at
		 FROM transactions t
		 LEFT JOIN users u ON u.user_id = t.user_id
		 WHERE t.kind LIKE 'play_%' OR t.kind IN ('skin_case', 'skin_upgrade', 'win')
		 ORDER BY t.id DESC
		 LIMIT 18`,
	)
	if err != nil {
		writeJSON(w, http.StatusOK, map[string]any{"enabled": true, "items": []any{}})
		return
	}
	defer rows.Close()

	items := make([]map[string]any, 0, 18)
	for rows.Next() {
		var id, amt int64
		var uname, kind, meta string
		var ts time.Time
		if rows.Scan(&id, &uname, &kind, &amt, &meta, &ts) == nil {
			game := strings.TrimPrefix(kind, "play_")
			items = append(items, map[string]any{
				"id":       id,
				"username": uname,
				"game":     game,
				"net":      toDollars(amt),
				"meta":     meta,
				"time":     ts.Format("15:04:05"),
			})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"enabled": true, "items": items})
}
