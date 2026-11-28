package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math"
	"net/url"
	"os"
	"strconv"
	"strings"
)

const (
	starsToCents int64   = 1    // 100 Telegram Stars = 100 cents ($1.00)
	maxStarsBuy  int     = 10000
	crashSpeed   float64 = 0.12 // mult(t) = exp(0.12 * t)
	towerFloors  int     = 8
	appVersion   string  = "4.2"
	webhookPath  string  = "/tg/webhook"
)

type Config struct {
	BotToken              string
	DatabaseURL           string
	AdminID               int64
	WebAppURL             string
	AllowedOrigins        []string
	DevMode               bool
	Port                  string
	MaxBetUSD             float64
	MaxWinUSD             float64
	MaxBetCents           int64
	MaxWinCents           int64
	InitDataMaxAge        int64
	MaxPendingWithdrawals int
	BotMode               string // "webhook" or "polling"
	WebhookSecret         string
	OwnerPanelPin         string
}

func loadConfig() (*Config, error) {
	botToken := strings.TrimSpace(os.Getenv("BOT_TOKEN"))
	if botToken == "" {
		return nil, fmt.Errorf("BOT_TOKEN environment variable is required")
	}

	dbURL := cleanDatabaseURL(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		return nil, fmt.Errorf("DATABASE_URL environment variable is required")
	}

	adminID, _ := strconv.ParseInt(strings.TrimSpace(os.Getenv("ADMIN_ID")), 10, 64)
	webAppURL := strings.Trim(strings.TrimSpace(os.Getenv("WEBAPP_URL")), `"'`)
	if idx := strings.Index(webAppURL, "]("); idx != -1 {
		webAppURL = strings.TrimLeft(webAppURL[:idx], "[")
	}
	webAppURL = strings.TrimRight(webAppURL, "/")

	devMode := strings.TrimSpace(os.Getenv("DEV_MODE")) == "1"

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8000"
	}

	maxBetUSD := parseFloatEnv("MAX_BET_USD", 100.0)
	maxWinUSD := parseFloatEnv("MAX_WIN_USD", 1000.0)
	initDataMaxAge := parseInt64Env("INIT_DATA_MAX_AGE", 86400)
	maxPendingWD := int(parseInt64Env("MAX_PENDING_WITHDRAWALS", 2))

	origins := buildAllowedOrigins(webAppURL, os.Getenv("ALLOWED_ORIGINS"))

	botMode := strings.ToLower(strings.TrimSpace(os.Getenv("BOT_MODE")))
	if botMode == "" {
		if strings.HasPrefix(webAppURL, "https://") {
			botMode = "webhook"
		} else {
			botMode = "polling"
		}
	}

	webhookSecret := strings.TrimSpace(os.Getenv("WEBHOOK_SECRET"))
	if webhookSecret == "" {
		mac := hmac.New(sha256.New, []byte(botToken))
		mac.Write([]byte("tcasino-webhook-secret"))
		webhookSecret = hex.EncodeToString(mac.Sum(nil))[:48]
	}

	ownerPin := strings.TrimSpace(os.Getenv("OWNER_PANEL_PIN"))
	if ownerPin == "" {
		ownerPin = "594431"
	}

	return &Config{
		BotToken:              botToken,
		DatabaseURL:           dbURL,
		AdminID:               adminID,
		WebAppURL:             webAppURL,
		AllowedOrigins:        origins,
		DevMode:               devMode,
		Port:                  port,
		MaxBetUSD:             maxBetUSD,
		MaxWinUSD:             maxWinUSD,
		MaxBetCents:           int64(math.Round(maxBetUSD * 100)),
		MaxWinCents:           int64(math.Round(maxWinUSD * 100)),
		InitDataMaxAge:        initDataMaxAge,
		MaxPendingWithdrawals: maxPendingWD,
		BotMode:               botMode,
		WebhookSecret:         webhookSecret,
		OwnerPanelPin:         ownerPin,
	}, nil
}

func cleanDatabaseURL(raw string) string {
	s := strings.Trim(strings.TrimSpace(raw), `"'`)
	if !strings.Contains(s, "channel_binding=") {
		return s
	}
	base, query, found := strings.Cut(s, "?")
	if !found {
		return s
	}
	parts := strings.Split(query, "&")
	kept := make([]string, 0, len(parts))
	for _, p := range parts {
		if p != "" && !strings.HasPrefix(p, "channel_binding=") {
			kept = append(kept, p)
		}
	}
	if len(kept) == 0 {
		return base
	}
	return base + "?" + strings.Join(kept, "&")
}

func buildAllowedOrigins(webAppURL, extra string) []string {
	raw := []string{webAppURL}
	if extra != "" {
		raw = append(raw, strings.Split(extra, ",")...)
	}
	seen := make(map[string]struct{})
	origins := make([]string, 0, len(raw))
	for _, item := range raw {
		v := strings.Trim(strings.TrimSpace(item), `"'`)
		if v == "" {
			continue
		}
		u, err := url.Parse(v)
		if err != nil || u.Scheme == "" || u.Host == "" {
			continue
		}
		origin := u.Scheme + "://" + u.Host
		if _, ok := seen[origin]; !ok {
			seen[origin] = struct{}{}
			origins = append(origins, origin)
		}
	}
	return origins
}

func parseFloatEnv(key string, fallback float64) float64 {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	f, err := strconv.ParseFloat(v, 64)
	if err != nil || math.IsNaN(f) || math.IsInf(f, 0) || f <= 0 {
		return fallback
	}
	return f
}

func parseInt64Env(key string, fallback int64) int64 {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.ParseInt(v, 10, 64)
	if err != nil || n <= 0 {
		return fallback
	}
	return n
}
