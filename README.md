# T Casino v3.1 — Go Edition (Telegram Mini App)

Единый компилируемый Go-сервис (веб-сервер API + Telegram-бот + раздача статики в одном бинарнике). Потребляет ~15–25 МБ RAM, стартует за доли секунды и полностью совместим с текущей базой PostgreSQL (Neon) и фронтендом на 20 игр.

## Структура проекта

- `main.go` — HTTP-сервер (`net/http` Go 1.22+), GZip-сжатие, CORS, кэширование статики, graceful shutdown.
- `config.go` — загрузка переменных окружения, очистка Neon `channel_binding=`, расчёт секретного токена webhook.
- `db.go` — пул `pgxpool` (`pgx/v5`), автоматическая миграция таблиц, `CHECK`-ограничения, индексы и таблица `transactions`.
- `auth.go` — проверка подписи WebApp HMAC-SHA256 + `auth_date`, авторизация админа и per-user rate limiter с автоочисткой.
- `helpers.go` — криптостойкий ГСЧ (`crypto/rand`), арифметика в целых центах (`int64`), безопасный парсинг карт.
- `games_instant.go` — 16 мгновенных игр (включая мульти-шариковый Плинко 1–50 шариков).
- `games_session.go` — 4 сессионные игры (Мины, Краш с надёжным авто-кэшаутом, Башня, Блэкджек 21) с единым порядком блокировок `FOR UPDATE`.
- `api.go` — `/health`, `/api/me`, `/api/leaderboard`, `/api/withdraw`, `/api/stars/invoice`, админ API.
- `bot.go` — встроенный Telegram-бот (Webhook на `/tg/webhook` по умолчанию + Polling для локальной разработки), приём Telegram Stars (`XTR`), вывод средств и `/users`.
- `static/` — `index.html`, `styles.css`, `script.js` (v3.1).
- `Dockerfile` — многоступенчатая сборка под Render / VPS.

## Деплой на Render (2 способа)

### Способ 1 — Native Go (без Docker)
1. Загрузите файлы из архива в корень GitHub-репозитория.
2. В Render создайте Web Service с Runtime = **Go** (или переключите текущий).
3. **Build Command:** `go mod tidy && go build -ldflags="-s -w" -o server .`
4. **Start Command:** `./server`
5. **Health Check Path:** `/health`
6. Задайте переменные окружения: `BOT_TOKEN`, `DATABASE_URL`, `ADMIN_ID`, `WEBAPP_URL`.

### Способ 2 — Docker (если оставляете старый сервис на Render)
1. Переключите Runtime на **Docker** — Render автоматически подхватит `Dockerfile`.
2. Задайте те же переменные окружения и **Health Check Path:** `/health`.

## Локальный запуск
```bash
export BOT_TOKEN=...
export DATABASE_URL=...
export DEV_MODE=1
export BOT_MODE=polling
go mod tidy && go run .
```
