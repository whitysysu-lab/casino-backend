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
			potCents := s.capWin(int64(math.Round(float64(betCents) * mult)))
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
			potCents := s.capWin(int64(math.Round(float64(betCents) * mult)))
			activeTower = map[string]any{
				"bet":           toDollars(betCents),
				"difficulty":    diff,
				"floor":         floor,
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

	writeJSON(w, http.StatusOK, map[string]any{
		"user_id":          uid,
		"username":         freshUser.Username,
		"balance":          toDollars(freshUser.BalanceCents),
		"games_played":     freshUser.GamesPlayed,
		"total_won":        toDollars(freshUser.TotalWonCents),
		"hilo_card":        hiloCard,
		"limits":           map[string]float64{"max_bet": s.cfg.MaxBetUSD, "max_win": s.cfg.MaxWinUSD},
		"active_mines":     activeMines,
		"active_crash":     activeCrash,
		"active_tower":     activeTower,
		"active_blackjack": activeBJ,
		"withdrawals":      withdrawals,
		"is_admin":         s.cfg.AdminID != 0 && uid == s.cfg.AdminID,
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
	if math.IsNaN(req.Amount) || math.IsInf(req.Amount, 0) || req.Amount < 1.0 || req.Amount > 100000.0 {
		writeError(w, http.StatusBadRequest, "Минимальная сумма вывода — $1.00")
		return
	}
	details := strings.TrimSpace(req.Details)
	if len([]rune(details)) < 3 || len([]rune(details)) > 200 {
		writeError(w, http.StatusBadRequest, "Укажите реквизиты (от 3 до 200 символов)")
		return
	}

	amountCents := toCents(req.Amount)
	if amountCents < 100 {
		writeError(w, http.StatusBadRequest, "Минимальная сумма вывода — $1.00")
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
	if pendingCnt >= s.cfg.MaxPendingWithdrawals {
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
	Stars int `json:"stars"`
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

	invoiceURL, err := s.createStarsInvoiceLink(ctx, u.UserID, req.Stars)
	if err != nil {
		writeHandledError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"invoice_url": invoiceURL})
}

// ==================== АДМИН-ПАНЕЛЬ ====================

func (s *Server) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	if _, err := s.requireAdmin(ctx, r); err != nil {
		writeHandledError(w, err)
		return
	}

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

	pendingList := make([]map[string]any, 0)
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

	usersList := make([]map[string]any, 0)
	uRows, err := s.pool.Query(
		ctx,
		`SELECT user_id, COALESCE(username, 'Игрок'), balance_cents, games_played, total_won_cents
		 FROM users ORDER BY balance_cents DESC LIMIT 50`,
	)
	if err == nil {
		defer uRows.Close()
		for uRows.Next() {
			var uid, bal, won int64
			var uname string
			var gp int
			if uRows.Scan(&uid, &uname, &bal, &gp, &won) == nil {
				usersList = append(usersList, map[string]any{
					"user_id":      uid,
					"username":     uname,
					"balance":      toDollars(bal),
					"games_played": gp,
					"total_won":    toDollars(won),
				})
			}
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"stats": map[string]any{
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
		},
		"pending_withdrawals": pendingList,
		"users":               usersList,
	})
}

type adminBalanceReq struct {
	TargetUserID int64   `json:"target_user_id"`
	Amount       float64 `json:"amount"`
	Mode         string  `json:"mode"`
}

func (s *Server) handleAdminBalance(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	admin, err := s.requireAdmin(ctx, r)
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
	err = tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, req.TargetUserID).Scan(&cur)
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

	if _, err := tx.Exec(ctx, `UPDATE users SET balance_cents = $1 WHERE user_id = $2`, newBal, req.TargetUserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := logTransaction(ctx, tx, req.TargetUserID, "admin_"+req.Mode, delta, newBal, fmt.Sprintf("by_admin:%d", admin.UserID)); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		writeHandledError(w, err)
		return
	}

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
	if _, err := s.requireAdmin(ctx, r); err != nil {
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

	s.runAsync(func() {
		s.tgSendMessage(res.UserID, res.UserMsg, "", nil)
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":     true,
		"wd_id":  req.WDID,
		"action": req.Action,
	})
}
