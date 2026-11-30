package main

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type tgUpdate struct {
	UpdateID         int64               `json:"update_id"`
	Message          *tgMessage          `json:"message"`
	CallbackQuery    *tgCallbackQuery    `json:"callback_query"`
	PreCheckoutQuery *tgPreCheckoutQuery `json:"pre_checkout_query"`
}

type tgUser struct {
	ID        int64  `json:"id"`
	FirstName string `json:"first_name"`
	Username  string `json:"username"`
}

type tgChat struct {
	ID int64 `json:"id"`
}

type tgMessage struct {
	MessageID         int64                `json:"message_id"`
	From              *tgUser              `json:"from"`
	Chat              tgChat               `json:"chat"`
	Text              string               `json:"text"`
	SuccessfulPayment *tgSuccessfulPayment `json:"successful_payment"`
}

type tgCallbackQuery struct {
	ID      string     `json:"id"`
	From    tgUser     `json:"from"`
	Message *tgMessage `json:"message"`
	Data    string     `json:"data"`
}

type tgPreCheckoutQuery struct {
	ID             string `json:"id"`
	From           tgUser `json:"from"`
	Currency       string `json:"currency"`
	TotalAmount    int    `json:"total_amount"`
	InvoicePayload string `json:"invoice_payload"`
}

type tgSuccessfulPayment struct {
	Currency                string `json:"currency"`
	TotalAmount             int    `json:"total_amount"`
	InvoicePayload          string `json:"invoice_payload"`
	TelegramPaymentChargeID string `json:"telegram_payment_charge_id"`
}

type tgAPIResponse struct {
	OK          bool            `json:"ok"`
	Result      json.RawMessage `json:"result"`
	Description string          `json:"description"`
}

func (s *Server) tgCall(ctx context.Context, method string, payload any) (json.RawMessage, error) {
	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/%s", s.cfg.BotToken, method)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("telegram %s network error", method)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, fmt.Errorf("telegram %s read error", method)
	}

	var parsed tgAPIResponse
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("telegram %s decode error (status %d)", method, resp.StatusCode)
	}
	if !parsed.OK {
		return nil, fmt.Errorf("telegram %s failed: %s", method, parsed.Description)
	}
	return parsed.Result, nil
}

func (s *Server) tgSendMessage(chatID int64, text, parseMode string, replyMarkup any) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	body := map[string]any{
		"chat_id": chatID,
		"text":    text,
	}
	if parseMode != "" {
		body["parse_mode"] = parseMode
	}
	if replyMarkup != nil {
		body["reply_markup"] = replyMarkup
	}
	if _, err := s.tgCall(ctx, "sendMessage", body); err != nil {
		log.Printf("[WARN] sendMessage(chat=%d): %v", chatID, err)
	}
}

func (s *Server) notifyAdminWithdrawal(wdID, userID int64, username string, amountCents int64, details string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	recipients := s.getWithdrawalNotifiers(ctx)
	cancel()
	if len(recipients) == 0 {
		return
	}
	text := fmt.Sprintf(
		"💸 Новая заявка на вывод #%d\n\n👤 Игрок: %s (ID: %d)\n💰 Сумма: $%.2f\n💳 Реквизиты: %s",
		wdID, username, userID, toDollars(amountCents), details,
	)
	markup := map[string]any{
		"inline_keyboard": [][]map[string]any{{
			{"text": "✅ Одобрить", "callback_data": fmt.Sprintf("wd_ok:%d", wdID)},
			{"text": "❌ Отклонить", "callback_data": fmt.Sprintf("wd_no:%d", wdID)},
		}},
	}
	for _, chatID := range recipients {
		s.tgSendMessage(chatID, text, "", markup)
	}
}

func (s *Server) createStarsInvoiceLink(ctx context.Context, userID int64, stars int) (string, error) {
	usd := toDollars(int64(stars) * starsToCents)
	payload := map[string]any{
		"title":          fmt.Sprintf("Пополнение T Casino: $%.2f", usd),
		"description":    fmt.Sprintf("Зачисление $%.2f на баланс за %d Telegram Stars", usd, stars),
		"payload":        fmt.Sprintf("topup:%d:%d", userID, stars),
		"provider_token": "",
		"currency":       "XTR",
		"prices":         []map[string]any{{"label": fmt.Sprintf("$%.2f", usd), "amount": stars}},
	}

	res, err := s.tgCall(ctx, "createInvoiceLink", payload)
	if err != nil {
		log.Printf("[ERROR] createInvoiceLink(uid=%d): %v", userID, err)
		return "", newAPIError(http.StatusBadGateway, "Не удалось создать счёт Telegram Stars")
	}

	var invoiceURL string
	if err := json.Unmarshal(res, &invoiceURL); err != nil || invoiceURL == "" {
		return "", newAPIError(http.StatusBadGateway, "Ошибка ответа Telegram API")
	}
	return invoiceURL, nil
}

