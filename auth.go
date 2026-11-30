package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
)

type rateKey struct {
	scope  string
	userID int64
}

type RateLimiter struct {
	mu        sync.Mutex
	buckets   map[rateKey][]time.Time
	lastPrune time.Time
}

func newRateLimiter() *RateLimiter {
	return &RateLimiter{
		buckets: make(map[rateKey][]time.Time),
	}
}

func (rl *RateLimiter) Allow(scope string, userID int64, limit int, window time.Duration) error {
	now := time.Now()
	rl.mu.Lock()
	defer rl.mu.Unlock()

	if len(rl.buckets) > 500 && now.Sub(rl.lastPrune) > time.Minute {
		rl.lastPrune = now
		for k, times := range rl.buckets {
			if len(times) == 0 || now.Sub(times[len(times)-1]) > 2*time.Minute {
				delete(rl.buckets, k)
			}
		}
	}

	key := rateKey{scope: scope, userID: userID}
	q := rl.buckets[key]
	cutoff := now.Add(-window)
	start := 0
	for start < len(q) && q[start].Before(cutoff) {
		start++
	}
	if start > 0 {
		q = append([]time.Time(nil), q[start:]...)
	}
	if len(q) >= limit {
		rl.buckets[key] = q
		return newAPIError(http.StatusTooManyRequests, "Слишком много запросов. Подождите пару секунд.")
	}
	q = append(q, now)
	rl.buckets[key] = q
	return nil
}

type tgWebAppUser struct {
	ID        int64  `json:"id"`
	FirstName string `json:"first_name"`
	Username  string `json:"username"`
}

func (s *Server) verifyTelegramInitData(initData string) (*tgWebAppUser, error) {
	parsed, err := url.ParseQuery(initData)
	if err != nil {
		return nil, newAPIError(http.StatusUnauthorized, "Malformed initData")
	}

	receivedHash := parsed.Get("hash")
	if receivedHash == "" {
		return nil, newAPIError(http.StatusUnauthorized, "Missing hash")
	}

	keys := make([]string, 0, len(parsed))
	for k := range parsed {
		if k == "hash" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)

	var sb strings.Builder
	for i, k := range keys {
		if i > 0 {
			sb.WriteByte('\n')
		}
		sb.WriteString(k)
		sb.WriteByte('=')
		sb.WriteString(parsed.Get(k))
	}

	secretMAC := hmac.New(sha256.New, []byte("WebAppData"))
	secretMAC.Write([]byte(s.cfg.BotToken))
	secretKey := secretMAC.Sum(nil)

	calcMAC := hmac.New(sha256.New, secretKey)
	calcMAC.Write([]byte(sb.String()))
	calculatedHash := hex.EncodeToString(calcMAC.Sum(nil))

	if !hmac.Equal([]byte(calculatedHash), []byte(receivedHash)) {
		return nil, newAPIError(http.StatusUnauthorized, "Invalid Telegram signature")
	}

	rawAuthDate := parsed.Get("auth_date")
	authDate, err := strconv.ParseInt(rawAuthDate, 10, 64)
	if err != nil || authDate <= 0 {
		return nil, newAPIError(http.StatusUnauthorized, "Missing auth_date")
	}
	now := time.Now().Unix()
	if now-authDate > s.cfg.InitDataMaxAge || authDate-now > 300 {
		return nil, newAPIError(http.StatusUnauthorized, "Сессия Telegram устарела. Переоткройте приложение.")
	}

	userRaw := parsed.Get("user")
	if userRaw == "" {
		return nil, newAPIError(http.StatusUnauthorized, "Missing user data")
	}
	var tgUser tgWebAppUser
	if err := json.Unmarshal([]byte(userRaw), &tgUser); err != nil || tgUser.ID == 0 {
		return nil, newAPIError(http.StatusUnauthorized, "Invalid user payload")
	}
	return &tgUser, nil
}

func (s *Server) getCurrentUser(ctx context.Context, r *http.Request) (*User, error) {
	initData := r.Header.Get("X-Telegram-Init-Data")
	var userID int64
	var username string

	if initData != "" {
		tgUser, err := s.verifyTelegramInitData(initData)
		if err != nil {
			return nil, err
		}
		userID = tgUser.ID
		username = tgUser.FirstName
		if username == "" {
			username = tgUser.Username
		}
		if username == "" {
			username = "Игрок"
		}
	} else if s.cfg.DevMode {
		userID = 123456789
		username = "DevPlayer"
	} else {
		return nil, newAPIError(http.StatusUnauthorized, "Telegram auth required")
	}

	u, err := s.fetchUserByID(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		initialCard := cryptoRandInt(11) + 3
		_, insErr := s.pool.Exec(
			ctx,
			`INSERT INTO users (user_id, username, balance_cents, games_played, total_wagered_cents, total_won_cents, hilo_card)
			 VALUES ($1, $2, 0, 0, 0, 0, $3)
			 ON CONFLICT (user_id) DO NOTHING`,
			userID, username, initialCard,
		)
		if insErr != nil {
			return nil, insErr
		}
		u, err = s.fetchUserByID(ctx, userID)
		if err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	} else if u.Username != username {
		_, _ = s.pool.Exec(ctx, `UPDATE users SET username = $1 WHERE user_id = $2`, username, userID)
		u.Username = username
	}
	return u, nil
}

