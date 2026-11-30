package main

import (
	"compress/gzip"
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Server struct {
	cfg        *Config
	pool       *pgxpool.Pool
	httpClient *http.Client
	limiter    *RateLimiter
	bgWG       sync.WaitGroup
	crashCache sync.Map
	settingsMu sync.RWMutex
	settings   RuntimeSettings
	mpCrash    *GlobalCrashHub
	mpRace     *GlobalRaceHub
	pvpRematch *pvpRematchHub
}

func (s *Server) runAsync(fn func()) {
	s.bgWG.Add(1)
	go func() {
		defer s.bgWG.Done()
		fn()
	}()
}

// ==================== MIDDLEWARE ====================

type gzipResponseWriter struct {
	http.ResponseWriter
	gz            *gzip.Writer
	status        int
	wroteHeader   bool
	headerFlushed bool
	passthrough   bool
}

func (w *gzipResponseWriter) WriteHeader(code int) {
	if w.wroteHeader {
		return
	}
	w.wroteHeader = true
	w.status = code
	if code == http.StatusNoContent || code == http.StatusNotModified || code == http.StatusPartialContent ||
		(code >= 100 && code < 200) || w.Header().Get("Content-Encoding") != "" {
		w.passthrough = true
		w.headerFlushed = true
		w.ResponseWriter.WriteHeader(code)
	}
}

func (w *gzipResponseWriter) Write(b []byte) (int, error) {
	if !w.wroteHeader {
		w.wroteHeader = true
		w.status = http.StatusOK
		if w.Header().Get("Content-Encoding") != "" {
			w.passthrough = true
			w.headerFlushed = true
			w.ResponseWriter.WriteHeader(w.status)
		}
	}
	if w.passthrough {
		return w.ResponseWriter.Write(b)
	}
	if len(b) == 0 {
		return 0, nil
	}
	if !w.headerFlushed {
		w.headerFlushed = true
		if w.Header().Get("Content-Type") == "" {
			w.Header().Set("Content-Type", http.DetectContentType(b))
		}
		w.Header().Del("Content-Length")
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		w.ResponseWriter.WriteHeader(w.status)
		w.gz = gzip.NewWriter(w.ResponseWriter)
	}
	return w.gz.Write(b)
}

func (w *gzipResponseWriter) Close() {
	if w.gz != nil {
		_ = w.gz.Close()
		return
	}
	if w.wroteHeader && !w.headerFlushed {
		w.headerFlushed = true
		w.ResponseWriter.WriteHeader(w.status)
	}
}

func gzipMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodHead ||
			r.URL.Path == webhookPath ||
			r.Header.Get("Range") != "" ||
			!strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			next.ServeHTTP(w, r)
			return
		}
		gzw := &gzipResponseWriter{ResponseWriter: w}
		defer gzw.Close()
		next.ServeHTTP(gzw, r)
	})
}