// 10 Telegram Stars = $1,000.00 Полу-Демо (1 Star = $100 = 10000 центов)
const semiStarsToCents int64 = 10000

func (s *Server) createSemiStarsInvoiceLink(ctx context.Context, userID int64, stars int) (string, error) {
	usd := toDollars(int64(stars) * semiStarsToCents)
	payload := map[string]any{
		"title":          fmt.Sprintf("Полу-Демо T Casino: $%.0f", usd),
		"description":    fmt.Sprintf("Зачисление $%.2f на постоянный Полу-Демо баланс за %d Stars (не выводится)", usd, stars),
		"payload":        fmt.Sprintf("semi_topup:%d:%d", userID, stars),
		"provider_token": "",
		"currency":       "XTR",
		"prices":         []map[string]any{{"label": fmt.Sprintf("Полу-Демо $%.0f", usd), "amount": stars}},
	}
	res, err := s.tgCall(ctx, "createInvoiceLink", payload)
	if err != nil {
		log.Printf("[ERROR] createSemiInvoiceLink(uid=%d): %v", userID, err)
		return "", newAPIError(http.StatusBadGateway, "Не удалось создать счёт Telegram Stars")
	}
	var invoiceURL string
	if err := json.Unmarshal(res, &invoiceURL); err != nil || invoiceURL == "" {
		return "", newAPIError(http.StatusBadGateway, "Ошибка ответа Telegram API")
	}
	return invoiceURL, nil
}

func (s *Server) mainMenuKB() map[string]any {
	rows := make([][]map[string]any, 0, 2)
	if s.cfg.WebAppURL != "" {
		rows = append(rows, []map[string]any{{
			"text":    "🎰 Играть в T Casino",
			"web_app": map[string]string{"url": s.cfg.WebAppURL},
		}})
	}
	rows = append(rows, []map[string]any{{
		"text":          "⭐ Пополнить баланс",
		"callback_data": "topup_menu",
	}})
	return map[string]any{"inline_keyboard": rows}
}

func topupKB() map[string]any {
	return map[string]any{
		"inline_keyboard": [][]map[string]any{
			{
				{"text": "100 ⭐ (+$1)", "callback_data": "buy:100"},
				{"text": "500 ⭐ (+$5)", "callback_data": "buy:500"},
			},
			{
				{"text": "1000 ⭐ (+$10)", "callback_data": "buy:1000"},
				{"text": "5000 ⭐ (+$50)", "callback_data": "buy:5000"},
			},
		},
	}
}

func (s *Server) sendChunkedHTML(chatID int64, lines []string, maxRunes int) {
	var buf strings.Builder
	bufLen := 0
	for _, line := range lines {
		lineLen := len([]rune(line))
		if bufLen+lineLen+1 > maxRunes && bufLen > 0 {
			s.tgSendMessage(chatID, buf.String(), "HTML", nil)
			buf.Reset()
			bufLen = 0
		}
		if bufLen > 0 {
			buf.WriteByte('\n')
			bufLen++
		}
		buf.WriteString(line)
		bufLen += lineLen
	}
	if bufLen > 0 {
		s.tgSendMessage(chatID, buf.String(), "HTML", nil)
	}
}

// ==================== WEBHOOK & POLLING ====================

func (s *Server) setupBot(ctx context.Context) {
	if s.cfg.BotMode == "webhook" && strings.HasPrefix(s.cfg.WebAppURL, "https://") {
		whURL := s.cfg.WebAppURL + webhookPath
		_, err := s.tgCall(ctx, "setWebhook", map[string]any{
			"url":             whURL,
			"secret_token":    s.cfg.WebhookSecret,
			"allowed_updates": []string{"message", "callback_query", "pre_checkout_query"},
		})
		if err != nil {
			log.Printf("[ERROR] setWebhook failed: %v (falling back to polling)", err)
			go s.runBotPolling(ctx)
			return
		}
		log.Printf("[INFO] Telegram webhook active at %s", whURL)
		return
	}

	log.Println("[INFO] Starting Telegram bot in polling mode...")
	go s.runBotPolling(ctx)
}