func (s *Server) fetchUserByID(ctx context.Context, userID int64) (*User, error) {
	var u User
	err := s.pool.QueryRow(
		ctx,
		`SELECT user_id, COALESCE(username, 'Игрок'), balance_cents, COALESCE(semi_demo_cents, 100000), games_played, total_wagered_cents, total_won_cents, COALESCE(hilo_card, 7)
		 FROM users WHERE user_id = $1`,
		userID,
	).Scan(&u.UserID, &u.Username, &u.BalanceCents, &u.SemiDemoCents, &u.GamesPlayed, &u.TotalWageredCents, &u.TotalWonCents, &u.HiloCard)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// authUserIDOnly verifies Telegram HMAC without hitting PostgreSQL (ultra-fast path for Crash).
func (s *Server) authUserIDOnly(r *http.Request) (int64, error) {
	initData := r.Header.Get("X-Telegram-Init-Data")
	if initData != "" {
		tgUser, err := s.verifyTelegramInitData(initData)
		if err != nil {
			return 0, err
		}
		return tgUser.ID, nil
	}
	if s.cfg.DevMode {
		return 123456789, nil
	}
	return 0, newAPIError(http.StatusUnauthorized, "Telegram auth required")
}

var allAdminPermissions = []string{
	"view_stats",
	"manage_balance",
	"manage_withdrawals",
	"manage_staff",
}

func isValidPermission(p string) bool {
	for _, ap := range allAdminPermissions {
		if ap == p {
			return true
		}
	}
	return false
}

func sanitizePermissions(perms []string) []string {
	seen := make(map[string]bool, len(perms))
	out := make([]string, 0, len(perms))
	for _, p := range perms {
		p = strings.TrimSpace(p)
		if isValidPermission(p) && !seen[p] {
			seen[p] = true
			out = append(out, p)
		}
	}
	return out
}

func (s *Server) isOwner(userID int64) bool {
	return s.cfg.AdminID != 0 && userID == s.cfg.AdminID
}

func (s *Server) getUserPermissions(ctx context.Context, userID int64) []string {
	if s.isOwner(userID) {
		out := make([]string, len(allAdminPermissions))
		copy(out, allAdminPermissions)
		return out
	}
	var raw string
	err := s.pool.QueryRow(ctx, `SELECT permissions FROM staff WHERE user_id = $1`, userID).Scan(&raw)
	if err != nil {
		return []string{}
	}
	var perms []string
	if err := json.Unmarshal([]byte(raw), &perms); err != nil {
		return []string{}
	}
	return sanitizePermissions(perms)
}

func containsString(list []string, target string) bool {
	for _, v := range list {
		if v == target {
			return true
		}
	}
	return false
}

func (s *Server) hasPermission(ctx context.Context, userID int64, perm string) bool {
	if s.isOwner(userID) {
		return true
	}
	return containsString(s.getUserPermissions(ctx, userID), perm)
}

func (s *Server) requirePermission(ctx context.Context, r *http.Request, perm string) (*User, []string, error) {
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		return nil, nil, err
	}
	perms := s.getUserPermissions(ctx, u.UserID)
	if len(perms) == 0 {
		return nil, nil, newAPIError(http.StatusForbidden, "Доступ только для персонала")
	}
	if perm != "" && !containsString(perms, perm) {
		return nil, nil, newAPIError(http.StatusForbidden, "Недостаточно прав для этого действия")
	}
	return u, perms, nil
}

func (s *Server) getWithdrawalNotifiers(ctx context.Context) []int64 {
	seen := make(map[int64]bool)
	out := make([]int64, 0, 4)
	if s.cfg.AdminID != 0 {
		seen[s.cfg.AdminID] = true
		out = append(out, s.cfg.AdminID)
	}
	rows, err := s.pool.Query(ctx, `SELECT user_id, permissions FROM staff`)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var uid int64
		var raw string
		if rows.Scan(&uid, &raw) != nil || seen[uid] {
			continue
		}
		var perms []string
		if json.Unmarshal([]byte(raw), &perms) == nil && containsString(perms, "manage_withdrawals") {
			seen[uid] = true
			out = append(out, uid)
		}
	}
	return out
}


func (s *Server) checkMaintenance(ctx context.Context, userID int64) error {
	if !s.getSettings().MaintenanceMode {
		return nil
	}
	if s.isOwner(userID) || len(s.getUserPermissions(ctx, userID)) > 0 {
		return nil
	}
	return newAPIError(http.StatusServiceUnavailable, "Идёт техническое обслуживание. Игры временно на паузе!")
}

func (s *Server) verifyOwnerPinValue(userID int64, pin string) error {
	if err := s.limiter.Allow("owner_pin", userID, 12, time.Minute); err != nil {
		return err
	}
	if subtle.ConstantTimeCompare([]byte(strings.TrimSpace(pin)), []byte(s.cfg.OwnerPanelPin)) != 1 {
		return newAPIError(http.StatusForbidden, "Неверный пароль панели управления")
	}
	return nil
}

func (s *Server) requireOwnerWithPin(ctx context.Context, r *http.Request) (*User, error) {
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		return nil, err
	}
	if !s.isOwner(u.UserID) {
		return nil, newAPIError(http.StatusForbidden, "Доступ только для главного администратора")
	}
	if err := s.verifyOwnerPinValue(u.UserID, r.Header.Get("X-Owner-Pin")); err != nil {
		return nil, err
	}
	return u, nil
}
