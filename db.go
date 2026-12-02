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
	SemiDemoCents     int64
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

type RuntimeSettings struct {
	MaxBetEnabled         bool    `json:"max_bet_enabled"`
	MaxBetUSD             float64 `json:"max_bet_usd"`
	MaxBetCents           int64   `json:"-"`
	MinBetUSD             float64 `json:"min_bet_usd"`
	MinBetCents           int64   `json:"-"`
	MaxWinEnabled         bool    `json:"max_win_enabled"`
	MaxWinUSD             float64 `json:"max_win_usd"`
	MaxWinCents           int64   `json:"-"`
	WithdrawalsEnabled    bool    `json:"withdrawals_enabled"`
	MinWithdrawUSD        float64 `json:"min_withdraw_usd"`
	MaxPendingWithdrawals int     `json:"max_pending_withdrawals"`
	MaintenanceMode       bool    `json:"maintenance_mode"`
	ZeroSoundEnabled      bool    `json:"zero_sound_enabled"`
	BonusBuyEnabled       bool    `json:"bonus_buy_enabled"`
	PvPEnabled            bool    `json:"pvp_enabled"`
	AnnouncementText      string  `json:"announcement_text"`
	LiveFeedEnabled       bool    `json:"live_feed_enabled"`
	HardEdgeMode          bool    `json:"hard_edge_mode"`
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
		`CREATE TABLE IF NOT EXISTS chicken_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			difficulty TEXT NOT NULL,
			step INTEGER NOT NULL DEFAULT 0,
			crash_step INTEGER NOT NULL,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS cryptomines_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			mines_count INTEGER NOT NULL,
			mines TEXT NOT NULL,
			revealed TEXT NOT NULL DEFAULT '[]',
			multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS cryptomerge_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			tier INTEGER NOT NULL DEFAULT 1,
			multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS penalty_games (
			user_id BIGINT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			step INTEGER NOT NULL DEFAULT 0,
			max_steps INTEGER NOT NULL DEFAULT 5,
			multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
			history TEXT NOT NULL DEFAULT '[]',
			active INTEGER NOT NULL DEFAULT 1
		);`,
		`CREATE TABLE IF NOT EXISTS pvp_rooms (
			id BIGSERIAL PRIMARY KEY,
			game_type TEXT NOT NULL,
			creator_id BIGINT NOT NULL,
			creator_name TEXT NOT NULL DEFAULT 'Игрок',
			opponent_id BIGINT NOT NULL DEFAULT 0,
			opponent_name TEXT NOT NULL DEFAULT '',
			bet_cents BIGINT NOT NULL CHECK (bet_cents > 0),
			winner_id BIGINT NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'open',
			result_detail TEXT NOT NULL DEFAULT '',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`CREATE INDEX IF NOT EXISTS idx_pvp_rooms_status ON pvp_rooms (status, id DESC);`,
		`CREATE TABLE IF NOT EXISTS staff (
			user_id BIGINT PRIMARY KEY,
			role_name TEXT NOT NULL DEFAULT 'Модератор',
			permissions TEXT NOT NULL DEFAULT '[]',
			added_by BIGINT NOT NULL DEFAULT 0,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`CREATE TABLE IF NOT EXISTS casino_settings (
			id INTEGER PRIMARY KEY CHECK (id = 1),
			max_bet_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			max_bet_usd DOUBLE PRECISION NOT NULL DEFAULT 100.0,
			max_win_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			max_win_usd DOUBLE PRECISION NOT NULL DEFAULT 1000.0,
			withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			min_withdraw_usd DOUBLE PRECISION NOT NULL DEFAULT 1.0,
			max_pending_withdrawals INTEGER NOT NULL DEFAULT 2,
			maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
			min_bet_usd DOUBLE PRECISION NOT NULL DEFAULT 0.10,
			zero_sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			bonus_buy_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			pvp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
			announcement_text TEXT NOT NULL DEFAULT '',
			updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS min_bet_usd DOUBLE PRECISION NOT NULL DEFAULT 0.10;`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS zero_sound_enabled BOOLEAN NOT NULL DEFAULT TRUE;`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS bonus_buy_enabled BOOLEAN NOT NULL DEFAULT TRUE;`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS pvp_enabled BOOLEAN NOT NULL DEFAULT TRUE;`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS announcement_text TEXT NOT NULL DEFAULT '';`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS live_feed_enabled BOOLEAN NOT NULL DEFAULT TRUE;`,
		`ALTER TABLE casino_settings ADD COLUMN IF NOT EXISTS hard_edge_mode BOOLEAN NOT NULL DEFAULT FALSE;`,
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS semi_demo_cents BIGINT NOT NULL DEFAULT 100000;`,
		`CREATE TABLE IF NOT EXISTS user_skins (
			id BIGSERIAL PRIMARY KEY,
			user_id BIGINT NOT NULL,
			case_id TEXT NOT NULL,
			skin_id TEXT NOT NULL,
			skin_name TEXT NOT NULL,
			weapon TEXT NOT NULL,
			rarity TEXT NOT NULL,
			price_cents BIGINT NOT NULL,
			is_semi BOOLEAN NOT NULL DEFAULT FALSE,
			status TEXT NOT NULL DEFAULT 'owned',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
		);`,
		`CREATE INDEX IF NOT EXISTS idx_user_skins_owner ON user_skins (user_id, is_semi, status, id DESC);`,
		`CREATE TABLE IF NOT EXISTS staff_audit_logs (
			id BIGSERIAL PRIMARY KEY,
			actor_id BIGINT NOT NULL,
			actor_name TEXT NOT NULL DEFAULT '',
			action TEXT NOT NULL,
			target_id BIGINT NOT NULL DEFAULT 0,
			details TEXT NOT NULL DEFAULT '',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
		`CREATE INDEX IF NOT EXISTS idx_staff_audit_id ON staff_audit_logs (id DESC);`,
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


type playModeCtxKey struct{}

func withSemiMode(ctx context.Context, semi bool) context.Context {
	return context.WithValue(ctx, playModeCtxKey{}, semi)
}

func isSemiMode(ctx context.Context) bool {
	v, _ := ctx.Value(playModeCtxKey{}).(bool)
	return v
}

func (s *Server) settleInstantGame(ctx context.Context, userID, betCents, winCents int64, gameName string, gamesInc int) (int64, int64, error) {
	if isSemiMode(ctx) {
		if err := s.checkMaintenance(ctx, userID); err != nil {
			return 0, 0, err
		}
		if err := s.limiter.Allow("play", userID, 45, 10*time.Second); err != nil {
			return 0, 0, err
		}
		cappedWin := s.capWin(winCents)
		var semiAfter int64
		err := s.pool.QueryRow(
			ctx,
			`UPDATE users SET semi_demo_cents = semi_demo_cents - $1 + $2
			 WHERE user_id = $3 AND semi_demo_cents >= $1
			 RETURNING semi_demo_cents`,
			betCents, cappedWin, userID,
		).Scan(&semiAfter)
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, 0, newAPIError(http.StatusBadRequest, "Недостаточно средств на Полу-Демо балансе")
		}
		if err != nil {
			return 0, 0, err
		}
		return semiAfter, cappedWin, nil
	}
	if err := s.checkMaintenance(ctx, userID); err != nil {
		return 0, 0, err
	}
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


func (s *Server) defaultRuntimeSettings() RuntimeSettings {
	return RuntimeSettings{
		MaxBetEnabled:         true,
		MaxBetUSD:             s.cfg.MaxBetUSD,
		MinBetUSD:             0.10,
		MinBetCents:           10,
		ZeroSoundEnabled:      true,
		BonusBuyEnabled:       true,
		PvPEnabled:            true,
		AnnouncementText:      "",
		LiveFeedEnabled:       true,
		MaxBetCents:           s.cfg.MaxBetCents,
		MaxWinEnabled:         true,
		MaxWinUSD:             s.cfg.MaxWinUSD,
		MaxWinCents:           s.cfg.MaxWinCents,
		WithdrawalsEnabled:    true,
		MinWithdrawUSD:        1.0,
		MaxPendingWithdrawals: s.cfg.MaxPendingWithdrawals,
		MaintenanceMode:       false,
	}
}

func (s *Server) getSettings() RuntimeSettings {
	s.settingsMu.RLock()
	st := s.settings
	s.settingsMu.RUnlock()
	return st
}

func (s *Server) setSettings(st RuntimeSettings) {
	st.MaxBetCents = toCents(st.MaxBetUSD)
	if st.MinBetUSD < 0.10 {
		st.MinBetUSD = 0.10
	}
	st.MinBetCents = toCents(st.MinBetUSD)
	st.MaxWinCents = toCents(st.MaxWinUSD)
	s.settingsMu.Lock()
	s.settings = st
	s.settingsMu.Unlock()
}

func (s *Server) loadRuntimeSettings(ctx context.Context) {
	def := s.defaultRuntimeSettings()
	_, _ = s.pool.Exec(
		ctx,
		`INSERT INTO casino_settings (id, max_bet_enabled, max_bet_usd, max_win_enabled, max_win_usd, withdrawals_enabled, min_withdraw_usd, max_pending_withdrawals, maintenance_mode)
		 VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8)
		 ON CONFLICT (id) DO NOTHING`,
		def.MaxBetEnabled, def.MaxBetUSD, def.MaxWinEnabled, def.MaxWinUSD,
		def.WithdrawalsEnabled, def.MinWithdrawUSD, def.MaxPendingWithdrawals, def.MaintenanceMode,
	)

	var st RuntimeSettings
	err := s.pool.QueryRow(
		ctx,
		`SELECT max_bet_enabled, max_bet_usd, min_bet_usd, max_win_enabled, max_win_usd,
		        withdrawals_enabled, min_withdraw_usd, max_pending_withdrawals, maintenance_mode,
		        zero_sound_enabled, bonus_buy_enabled, pvp_enabled, announcement_text, live_feed_enabled, hard_edge_mode
		 FROM casino_settings WHERE id = 1`,
	).Scan(
		&st.MaxBetEnabled, &st.MaxBetUSD, &st.MinBetUSD, &st.MaxWinEnabled, &st.MaxWinUSD,
		&st.WithdrawalsEnabled, &st.MinWithdrawUSD, &st.MaxPendingWithdrawals, &st.MaintenanceMode,
		&st.ZeroSoundEnabled, &st.BonusBuyEnabled, &st.PvPEnabled, &st.AnnouncementText, &st.LiveFeedEnabled, &st.HardEdgeMode,
	)
	if err != nil {
		log.Printf("[WARN] loadRuntimeSettings fallback to defaults: %v", err)
		s.setSettings(def)
		return
	}
	s.setSettings(st)
}

func (s *Server) saveRuntimeSettings(ctx context.Context, st RuntimeSettings) error {
	_, err := s.pool.Exec(
		ctx,
		`INSERT INTO casino_settings (id, max_bet_enabled, max_bet_usd, min_bet_usd, max_win_enabled, max_win_usd, withdrawals_enabled, min_withdraw_usd, max_pending_withdrawals, maintenance_mode, zero_sound_enabled, bonus_buy_enabled, pvp_enabled, announcement_text, live_feed_enabled, hard_edge_mode, updated_at)
		 VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, CURRENT_TIMESTAMP)
		 ON CONFLICT (id) DO UPDATE SET
		     max_bet_enabled = EXCLUDED.max_bet_enabled,
		     max_bet_usd = EXCLUDED.max_bet_usd,
		     min_bet_usd = EXCLUDED.min_bet_usd,
		     max_win_enabled = EXCLUDED.max_win_enabled,
		     max_win_usd = EXCLUDED.max_win_usd,
		     withdrawals_enabled = EXCLUDED.withdrawals_enabled,
		     min_withdraw_usd = EXCLUDED.min_withdraw_usd,
		     max_pending_withdrawals = EXCLUDED.max_pending_withdrawals,
		     maintenance_mode = EXCLUDED.maintenance_mode,
		     zero_sound_enabled = EXCLUDED.zero_sound_enabled,
		     bonus_buy_enabled = EXCLUDED.bonus_buy_enabled,
		     pvp_enabled = EXCLUDED.pvp_enabled,
		     announcement_text = EXCLUDED.announcement_text,
		     live_feed_enabled = EXCLUDED.live_feed_enabled,
		     hard_edge_mode = EXCLUDED.hard_edge_mode,
		     updated_at = CURRENT_TIMESTAMP`,
		st.MaxBetEnabled, st.MaxBetUSD, st.MinBetUSD, st.MaxWinEnabled, st.MaxWinUSD,
		st.WithdrawalsEnabled, st.MinWithdrawUSD, st.MaxPendingWithdrawals, st.MaintenanceMode,
		st.ZeroSoundEnabled, st.BonusBuyEnabled, st.PvPEnabled, st.AnnouncementText, st.LiveFeedEnabled, st.HardEdgeMode,
	)
	if err != nil {
		return err
	}
	s.setSettings(st)
	return nil
}

func (s *Server) logStaffAction(ctx context.Context, actorID int64, actorName, action string, targetID int64, details string) {
	if actorName == "" {
		actorName = fmt.Sprintf("ID %d", actorID)
	}
	if _, err := s.pool.Exec(
		ctx,
		`INSERT INTO staff_audit_logs (actor_id, actor_name, action, target_id, details)
		 VALUES ($1, $2, $3, $4, $5)`,
		actorID, actorName, action, targetID, details,
	); err != nil {
		log.Printf("[WARN] logStaffAction(%s, actor=%d): %v", action, actorID, err)
	}
}