func (s *Server) handleTelegramWebhook(w http.ResponseWriter, r *http.Request) {
	gotSecret := r.Header.Get("X-Telegram-Bot-Api-Secret-Token")
	if subtle.ConstantTimeCompare([]byte(gotSecret), []byte(s.cfg.WebhookSecret)) != 1 {
		w.WriteHeader(http.StatusForbidden)
		return
	}

	var upd tgUpdate
	if err := decodeJSON(r, &upd); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}

	// Платёжные события (PreCheckout и SuccessfulPayment) обрабатываем синхронно до 200 OK,
	// чтобы при ошибке БД или SIGTERM Telegram гарантированно повторил доставку.
	if upd.PreCheckoutQuery != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
		defer cancel()
		if err := s.handlePreCheckout(ctx, upd.PreCheckoutQuery); err != nil {
			log.Printf("[ERROR] webhook pre_checkout failed: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusOK)
		return
	}

	if upd.Message != nil && upd.Message.SuccessfulPayment != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := s.handleSuccessfulPayment(ctx, upd.Message); err != nil {
			log.Printf("[ERROR] webhook successful_payment failed (will retry): %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusOK)
		return
	}

	w.WriteHeader(http.StatusOK)
	s.runAsync(func() {
		s.processUpdate(&upd)
	})
}

func (s *Server) runBotPolling(ctx context.Context) {
	delCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	_, _ = s.tgCall(delCtx, "deleteWebhook", map[string]any{"drop_pending_updates": false})
	cancel()

	pollClient := &http.Client{Timeout: 35 * time.Second}
	var offset int64

	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		bodyBytes, _ := json.Marshal(map[string]any{
			"offset":          offset,
			"timeout":         25,
			"allowed_updates": []string{"message", "callback_query", "pre_checkout_query"},
		})
		endpoint := fmt.Sprintf("https://api.telegram.org/bot%s/getUpdates", s.cfg.BotToken)
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(bodyBytes))
		if err != nil {
			time.Sleep(2 * time.Second)
			continue
		}
		req.Header.Set("Content-Type", "application/json")

		resp, err := pollClient.Do(req)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			log.Printf("[WARN] getUpdates error: %v", err)
			time.Sleep(3 * time.Second)
			continue
		}
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		resp.Body.Close()

		var apiResp tgAPIResponse
		if err := json.Unmarshal(raw, &apiResp); err != nil {
			log.Printf("[WARN] getUpdates decode error (status %d): %v", resp.StatusCode, err)
			time.Sleep(3 * time.Second)
			continue
		}
		if !apiResp.OK {
			log.Printf("[WARN] getUpdates API error: %s", apiResp.Description)
			time.Sleep(3 * time.Second)
			continue
		}

		var updates []tgUpdate
		if err := json.Unmarshal(apiResp.Result, &updates); err != nil {
			time.Sleep(2 * time.Second)
			continue
		}

		for i := range updates {
			u := updates[i]
			if u.UpdateID >= offset {
				offset = u.UpdateID + 1
			}
			s.processUpdate(&u)
		}
	}
}

func (s *Server) processUpdate(upd *tgUpdate) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if upd.PreCheckoutQuery != nil {
		if err := s.handlePreCheckout(ctx, upd.PreCheckoutQuery); err != nil {
			log.Printf("[ERROR] handlePreCheckout: %v", err)
		}
		return
	}
	if upd.CallbackQuery != nil {
		s.handleCallbackQuery(ctx, upd.CallbackQuery)
		return
	}
	if upd.Message != nil {
		if upd.Message.SuccessfulPayment != nil {
			if err := s.handleSuccessfulPayment(ctx, upd.Message); err != nil {
				log.Printf("[ERROR] handleSuccessfulPayment: %v", err)
			}
			return
		}
		s.handleBotMessage(ctx, upd.Message)
	}
}