func (s *Server) securityAndCORSMiddleware(next http.Handler) http.Handler {
	allowedSet := make(map[string]bool, len(s.cfg.AllowedOrigins))
	for _, o := range s.cfg.AllowedOrigins {
		allowedSet[o] = true
	}

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")

		origin := r.Header.Get("Origin")
		if len(allowedSet) == 0 {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		} else if origin != "" && allowedSet[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Add("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Telegram-Init-Data, X-Owner-Pin, X-Play-Mode")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func staticCacheMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/static/" || r.URL.Path == "/static" || r.URL.Path == "/static/index.html" {
			http.NotFound(w, r)
			return
		}
		if r.Method == http.MethodGet || r.Method == http.MethodHead {
			rel := strings.TrimPrefix(r.URL.Path, "/static/")
			if rel != "" && !strings.Contains(rel, "..") {
				if info, err := os.Stat("static/" + rel); err == nil && !info.IsDir() {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
			}
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()

	// Статика и корень
	mux.HandleFunc("GET /{$}", s.handleIndex)
	mux.HandleFunc("HEAD /{$}", s.handleIndex)
	mux.Handle("/static/", staticCacheMiddleware(http.StripPrefix("/static/", http.FileServer(http.Dir("static")))))

	// Здоровье и Telegram Webhook
	mux.HandleFunc("GET /health", s.handleHealth)
	mux.HandleFunc("HEAD /health", s.handleHealth)
	mux.HandleFunc("POST "+webhookPath, s.handleTelegramWebhook)

	// Профиль, лидеры, касса
	mux.HandleFunc("GET /api/me", s.handleMe)
	mux.HandleFunc("GET /api/leaderboard", s.handleLeaderboard)
	mux.HandleFunc("GET /api/live_feed", s.handleLiveFeed)
	mux.HandleFunc("GET /api/skins/catalog", s.handleSkinsCatalog)
	mux.HandleFunc("GET /api/skins/inventory", s.handleSkinsInventory)
	mux.HandleFunc("POST /api/skins/open", s.handleSkinsOpen)
	mux.HandleFunc("POST /api/skins/sell", s.handleSkinsSell)
	mux.HandleFunc("POST /api/skins/upgrade", s.handleSkinsUpgrade)
	mux.HandleFunc("POST /api/withdraw", s.handleWithdraw)
	mux.HandleFunc("POST /api/stars/invoice", s.handleStarsInvoice)

	// 20 игр
	mux.HandleFunc("POST /api/play/slots", s.handlePlaySlots)
	mux.HandleFunc("POST /api/play/mines/start", s.handleMinesStart)
	mux.HandleFunc("POST /api/play/mines/reveal", s.handleMinesReveal)
	mux.HandleFunc("POST /api/play/mines/cashout", s.handleMinesCashout)
	mux.HandleFunc("POST /api/play/dice", s.handlePlayDice)
	mux.HandleFunc("POST /api/play/coinflip", s.handlePlayCoinflip)
	mux.HandleFunc("POST /api/play/crash/start", s.handleCrashStart)
	mux.HandleFunc("GET /api/play/crash/state", s.handleCrashState)
	mux.HandleFunc("POST /api/play/crash/cashout", s.handleCrashCashout)
	mux.HandleFunc("POST /api/play/roulette", s.handlePlayRoulette)
	mux.HandleFunc("POST /api/play/wheel", s.handlePlayWheel)
	mux.HandleFunc("POST /api/play/hilo", s.handlePlayHilo)
	mux.HandleFunc("POST /api/play/plinko", s.handlePlayPlinko)
	mux.HandleFunc("POST /api/play/tower/start", s.handleTowerStart)
	mux.HandleFunc("POST /api/play/tower/climb", s.handleTowerClimb)
	mux.HandleFunc("POST /api/play/tower/cashout", s.handleTowerCashout)
	mux.HandleFunc("POST /api/play/limbo", s.handlePlayLimbo)
	mux.HandleFunc("POST /api/play/keno", s.handlePlayKeno)
	mux.HandleFunc("POST /api/play/cases", s.handlePlayCases)
	mux.HandleFunc("POST /api/play/blackjack/start", s.handleBlackjackStart)
	mux.HandleFunc("POST /api/play/blackjack/hit", s.handleBlackjackHit)
	mux.HandleFunc("POST /api/play/blackjack/stand", s.handleBlackjackStand)
	mux.HandleFunc("POST /api/play/blackjack/double", s.handleBlackjackDouble)
	mux.HandleFunc("POST /api/play/baccarat", s.handlePlayBaccarat)
	mux.HandleFunc("POST /api/play/thimbles", s.handlePlayThimbles)
	mux.HandleFunc("POST /api/play/rps", s.handlePlayRPS)
	mux.HandleFunc("POST /api/play/penalty", s.handlePlayPenalty)
	mux.HandleFunc("POST /api/play/scratch", s.handlePlayScratch)
	mux.HandleFunc("POST /api/play/dice7", s.handlePlayDice7)
	mux.HandleFunc("POST /api/play/chicken/start", s.handleChickenStart)
	mux.HandleFunc("POST /api/play/chicken/step", s.handleChickenStep)
	mux.HandleFunc("POST /api/play/chicken/cashout", s.handleChickenCashout)

	// v6.0: Новые слоты (бонуски, 2x Ante, Bonus Buy)
	mux.HandleFunc("POST /api/play/sweetbonanza", s.handlePlaySweetBonanza)
	mux.HandleFunc("POST /api/play/zeus", s.handlePlayZeus)
	mux.HandleFunc("POST /api/play/doghouse", s.handlePlayDogHouse)

	// v6.0: Crypto Mines, Crypto Merge, Minecraft, Пенальти Pro
	mux.HandleFunc("POST /api/play/cryptomines/start", s.handleCryptoMinesStart)
	mux.HandleFunc("POST /api/play/cryptomines/reveal", s.handleCryptoMinesReveal)
	mux.HandleFunc("POST /api/play/cryptomines/cashout", s.handleCryptoMinesCashout)
	mux.HandleFunc("POST /api/play/cryptomerge/start", s.handleCryptoMergeStart)
	mux.HandleFunc("POST /api/play/cryptomerge/fuse", s.handleCryptoMergeFuse)
	mux.HandleFunc("POST /api/play/cryptomerge/cashout", s.handleCryptoMergeCashout)
	mux.HandleFunc("POST /api/play/minecraft", s.handlePlayMinecraft)
	mux.HandleFunc("POST /api/play/penalty_series/start", s.handlePenaltySeriesStart)
	mux.HandleFunc("POST /api/play/penalty_series/kick", s.handlePenaltySeriesKick)
	mux.HandleFunc("POST /api/play/penalty_series/cashout", s.handlePenaltySeriesCashout)

	// v6.0: Общий синхронный Краш (2 ставки), Street Chase (2 вертикальные машины + полиция), PvP-комнаты
	mux.HandleFunc("GET /api/mp/crash/state", s.handleMPCrashState)
	mux.HandleFunc("POST /api/mp/crash/bet", s.handleMPCrashBet)
	mux.HandleFunc("POST /api/mp/crash/cashout", s.handleMPCrashCashout)
	mux.HandleFunc("GET /api/mp/race/state", s.handleMPRaceState)
	mux.HandleFunc("POST /api/mp/race/bet", s.handleMPRaceBet)
	mux.HandleFunc("POST /api/mp/race/cashout", s.handleMPRaceCashout)
	mux.HandleFunc("GET /api/pvp/list", s.handlePvPList)
	mux.HandleFunc("POST /api/pvp/create", s.handlePvPCreate)
	mux.HandleFunc("POST /api/pvp/join", s.handlePvPJoin)
	mux.HandleFunc("POST /api/pvp/cancel", s.handlePvPCancel)
	mux.HandleFunc("POST /api/pvp/rematch/offer", s.handlePvPRematchOffer)
	mux.HandleFunc("POST /api/pvp/rematch/respond", s.handlePvPRematchRespond)

	// Админ-панель и персонал
	mux.HandleFunc("GET /api/admin/overview", s.handleAdminOverview)
	mux.HandleFunc("POST /api/admin/balance", s.handleAdminBalance)
	mux.HandleFunc("POST /api/admin/withdraw/handle", s.handleAdminWithdraw)
	mux.HandleFunc("GET /api/admin/staff", s.handleAdminStaffList)
	mux.HandleFunc("POST /api/admin/staff/save", s.handleAdminStaffSave)
	mux.HandleFunc("POST /api/admin/staff/delete", s.handleAdminStaffDelete)

	// Панель управления главного админа (Owner + PIN)
	mux.HandleFunc("POST /api/owner/verify", s.handleOwnerVerify)
	mux.HandleFunc("GET /api/owner/settings", s.handleOwnerGetSettings)
	mux.HandleFunc("POST /api/owner/settings", s.handleOwnerUpdateSettings)
	mux.HandleFunc("GET /api/owner/audit", s.handleOwnerAuditLogs)

	return s.securityAndCORSMiddleware(playModeMiddleware(gzipMiddleware(mux)))
}

func main() {
	cfg, err := loadConfig()
	if err != nil {
		log.Fatalf("[FATAL] %v", err)
	}
	if len(cfg.AllowedOrigins) == 0 {
		log.Println("[WARN] WEBAPP_URL / ALLOWED_ORIGINS not set — CORS falls back to wildcard '*'")
	}

	rootCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	initCtx, cancelInit := context.WithTimeout(rootCtx, 25*time.Second)
	pool, err := initDB(initCtx, cfg.DatabaseURL)
	cancelInit()
	if err != nil {
		log.Fatalf("[FATAL] initDB: %v", err)
	}
	defer pool.Close()

	srv := &Server{
		cfg:        cfg,
		pool:       pool,
		httpClient: &http.Client{Timeout: 10 * time.Second},
		limiter:    newRateLimiter(),
		mpCrash:    newGlobalCrashHub(),
		mpRace:     newGlobalRaceHub(),
		pvpRematch: newPvPRematchHub(),
	}
	go srv.startGlobalCrashLoop(rootCtx)
	go srv.startGlobalRaceLoop(rootCtx)
	loadStCtx, cancelSt := context.WithTimeout(rootCtx, 10*time.Second)
	srv.loadRuntimeSettings(loadStCtx)
	cancelSt()

	httpServer := &http.Server{
		Addr:              "0.0.0.0:" + cfg.Port,
		Handler:           srv.routes(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		// Небольшая пауза, чтобы HTTP-порт успел открыться до setWebhook
		time.Sleep(800 * time.Millisecond)
		srv.setupBot(rootCtx)
	}()

	go func() {
		log.Printf("[INFO] T Casino Go v%s listening on http://0.0.0.0:%s (bot_mode=%s)", appVersion, cfg.Port, cfg.BotMode)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[FATAL] ListenAndServe: %v", err)
		}
	}()

	<-rootCtx.Done()
	log.Println("[INFO] Shutting down gracefully...")
	shutCtx, cancelShut := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancelShut()
	_ = httpServer.Shutdown(shutCtx)
	srv.refundActiveMultiplayerBets(shutCtx)

	bgDone := make(chan struct{})
	go func() {
		srv.bgWG.Wait()
		close(bgDone)
	}()
	select {
	case <-bgDone:
		log.Println("[INFO] All background tasks finished")
	case <-time.After(8 * time.Second):
		log.Println("[WARN] Shutdown timed out waiting for background tasks")
	}
}
func playModeMiddleware(next http.Handler) http.Handler {
	semiBlockedPrefixes := []string{
		"/api/play/mines/", "/api/play/crash/", "/api/play/tower/", "/api/play/blackjack/",
		"/api/play/chicken/", "/api/play/cryptomines/", "/api/play/cryptomerge/",
		"/api/play/penalty_series/", "/api/mp/", "/api/pvp/",
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Play-Mode") == "semi" {
			if r.Method == http.MethodPost {
				for _, p := range semiBlockedPrefixes {
					if strings.HasPrefix(r.URL.Path, p) {
						writeError(w, http.StatusBadRequest, "Эта игра доступна в Реальном или Демо режиме. В Полу-Демо работают все слоты, 30 кейсов скинов, Апгрейдер, Minecraft, Plinko, Dice, Limbo, Рулетка, Hi-Lo, Keno, Baccarat и др.")
						return
					}
				}
			}
			r = r.WithContext(withSemiMode(r.Context(), true))
		}
		next.ServeHTTP(w, r)
	})
}
