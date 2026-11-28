package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type User struct {
	UserID            int64
	Username          string
	BalanceCents      int64
	GamesPlayed       int
	TotalWageredCents int64
	TotalWonCents     int64
	HiloCard          int
}

type WithdrawalDecision struct {
	WDID        int64
	UserID      int64
	AmountCents int64
	USD         float64
	Action      string
	StatusText  string
	UserMsg     string
}

func initDB(ctx context.Context, dbURL string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(dbURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	cfg.MinConns = 1
	cfg.MaxConns = 8
	cfg.MaxConnIdleTime = 4 * time.Minute
	cfg.MaxConnLifetime = 30 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create pgx pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping PostgreSQL: %w", err)
	}

	migrations := []string{
		`CREATE TABLE IF NOT EXISTS users (
			user_id BIGINT PRIMARY KEY,
			username TEXT,
			balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
			games_played INTEGER NOT NULL DEFAULT 0,
			total_wagered_cents BIGINT NOT NULL DEFAULT 0,
			total_won_cents BIGINT NOT NULL DEFAULT 0,
			hilo_card INTEGER NOT NULL DEFAULT 7
		);`,
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS total_wagered_cents BIGINT NOT NULL DEFAULT 0;`,
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS hilo_card INTEGER NOT NULL DEFAULT 7;`,
		`CREATE TABLE IF NOT EXISTS mines_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			mines_count INTEGER NOT NULL CHECK (mines_count BETWEEN 1 AND 24),
			mines_positions TEXT NOT NULL,
			revealed TEXT NOT NULL,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS crash_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			crash_point DOUBLE PRECISION NOT NULL,
			auto_cashout DOUBLE PRECISION NOT NULL DEFAULT 0,
			started_at DOUBLE PRECISION NOT NULL,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS tower_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			difficulty TEXT NOT NULL,
			traps TEXT NOT NULL,
			floor INTEGER NOT NULL DEFAULT 0,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS blackjack_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			deck TEXT NOT NULL,
			player_hand TEXT NOT NULL,
			dealer_hand TEXT NOT NULL,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS withdrawals (
			id SERIAL PRIMARY KEY,
			user_id BIGINT NOT NULL,
			username TEXT,
			amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
			details TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`CREATE TABLE IF NOT EXISTS payments (
			id SERIAL PRIMARY KEY,
			charge_id TEXT UNIQUE NOT NULL,
			user_id BIGINT NOT NULL,
			stars INTEGER NOT NULL CHECK (stars > 0),
			amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`CREATE TABLE IF NOT EXISTS transactions (
			id BIGSERIAL PRIMARY KEY,
			user_id BIGINT NOT NULL,
			kind TEXT NOT NULL,
			amount_cents BIGINT NOT NULL,
			balance_after_cents BIGINT NOT NULL,
			meta TEXT,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`DO $$
		BEGIN
			IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_balance_non_negative') THEN
				ALTER TABLE users ADD CONSTRAINT users_balance_non_negative CHECK (balance_cents >= 0) NOT VALID;
			END IF;
			IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'withdrawals_amount_positive') THEN
				ALTER TABLE withdrawals ADD CONSTRAINT withdrawals_amount_positive CHECK (amount_cents > 0) NOT VALID;
			END IF;
			IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_amount_positive') THEN
				ALTER TABLE payments ADD CONSTRAINT payments_amount_positive CHECK (amount_cents > 0 AND stars > 0) NOT VALID;
			END IF;
		END $$;`,
		`CREATE INDEX IF NOT EXISTS idx_withdrawals_user_status ON withdrawals (user_id, status);`,
		`CREATE INDEX IF NOT EXISTS idx_withdrawals_status_id ON withdrawals (status, id DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments (user_id);`,
		`CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions (user_id, id DESC);`,
		`CREATE INDEX IF NOT EXISTS idx_users_leaderboard ON users (total_won_cents DESC, balance_cents DESC);`,
	}

	for _, q := range migrations {
		if _, err := pool.Exec(ctx, q); err != nil {
			pool.Close()
			return nil, fmt.Errorf("run migration: %w", err)
		}
	}

	log.Println("[INFO] PostgreSQL pool initialized and schema verified")
	return pool, nil
}

func logTransaction(ctx context.Context, tx pgx.Tx, userID int64, kind string, amountCents, balanceAfter int64, meta string) error {
	_, err := tx.Exec(
		ctx,
		`INSERT INTO transactions (user_id, kind, amount_cents, balance_after_cents, meta)
		 VALUES ($1, $2, $3, $4, $5)`,
		userID, kind, amountCents, balanceAfter, meta,
	)
	return err
}

func (s *Server) settleInstantGame(ctx context.Context, userID, betCents, winCents int64, gameName string, gamesInc int) (int64, int64, error) {
	if err := s.limiter.Allow("play", userID, 45, 10*time.Second); err != nil {
		return 0, 0, err
	}
	if gamesInc < 1 {
		gamesInc = 1
	}
	cappedWin := s.capWin(winCents)
	netCents := cappedWin - betCents
	meta := fmt.Sprintf("%s:bet=%d:win=%d:n=%d", gameName, betCents, cappedWin, gamesInc)

	var balanceAfter int64
	err := s.pool.QueryRow(
		ctx,
		`WITH updated AS (
			UPDATE users
			SET balance_cents = balance_cents - $1 + $2,
				games_played = games_played + $7,
				total_wagered_cents = total_wagered_cents + $1,
				total_won_cents = total_won_cents + $2
			WHERE user_id = $3 AND balance_cents >= $1
			RETURNING balance_cents
		)
		INSERT INTO transactions (user_id, kind, amount_cents, balance_after_cents, meta)
		SELECT $3, $4, $5, balance_cents, $6 FROM updated
		RETURNING balance_after_cents`,
		betCents, cappedWin, userID, "play_"+gameName, netCents, meta, gamesInc,
	).Scan(&balanceAfter)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, 0, newAPIError(http.StatusBadRequest, "Недостаточно средств. Пополните баланс в Кассе!")
	}
	if err != nil {
		log.Printf("[ERROR] settleInstantGame(%s, uid=%d): %v", gameName, userID, err)
		return 0, 0, newAPIError(http.StatusInternalServerError, "Ошибка обработки ставки")
	}
	return balanceAfter, cappedWin, nil
}

func (s *Server) handleWithdrawalDecision(ctx context.Context, wdID int64, action string) (*WithdrawalDecision, error) {
	if action != "approve" && action != "reject" {
		return nil, newAPIError(http.StatusBadRequest, "Некорректное действие")
	}
	newStatus := "approved"
	if action == "reject" {
		newStatus = "rejected"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var userID, amountCents int64
	var status string
	err = tx.QueryRow(
		ctx,
		`SELECT user_id, amount_cents, status FROM withdrawals WHERE id = $1 FOR UPDATE`,
		wdID,
	).Scan(&userID, &amountCents, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, newAPIError(http.StatusNotFound, "Заявка не найдена")
	}
	if err != nil {
		return nil, err
	}
	if status != "pending" {
		return nil, newAPIError(http.StatusBadRequest, "Заявка уже обработана")
	}

	if _, err := tx.Exec(ctx, `UPDATE withdrawals SET status = $1 WHERE id = $2`, newStatus, wdID); err != nil {
		return nil, err
	}

	usd := toDollars(amountCents)
	var statusText, userMsg string
	if action == "approve" {
		statusText = "✅ ОДОБРЕНО (выплачено)"
		userMsg = fmt.Sprintf("✅ Ваша заявка на вывод #%d ($%.2f) одобрена и выплачена!", wdID, usd)
	} else {
		var newBal int64
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents + $1 WHERE user_id = $2 RETURNING balance_cents`,
			amountCents, userID,
		).Scan(&newBal)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if err == nil {
			if err := logTransaction(ctx, tx, userID, "withdraw_refund", amountCents, newBal, fmt.Sprintf("wd:%d", wdID)); err != nil {
				return nil, err
			}
		}
		statusText = "❌ ОТКЛОНЕНО (средства возвращены)"
		userMsg = fmt.Sprintf("❌ Ваша заявка на вывод #%d ($%.2f) отклонена. Средства возвращены на баланс.", wdID, usd)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &WithdrawalDecision{
		WDID:        wdID,
		UserID:      userID,
		AmountCents: amountCents,
		USD:         usd,
		Action:      action,
		StatusText:  statusText,
		UserMsg:     userMsg,
	}, nil
}