func (s *Server) handleBotMessage(ctx context.Context, msg *tgMessage) {
	if msg.From == nil {
		return
	}
	text := strings.TrimSpace(msg.Text)
	if text == "" {
		return
	}
	cmd := strings.Fields(text)[0]
	if idx := strings.IndexByte(cmd, '@'); idx != -1 {
		cmd = cmd[:idx]
	}

	switch cmd {
	case "/start":
		name := msg.From.FirstName
		if name == "" {
			name = "Игрок"
		}
		welcome := fmt.Sprintf(
			"👑 <b>Добро пожаловать в T CASINO, %s!</b>\n\n"+
				"<blockquote>"+
				"🎰 <b>21 топовая игра</b> — Chicken Road, Sugar Rush, Краш, Плинко, Мины, Башня, Блэкджек 21, Рулетка и др.\n"+
				"🎁 <b>Демо-счёт на $10 000</b> — тестируй стратегии бесплатно.\n"+
				"⭐ <b>Курс пополнения:</b> 100 Stars = $1.00 (мгновенно).\n"+
				"💸 <b>Быстрый вывод</b> — от $1.00 на карту, TON или USDT."+
				"</blockquote>\n\n"+
				"👇 Жми кнопку ниже, чтобы открыть лобби:",
			html.EscapeString(name),
		)
		s.tgSendMessage(msg.Chat.ID, welcome, "HTML", s.mainMenuKB())

	case "/users":
		if !s.hasPermission(ctx, msg.From.ID, "view_stats") {
			return
		}
		var totalCnt, totalBal int64
		if err := s.pool.QueryRow(ctx, `SELECT COUNT(*)::BIGINT, COALESCE(SUM(balance_cents), 0)::BIGINT FROM users`).Scan(&totalCnt, &totalBal); err != nil {
			log.Printf("[ERROR] /users stats query: %v", err)
			return
		}
		rows, err := s.pool.Query(
			ctx,
			`SELECT user_id, COALESCE(username, 'Игрок'), balance_cents, games_played
			 FROM users ORDER BY balance_cents DESC LIMIT 50`,
		)
		if err != nil {
			return
		}
		defer rows.Close()

		lines := []string{
			fmt.Sprintf("👥 <b>Игроков в базе:</b> %d", totalCnt),
			fmt.Sprintf("🏦 <b>Общий банк:</b> $%.2f\n", toDollars(totalBal)),
		}
		i := 1
		for rows.Next() {
			var uid, bal int64
			var uname string
			var gp int
			if rows.Scan(&uid, &uname, &bal, &gp) == nil {
				runes := []rune(uname)
				if len(runes) > 40 {
					uname = string(runes[:40])
				}
				lines = append(lines, fmt.Sprintf(
					"%d. <b>%s</b> (<code>%d</code>) — <b>$%.2f</b> (%d игр)",
					i, html.EscapeString(uname), uid, toDollars(bal), gp,
				))
				i++
			}
		}
		s.sendChunkedHTML(msg.Chat.ID, lines, 3800)

	case "/paysupport":
		s.tgSendMessage(
			msg.Chat.ID,
			fmt.Sprintf(
				"💬 <b>Поддержка по платежам Telegram Stars</b>\n"+
					"Если возникла проблема с оплатой или зачислением, опишите ситуацию и укажите свой Telegram ID: <code>%d</code>.",
				msg.From.ID,
			),
			"HTML",
			nil,
		)

	case "/myid":
		s.tgSendMessage(msg.Chat.ID, fmt.Sprintf("Ваш Telegram ID: <code>%d</code>", msg.From.ID), "HTML", nil)

	case "/topup":
		s.tgSendMessage(
			msg.Chat.ID,
			"⭐ Выберите пакет пополнения через Telegram Stars (<b>100 ⭐ = $1</b>):",
			"HTML",
			topupKB(),
		)
	}
}

func (s *Server) answerCallback(ctx context.Context, cbID, text string, alert bool) {
	body := map[string]any{"callback_query_id": cbID}
	if text != "" {
		body["text"] = text
	}
	if alert {
		body["show_alert"] = true
	}
	if _, err := s.tgCall(ctx, "answerCallbackQuery", body); err != nil {
		log.Printf("[WARN] answerCallbackQuery: %v", err)
	}
}

func (s *Server) handleCallbackQuery(ctx context.Context, cb *tgCallbackQuery) {
	data := cb.Data

	if data == "topup_menu" {
		if cb.Message != nil {
			s.tgSendMessage(
				cb.Message.Chat.ID,
				"⭐ Выберите пакет пополнения через Telegram Stars (<b>100 ⭐ = $1</b>):",
				"HTML",
				topupKB(),
			)
		}
		s.answerCallback(ctx, cb.ID, "", false)
		return
	}

	if strings.HasPrefix(data, "buy:") {
		stars, err := strconv.Atoi(strings.TrimPrefix(data, "buy:"))
		if err != nil || stars < 1 || stars > maxStarsBuy {
			s.answerCallback(ctx, cb.ID, "Недопустимая сумма Stars", true)
			return
		}
		usd := toDollars(int64(stars) * starsToCents)
		if cb.Message != nil {
			if _, err := s.tgCall(ctx, "sendInvoice", map[string]any{
				"chat_id":        cb.Message.Chat.ID,
				"title":          fmt.Sprintf("Пополнение T Casino: $%.2f", usd),
				"description":    fmt.Sprintf("Зачисление $%.2f на игровой баланс за %d Telegram Stars", usd, stars),
				"payload":        fmt.Sprintf("topup:%d:%d", cb.From.ID, stars),
				"provider_token": "",
				"currency":       "XTR",
				"prices":         []map[string]any{{"label": fmt.Sprintf("$%.2f", usd), "amount": stars}},
			}); err != nil {
				log.Printf("[WARN] sendInvoice(uid=%d, stars=%d): %v", cb.From.ID, stars, err)
			}
		}
		s.answerCallback(ctx, cb.ID, "", false)
		return
	}

	if strings.HasPrefix(data, "wd_ok:") || strings.HasPrefix(data, "wd_no:") {
		if !s.hasPermission(ctx, cb.From.ID, "manage_withdrawals") {
			s.answerCallback(ctx, cb.ID, "Нет доступа", true)
			return
		}
		action := "approve"
		rawID := strings.TrimPrefix(data, "wd_ok:")
		if strings.HasPrefix(data, "wd_no:") {
			action = "reject"
			rawID = strings.TrimPrefix(data, "wd_no:")
		}
		wdID, err := strconv.ParseInt(rawID, 10, 64)
		if err != nil || wdID <= 0 {
			s.answerCallback(ctx, cb.ID, "Некорректный ID заявки", true)
			return
		}

		res, err := s.handleWithdrawalDecision(ctx, wdID, action)
		if err != nil {
			var ae *apiError
			msg := "Ошибка обработки заявки"
			if errors.As(err, &ae) {
				msg = ae.Detail
			}
			s.answerCallback(ctx, cb.ID, msg, true)
			return
		}

		if cb.Message != nil && cb.Message.Text != "" {
			if _, err := s.tgCall(ctx, "editMessageText", map[string]any{
				"chat_id":    cb.Message.Chat.ID,
				"message_id": cb.Message.MessageID,
				"text":       cb.Message.Text + "\n\nСтатус: " + res.StatusText,
			}); err != nil {
				log.Printf("[WARN] editMessageText(wd=%d): %v", wdID, err)
			}
		}

		actorName := cb.From.FirstName
		if actorName == "" {
			actorName = cb.From.Username
		}
		s.logStaffAction(
			ctx,
			cb.From.ID,
			actorName,
			"withdraw_"+action,
			res.UserID,
			fmt.Sprintf("Заявка #%d на $%.2f (через Telegram-бот)", res.WDID, res.USD),
		)
		s.runAsync(func() {
			s.tgSendMessage(res.UserID, res.UserMsg, "", nil)
		})
		s.answerCallback(ctx, cb.ID, "Готово", false)
		return
	}

	s.answerCallback(ctx, cb.ID, "", false)
}

func (s *Server) handlePreCheckout(ctx context.Context, q *tgPreCheckoutQuery) error {
	if q.Currency != "XTR" {
		_, err := s.tgCall(ctx, "answerPreCheckoutQuery", map[string]any{
			"pre_checkout_query_id": q.ID,
			"ok":                    false,
			"error_message":         "Поддерживается только оплата в Telegram Stars (XTR).",
		})
		return err
	}

	expectedReal := fmt.Sprintf("topup:%d:%d", q.From.ID, q.TotalAmount)
	expectedSemi := fmt.Sprintf("semi_topup:%d:%d", q.From.ID, q.TotalAmount)
	if q.TotalAmount < 1 || q.TotalAmount > maxStarsBuy || (q.InvoicePayload != expectedReal && q.InvoicePayload != expectedSemi) {
		log.Printf("[WARN] rejected pre_checkout user=%d stars=%d payload=%s", q.From.ID, q.TotalAmount, q.InvoicePayload)
		_, err := s.tgCall(ctx, "answerPreCheckoutQuery", map[string]any{
			"pre_checkout_query_id": q.ID,
			"ok":                    false,
			"error_message":         "Некорректные параметры счёта. Попробуйте создать его заново.",
		})
		return err
	}

	_, err := s.tgCall(ctx, "answerPreCheckoutQuery", map[string]any{
		"pre_checkout_query_id": q.ID,
		"ok":                    true,
	})
	return err
}

func (s *Server) handleSuccessfulPayment(ctx context.Context, msg *tgMessage) error {
	pay := msg.SuccessfulPayment
	if pay == nil || pay.Currency != "XTR" || msg.From == nil {
		return nil
	}

	uid := msg.From.ID
	stars := pay.TotalAmount
	expectedReal := fmt.Sprintf("topup:%d:%d", uid, stars)
	expectedSemi := fmt.Sprintf("semi_topup:%d:%d", uid, stars)
	isSemiTopup := pay.InvoicePayload == expectedSemi
	if pay.InvoicePayload != expectedReal && !isSemiTopup {
		log.Printf("[ERROR] payload mismatch on successful_payment user=%d payload=%s", uid, pay.InvoicePayload)
		s.tgSendMessage(msg.Chat.ID, "⚠️ Ошибка проверки платежа. Обратитесь в /paysupport.", "", nil)
		return nil
	}

	amountCents := int64(stars) * starsToCents
	if isSemiTopup {
		amountCents = int64(stars) * semiStarsToCents
	}
	usd := toDollars(amountCents)
	username := msg.From.FirstName
	if username == "" {
		username = msg.From.Username
	}
	if username == "" {
		username = "Игрок"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("payment tx begin: %w", err)
	}
	defer tx.Rollback(ctx)

	var payID int64
	err = tx.QueryRow(
		ctx,
		`INSERT INTO payments (charge_id, user_id, stars, amount_cents)
		 VALUES ($1, $2, $3, $4)
		 ON CONFLICT (charge_id) DO NOTHING
		 RETURNING id`,
		pay.TelegramPaymentChargeID, uid, stars, amountCents,
	).Scan(&payID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // уже зачислено
	}
	if err != nil {
		return fmt.Errorf("insert payment: %w", err)
	}

	var newBal int64
	if isSemiTopup {
		err = tx.QueryRow(
			ctx,
			`INSERT INTO users (user_id, username, balance_cents, semi_demo_cents, games_played, total_wagered_cents, total_won_cents)
			 VALUES ($1, $2, 0, 100000 + $3, 0, 0, 0)
			 ON CONFLICT (user_id) DO UPDATE
			 SET semi_demo_cents = users.semi_demo_cents + $3,
			     username = EXCLUDED.username
			 RETURNING semi_demo_cents`,
			uid, username, amountCents,
		).Scan(&newBal)
	} else {
		err = tx.QueryRow(
			ctx,
			`INSERT INTO users (user_id, username, balance_cents, games_played, total_wagered_cents, total_won_cents)
			 VALUES ($1, $2, $3, 0, 0, 0)
			 ON CONFLICT (user_id) DO UPDATE
			 SET balance_cents = users.balance_cents + EXCLUDED.balance_cents,
			     username = EXCLUDED.username
			 RETURNING balance_cents`,
			uid, username, amountCents,
		).Scan(&newBal)
	}
	if err != nil {
		return fmt.Errorf("credit payment to user: %w", err)
	}

	meta := fmt.Sprintf("stars=%d:charge=%s", stars, pay.TelegramPaymentChargeID)
	if err := logTransaction(ctx, tx, uid, "deposit_stars", amountCents, newBal, meta); err != nil {
		return fmt.Errorf("log payment transaction: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit payment tx: %w", err)
	}

	s.runAsync(func() {
		s.tgSendMessage(
			msg.Chat.ID,
			fmt.Sprintf("✅ Оплата <b>%d ⭐</b> прошла успешно!\nНа ваш баланс зачислено <b>+$%.2f</b>.", stars, usd),
			"HTML",
			s.mainMenuKB(),
		)
	})
	return nil
}
