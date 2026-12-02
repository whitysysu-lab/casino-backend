function fmtUSD(v) {
  const n = Number(v || 0);
  const sign = n < 0 ? "-" : "";
  const parts = Math.abs(n).toFixed(2).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return sign + "$" + parts.join(".");
}
window.fmtUSD = fmtUSD;
const API_URL = "";
document.body?.classList.remove("app-booting");
const tg = window.Telegram ? window.Telegram.WebApp : null;
if (tg) {
  try {
    if (tg.BackButton) {
      tg.BackButton.onClick(() => switchTab("lobby"));
    }
  } catch {}
}

const GAMES = [
  { id: "chicken", name: "Chicken Road", desc: "Перейди дорогу • до 240x", cat: "top", badge: "NEW" },
  { id: "slots", name: "Sugar Rush", desc: "Кластеры 7×7 • споты до 128x", cat: "top", badge: "HIT" },
  { id: "crash", name: "Краш", desc: "Живой полёт и быстрый кэшаут", cat: "top", badge: "LIVE" },
  { id: "mines", name: "Мины", desc: "Авто-ход • показ бомб", cat: "top", badge: "TOP" },
  { id: "plinko", name: "Плинко", desc: "8–16 рядов • до 750x • Turbo", cat: "top" },
  { id: "roulette", name: "Рулетка", desc: "Европейская 0–36 • 34x", cat: "table", badge: "0–36" },
  { id: "tower", name: "Башня", desc: "8 этажей вверх", cat: "arcade" },
  { id: "wheel", name: "Колесо Фортуны", desc: "12 секторов до 3x", cat: "arcade" },
  { id: "blackjack", name: "Блэкджек 21", desc: "Обыграй дилера", cat: "table" },
  { id: "dice", name: "Кости", desc: "Шанс 5–90%", cat: "arcade" },
  { id: "coinflip", name: "Монетка", desc: "3D бросок • 1.90x", cat: "arcade" },
  { id: "hilo", name: "Карты Hi-Lo", desc: "Выше или ниже с %", cat: "table" },
  { id: "limbo", name: "Лимбо", desc: "Цель до 1000x", cat: "top" },
  { id: "keno", name: "Кено", desc: "Угадай числа до 250x", cat: "arcade" },
  { id: "cases", name: "Кейсы", desc: "Выбей до 10x", cat: "top" },
  { id: "baccarat", name: "Баккара", desc: "Игрок / Банкир / Ничья", cat: "table" },
  { id: "thimbles", name: "Напёрстки", desc: "Найди шарик • 2.8x", cat: "arcade" },
  { id: "rps", name: "КНБ", desc: "Камень-Ножницы-Бумага", cat: "arcade" },
  { id: "penalty", name: "Пенальти", desc: "Забей гол вратарю", cat: "arcade" },
  { id: "scratch", name: "Скретч-карта", desc: "Сотри 3 одинаковых", cat: "arcade" },
  { id: "dice7", name: "2 Кубика", desc: "Больше / Меньше 7", cat: "table" },
  { id: "sweetbonanza", name: "Sweet Bonanza", desc: "6×5 • Бомбы до 100x • Бонуска", cat: "top", badge: "BONUS" },
  { id: "zeus", name: "Zeus Olympus", desc: "Молнии до 250x • Покупка бонуски", cat: "top", badge: "BONUS" },
  { id: "doghouse", name: "The Dog House", desc: "Липкие Wild 2x/3x • Бонуска", cat: "top", badge: "NEW" },
  { id: "race", name: "Street Chase", desc: "2 авто вертикально • Забери до ареста", cat: "top", badge: "LIVE" },
  { id: "pvp", name: "PvP Арена", desc: "Дуэли с реальными игроками", cat: "top", badge: "PVP" },
  { id: "cryptomines", name: "Crypto Mines", desc: "Токены vs Рагпулы • 5×5", cat: "arcade", badge: "NEW" },
  { id: "cryptomerge", name: "Crypto Merge", desc: "Слияние токенов до 85x", cat: "arcade", badge: "NEW" },
  { id: "minecraft", name: "Minecraft", desc: "Кирка: апгрейд и верстак", cat: "arcade", badge: "HIT" }
];

const GAME_RULES = {
  chicken: {
    rtp: "RTP 94%",
    steps: [
      "<strong>Цель:</strong> проведите курицу через дорогу, шаг за шагом увеличивая множитель.",
      "<strong>Сложность:</strong> Легко (10% риск, 15 полос, до 4.57x), Средне (20%, 12 полос, до 13.68x), Хард (33%, 10 полос, до 54.22x), Экстрим (50%, 8 полос, до 240.64x).",
      "<strong>Вывод:</strong> нажмите «Забрать» после любого пройденного шага, пока не выехала машина."
    ]
  },
  slots: {
    rtp: "RTP 94.8%",
    steps: [
      "<strong>Кластеры 7×7:</strong> 5 или более одинаковых конфет, соприкасающихся по вертикали/горизонтали, образуют выигрышный кластер.",
      "<strong>Каскады (Tumble):</strong> выигрышные конфеты взрываются, а сверху падают новые в том же спине.",
      "<strong>Множители на клетках:</strong> первый взрыв помечает клетку, второй активирует <b>2x</b>, каждый следующий удваивает до <b>128x</b>. Множители под кластером суммируются!"
    ]
  },
  crash: {
    rtp: "RTP 94%",
    steps: [
      "<strong>Полёт:</strong> после старта множитель растёт экспоненциально от 1.00x до случайной точки краша (до 1000x).",
      "<strong>Кэшаут:</strong> успейте нажать «Забрать» до взрыва ракеты или задайте авто-вывод (от 1.05x).",
      "<strong>Мгновенная фиксация:</strong> сервер фиксирует множитель в момент поступления вашего клика без задержек БД."
    ]
  },
  mines: {
    rtp: "RTP 94%",
    steps: [
      "<strong>Поле 5×5:</strong> выберите от 1 до 24 мин и открывайте безопасные клетки с кристаллами.",
      "<strong>Множитель:</strong> растёт с каждым кристаллом; чем больше мин, тем выше выплата за шаг.",
      "<strong>Авто-ход и вывод:</strong> можно открывать случайную клетку кнопкой «Авто» и забрать выигрыш в любой момент."
    ]
  },
  plinko: {
    rtp: "RTP 92–93%",
    steps: [
      "<strong>Пирамида 8 рядов:</strong> шарик отскакивает влево/вправо на каждом пине и падает в одну из 9 лунок.",
      "<strong>Риски:</strong> Низкий (до 4x), Средний (до 10x), Высокий (до 22x).",
      "<strong>Мульти-бросок:</strong> можно запускать от 1 до 50 шариков за раз и докидывать новые прямо в полёте."
    ]
  },
  roulette: {
    rtp: "RTP 91.9–94.9%",
    steps: [
      "<strong>Европейское колесо:</strong> 37 секторов — числа 1–36 (красные/чёрные) и зелёный Зеро (0).",
      "<strong>Выплаты:</strong> Красное/Чёрное/Чёт/Нечет/1–18/19–36 — <b>1.95x</b>; Дюжины (1–12, 13–24, 25–36) — <b>2.85x</b>; Зеро или точное число — <b>34x</b>."
    ]
  },
  tower: {
    rtp: "RTP 94%",
    steps: [
      "<strong>8 этажей:</strong> на каждом этаже выберите безопасную ячейку без ловушки.",
      "<strong>Сложность:</strong> Легко (4 колонки, 1 ловушка), Средне (3 колонки, 1 ловушка), Хард (3 колонки, 2 ловушки).",
      "<strong>Кэшаут:</strong> заберите выигрыш после любого пройденного этажа или дойдите до вершины."
    ]
  },
  wheel: {
    rtp: "RTP 93.3%",
    steps: [
      "<strong>12 секторов:</strong> вращайте колесо и получайте множитель сектора, на который укажет стрелка.",
      "<strong>Множители:</strong> 0x, 0.5x, 1.2x, 1.5x, 2x, 2.5x и главный сектор <b>3.0x</b>."
    ]
  },
  blackjack: {
    rtp: "RTP ~96%",
    steps: [
      "<strong>Цель:</strong> набрать сумму карт ближе к 21, чем у дилера, не превысив 21.",
      "<strong>Дилер:</strong> добирает карты до 17 очков включительно.",
      "<strong>Выплаты:</strong> натуральный Блэкджек (21 с 2 карт) — <b>2.4x</b>, обычная победа — <b>1.95x</b>, ничья — возврат ставки."
    ]
  },
  dice: {
    rtp: "RTP 93%",
    steps: [
      "<strong>Бросок 1–100:</strong> выберите направление «Меньше» или «Больше» и сдвиньте ползунок (шанс от 5% до 90%).",
      "<strong>Множитель:</strong> рассчитывается автоматически как 93 / шанс%."
    ]
  },
  coinflip: {
    rtp: "RTP 95%",
    steps: [
      "<strong>50 на 50:</strong> выберите Орёл или Решка и подбросьте монету.",
      "<strong>Выплата:</strong> при угадывании стороны вы получаете <b>1.90x</b>."
    ]
  },
  hilo: {
    rtp: "RTP ~90%",
    steps: [
      "<strong>Угадай следующую карту:</strong> выберите, будет ли следующая карта выше или ниже текущей (2 → Туз).",
      "<strong>Важно:</strong> выпадение равной карты считается проигрышем; коэффициент зависит от вероятности."
    ]
  },
  limbo: {
    rtp: "RTP 94%",
    steps: [
      "<strong>Целевой множитель:</strong> укажите цель от 1.05x до 1000x.",
      "<strong>Победа:</strong> если выпавший результат больше или равен вашей цели — ставка умножается на цель."
    ]
  },
  keno: {
    rtp: "RTP 91–93.5%",
    steps: [
      "<strong>Поле 1–25:</strong> выберите от 1 до 8 чисел (или нажмите «Авто»).",
      "<strong>Розыгрыш:</strong> сервер случайно выбирает 8 чисел; чем больше совпадений, тем выше множитель (до <b>250x</b>)."
    ]
  },
  cases: {
    rtp: "RTP 90.8%",
    steps: [
      "<strong>4 тира кейсов:</strong> Бронза ($1), Серебро ($5), Золото ($20), Королевский ($50).",
      "<strong>Дроп:</strong> случайный предмет с множителем от 0.2x до мифического <b>10x</b>."
    ]
  },
  baccarat: {
    rtp: "RTP ~95%",
    steps: [
      "<strong>Классическая Баккара:</strong> ставка на Игрока (<b>1.95x</b>), Банкира (<b>1.90x</b>) или Ничью (<b>8x</b>).",
      "<strong>Подсчёт:</strong> десятки и картинки = 0, Туз = 1; учитывается последняя цифра суммы (ближе к 9 побеждает)."
    ]
  },
  thimbles: {
    rtp: "RTP 93.3%",
    steps: [
      "<strong>3 стакана:</strong> выберите 1 шарик (<b>2.80x</b>) или 2 шарика (<b>1.40x</b>).",
      "<strong>Победа:</strong> угадайте стакан, под которым спрятан золотой шарик."
    ]
  },
  rps: {
    rtp: "RTP 95%",
    steps: [
      "<strong>Камень-Ножницы-Бумага:</strong> выберите жест против бота.",
      "<strong>Выплаты:</strong> победа — <b>1.85x</b>, ничья — возврат ставки (<b>1.0x</b>)."
    ]
  },
  penalty: {
    rtp: "RTP 92–93%",
    steps: [
      "<strong>5 зон ворот:</strong> выберите точку удара и сложность (Обычный — вратарь закрывает 2 зоны, <b>1.55x</b>; Сложный — 3 зоны, <b>2.30x</b>)."
    ]
  },
  scratch: {
    rtp: "RTP 91.7%",
    steps: [
      "<strong>Билет 3×3:</strong> купите билет и сотрите защитный слой (или нажмите «Стереть всё»).",
      "<strong>Выигрыш:</strong> 3 одинаковых символа приносят от 1.2x до <b>10x</b>."
    ]
  },
  dice7: {
    rtp: "RTP 91.7%",
    steps: [
      "<strong>Бросок 2 кубиков:</strong> угадайте сумму — Меньше 7 (<b>2.20x</b>), Больше 7 (<b>2.20x</b>), Ровно 7 (<b>5.50x</b>) или Дубль (<b>5.50x</b>)."
    ]
  },
  sweetbonanza: {
    rtp: "RTP 95.0%",
    steps: [
      "<strong>Поле 6×5:</strong> выигрывают любые 8+ одинаковых символов на экране (Pay Anywhere) с каскадами.",
      "<strong>Бонуска:</strong> включите <b>2× Шанс</b> (+25% к ставке) или нажмите <b>Купить бонуску (50×)</b> для 10 Free Spins с бомбами до <b>100×</b>."
    ]
  },
  zeus: {
    rtp: "RTP 95.0%",
    steps: [
      "<strong>Gates of Olympus 6×5:</strong> 8+ символов в любом месте дают каскад и вызывают молнии-множители.",
      "<strong>Накопительный множитель:</strong> во время 10 Free Spins все выпавшие молнии суммируются в глобальный множитель до <b>250×</b>."
    ]
  },
  doghouse: {
    rtp: "RTP 95.2%",
    steps: [
      "<strong>5×3, 20 линий:</strong> собирайте комбинации от 3 символов слева направо.",
      "<strong>Липкие Wild-будки:</strong> на барабанах 2–4 выпадают будки <b>2×</b> и <b>3×</b>, которые прилипают на все 9 Free Spins."
    ]
  },
  race: {
    rtp: "RTP 95.0%",
    steps: [
      "<strong>2 машины вертикально:</strong> в каждом раунде Красное Авто #1 и Зелёное Авто #2 уходят от погони вверх по трассе, а множитель растёт от 1.00×.",
      "<strong>Две ставки сразу:</strong> ставьте на Авто #1, на Авто #2 или одновременно на обе машины (с авто-выводом или ручным кэшаутом).",
      "<strong>Независимое задержание:</strong> в любой момент полиция может задержать Авто #1 и/или Авто #2 — успейте забрать выигрыш до ареста выбранной машины!"
    ]
  },
  pvp: {
    rtp: "Комиссия 5%",
    steps: [
      "<strong>Игра против людей:</strong> создайте комнату (Монетка, Кубики или КНБ) или зайдите в открытую комнату другого игрока.",
      "<strong>Выплата 1.90×:</strong> победитель дуэли мгновенно забирает банк."
    ]
  },
  cryptomines: {
    rtp: "RTP 94.0%",
    steps: [
      "<strong>5×5 Крипто-поле:</strong> открывайте токены (BTC, ETH, TON, SOL) и избегайте Рагпулов.",
      "<strong>Кэшаут:</strong> заберите выигрыш в любой момент после первого открытого токена."
    ]
  },
  cryptomerge: {
    rtp: "RTP 94.5%",
    steps: [
      "<strong>Слияние токенов:</strong> объединяйте монеты от <b>DOGE</b> до <b>WHALE (85×)</b>.",
      "<strong>Риск:</strong> с каждым уровнем множитель растёт, но неудачное слияние сжигает ставку."
    ]
  },
  minecraft: {
    rtp: "RTP 94.0%",
    steps: [
      "<strong>Кирка ломает блоки:</strong> вы начинаете с <b>Деревянной кирки</b> (прочность 6/6) — каждый разбитый блок приносит деньги по своей ценности (от Земли до Алмаза).",
      "<strong>Апгрейд и Верстак:</strong> попадание на <b>Блок апгрейда ⬆️</b> улучшает кирку (Деревянная → Каменная → Железная → Золотая → Алмазная → Незеритовая <b>15×</b>), а <b>Верстак 🛠️</b> полностью чинит прочность. Игра заканчивается, когда кирка ломается — вся добыча остаётся у вас!"
    ]
  }
};

const WHEEL_SECTORS = [0, 1.5, 0, 2, 0.5, 0, 1.2, 0, 2.5, 0, 0.5, 3];
const WHEEL_COLORS = ['#1e293b','#2563eb','#1e293b','#7c3aed','#475569','#1e293b','#10b981','#1e293b','#0284c7','#1e293b','#475569','#d97706'];
const ROUL_ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const RED_NUMS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const PLINKO_BUCKETS = {
  low: [4.0, 1.8, 1.1, 0.85, 0.6, 0.85, 1.1, 1.8, 4.0],
  medium: [10.0, 3.0, 1.4, 0.6, 0.35, 0.6, 1.4, 3.0, 10.0],
  high: [22.0, 4.5, 1.3, 0.3, 0.2, 0.3, 1.3, 4.5, 22.0]
};
const CASE_PRICES = { bronze: 1, silver: 5, gold: 20, royal: 50 };
const CASE_ITEMS = [
  { label: "0.2x", name: "Кепка Street", mult: 0.2, weight: 400, rarity: "common", icon: "🧢" },
  { label: "0.5x", name: "AirPods Pro", mult: 0.5, weight: 260, rarity: "common", icon: "🎧" },
  { label: "1.0x", name: "Apple Watch", mult: 1.0, weight: 150, rarity: "uncommon", icon: "⌚" },
  { label: "1.5x", name: "iPhone 16 Pro", mult: 1.5, weight: 90, rarity: "rare", icon: "📱" },
  { label: "2.5x", name: "MacBook Pro", mult: 2.5, weight: 55, rarity: "epic", icon: "💻" },
  { label: "5.0x", name: "Porsche 911", mult: 5.0, weight: 35, rarity: "legendary", icon: "🏎️" },
  { label: "10.0x", name: "Супер-яхта", mult: 10.0, weight: 10, rarity: "mythic", icon: "🛥️" }
];
const CASE_EMOJI_TO_SVG = { "🪙": "coin", "💵": "cash", "💰": "bag", "💍": "ring", "💎": "diamond", "👑": "crown", "🏆": "trophy" };
const SCRATCH_SYM_TO_SVG = { "🍋": "lemon", "🍒": "cherry", "🔔": "bell", "💎": "diamond", "👑": "crown", "🍀": "clover" };
const PERM_LABELS = {
  view_stats: "Статистика",
  manage_balance: "Балансы",
  manage_withdrawals: "Выводы",
  manage_staff: "Персонал"
};
const KENO_PAY = {
  1:{1:2.85}, 2:{1:0.5,2:7.4}, 3:{2:2.5,3:16.5}, 4:{2:1.5,3:4.5,4:25},
  5:{2:0.65,3:2.6,4:11.5,5:48}, 6:{2:0.25,3:1.75,4:5.8,5:23,6:90},
  7:{3:1.2,4:3.4,5:12.5,6:50,7:160}, 8:{3:0.85,4:2.2,5:6.5,6:24,7:80,8:250}
};
const WD_STATUS_RU = { pending: "Ожидает", approved: "Выплачено", rejected: "Отклонено" };

function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

let state = {
  isDemo: false, playMode: "real", demoBalance: 10000.00, semiBalance: 1000.00, realBalance: 0.00,
  userId: null, username: "Игрок", gamesPlayed: 0, totalWon: 0,
  limits: {
    max_bet: 100, max_win: 1000,
    max_bet_enabled: true, max_win_enabled: true,
    withdrawals_enabled: true, min_withdraw: 1,
    max_pending_withdrawals: 2, maintenance_mode: false
  },
  ownerPin: "",
  ownerAuditCache: [],
  withdrawals: [], isAdmin: false, isOwner: false, permissions: [], busy: false,
  currentTab: "lobby", currentGame: null, currentCat: "all",
  pendingBalance: null,
  pendingOutcome: null,
  activeMines: null, demoMines: null,
  activeCrash: null, demoCrash: null,
  activeTower: null, demoTower: null,
  activeBj: null, demoBj: null,
  activeChicken: null, demoChicken: null,
  activeCryptoMines: null, activeCryptoMerge: null, activePenalty: null,
  hiloCard: 7,
  demoHiloCard: Math.floor(Math.random() * 11) + 3,
  wheelRotation: 0, coinAngle: 0,
  kenoPicks: [], scratchState: null,
  soundOn: loadJSON("tc_sound", true),
  favorites: loadJSON("tc_favs", []),
  recentGames: loadJSON("tc_recent", []),
  gameHistory: {},
  sessionBets: loadJSON("tc_session_bets", []),
  adminUsersCache: [],
  adminStaffCache: []
};

// ==================== ЗВУКОВЫЕ ЭФФЕКТЫ (Web Audio API) ====================
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playSFX(kind) {
  if (!state.soundOn) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const beep = (freq, dur, type = "sine", vol = 0.08, delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(vol, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now + delay); osc.stop(now + delay + dur);
    };
    if (kind === "tap") beep(520, 0.05, "triangle", 0.06);
    else if (kind === "tick") beep(740, 0.035, "sine", 0.045);
    else if (kind === "win") {
      beep(523.25, 0.11, "triangle", 0.09, 0);
      beep(659.25, 0.11, "triangle", 0.09, 0.09);
      beep(783.99, 0.18, "triangle", 0.10, 0.18);
    } else if (kind === "bigwin") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => beep(f, 0.16, "triangle", 0.11, idx * 0.08));
    } else if (kind === "lose") {
      beep(260, 0.13, "sawtooth", 0.06, 0);
      beep(190, 0.18, "sawtooth", 0.06, 0.1);
    } else if (kind === "boom") {
      beep(140, 0.25, "sawtooth", 0.11, 0);
      beep(80, 0.30, "square", 0.09, 0.06);
    }
  } catch {}
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  saveJSON("tc_sound", state.soundOn);
  updateSoundUI();
  if (state.soundOn) playSFX("tap");
  showToast(state.soundOn ? "Звук включён" : "Звук отключён", "info");
}

function updateSoundUI() {
  const btn = document.getElementById("soundToggle");
  if (!btn) return;
  btn.innerHTML = icon(state.soundOn ? "soundOn" : "soundOff", 17);
  btn.classList.toggle("muted", !state.soundOn);
}

function hydrateStaticIcons() {
  const bIco = document.getElementById("brandIcon");
  if (bIco) bIco.innerHTML = icon("crown", 20);
  const aIco = document.getElementById("ageModalIcon");
  if (aIco) aIco.innerHTML = icon("crown", 42);
  const sIco = document.getElementById("searchIcon");
  if (sIco) sIco.innerHTML = icon("search", 15);
  const asIco = document.getElementById("adminSearchIcon");
  if (asIco) asIco.innerHTML = icon("search", 15);
  document.querySelectorAll("[data-ico]").forEach(el => {
    const name = el.getAttribute("data-ico");
    const sz = parseInt(el.getAttribute("data-size") || "15", 10);
    el.innerHTML = icon(name, sz);
  });
}

function openGameRules() {
  const gid = state.currentGame;
  if (!gid) return;
  const meta = GAMES.find(g => g.id === gid);
  const rule = GAME_RULES[gid];
  if (!meta || !rule) return;
  document.getElementById("rulesIcon").innerHTML = icon(meta.id, 30);
  document.getElementById("rulesTitle").textContent = meta.name;
  document.getElementById("rulesRtp").textContent = rule.rtp;
  const list = document.getElementById("rulesList");
  const betLimStr = state.limits.max_bet_enabled !== false ? `$${state.limits.max_bet}` : "без лимита";
  const winLimStr = state.limits.max_win_enabled !== false ? `$${state.limits.max_win}` : "без лимита";
  list.innerHTML = rule.steps.map(s => `<li>${s}</li>`).join("") +
    `<li><strong>Лимиты:</strong> макс. ставка ${betLimStr}, макс. выигрыш ${winLimStr}.</li>`;
  document.getElementById("rulesModal")?.classList.add("open");
  haptic("tap"); playSFX("tap");
}

function closeRulesModal() {
  document.getElementById("rulesModal")?.classList.remove("open");
}

// ==================== ТОСТЫ И 18+ ====================
function showToast(msg, type = "info") {
  const box = document.getElementById("toastContainer");
  if (!box) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity 0.25s"; setTimeout(() => el.remove(), 260); }, 2800);
}

function initAgeGate() {
  if (!loadJSON("tc_age_ok", false)) {
    document.getElementById("ageModal")?.classList.add("open");
  }
}
function acceptAgeGate() {
  saveJSON("tc_age_ok", true);
  document.getElementById("ageModal")?.classList.remove("open");
  playSFX("tap");
}

// ==================== РЕЕСТР ТАЙМЕРОВ И ЖИЗНЕННЫЙ ЦИКЛ ====================
let screenToken = 0;
const timers = { timeouts: new Set(), intervals: new Set(), rafs: new Set() };

function safeTimeout(fn, ms) {
  const tok = screenToken;
  const id = setTimeout(() => {
    timers.timeouts.delete(id);
    if (tok === screenToken) fn();
  }, ms);
  timers.timeouts.add(id);
  return id;
}

function safeInterval(fn, ms) {
  const tok = screenToken;
  const id = setInterval(() => {
    if (tok !== screenToken) { clearInterval(id); timers.intervals.delete(id); return; }
    fn();
  }, ms);
  timers.intervals.add(id);
  return id;
}

function safeRAF(fn) {
  const tok = screenToken;
  const id = requestAnimationFrame((now) => {
    timers.rafs.delete(id);
    if (tok === screenToken) fn(now);
  });
  timers.rafs.add(id);
  return id;
}

function cleanupLoops() {
  screenToken += 1;
  timers.timeouts.forEach(id => clearTimeout(id));
  timers.timeouts.clear();
  timers.intervals.forEach(id => clearInterval(id));
  timers.intervals.clear();
  timers.rafs.forEach(id => cancelAnimationFrame(id));
  timers.rafs.clear();

  if (typeof cleanupV6 === "function") cleanupV6();
  if (crashRuntime) {
    crashRuntime.flying = false;
    crashRuntime = null;
  }
  crashStarting = false;
  flushPlinkoOnExit();

  if (state.scratchState && state.scratchState.balance !== undefined) {
    const s = state.scratchState;
    state.scratchState = null;
    applyBalance(s.balance);
    recordSessionBet("scratch", s.bet, s.win, s.win_symbol ? `3x ${s.win_symbol} (${s.multiplier}x)` : "Билет завершён");
  }
  if (state.pendingOutcome) {
    const o = state.pendingOutcome;
    state.pendingOutcome = null;
    recordSessionBet(o.gameId, o.bet, o.win, o.extra || "");
  }
  if (state.pendingBalance !== null) {
    applyBalance(state.pendingBalance);
    state.pendingBalance = null;
  }
  state.busy = false;
}

function handleStaleApiError() {
  if (!state.isDemo) loadProfile();
}

function haptic(type) {
  try {
    if (!tg || !tg.HapticFeedback) return;
    if (type === "win") tg.HapticFeedback.notificationOccurred("success");
    else if (type === "lose") tg.HapticFeedback.notificationOccurred("error");
    else tg.HapticFeedback.impactOccurred("light");
  } catch {}
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
}

function parseCardRank(card) {
  const m = String(card || "").match(/^(10|[2-9JQKA])/);
  return m ? m[1] : "0";
}

function parseApiError(data, status) {
  if (!data) return `Ошибка сервера (${status})`;
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail.map(e => {
      if (typeof e === "string") return e;
      const field = Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : "";
      return field ? `${field}: ${e.msg || "неверное значение"}` : (e.msg || "Ошибка данных");
    }).join("; ");
  }
  if (typeof data.detail === "object") return JSON.stringify(data.detail);
  return `Ошибка запроса (${status})`;
}

async function apiFetch(path, options = {}) {
  const initData = tg && tg.initData ? tg.initData : "";
  const res = await fetch(API_URL + path, {
    ...options,
    headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": initData, ...(state.playMode === "semi" ? { "X-Play-Mode": "semi" } : {}), ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(parseApiError(data, res.status));
  return data;
}

function getBal() { return state.playMode === "demo" || state.isDemo ? state.demoBalance : (state.playMode === "semi" ? state.semiBalance : state.realBalance); }

function applyBalance(newBal) {
  const val = Math.max(0, Math.round(Number(newBal) * 100) / 100);
  if (state.playMode === "demo" || state.isDemo) state.demoBalance = val;
  else if (state.playMode === "semi") state.semiBalance = val;
  else state.realBalance = val;
  updateBalanceUI(true);
}

function deductBetNow(bet) {
  const prev = getBal();
  applyBalance(prev - bet);
  return prev;
}

function setPlayMode(mode) {
  if (state.busy || plinkoState.balls.length > 0 || plinkoState.requesting) {
    showToast("Дождитесь окончания текущего раунда", "warn");
    return;
  }
  state.playMode = mode;
  state.isDemo = (mode === "demo");
  if (state.isDemo && state.demoBalance < 10) state.demoBalance = 10000.00;
  ["real", "semi", "demo"].forEach(m => {
    const b = document.getElementById("pmBtn-" + m);
    if (b) b.classList.toggle("active", m === mode);
  });
  updateBalanceUI(true);
  updateWalletUI();
  haptic("tap"); playSFX("tap");
  const labels = { real: "💵 Реальный режим", semi: "💎 Полу-Демо (постоянный, без вывода)", demo: "🎮 Локальный Демо ($10 000)" };
  showToast(labels[mode] || mode, mode === "real" ? "success" : "info");
  if (state.currentGame === "skins_hub" && typeof openSkinsHubV8 === "function") {
    openSkinsHubV8(typeof skinsTabV8 !== "undefined" ? skinsTabV8 : "cases");
  } else if (state.currentTab === "game" && state.currentGame) {
    openGame(state.currentGame);
  } else {
    renderGamesGrid();
  }
}

async function buySemiStars(stars) {
  try {
    const d = await apiFetch("/api/stars/invoice", { method: "POST", body: JSON.stringify({ stars, mode: "semi" }) });
    if (d.invoice_url && tg && tg.openInvoice) {
      tg.openInvoice(d.invoice_url, (st) => {
        if (st === "paid") { playSFX("deposit_stars"); showToast(`💎 Зачислено ${fmtUSD(stars * 100)} на Полу-Демо!`, "success"); loadProfile(); }
      });
    } else if (d.invoice_url) {
      window.open(d.invoice_url, "_blank");
    }
  } catch (e) { showToast(e.message, "error"); }
}

function updateBalanceUI(bump = false) {
  const balFormatted = fmtUSD(getBal());
  const balPlain = balFormatted.replace(/^\$/, "");
  document.getElementById("balanceDisplay").textContent = balPlain;
  document.querySelectorAll(".bet-bal-live").forEach(el => { el.textContent = `Баланс: ${balFormatted}`; });
  const pill = document.getElementById("demoToggle");
  if (pill) {
    pill.textContent = state.playMode === "demo" ? "ДЕМО ВКЛ" : (state.playMode === "semi" ? "ПОЛУ-ДЕМО" : "ДЕМО ВЫКЛ");
    pill.classList.toggle("active", state.playMode !== "real");
  }
  const mt = document.getElementById("gameModeTag");
  if (mt) {
    mt.textContent = state.playMode === "demo" ? "ДЕМО" : (state.playMode === "semi" ? "ПОЛУ-ДЕМО" : "РЕАЛ");
    mt.classList.toggle("demo", state.playMode !== "real");
  }
  if (bump) {
    const b = document.getElementById("balanceBox");
    b.classList.add("bump");
    setTimeout(() => b.classList.remove("bump"), 180);
  }
}

function toggleDemo() {
  setPlayMode(state.playMode === "demo" ? "real" : "demo");
}

function showBanner(elId, type, text) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.className = "result-banner " + type;
  el.textContent = text;
}

function recordSessionBet(gameId, bet, win, extra = "") {
  const meta = GAMES.find(g => g.id === gameId);
  const entry = {
    ts: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    game: meta ? meta.name : gameId,
    bet: Number(bet),
    win: Number(win),
    demo: state.isDemo,
    extra
  };
  state.sessionBets.unshift(entry);
  if (state.sessionBets.length > 30) state.sessionBets.pop();
  saveJSON("tc_session_bets", state.sessionBets);
}

function renderSessionHistory() {
  const box = document.getElementById("sessionHistoryList");
  if (!box) return;
  if (!state.sessionBets.length) {
    box.innerHTML = '<div style="color:var(--muted);font-size:12.5px;">Ставок в этой сессии пока нет</div>';
    return;
  }
  box.innerHTML = state.sessionBets.map(item => {
    const diff = Math.round((item.win - item.bet) * 100) / 100;
    const col = diff > 0 ? "#34d399" : (diff < 0 ? "#f87171" : "#fbbf24");
    const sign = diff > 0 ? "+" : "";
    return `
      <div class="row-item">
        <div>
          <strong>${escHtml(item.game)}</strong>
          <span style="font-size:10px;color:var(--muted);margin-left:5px;">${item.demo ? "ДЕМО" : "РЕАЛ"} • ${escHtml(item.ts)}</span>
          <div style="font-size:11px;color:var(--muted);">Ставка $${item.bet.toFixed(2)}${item.extra ? " • " + escHtml(item.extra) : ""}</div>
        </div>
        <div style="color:${col};font-weight:900;">${sign}$${diff.toFixed(2)}</div>
      </div>
    `;
  }).join("");
}

function clearSessionHistory() {
  state.sessionBets = [];
  saveJSON("tc_session_bets", []);
  renderSessionHistory();
  showToast("История сессии очищена", "info");
}

function pushGameHistory(gameId, label, cls = "") {
  if (!state.gameHistory[gameId]) state.gameHistory[gameId] = [];
  state.gameHistory[gameId].unshift({ label, cls });
  if (state.gameHistory[gameId].length > 12) state.gameHistory[gameId].pop();
  renderGameHistory(gameId);
}

function renderGameHistory(gameId) {
  const strip = document.getElementById("gameHistStrip");
  if (!strip) return;
  const list = state.gameHistory[gameId] || [];
  if (!list.length) {
    strip.innerHTML = '<span style="font-size:10.5px;color:var(--muted);">История раундов появится здесь</span>';
    return;
  }
  strip.innerHTML = list.map(h => `<span class="hist-pill ${h.cls}">${escHtml(h.label)}</span>`).join("");
}

function showOutcome(elId, bet, win, extra = "", gameId = state.currentGame) {
  const profit = Math.round((win - bet) * 100) / 100;
  const prefix = extra ? extra + " • " : "";
  if (gameId) recordSessionBet(gameId, bet, win, extra);
  if (win > bet) {
    haptic("win");
    playSFX(win >= bet * 4 ? "bigwin" : "win");
    showBanner(elId, "win", `${prefix}Выигрыш $${win.toFixed(2)} (+$${profit.toFixed(2)})`);
  } else if (win === bet && bet > 0) {
    haptic("tap"); playSFX("tap");
    showBanner(elId, "warn", `${prefix}Возврат ставки $${win.toFixed(2)}`);
  } else if (win > 0 && win < bet) {
    haptic("lose"); playSFX((state.playMode === "real" && !state.isDemo && getBal() < 0.01 && state.limits.zero_sound_enabled !== false) ? "zero_balance" : "lose", { gain: 0.95 });
    showBanner(elId, "warn", `${prefix}Частичный возврат $${win.toFixed(2)} (-$${(bet - win).toFixed(2)})`);
  } else {
    haptic("lose"); playSFX((state.playMode === "real" && !state.isDemo && getBal() < 0.01 && state.limits.zero_sound_enabled !== false) ? "zero_balance" : "lose", { gain: 0.95 });
    showBanner(elId, "lose", `${prefix}Проигрыш -$${bet.toFixed(2)}`);
  }
}

function hasActiveSession(gameId) {
  if (gameId === "mines") return !!(state.isDemo ? state.demoMines : state.activeMines);
  if (gameId === "crash") return !!(state.isDemo ? state.demoCrash : state.activeCrash);
  if (gameId === "tower") return !!(state.isDemo ? state.demoTower : state.activeTower);
  if (gameId === "blackjack") return !!(state.isDemo ? state.demoBj : state.activeBj);
  if (gameId === "chicken") return !!(state.isDemo ? state.demoChicken : state.activeChicken);
  if (gameId === "cryptomines") return !state.isDemo && !!state.activeCryptoMines;
  if (gameId === "cryptomerge") return !state.isDemo && !!state.activeCryptoMerge;
  if (gameId === "penalty") return !state.isDemo && !!state.activePenalty;
  return false;
}

function hasPerm(perm) {
  return state.isOwner || (Array.isArray(state.permissions) && state.permissions.includes(perm));
}

function toggleFavorite(e, gameId) {
  e.stopPropagation();
  const idx = state.favorites.indexOf(gameId);
  if (idx >= 0) {
    state.favorites.splice(idx, 1);
    showToast("Убрано из избранного", "info");
  } else {
    state.favorites.push(gameId);
    showToast("Добавлено в избранное", "warn");
  }
  saveJSON("tc_favs", state.favorites);
  haptic("tap"); playSFX("tap");
  renderGamesGrid();
}

function renderGamesGrid() {
  const cat = state.currentCat || "all";
  const q = (document.getElementById("gameSearch")?.value || "").trim().toLowerCase();
  let list = GAMES;
  if (cat === "fav") list = GAMES.filter(g => state.favorites.includes(g.id));
  else if (cat === "recent") list = state.recentGames.map(id => GAMES.find(g => g.id === id)).filter(Boolean);
  else if (cat !== "all") list = GAMES.filter(g => g.cat === cat);

  if (q) {
    list = list.filter(g => g.name.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q) || g.id.includes(q));
  }

  const grid = document.getElementById("gamesGrid");
  if (!list.length) {
    grid.innerHTML = `<div class="panel" style="grid-column:1/-1;text-align:center;color:var(--muted);font-size:13px;">Игры не найдены</div>`;
    return;
  }

  grid.innerHTML = list.map(g => {
    const isFav = state.favorites.includes(g.id);
    const isActive = hasActiveSession(g.id);
    const badgeHtml = isActive
      ? `<div class="game-badge live-session">В ИГРЕ</div>`
      : (g.badge ? `<div class="game-badge ${g.badge==='LIVE'||g.badge==='TOP'||g.badge==='HIT'?'hot':''}">${g.badge}</div>` : "");
    const poster = (typeof gamePosterSVG === "function") ? gamePosterSVG(g.id) : icon(g.id, 42);
    return `
      <div class="game-card poster-card ${isActive ? 'has-active' : ''}" onclick="openGame('${g.id}')">
        ${poster}
        <div class="poster-scrim"></div>
        <button class="fav-btn ${isFav ? 'is-fav' : ''}" onclick="toggleFavorite(event, '${g.id}')" title="В избранное">${icon(isFav ? "starFill" : "star", 13)}</button>
        ${badgeHtml}
        <div class="poster-meta">
          <div class="poster-kicker">T ORIGINALS</div>
          <div class="game-name">${g.name}</div>
        </div>
      </div>
    `;
  }).join("");
}

function filterGames(cat, btn) {
  state.currentCat = cat;
  document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderGamesGrid();
}

async function loadProfile() {
  try {
    const data = await apiFetch("/api/me");
    state.userId = data.user_id;
    state.username = data.username || "Игрок";
    state.realBalance = data.balance;
    if (data.semi_demo_balance != null) state.semiBalance = Number(data.semi_demo_balance);
    if (typeof window.startLiveFeedLoopV8 === 'function') window.startLiveFeedLoopV8();
    state.gamesPlayed = data.games_played;
    state.totalWon = data.total_won;
    if (data.hilo_card) state.hiloCard = data.hilo_card;
    if (data.limits) state.limits = { ...state.limits, ...data.limits };
    state.activeMines = data.active_mines;
    state.activeCrash = data.active_crash;
    state.activeTower = data.active_tower;
    state.activeBj = data.active_blackjack;
    state.activeChicken = data.active_chicken;
    state.activeCryptoMines = data.active_cryptomines || null;
    state.activeCryptoMerge = data.active_cryptomerge || null;
    state.activePenalty = data.active_penalty || null;
    state.withdrawals = data.withdrawals || [];
    state.isAdmin = !!data.is_admin;
    state.isOwner = !!data.is_owner;
    state.permissions = Array.isArray(data.permissions) ? data.permissions : [];

    document.getElementById("welcomeTitle").textContent = `Привет, ${state.username}!`;
    document.getElementById("welcomeAva").textContent = state.username.charAt(0).toUpperCase();
    document.getElementById("profName").textContent = state.username;
    document.getElementById("profId").textContent = state.userId;
    document.getElementById("profBal").textContent = fmtUSD(state.realBalance).replace(/^\$/, "");
    document.getElementById("profGames").textContent = state.gamesPlayed;
    document.getElementById("profWon").textContent = fmtUSD(state.totalWon).replace(/^\$/, "");
    renderWithdrawals();
    renderSessionHistory();
    renderGamesGrid();

    const admEl = document.getElementById("adminPanel");
    if (state.isAdmin) {
      admEl.style.display = "block";
      document.getElementById("admStatsSection").style.display = hasPerm("view_stats") ? "block" : "none";
      document.getElementById("admUsersSection").style.display = hasPerm("view_stats") ? "block" : "none";
      document.getElementById("admBalanceSection").style.display = hasPerm("manage_balance") ? "block" : "none";
      document.getElementById("admWithdrawSection").style.display = hasPerm("manage_withdrawals") ? "block" : "none";
      document.getElementById("admStaffSection").style.display = hasPerm("manage_staff") ? "block" : "none";
      const ownSec = document.getElementById("ownerPanelSection");
      if (ownSec) ownSec.style.display = state.isOwner ? "block" : "none";
      if (hasPerm("manage_balance") && !document.getElementById("adminTargetId").value) {
        document.getElementById("adminTargetId").value = state.userId;
      }
      loadAdminOverview();
      if (hasPerm("manage_staff")) loadAdminStaff();
      if (state.isOwner && state.ownerPin) loadOwnerAudit();
    } else if (admEl) {
      admEl.style.display = "none";
    }
    updateWalletUI();
    updateBalanceUI();
  } catch {
    state.isDemo = true;
    document.getElementById("welcomeTitle").textContent = "Привет, Гость (Демо)!";
    document.getElementById("profName").textContent = "Гость (Демо)";
    renderWithdrawals();
    renderSessionHistory();
    updateBalanceUI();
  }
}

function renderWithdrawals() {
  const box = document.getElementById("withdrawList");
  if (!state.withdrawals.length) {
    box.innerHTML = '<div style="color:var(--muted);font-size:13px;">Заявок пока нет</div>';
    return;
  }
  box.innerHTML = state.withdrawals.map(w => `
    <div class="row-item">
      <div><strong>Заявка #${w.id}</strong> • $${Number(w.amount).toFixed(2)}</div>
      <span class="badge ${w.status}">${WD_STATUS_RU[w.status] || w.status}</span>
    </div>
  `).join("");
}

async function loadLeaderboard() {
  const box = document.getElementById("leadersList");
  box.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const data = await apiFetch("/api/leaderboard");
    if (!data.leaders || !data.leaders.length) {
      box.innerHTML = '<div style="color:var(--muted);font-size:13px;">Пока нет сыгранных партий</div>';
      return;
    }
    const medals = [icon("medalGold", 18), icon("medalSilver", 18), icon("medalBronze", 18)];
    box.innerHTML = data.leaders.map((u, i) => `
      <div class="row-item">
        <div>
          <strong style="display:inline-flex;align-items:center;gap:5px;">${medals[i] || (i + 1) + "."} ${escHtml(u.username)}</strong>
          <div style="font-size:11px;color:var(--muted);">Игр: ${u.games_played}</div>
        </div>
        <div style="color:var(--gold);font-weight:900;">$${Number(u.total_won).toFixed(2)}</div>
      </div>
    `).join("");
  } catch (e) {
    box.innerHTML = `<div style="color:var(--muted);font-size:13px;">${escHtml(e.message)}</div>`;
  }
}

function renderAdminUsers() {
  const uBox = document.getElementById("adminUsersList");
  if (!uBox) return;
  const q = (document.getElementById("adminUserSearch")?.value || "").trim().toLowerCase();
  const filtered = state.adminUsersCache.filter(u =>
    !q || String(u.user_id).includes(q) || String(u.username || "").toLowerCase().includes(q)
  );
  if (!filtered.length) {
    uBox.innerHTML = '<div style="color:var(--muted);font-size:12.5px;">Совпадений нет</div>';
    return;
  }
  uBox.innerHTML = filtered.map((u, idx) => `
    <div class="row-item" style="cursor:pointer;" onclick="pickAdminUser(${Number(u.user_id)})">
      <div>
        <strong>${idx + 1}. ${escHtml(u.username)}</strong>
        <div style="color:var(--muted);font-size:11px;">ID: ${u.user_id} • Игр: ${u.games_played} • 💎 Полу-Демо: ${fmtUSD(u.semi_balance || 0)}</div>
      </div>
      <div style="color:#34d399;font-weight:900;">${fmtUSD(u.balance)} <span style="color:#38bdf8;font-size:10px;">(💎 ${fmtUSD(u.semi_demo_balance ?? 1000)})</span></div>
    </div>
  `).join("");
}

function pickAdminUser(uid) {
  const user = state.adminUsersCache.find(u => Number(u.user_id) === Number(uid));
  const name = user ? (user.username || "Игрок") : "Игрок";
  document.getElementById("adminTargetId").value = uid;
  showToast(`Выбран игрок ${name} (${uid})`, "info");
}

async function loadAdminOverview() {
  if (!state.isAdmin) return;
  try {
    const data = await apiFetch("/api/admin/overview");
    const s = data.stats;
    if (s) {
      document.getElementById("admUsersCount").textContent = s.users_count;
      document.getElementById("admTotalBal").textContent = "$" + Number(s.total_balance).toFixed(0);
      document.getElementById("admTotalGames").textContent = s.total_games;
      document.getElementById("admWagered").textContent = "$" + Number(s.total_wagered).toFixed(2);
      const pEl = document.getElementById("admProfit");
      pEl.textContent = (s.house_profit >= 0 ? "+" : "") + "$" + Number(s.house_profit).toFixed(2);
      pEl.className = "stat-val " + (s.house_profit >= 0 ? "green" : "red");
      document.getElementById("admStars").textContent = `${s.total_stars} Stars ($${Number(s.total_deposited).toFixed(2)})`;
      document.getElementById("admWithdrawn").textContent = `$${Number(s.total_withdrawn).toFixed(2)} / $${Number(s.pending_withdraw_sum).toFixed(2)}`;
    }

    if (hasPerm("manage_withdrawals")) {
      const pBox = document.getElementById("adminPendingList");
      const list = data.pending_withdrawals || [];
      if (!list.length) {
        pBox.innerHTML = '<div style="color:var(--muted);font-size:13px;">Нет ожидающих заявок</div>';
      } else {
        pBox.innerHTML = list.map(w => `
          <div class="row-item">
            <div>
              <strong>#${w.id} • $${Number(w.amount).toFixed(2)}</strong>
              <div style="font-size:11px;color:var(--muted);">${escHtml(w.username)} (${w.user_id})<br>${escHtml(w.details)}</div>
            </div>
            <div style="display:flex;gap:5px;">
              <button class="mini-btn ok" onclick="handleAdminWithdraw(${w.id}, 'approve')">${icon("check", 14)}</button>
              <button class="mini-btn no" onclick="handleAdminWithdraw(${w.id}, 'reject')">${icon("cross", 14)}</button>
            </div>
          </div>
        `).join("");
      }
    }

    if (hasPerm("view_stats")) {
      state.adminUsersCache = data.users || [];
      renderAdminUsers();
    }
  } catch {}
}

function switchTab(tab) {
  cleanupLoops();
  state.currentTab = tab;
  if (tab !== "game") state.currentGame = null;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(`view-${tab}`).classList.add("active");
  const nav = document.getElementById(`nav-${tab}`);
  if (nav) nav.classList.add("active");

  try {
    if (tg && tg.BackButton) {
      if (tab === "game") tg.BackButton.show();
      else tg.BackButton.hide();
    }
  } catch {}

  if (tab === "lobby") {
    syncDemoCrashIfEnded();
    renderGamesGrid();
    if (!state.isDemo && state.activeCrash) {
      apiFetch("/api/play/crash/state").then(st => {
        if (st.status === "crashed" || st.status === "cashed_out" || st.status === "idle") {
          state.activeCrash = null;
          if (st.balance !== undefined) applyBalance(st.balance);
          if (state.currentTab === "lobby") renderGamesGrid();
        }
      }).catch(() => {});
    }
  }
  if (tab === "profile" || tab === "wallet") { loadProfile(); renderSessionHistory(); }
  if (tab === "leaders") loadLeaderboard();
}

function betControlsHTML(btnText, fnName, onBetInput = "checkCapHint()") {
  const maxBetTxt = state.limits.max_bet_enabled !== false ? `макс $${state.limits.max_bet}` : "без лимита";
  const maxAttr = state.limits.max_bet_enabled !== false ? `max="${state.limits.max_bet}"` : "";
  return `
    <div class="bet-row">
      <div class="bet-label">
        <span>Ставка ($) • ${maxBetTxt}</span>
        <span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span>
      </div>
      <div class="bet-input-wrap">
        <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" oninput="${onBetInput}" />
        <button class="chip-btn" onclick="multBet(0.5);${onBetInput}">½</button>
        <button class="chip-btn" onclick="multBet(2);${onBetInput}">2x</button>
        <button class="chip-btn" onclick="setBetMax();${onBetInput}">MAX</button>
      </div>
      <div id="capWarn" class="cap-warn"></div>
    </div>
    <button id="playBtn" class="action-btn" onclick="${String(fnName).includes('(') ? fnName : fnName + '()'}">${btnText}</button>
    <div id="gameResult" class="result-banner"></div>
  `;
}

function updateCapWarning(mult) {
  const el = document.getElementById("capWarn");
  const inp = document.getElementById("betInput");
  if (!el || !inp) return;
  const b = parseFloat(inp.value) || 0;
  if (state.limits.max_win_enabled !== false && b > 0 && mult > 0 && b * mult > state.limits.max_win) {
    el.textContent = `Макс. выигрыш ограничен лимитом $${state.limits.max_win} (расчёт $${(b * mult).toFixed(0)})`;
    el.classList.add("show");
  } else {
    el.classList.remove("show");
  }
}

function checkCapHint() {
  const g = state.currentGame;
  if (g === "dice") {
    const t = parseInt(document.getElementById("diceSlider")?.value || 50);
    const chance = window._diceDir === "under" ? (t - 1) : (100 - t);
    updateCapWarning(93 / Math.max(1, chance));
  } else if (g === "limbo") {
    const target = parseFloat(document.getElementById("limboTarget")?.value || 2);
    updateCapWarning(target);
  } else if (g === "plinko") {
    const pRows = window._pv6Rows || 8;
    const pRisk = window._pv6Risk || window._plinkoRisk || "medium";
    const vals = (typeof PLINKO_V6_BUCKETS !== "undefined" && PLINKO_V6_BUCKETS[pRows] && PLINKO_V6_BUCKETS[pRows][pRisk])
      ? PLINKO_V6_BUCKETS[pRows][pRisk]
      : (PLINKO_BUCKETS[pRisk] || PLINKO_BUCKETS.medium);
    const pv6El = document.getElementById("pv6Balls");
    const cnt = pv6El ? Math.max(1, Math.min(50, parseInt(pv6El.value || "1", 10) || 1)) : getPlinkoBallsCount();
    const betVal = parseFloat(document.getElementById("betInput")?.value) || 0;
    const el = document.getElementById("capWarn");
    if (el) {
      if (state.limits.max_bet_enabled !== false && betVal * cnt > state.limits.max_bet) {
        el.textContent = `Сумма (${cnt} × $${betVal.toFixed(2)} = $${(betVal * cnt).toFixed(2)}) превышает макс. ставку $${state.limits.max_bet}`;
        el.classList.add("show");
      } else {
        updateCapWarning(Math.max(...vals));
      }
    }
    if (!pv6El) updatePlinkoBtnLabel();
  } else if (g === "roulette") {
    const t = window._roulType;
    const m = (t === "green" || t === "number") ? 34 : (t.startsWith("dozen") ? 2.85 : 1.95);
    updateCapWarning(m);
  } else if (g === "slots") {
    updateCapWarning(130);
  } else if (g === "keno") {
    const map = KENO_PAY[state.kenoPicks.length] || {};
    const maxM = Math.max(0, ...Object.values(map));
    updateCapWarning(maxM);
  } else {
    updateCapWarning(0);
  }
}

function multBet(k) {
  const inp = document.getElementById("betInput");
  if (!inp || inp.disabled) return;
  const raw = Math.max(0.1, Math.round((parseFloat(inp.value || 1) * k) * 100) / 100);
  inp.value = state.limits.max_bet_enabled !== false ? Math.min(state.limits.max_bet, raw) : Math.min(Math.max(0.1, getBal()), raw);
}
function setBetMax() {
  const inp = document.getElementById("betInput");
  if (!inp || inp.disabled) return;
  const balFloor = Math.max(0.1, Math.floor(getBal() * 100) / 100);
  inp.value = state.limits.max_bet_enabled !== false ? Math.min(state.limits.max_bet, balFloor) : balFloor;
}

function getBet() {
  const b = parseFloat(document.getElementById("betInput").value);
  if (isNaN(b) || b <= 0) throw new Error("Введите корректную ставку");
  if (state.limits.max_bet_enabled !== false && b > state.limits.max_bet) throw new Error(`Максимальная ставка — $${state.limits.max_bet}`);
  if (b > getBal()) throw new Error("Недостаточно средств на балансе");
  return Math.round(b * 100) / 100;
}

function setBtnDisabled(id, dis) {
  const el = document.getElementById(id);
  if (el) el.disabled = dis;
}

function capDemoWin(w) {
  const rounded = Math.round(w * 100) / 100;
  return state.limits.max_win_enabled !== false ? Math.min(rounded, state.limits.max_win) : rounded;
}

// ==================== ОТКРЫТИЕ ВСЕХ 20 ИГР ====================
function openGame(game) {
  cleanupLoops();
  state.currentTab = "game";
  state.currentGame = game;

  state.recentGames = [game, ...state.recentGames.filter(id => id !== game)].slice(0, 8);
  saveJSON("tc_recent", state.recentGames);

  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-game").classList.add("active");
  try { if (tg && tg.BackButton) tg.BackButton.show(); } catch {}

  const box = document.getElementById("gameContainer");
  const meta = GAMES.find(g => g.id === game);
  document.getElementById("activeGameTitle").innerHTML = meta ? `${icon(meta.id, 22)} <span>${escHtml(meta.name)}</span>` : escHtml(game);
  updateBalanceUI();

  const histHtml = `<div class="history-strip" id="gameHistStrip"></div>`;
  const maxBetTxt = state.limits.max_bet_enabled !== false ? `макс $${state.limits.max_bet}` : "без лимита";
  const maxAttr = state.limits.max_bet_enabled !== false ? `max="${state.limits.max_bet}"` : "";
  const maxWinTxt = state.limits.max_win_enabled !== false ? `$${state.limits.max_win}` : "без лимита";

  if (typeof openGameV6 === "function" && openGameV6(game, box, histHtml, maxBetTxt, maxAttr, maxWinTxt)) {
    renderGameHistory(game);
    return;
  }

  if (game === "slots") {
    box.innerHTML = `
      ${histHtml}
      <div class="sr-board">
        <div class="sr-hud">
          <span>Кластеры от 5 конфет • споты до 128x</span>
          <span class="sr-cascade-pill" id="srCascadeLbl">Готов</span>
        </div>
        <div class="sr-grid" id="srGrid"></div>
      </div>
      ${betControlsHTML("Крутить Sugar Rush", "playSlots")}
    `;
    renderGameHistory("slots");
    initSugarRushBoard();
  } else if (game === "chicken") {
    window._chickenDiff = window._chickenDiff || "medium";
    box.innerHTML = `
      <div class="choice-group">
        <button class="choice-btn ${window._chickenDiff==='easy'?'selected':''}" id="cd-easy" onclick="setChickenDiff('easy')">Легко<br><small>10% риск</small></button>
        <button class="choice-btn ${window._chickenDiff==='medium'?'selected':''}" id="cd-medium" onclick="setChickenDiff('medium')">Средне<br><small>20% риск</small></button>
        <button class="choice-btn ${window._chickenDiff==='hard'?'selected':''}" id="cd-hard" onclick="setChickenDiff('hard')">Хард<br><small>33% риск</small></button>
        <button class="choice-btn ${window._chickenDiff==='daredevil'?'selected':''}" id="cd-daredevil" onclick="setChickenDiff('daredevil')">Экстрим<br><small>50% риск</small></button>
      </div>
      <div class="bet-label"><span>Полоса: <b id="chickenStepLbl">0 / 12</b></span><span id="chickenMultLbl" style="color:var(--gold);">1.00x</span></div>
      <div class="cr-road-wrap" id="chickenRoadWrap"><div class="cr-road" id="chickenRoad"></div></div>
      <div class="bet-row">
        <div class="bet-label"><span>Ставка ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <div class="btn-row">
        <button id="chickenMainBtn" class="action-btn" onclick="startOrCashoutChicken()">Начать забег</button>
        <button id="chickenStepBtn" class="action-btn primary" style="display:none;" onclick="stepChicken()">Вперёд →</button>
      </div>
      <div id="gameResult" class="result-banner"></div>
    `;
    restoreChickenUI();
  } else if (game === "mines") {
    let cells = "";
    for (let i = 0; i < 25; i++) cells += `<div class="mine-cell" id="mc-${i}" onclick="clickMine(${i})"></div>`;
    box.innerHTML = `
      <div class="bet-label"><span>Количество мин (1–24)</span><span id="minesMultLabel" style="color:var(--gold);">Множитель: 1.00x</span></div>
      <div class="bet-input-wrap" style="margin-bottom:6px;">
        <input type="number" id="minesCount" value="3" min="2" max="24" />
        <button class="chip-btn" onclick="setMinesPreset(2)">2</button>
        <button class="chip-btn" onclick="setMinesPreset(3)">3</button>
        <button class="chip-btn" onclick="setMinesPreset(5)">5</button>
        <button class="chip-btn" onclick="setMinesPreset(10)">10</button>
        <button class="chip-btn" onclick="setMinesPreset(20)">20</button>
      </div>
      <div class="mines-grid">${cells}</div>
      <div class="bet-row">
        <div class="bet-label"><span>Ставка ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <div class="btn-row">
        <button id="minesMainBtn" class="action-btn" onclick="startOrCashoutMines()">Начать игру</button>
        <button id="minesAutoBtn" class="action-btn primary" style="display:none;max-width:44%;" onclick="clickMine(-1)">Авто</button>
      </div>
      <div id="gameResult" class="result-banner"></div>
    `;
    restoreMinesUI();
  } else if (game === "dice") {
    window._diceDir = "under";
    box.innerHTML = `
      ${histHtml}
      <div class="choice-group">
        <button class="choice-btn selected" id="diceUnder" onclick="setDiceDir('under')">⬇️ Меньше</button>
        <button class="choice-btn" id="diceOver" onclick="setDiceDir('over')">⬆️ Больше</button>
      </div>
      <div class="dice-track-wrap">
        <div class="dice-pin" id="dicePin">50</div>
        <div class="dice-track">
          <div class="dice-fill" id="diceFillWin" style="background:var(--success);"></div>
          <div class="dice-fill" id="diceFillLose" style="background:var(--danger);"></div>
        </div>
      </div>
      <div class="bet-label"><span>Цель: <b id="diceTargetVal">50</b></span><span id="diceInfo" style="color:var(--gold);">Шанс: 49% • 1.90x</span></div>
      <input type="range" id="diceSlider" min="6" max="91" value="50" style="width:100%;" oninput="updateDiceUI()" />
      ${betControlsHTML("Бросить кубик", "playDice")}
    `;
    renderGameHistory("dice");
    updateDiceUI();
  } else if (game === "coinflip") {
    window._coinSide = "heads";
    box.innerHTML = `
      ${histHtml}
      <div class="coin-stage">
        <div class="coin-3d" id="coin3d">
          <div class="coin-face coin-front">${icon("eagle", 42)}<small>Орёл</small></div>
          <div class="coin-face coin-back">${icon("crown", 42)}<small>Решка</small></div>
        </div>
      </div>
      <div class="choice-group">
        <button class="choice-btn selected" id="cfHeads" onclick="setCoin('heads')">Орёл (1.90x)</button>
        <button class="choice-btn" id="cfTails" onclick="setCoin('tails')">Решка (1.90x)</button>
      </div>
      ${betControlsHTML("Подбросить монету", "playCoinflip")}
    `;
    renderGameHistory("coinflip");
  } else if (game === "crash") {
    box.innerHTML = `
      ${histHtml}
      <div class="crash-canvas-wrap">
        <canvas id="crashCanvas" width="480" height="185"></canvas>
        <div class="crash-overlay">
          <div class="crash-mult" id="crashMult" style="color:var(--gold);">1.00x</div>
          <div class="crash-sub" id="crashSub">Готов к запуску</div>
        </div>
      </div>
      <div class="bet-label"><span>Авто-вывод (0 = ручной вывод)</span><span>Лимит: ${maxWinTxt}</span></div>
      <input type="number" id="crashAuto" value="0" min="0" max="1000" step="0.1" placeholder="0 (отключён)" />
      <div class="bet-row">
        <div class="bet-label"><span>Ставка ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <button id="crashBtn" class="action-btn" onclick="crashAction()">Запустить ракету</button>
      <div id="gameResult" class="result-banner"></div>
    `;
    renderGameHistory("crash");
    drawCrashGraph(1.0, false);
    restoreCrashUI();
  } else if (game === "roulette") {
    window._roulType = "red";
    box.innerHTML = `
      ${histHtml}
      <div class="roul-viewport">
        <div class="roul-pointer"></div>
        <div class="roul-strip" id="roulStrip"></div>
      </div>
      <div class="choice-group">
        <button class="choice-btn red selected" id="rt-red" onclick="setRoulType('red')">🔴 Красн. 1.95x</button>
        <button class="choice-btn green" id="rt-green" onclick="setRoulType('green')">🟢 Зеро 34x</button>
        <button class="choice-btn" id="rt-black" onclick="setRoulType('black')">⚫ Чёрн. 1.95x</button>
      </div>
      <div class="choice-group">
        <button class="choice-btn" id="rt-even" onclick="setRoulType('even')">Чёт 1.95x</button>
        <button class="choice-btn" id="rt-odd" onclick="setRoulType('odd')">Нечет 1.95x</button>
        <button class="choice-btn" id="rt-low" onclick="setRoulType('low')">1–18</button>
        <button class="choice-btn" id="rt-high" onclick="setRoulType('high')">19–36</button>
      </div>
      <div class="choice-group">
        <button class="choice-btn" id="rt-dozen1" onclick="setRoulType('dozen1')">1–12 (2.85x)</button>
        <button class="choice-btn" id="rt-dozen2" onclick="setRoulType('dozen2')">13–24 (2.85x)</button>
        <button class="choice-btn" id="rt-dozen3" onclick="setRoulType('dozen3')">25–36 (2.85x)</button>
        <button class="choice-btn" id="rt-number" onclick="setRoulType('number')">Число 34x</button>
      </div>
      <div id="roulNumWrap" style="display:none;margin-top:8px;">
        <div class="bet-label"><span>Точное число (0–36)</span></div>
        <input type="number" id="roulNumber" value="7" min="0" max="36" />
      </div>
      ${betControlsHTML("Крутить рулетку", "playRoulette")}
    `;
    renderGameHistory("roulette");
    initRouletteStrip();
  } else if (game === "wheel") {
    box.innerHTML = `
      ${histHtml}
      <div class="wheel-wrap">
        <div class="wheel-pointer">▼</div>
        <div class="wheel-center">T</div>
        <canvas id="wheelCanvas" width="266" height="266"></canvas>
      </div>
      ${betControlsHTML("Крутить колесо", "playWheel")}
    `;
    renderGameHistory("wheel");
    let blink = false;
    drawWheel(blink);
    safeInterval(() => { blink = !blink; drawWheel(blink); }, 450);
  } else if (game === "hilo") {
    window._hiloDir = "high";
    window._hiloTrail = window._hiloTrail || [];
    const curCard = state.isDemo ? state.demoHiloCard : state.hiloCard;
    const suit = ["♠","♥","♦","♣"][curCard % 4];
    const isRed = suit === "♥" || suit === "♦";
    box.innerHTML = `
      <div class="hilo-stage">
        <div class="hilo-sub">Угадай следующую карту • Равная карта = проигрыш</div>
        <div class="hilo-card-3d ${isRed ? 'red' : 'black'}" id="hiloCardDisplay">
          <div class="hc-corner top"><span>${cardLabel(curCard)}</span><span>${suit}</span></div>
          <div class="hc-center">${suit}</div>
          <div class="hc-rank">${cardLabel(curCard)}</div>
          <div class="hc-corner bot"><span>${cardLabel(curCard)}</span><span>${suit}</span></div>
        </div>
        <div class="hilo-trail" id="hiloTrail">${window._hiloTrail.map(x => `<span class="ht-chip">${x}</span>`).join("")}</div>
      </div>
      <div class="choice-group">
        <button class="choice-btn selected" id="hlHigh" onclick="setHilo('high')">⬆️ Выше</button>
        <button class="choice-btn" id="hlLow" onclick="setHilo('low')">⬇️ Ниже</button>
      </div>
      ${betControlsHTML("🃏 ОТКРЫТЬ КАРТУ", "playHilo")}
    `;
    updateHiloButtons();
  } else if (game === "plinko") {
    window._plinkoRisk = window._plinkoRisk || "medium";
    window._plinkoBalls = window._plinkoBalls || 1;
    box.innerHTML = `
      ${histHtml}
      <div class="choice-group">
        <button class="choice-btn ${window._plinkoRisk==='low'?'selected':''}" id="pr-low" onclick="setPlinkoRisk('low')">Низкий (до 4x)</button>
        <button class="choice-btn ${window._plinkoRisk==='medium'?'selected':''}" id="pr-medium" onclick="setPlinkoRisk('medium')">Средний (до 10x)</button>
        <button class="choice-btn ${window._plinkoRisk==='high'?'selected':''}" id="pr-high" onclick="setPlinkoRisk('high')">Высокий (до 22x)</button>
      </div>
      <div class="plinko-wrap">
        <div class="plinko-hud">
          <span class="pill-live" id="plinkoInFlight">В полёте: 0</span>
          <span id="plinkoLastHit">Добавляй шарики прямо в полёте</span>
        </div>
        <canvas id="plinkoCanvas" width="440" height="240"></canvas>
        <div class="plinko-buckets" id="plinkoBuckets"></div>
      </div>
      <div class="bet-row" style="margin-top:6px;">
        <div class="bet-label"><span>Количество шариков (1–50)</span><span style="color:var(--gold);" id="plinkoTotalCostLbl">Итого: $1.00</span></div>
        <div class="plinko-balls-row">
          <input type="number" id="plinkoBallsInput" value="${window._plinkoBalls}" min="1" max="50" step="1" oninput="onPlinkoBallsInput()" />
          <button class="chip-btn ${window._plinkoBalls===1?'active':''}" id="pb-cnt-1" onclick="setPlinkoBalls(1)">1</button>
          <button class="chip-btn ${window._plinkoBalls===3?'active':''}" id="pb-cnt-3" onclick="setPlinkoBalls(3)">3</button>
          <button class="chip-btn ${window._plinkoBalls===5?'active':''}" id="pb-cnt-5" onclick="setPlinkoBalls(5)">5</button>
          <button class="chip-btn ${window._plinkoBalls===10?'active':''}" id="pb-cnt-10" onclick="setPlinkoBalls(10)">10</button>
          <button class="chip-btn ${window._plinkoBalls===20?'active':''}" id="pb-cnt-20" onclick="setPlinkoBalls(20)">20</button>
        </div>
      </div>
      ${betControlsHTML("Бросить шарик ($1.00)", "playPlinko", "checkCapHint()")}
    `;
    renderGameHistory("plinko");
    initPlinkoBoard();
    updatePlinkoBtnLabel();
  } else if (game === "tower") {
    window._towerDiff = "medium";
    box.innerHTML = `
      <div class="choice-group" id="towerDiffGroup">
        <button class="choice-btn" id="td-easy" onclick="setTowerDiff('easy')">Легко (4 кол.)</button>
        <button class="choice-btn selected" id="td-medium" onclick="setTowerDiff('medium')">Средне (3 кол.)</button>
        <button class="choice-btn" id="td-hard" onclick="setTowerDiff('hard')">Хард (2 лов.)</button>
      </div>
      <div class="bet-label"><span>Этаж: <b id="towerFloorLbl">0 / 8</b></span><span id="towerMultLbl" style="color:var(--gold);">1.00x</span></div>
      <div class="tower-grid" id="towerGrid"></div>
      <div class="bet-row">
        <div class="bet-label"><span>Ставка ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <div class="btn-row">
        <button id="towerMainBtn" class="action-btn" onclick="startOrCashoutTower()">Начать подъём</button>
        <button id="towerAutoBtn" class="action-btn primary" style="display:none;max-width:42%;" onclick="climbTower(-1)">Авто</button>
      </div>
      <div id="gameResult" class="result-banner"></div>
    `;
    restoreTowerUI();
  } else if (game === "limbo") {
    box.innerHTML = `
      ${histHtml}
      <div style="text-align:center;font-size:46px;font-weight:900;margin:12px 0;color:var(--gold);" id="limboVal">1.00x</div>
      <div class="bet-label"><span>Целевой множитель (1.05x – 1000x)</span><span id="limboChance" style="color:var(--muted);">Шанс: 47.0%</span></div>
      <input type="number" id="limboTarget" value="2.0" min="1.05" max="1000" step="0.1" oninput="updateLimboChance()" />
      ${betControlsHTML("Запустить Лимбо", "playLimbo")}
    `;
    renderGameHistory("limbo");
    updateLimboChance();
  } else if (game === "keno") {
    state.kenoPicks = [3, 7, 13, 19];
    let cells = "";
    for (let i = 1; i <= 25; i++) cells += `<div class="keno-cell" id="kc-${i}" onclick="toggleKeno(${i})">${i}</div>`;
    box.innerHTML = `
      <div class="bet-label">
        <span>Выберите 1–8 чисел (<b id="kenoCount">4</b>/8)</span>
        <div style="display:flex;gap:5px;">
          <button class="chip-btn" style="padding:3px 8px;" onclick="randomKeno()">Авто</button>
          <button class="chip-btn" style="padding:3px 8px;" onclick="clearKeno()">✕ Сброс</button>
        </div>
      </div>
      <div class="keno-grid">${cells}</div>
      <div class="keno-paybar" id="kenoPaybar"></div>
      ${betControlsHTML("Сыграть в Кено", "playKeno")}
    `;
    renderKenoPicks();
  } else if (game === "cases") {
    window._caseTier = "bronze";
    box.innerHTML = `
      <div class="choice-group">
        <button class="choice-btn selected" id="ct-bronze" onclick="setCaseTier('bronze')">Бронза $1</button>
        <button class="choice-btn" id="ct-silver" onclick="setCaseTier('silver')">Серебро $5</button>
        <button class="choice-btn" id="ct-gold" onclick="setCaseTier('gold')">Золото $20</button>
        <button class="choice-btn" id="ct-royal" onclick="setCaseTier('royal')">Роял $50</button>
      </div>
      <div class="case-strip-wrap">
        <div class="roul-pointer"></div>
        <div class="roul-strip" id="caseStrip"></div>
      </div>
      <div class="case-loot-bar"><span>🧢 0.2×</span><span>🎧 0.5×</span><span>⌚ 1×</span><span>📱 1.5×</span><span>💻 2.5×</span><span>🏎️ 5×</span><span>🛥️ 10×</span></div>
      <button id="playBtn" class="action-btn" onclick="playCase()">Открыть кейс ($1)</button>
      <div id="gameResult" class="result-banner"></div>
    `;
    initCaseStrip();
  } else if (game === "blackjack") {
    box.innerHTML = `
      <div class="bj-table">
        <div class="bj-table-top">
          <span class="bj-badge">ДИЛЕР • <b id="bjDealerScore">0</b></span>
          <span class="bj-rules-pill">BJ 2.3× • Win 1.9× • Double ×2</span>
        </div>
        <div class="cards-row" id="bjDealerCards"></div>
        <div class="bj-felt-divider"><span>BLACKJACK PAYS 2.3× • DEALER STANDS ON 17</span></div>
        <div class="cards-row" id="bjPlayerCards"></div>
        <div class="bj-table-bot">
          <span class="bj-badge me">ВЫ • <b id="bjPlayerScore">0</b></span>
          <span class="bj-pot-pill" id="bjPotPill" style="display:none;">Ставка: $0.00</span>
        </div>
      </div>
      <div class="bet-row" id="bjBetWrap">
        <div class="bet-label"><span>Ставка ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <button id="bjStartBtn" class="action-btn" onclick="bjStart()">🃏 РАЗДАТЬ КАРТЫ</button>
      <div id="bjActionBtns" style="display:none;">
        <div class="btn-row">
          <button class="action-btn primary" onclick="bjHit()">➕ Взять</button>
          <button class="action-btn success" onclick="bjStand()">✋ Хватит</button>
        </div>
        <div class="btn-row" style="margin-top:6px;">
          <button class="action-btn gold-btn" id="bjDoubleBtn" onclick="bjDouble()">⚡ Удвоить ставку (×2)</button>
        </div>
      </div>
      <div id="gameResult" class="result-banner"></div>
    `;
    restoreBjUI();
  } else if (game === "baccarat") {
    window._bacChoice = "player";
    box.innerHTML = `
      ${histHtml}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;text-align:center;margin-bottom:10px;">
        <div class="stat-card"><div style="font-size:11px;color:var(--muted);">Игрок (<b id="bacPScore">0</b>)</div><div class="cards-row" id="bacPCards"></div></div>
        <div class="stat-card"><div style="font-size:11px;color:var(--muted);">Банкир (<b id="bacBScore">0</b>)</div><div class="cards-row" id="bacBCards"></div></div>
      </div>
      <div class="choice-group">
        <button class="choice-btn selected" id="bc-player" onclick="setBac('player')">Игрок 1.95x</button>
        <button class="choice-btn green" id="bc-tie" onclick="setBac('tie')">Ничья 8x</button>
        <button class="choice-btn red" id="bc-banker" onclick="setBac('banker')">Банкир 1.90x</button>
      </div>
      ${betControlsHTML("Раздать Баккара", "playBaccarat")}
    `;
    renderGameHistory("baccarat");
  } else if (game === "thimbles") {
    window._thCup = 1; window._thBalls = 1;
    box.innerHTML = `
      <div class="choice-group">
        <button class="choice-btn selected" id="tb-1" onclick="setThBalls(1)">1 шарик (2.80x)</button>
        <button class="choice-btn" id="tb-2" onclick="setThBalls(2)">2 шарика (1.40x)</button>
      </div>
      <div class="cups-row">
        <button class="cup-btn" id="cup-0" onclick="setThCup(0)">${icon("cup", 36)}</button>
        <button class="cup-btn selected" id="cup-1" onclick="setThCup(1)">${icon("cup", 36)}</button>
        <button class="cup-btn" id="cup-2" onclick="setThCup(2)">${icon("cup", 36)}</button>
      </div>
      ${betControlsHTML("Открыть стакан", "playThimbles")}
    `;
  } else if (game === "rps") {
    window._rpsChoice = "rock";
    box.innerHTML = `
      <div class="rps-stage" id="rpsStage">
        <div class="rps-fighter-box" id="rpsYouBox">
          <div class="rps-lbl">ВЫ</div>
          <div class="rps-hand" id="rpsYou">🪨</div>
        </div>
        <div class="rps-vs-mid" id="rpsCountdown">VS</div>
        <div class="rps-fighter-box" id="rpsBotBox">
          <div class="rps-lbl">БОТ</div>
          <div class="rps-hand" id="rpsBot">❔</div>
        </div>
      </div>
      <div class="choice-group">
        <button class="choice-btn selected" id="rps-rock" onclick="setRps('rock')">🪨 Камень</button>
        <button class="choice-btn" id="rps-scissors" onclick="setRps('scissors')">✂️ Ножницы</button>
        <button class="choice-btn" id="rps-paper" onclick="setRps('paper')">📄 Бумага</button>
      </div>
      ${betControlsHTML("⚔️ БРОСИТЬ ВЫЗОВ (1.90×)", "playRps")}
    `;
  } else if (game === "penalty") {
    window._penZone = 0; window._penDiff = "normal";
    box.innerHTML = `
      <div class="choice-group">
        <button class="choice-btn selected" id="pd-normal" onclick="setPenDiff('normal')">Обычный (1.55x)</button>
        <button class="choice-btn" id="pd-hard" onclick="setPenDiff('hard')">Сложный (2.30x)</button>
      </div>
      <div class="goal-box">
        <div class="goal-zone selected" id="pz-0" onclick="setPenZone(0)">↖️ Верх Л</div>
        <div class="goal-zone" id="pz-2" onclick="setPenZone(2)">⬆️ Центр</div>
        <div class="goal-zone" id="pz-1" onclick="setPenZone(1)">↗️ Верх П</div>
        <div class="goal-zone" id="pz-3" onclick="setPenZone(3)">↙️ Низ Л</div>
        <div style="display:flex;align-items:center;justify-content:center;font-size:28px;" id="penKeeper">${icon("gloves", 30)}</div>
        <div class="goal-zone" id="pz-4" onclick="setPenZone(4)">↘️ Низ П</div>
      </div>
      ${betControlsHTML("Пробить пенальти", "playPenalty")}
    `;
  } else if (game === "scratch") {
    state.scratchState = null;
    let cells = "";
    for (let i = 0; i < 9; i++) cells += `<div class="scratch-cell" id="sc-${i}" onclick="scratchCell(${i})">?</div>`;
    box.innerHTML = `
      <div style="font-size:11.5px;color:var(--muted);text-align:center;">Собери 3 одинаковых символа — до 10x!</div>
      <div class="scratch-grid">${cells}</div>
      <div class="bet-row">
        <div class="bet-label"><span>Цена билета ($) • ${maxBetTxt}</span><span class="bet-bal-live">Баланс: ${fmtUSD(getBal())}</span></div>
        <div class="bet-input-wrap">
          <input type="number" id="betInput" value="1" min="0.1" ${maxAttr} step="0.5" />
          <button class="chip-btn" onclick="multBet(0.5)">½</button>
          <button class="chip-btn" onclick="multBet(2)">2x</button>
          <button class="chip-btn" onclick="setBetMax()">MAX</button>
        </div>
      </div>
      <div class="btn-row">
        <button id="playBtn" class="action-btn" onclick="buyScratch()">Купить билет</button>
        <button id="scratchAllBtn" class="action-btn primary" style="display:none;" onclick="scratchAll()">Стереть всё</button>
      </div>
      <div id="gameResult" class="result-banner"></div>
    `;
  } else if (game === "dice7") {
    window._d7Choice = "under";
    box.innerHTML = `
      ${histHtml}
      <div style="display:flex;justify-content:center;gap:18px;font-size:48px;margin:12px 0;">
        <span id="d7a">${dieSVG(3, 46)}</span><span id="d7b">${dieSVG(4, 46)}</span>
      </div>
      <div style="text-align:center;font-size:14px;font-weight:800;color:var(--gold);margin-bottom:8px;" id="d7Sum">Сумма: —</div>
      <div class="choice-group">
        <button class="choice-btn selected" id="d7-under" onclick="setD7('under')">&lt; 7 (2.20x)</button>
        <button class="choice-btn" id="d7-exact7" onclick="setD7('exact7')">= 7 (5.50x)</button>
        <button class="choice-btn" id="d7-over" onclick="setD7('over')">&gt; 7 (2.20x)</button>
        <button class="choice-btn" id="d7-double" onclick="setD7('double')">Дубль 5.5x</button>
      </div>
      ${betControlsHTML("Бросить 2 кубика", "playDice7")}
    `;
    renderGameHistory("dice7");
  }
  checkCapHint();
}

// ==================== 1. SUGAR RUSH 7×7 СЛОТЫ ====================
const SUGAR_CUM_W = [22, 42, 60, 74, 85, 94, 100];
const SUGAR_BASE_PAY = [
  [0.65, 0.90, 1.30, 1.85, 2.60, 4.20, 7.20, 15.0],
  [0.80, 1.10, 1.60, 2.35, 3.40, 5.50, 9.80, 20.0],
  [1.00, 1.40, 2.10, 3.00, 4.40, 7.20, 13.0, 28.0],
  [1.30, 1.90, 2.75, 4.00, 6.00, 9.80, 18.0, 38.0],
  [1.70, 2.50, 3.65, 5.50, 8.00, 13.5, 26.0, 58.0],
  [2.35, 3.50, 5.20, 7.80, 11.7, 19.5, 39.0, 85.0],
  [3.25, 5.00, 7.50, 11.5, 17.5, 29.0, 58.0, 130.0]
];

function drawSugarSymDemo() {
  const r = Math.floor(Math.random() * 100);
  for (let i = 0; i < SUGAR_CUM_W.length; i++) if (r < SUGAR_CUM_W[i]) return i;
  return 0;
}

function sugarPayDemo(sym, size) {
  const row = SUGAR_BASE_PAY[sym];
  if (size <= 5) return row[0];
  if (size === 6) return row[1];
  if (size === 7) return row[2];
  if (size === 8) return row[3];
  if (size === 9) return row[4];
  if (size <= 11) return row[5];
  if (size <= 14) return row[6];
  return row[7];
}

function simulateSugarDemo(bet, prevBal) {
  const grid = Array.from({ length: 49 }, () => drawSugarSymDemo());
  const initial_grid = [...grid];
  const hits = new Array(49).fill(0);
  const steps = [];
  let totalMult = 0;
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];

  for (let c = 0; c < 15; c++) {
    const visited = new Array(49).fill(false);
    const clusters = [];
    const expSet = new Set();

    for (let idx = 0; idx < 49; idx++) {
      if (visited[idx]) continue;
      const sym = grid[idx];
      const stack = [idx];
      visited[idx] = true;
      const comp = [];
      while (stack.length) {
        const u = stack.pop();
        comp.push(u);
        const r = Math.floor(u / 7), col = u % 7;
        for (const [dr, dc] of dirs) {
          const nr = r + dr, nc = col + dc;
          if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
            const v = nr * 7 + nc;
            if (!visited[v] && grid[v] === sym) { visited[v] = true; stack.push(v); }
          }
        }
      }
      if (comp.length >= 5) {
        const base = sugarPayDemo(sym, comp.length);
        let spotSum = 0;
        for (const cell of comp) {
          if (hits[cell] >= 2) spotSum += Math.min(128, 1 << (hits[cell] - 1));
          expSet.add(cell);
        }
        const effMult = round2(spotSum > 0 ? base * spotSum : base);
        clusters.push({ symbol: sym, cells: comp, mult: effMult, spot_x: spotSum });
      }
    }
    if (!clusters.length) break;

    let stepMult = 0;
    for (const cl of clusters) stepMult += cl.mult;
    totalMult = round2(totalMult + stepMult);

    const exploded = Array.from(expSet).sort((a, b) => a - b);
    for (const cell of exploded) hits[cell] = Math.min(8, hits[cell] + 1);

    for (let col = 0; col < 7; col++) {
      const kept = [];
      for (let row = 0; row < 7; row++) {
        const cell = row * 7 + col;
        if (!expSet.has(cell)) kept.push(grid[cell]);
      }
      const missing = 7 - kept.length;
      for (let row = 0; row < missing; row++) grid[row * 7 + col] = drawSugarSymDemo();
      for (let i = 0; i < kept.length; i++) grid[(missing + i) * 7 + col] = kept[i];
    }

    const multipliers = hits.map(h => h === 0 ? 0 : (h === 1 ? 1 : Math.min(128, 1 << (h - 1))));
    steps.push({
      exploded,
      clusters,
      multipliers,
      step_mult: round2(stepMult),
      step_win: round2(bet * stepMult),
      next_grid: [...grid]
    });
  }

  const win = capDemoWin(bet * totalMult);
  return { initial_grid, steps, multiplier: totalMult, win, balance: round2(prevBal - bet + win) };
}

function renderSugarGrid(grid, multSpots = null, animateTumble = false) {
  const box = document.getElementById("srGrid");
  if (!box) return;
  let html = "";
  for (let i = 0; i < 49; i++) {
    const sp = multSpots ? multSpots[i] : 0;
    const cls = ["sr-cell"];
    if (sp === 1) cls.push("marked");
    else if (sp >= 2) cls.push("has-mult");
    if (animateTumble) cls.push("tumble-in");
    const badge = sp >= 2 ? `<span class="sr-spot-badge">${sp}x</span>` : "";
    html += `<div class="${cls.join(" ")}" id="sr-${i}">${candySVG(grid[i], 28)}${badge}</div>`;
  }
  box.innerHTML = html;
}

function initSugarRushBoard() {
  const demoGrid = Array.from({ length: 49 }, () => drawSugarSymDemo());
  renderSugarGrid(demoGrid, null, false);
}

async function playSlots() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";
    const lbl = document.getElementById("srCascadeLbl");
    if (lbl) lbl.textContent = "Вращение...";

    let data;
    if (state.isDemo) {
      data = simulateSugarDemo(bet, prev);
    } else {
      data = await apiFetch("/api/play/slots", { method: "POST", body: JSON.stringify({ bet }) });
    }

    const steps = Array.isArray(data.steps) ? data.steps : [];
    const extra = steps.length
      ? `${steps.length} каскад${steps.length === 1 ? "" : (steps.length < 5 ? "а" : "ов")} • ${data.multiplier}x`
      : "Нет кластеров";

    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("slots", data.multiplier ? `${data.multiplier}x` : "0x", data.win > bet ? "win" : "lose");
      recordSessionBet("slots", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "slots", bet, win: data.win, extra };

    renderSugarGrid(data.initial_grid, null, true);
    playSFX("tick");

    if (!steps.length) {
      safeTimeout(() => {
        if (lbl) lbl.textContent = "0x";
        state.pendingBalance = null;
        state.pendingOutcome = null;
        applyBalance(data.balance);
        pushGameHistory("slots", "0x", "lose");
        showOutcome("gameResult", bet, 0, "Нет кластеров", "slots");
        state.busy = false; setBtnDisabled("playBtn", false);
      }, 340);
      return;
    }

    let stepIdx = 0;
    let runningMult = 0;
    const playNextCascade = () => {
      if (reqTok !== screenToken) return;
      if (stepIdx >= steps.length) {
        if (lbl) lbl.textContent = `Итого ${data.multiplier}x`;
        state.pendingBalance = null;
        state.pendingOutcome = null;
        applyBalance(data.balance);
        pushGameHistory("slots", `${data.multiplier}x`, data.win > bet ? "win" : "lose");
        showOutcome("gameResult", bet, data.win, extra, "slots");
        state.busy = false; setBtnDisabled("playBtn", false);
        return;
      }

      const st = steps[stepIdx];
      runningMult = round2(runningMult + st.step_mult);
      if (lbl) lbl.textContent = `Каскад #${stepIdx + 1} • +${st.step_mult}x (${runningMult}x)`;

      (st.exploded || []).forEach(c => {
        document.getElementById(`sr-${c}`)?.classList.add("win-pop");
      });
      haptic("tap"); playSFX("win");

      safeTimeout(() => {
        (st.exploded || []).forEach(c => {
          document.getElementById(`sr-${c}`)?.classList.add("exploding");
        });
        safeTimeout(() => {
          renderSugarGrid(st.next_grid, st.multipliers, true);
          playSFX("tick");
          stepIdx++;
          safeTimeout(playNextCascade, 260);
        }, 210);
      }, 340);
    };

    safeTimeout(playNextCascade, 320);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 2. МИНЫ ====================
function setMinesPreset(n) {
  const inp = document.getElementById("minesCount");
  if (inp && !inp.disabled) inp.value = n;
}

function setMinesControlsLocked(locked) {
  const mc = document.getElementById("minesCount");
  const bi = document.getElementById("betInput");
  if (mc) mc.disabled = locked;
  if (bi) bi.disabled = locked;
  const ab = document.getElementById("minesAutoBtn");
  if (ab) ab.style.display = locked ? "block" : "none";
}

function restoreMinesUI() {
  const m = state.isDemo ? state.demoMines : state.activeMines;
  if (!m) { setMinesControlsLocked(false); return; }
  document.getElementById("minesCount").value = m.mines_count;
  document.getElementById("betInput").value = m.bet;
  setMinesControlsLocked(true);
  (m.revealed || []).forEach(c => {
    const el = document.getElementById(`mc-${c}`);
    if (el) { el.classList.add("safe"); el.innerHTML = icon("diamond", 24); }
  });
  document.getElementById("minesMultLabel").textContent = `Множитель: ${(m.multiplier || 1).toFixed(2)}x`;
  const btn = document.getElementById("minesMainBtn");
  btn.textContent = m.potential_win ? `Забрать $${Number(m.potential_win).toFixed(2)}` : "Забрать выигрыш";
  btn.classList.add("success");
}

function revealRemainingBombs(minesArr, explodedCell = -1) {
  (minesArr || []).forEach(m => {
    const c = document.getElementById(`mc-${m}`);
    if (!c || c.classList.contains("safe")) return;
    if (m === explodedCell) { c.classList.add("boom"); c.innerHTML = icon("boom", 24); }
    else { c.classList.add("bomb-reveal"); c.innerHTML = icon("bomb", 22); }
  });
}

async function startOrCashoutMines() {
  if (state.busy) return;
  const reqTok = screenToken;
  const active = state.isDemo ? state.demoMines : state.activeMines;
  let prev = null;
  try {
    state.busy = true;
    if (active) {
      if (state.isDemo) {
        if (!active.revealed.length) throw new Error("Откройте хотя бы одну клетку");
        const win = capDemoWin(active.bet * active.multiplier);
        revealRemainingBombs(Array.from(active.mineSet));
        applyBalance(state.demoBalance + win);
        showOutcome("gameResult", active.bet, win, `${active.multiplier}x`, "mines");
        state.demoMines = null;
      } else {
        const data = await apiFetch("/api/play/mines/cashout", { method: "POST" });
        state.activeMines = null;
        applyBalance(data.balance);
        if (reqTok !== screenToken) {
          recordSessionBet("mines", active.bet, data.win, `${data.multiplier}x`);
          if (state.currentTab === "lobby") renderGamesGrid();
          return;
        }
        revealRemainingBombs(data.mines);
        showOutcome("gameResult", active.bet, data.win, `${data.multiplier}x`, "mines");
      }
      const btn = document.getElementById("minesMainBtn");
      if (btn) { btn.textContent = "Начать игру"; btn.classList.remove("success"); }
      setMinesControlsLocked(false);
      return;
    }

    const bet = getBet();
    const mines_count = parseInt(document.getElementById("minesCount").value || 3);
    if (mines_count < 1 || mines_count > 24) throw new Error("Мин должно быть от 1 до 24");
    for (let i = 0; i < 25; i++) {
      const el = document.getElementById(`mc-${i}`);
      if (el) { el.className = "mine-cell"; el.textContent = ""; }
    }
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");

    if (state.isDemo) {
      const all = Array.from({length: 25}, (_, i) => i).sort(() => Math.random() - 0.5);
      state.demoMines = { bet, mines_count, multiplier: 1.0, revealed: [], mineSet: new Set(all.slice(0, mines_count)) };
    } else {
      const data = await apiFetch("/api/play/mines/start", { method: "POST", body: JSON.stringify({ bet, mines_count }) });
      applyBalance(data.balance);
      state.activeMines = { bet: data.bet, mines_count: data.mines_count, multiplier: 1.0, revealed: [] };
      if (reqTok !== screenToken) {
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
    }
    setMinesControlsLocked(true);
    const ml = document.getElementById("minesMultLabel");
    if (ml) ml.textContent = "Множитель: 1.00x";
    const btn = document.getElementById("minesMainBtn");
    if (btn) { btn.textContent = "Забрать выигрыш"; btn.classList.add("success"); }
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) state.busy = false;
  }
}

async function clickMine(cell) {
  const active = state.isDemo ? state.demoMines : state.activeMines;
  if (!active || state.busy) return;
  if (cell >= 0 && document.getElementById(`mc-${cell}`)?.classList.contains("safe")) return;

  const reqTok = screenToken;
  state.busy = true;
  try {
    if (state.isDemo) {
      let chosen = cell;
      if (chosen === -1) {
        const unopened = [];
        for (let i = 0; i < 25; i++) if (!active.revealed.includes(i)) unopened.push(i);
        chosen = unopened[Math.floor(Math.random() * unopened.length)];
      }
      const el = document.getElementById(`mc-${chosen}`);
      if (active.mineSet.has(chosen)) {
        revealRemainingBombs(Array.from(active.mineSet), chosen);
        playSFX("boom");
        showOutcome("gameResult", active.bet, 0, "Подрыв на мине", "mines");
        state.demoMines = null;
        const btn = document.getElementById("minesMainBtn");
        if (btn) { btn.textContent = "Начать игру"; btn.classList.remove("success"); }
        setMinesControlsLocked(false);
      } else {
        if (el) { el.classList.add("safe"); el.innerHTML = icon("diamond", 24); }
        haptic("tap"); playSFX("tick");
        active.revealed.push(chosen);
        let prob = 1.0;
        for (let i = 0; i < active.revealed.length; i++) prob *= (25 - active.mines_count - i) / (25 - i);
        active.multiplier = Math.max(1.02, Math.round((0.94 / prob) * 100) / 100);
        const pot = capDemoWin(active.bet * active.multiplier);
        active.potential_win = pot;
        if (active.revealed.length === 25 - active.mines_count || (state.limits.max_win_enabled !== false && pot >= state.limits.max_win)) {
          revealRemainingBombs(Array.from(active.mineSet));
          applyBalance(state.demoBalance + pot);
          showOutcome("gameResult", active.bet, pot, `Макс. выигрыш (${active.multiplier}x)`, "mines");
          state.demoMines = null;
          const btn = document.getElementById("minesMainBtn");
          if (btn) { btn.textContent = "Начать игру"; btn.classList.remove("success"); }
          setMinesControlsLocked(false);
        } else {
          const ml = document.getElementById("minesMultLabel");
          if (ml) ml.textContent = `Множитель: ${active.multiplier}x`;
          const btn = document.getElementById("minesMainBtn");
          if (btn) btn.textContent = `Забрать $${pot.toFixed(2)}`;
        }
      }
      return;
    }

    const data = await apiFetch("/api/play/mines/reveal", { method: "POST", body: JSON.stringify({ cell }) });
    if (data.status === "boom") {
      state.activeMines = null;
      if (data.balance !== undefined) applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("mines", active.bet, 0, "Подрыв на мине");
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      revealRemainingBombs(data.mines, data.cell);
      playSFX("boom");
      showOutcome("gameResult", active.bet, 0, "Подрыв на мине", "mines");
      const btn = document.getElementById("minesMainBtn");
      if (btn) { btn.textContent = "Начать игру"; btn.classList.remove("success"); }
      setMinesControlsLocked(false);
    } else if (data.status === "win_all") {
      state.activeMines = null;
      applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("mines", active.bet, data.win, `Победа (${data.multiplier}x)`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      const el = document.getElementById(`mc-${data.cell}`);
      if (el) { el.classList.add("safe"); el.innerHTML = icon("diamond", 24); }
      revealRemainingBombs(data.mines);
      showOutcome("gameResult", active.bet, data.win, `Победа (${data.multiplier}x)`, "mines");
      const btn = document.getElementById("minesMainBtn");
      if (btn) { btn.textContent = "Начать игру"; btn.classList.remove("success"); }
      setMinesControlsLocked(false);
    } else {
      if (state.activeMines) {
        state.activeMines.multiplier = data.multiplier;
        state.activeMines.potential_win = data.potential_win;
        state.activeMines.revealed = data.revealed;
      }
      if (reqTok !== screenToken) return;
      const el = document.getElementById(`mc-${data.cell}`);
      if (el) { el.classList.add("safe"); el.innerHTML = icon("diamond", 24); }
      haptic("tap"); playSFX("tick");
      const ml = document.getElementById("minesMultLabel");
      if (ml) ml.textContent = `Множитель: ${data.multiplier}x`;
      const btn = document.getElementById("minesMainBtn");
      if (btn) btn.textContent = `Забрать $${Number(data.potential_win).toFixed(2)}`;
    }
  } catch (e) {
    if (reqTok !== screenToken) return;
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) state.busy = false;
  }
}

// ==================== 3. КОСТИ (93% RTP) ====================
function setDiceDir(d) {
  window._diceDir = d;
  document.getElementById("diceUnder").classList.toggle("selected", d === "under");
  document.getElementById("diceOver").classList.toggle("selected", d === "over");
  const sl = document.getElementById("diceSlider");
  if (d === "under") { sl.min = 6; sl.max = 91; if (sl.value > 91) sl.value = 91; if (sl.value < 6) sl.value = 6; }
  else { sl.min = 10; sl.max = 95; if (sl.value < 10) sl.value = 10; if (sl.value > 95) sl.value = 95; }
  updateDiceUI();
}

function updateDiceUI() {
  const t = parseInt(document.getElementById("diceSlider").value);
  document.getElementById("diceTargetVal").textContent = t;
  const under = window._diceDir === "under";
  const chance = under ? (t - 1) : (100 - t);
  const mult = (93 / chance).toFixed(2);
  document.getElementById("diceInfo").textContent = `Шанс: ${chance}% • ${mult}x`;
  const fWin = document.getElementById("diceFillWin");
  const fLose = document.getElementById("diceFillLose");
  if (under) {
    fWin.style.left = "0%"; fWin.style.width = `${t}%`;
    fLose.style.left = `${t}%`; fLose.style.width = `${100 - t}%`;
  } else {
    fLose.style.left = "0%"; fLose.style.width = `${t}%`;
    fWin.style.left = `${t}%`; fWin.style.width = `${100 - t}%`;
  }
  checkCapHint();
}

async function playDice() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    const target = parseInt(document.getElementById("diceSlider").value);
    const direction = window._diceDir;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("dice_roll");

    let data;
    if (state.isDemo) {
      const roll = Math.floor(Math.random() * 100) + 1;
      const chance = direction === "under" ? (target - 1) : (100 - target);
      const mult = Math.round((93 / chance) * 100) / 100;
      const is_win = direction === "under" ? roll < target : roll > target;
      const win = is_win ? capDemoWin(bet * mult) : 0;
      data = { roll, is_win, multiplier: mult, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/dice", { method: "POST", body: JSON.stringify({ bet, target, direction }) });
    }

    const extra = `Выпало ${data.roll}`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("dice", String(data.roll), data.is_win ? "win" : "lose");
      recordSessionBet("dice", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "dice", bet, win: data.win, extra };
    const pin = document.getElementById("dicePin");
    if (pin) {
      pin.style.display = "block";
      pin.className = "dice-pin";
      pin.style.left = "2%";
      pin.textContent = "🎲";
      safeRAF(() => {
        pin.style.left = `${Math.max(4, Math.min(96, data.roll))}%`;
        pin.textContent = data.roll;
      });
    }

    safeTimeout(() => {
      if (pin) pin.className = "dice-pin " + (data.is_win ? "win" : "lose");
      state.pendingBalance = null;
      state.pendingOutcome = null;
      applyBalance(data.balance);
      pushGameHistory("dice", String(data.roll), data.is_win ? "win" : "lose");
      showOutcome("gameResult", bet, data.win, extra, "dice");
      state.busy = false; setBtnDisabled("playBtn", false);
    }, 580);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 4. МОНЕТКА (3D) ====================
function setCoin(s) {
  window._coinSide = s;
  document.getElementById("cfHeads").classList.toggle("selected", s === "heads");
  document.getElementById("cfTails").classList.toggle("selected", s === "tails");
}

async function playCoinflip() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    const choice = window._coinSide;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("coin_flip");

    let data;
    if (state.isDemo) {
      const result = Math.random() < 0.5 ? "heads" : "tails";
      const win = result === choice ? capDemoWin(bet * 1.90) : 0;
      data = { result, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/coinflip", { method: "POST", body: JSON.stringify({ bet, choice }) });
    }

    const extra = data.result === "heads" ? "Выпал Орёл" : "Выпала Решка";
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("coinflip", data.result === "heads" ? "🦅 Орёл" : "👑 Решка", data.win > 0 ? "win" : "lose");
      recordSessionBet("coinflip", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "coinflip", bet, win: data.win, extra };
    const wantMod = data.result === "heads" ? 0 : 180;
    const curMod = state.coinAngle % 360;
    state.coinAngle += 1440 + ((wantMod - curMod + 360) % 360);
    const coinEl = document.getElementById("coin3d");
    if (coinEl) coinEl.style.transform = `rotateY(${state.coinAngle}deg)`;

    safeTimeout(() => {
      state.pendingBalance = null;
      state.pendingOutcome = null;
      applyBalance(data.balance);
      pushGameHistory("coinflip", data.result === "heads" ? "🦅 Орёл" : "👑 Решка", data.win > 0 ? "win" : "lose");
      showOutcome("gameResult", bet, data.win, extra, "coinflip");
      state.busy = false; setBtnDisabled("playBtn", false);
    }, 1450);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 5. ЖИВОЙ КРАШ ====================
let crashRuntime = null;
let crashStarting = false;

function syncDemoCrashIfEnded() {
  const dc = state.demoCrash;
  if (!dc || !dc.startedAt) return;
  const elapsed = (performance.now() - dc.startedAt) / 1000;
  const mult = Math.round(Math.exp(0.12 * elapsed) * 100) / 100;
  if (dc.auto_cashout >= 1.05 && mult >= dc.auto_cashout && dc.auto_cashout <= dc.crash_point) {
    const win = capDemoWin(dc.bet * dc.auto_cashout);
    state.demoCrash = null;
    applyBalance(state.demoBalance + win);
    recordSessionBet("crash", dc.bet, win, `Авто ${dc.auto_cashout}x`);
  } else if (mult >= dc.crash_point) {
    state.demoCrash = null;
    recordSessionBet("crash", dc.bet, 0, `Краш ${dc.crash_point}x`);
  }
}

function drawCrashGraph(mult, crashed) {
  const c = document.getElementById("crashCanvas");
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const W = c.clientWidth || 440;
  const H = c.clientHeight || 185;
  const targetW = Math.round(W * dpr);
  const targetH = Math.round(H * dpr);
  if (c.width !== targetW || c.height !== targetH) {
    c.width = targetW;
    c.height = targetH;
  }

  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = Math.round((H / 4) * i) + 0.5;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  const t = Math.min(1, Math.log(Math.max(1, mult)) / 2.2);
  const endX = 24 + t * (W - 60);
  const endY = H - 22 - Math.pow(t, 1.35) * (H - 52);

  const grad = ctx.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, crashed ? "rgba(239,68,68,0.04)" : "rgba(0,231,1,0.03)");
  grad.addColorStop(1, crashed ? "rgba(239,68,68,0.34)" : "rgba(0,231,1,0.28)");

  ctx.beginPath();
  ctx.moveTo(24, H - 22);
  ctx.quadraticCurveTo(24 + (endX - 24) * 0.65, H - 22, endX, endY);
  ctx.lineTo(endX, H - 22);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(24, H - 22);
  ctx.quadraticCurveTo(24 + (endX - 24) * 0.65, H - 22, endX, endY);
  ctx.strokeStyle = crashed ? "#ef4444" : "#00e701";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.save();
  ctx.translate(endX, endY);
  if (crashed) {
    ctx.fillStyle = "rgba(239,68,68,0.35)";
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ef4444";
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  } else {
    const angle = -Math.atan2(H - 22 - endY, Math.max(20, endX - 24)) * 0.85;
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(52,211,153,0.28)";
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-18, -3.5); ctx.lineTo(-18, 3.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.quadraticCurveTo(4, -6, -8, -5);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-8, 5);
    ctx.quadraticCurveTo(4, 6, 12, 0);
    ctx.fill();
    ctx.fillStyle = "#3b82f6";
    ctx.beginPath(); ctx.arc(2, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function restoreCrashUI() {
  if (state.isDemo) syncDemoCrashIfEnded();
  const c = state.isDemo ? state.demoCrash : state.activeCrash;
  if (!c) return;
  const localStart = (state.isDemo && c.startedAt)
    ? c.startedAt
    : (performance.now() - (Math.log(Math.max(1, c.multiplier || 1)) / 0.12) * 1000);
  startCrashLoop(c.bet, c.auto_cashout || 0, localStart, c.crash_point || null);
}

function startCrashLoop(bet, autoC, localStart, demoCrashPoint) {
  cleanupLoops();
  state.busy = true;
  crashRuntime = { bet, autoC, localStart, demoCrashPoint, flying: true, cashing: false, currentMult: 1.0 };
  const btn = document.getElementById("crashBtn");
  btn.className = "action-btn success";
  document.getElementById("betInput").disabled = true;
  document.getElementById("crashAuto").disabled = true;
  document.getElementById("crashSub").textContent = "Ракета в полёте — забирай!";

  const tick = () => {
    if (!crashRuntime || !crashRuntime.flying || crashRuntime.cashing) return;
    const elapsed = (performance.now() - crashRuntime.localStart) / 1000;
    const mult = Math.round(Math.exp(0.12 * elapsed) * 100) / 100;
    crashRuntime.currentMult = mult;

    if (state.isDemo && crashRuntime.demoCrashPoint) {
      if (crashRuntime.autoC >= 1.05 && mult >= crashRuntime.autoC && crashRuntime.autoC <= crashRuntime.demoCrashPoint) {
        const win = capDemoWin(bet * crashRuntime.autoC);
        finishCrash(true, crashRuntime.autoC, win, state.demoBalance + win);
        return;
      }
      if (mult >= crashRuntime.demoCrashPoint) {
        finishCrash(false, crashRuntime.demoCrashPoint, 0, state.demoBalance);
        return;
      }
    }

    const mEl = document.getElementById("crashMult");
    if (mEl) { mEl.textContent = mult.toFixed(2) + "x"; mEl.style.color = "#34d399"; }
    drawCrashGraph(mult, false);
    const pot = (state.limits.max_win_enabled !== false ? Math.min(bet * mult, state.limits.max_win) : bet * mult).toFixed(2);
    const bEl = document.getElementById("crashBtn");
    if (bEl && !crashRuntime.cashing) bEl.textContent = `Забрать $${pot} (${mult.toFixed(2)}x)`;

    safeRAF(tick);
  };
  safeRAF(tick);

  if (!state.isDemo) {
    safeInterval(async () => {
      if (!crashRuntime || !crashRuntime.flying || crashRuntime.cashing) return;
      try {
        const st = await apiFetch("/api/play/crash/state");
        if (!crashRuntime || !crashRuntime.flying || crashRuntime.cashing) return;
        if (st.status === "crashed") {
          finishCrash(false, st.crash_point, 0, st.balance);
        } else if (st.status === "cashed_out") {
          finishCrash(true, st.multiplier, st.win, st.balance);
        }
      } catch {}
    }, 240);
  }
}

function finishCrash(isWin, mult, win, newBal) {
  const bet = crashRuntime ? crashRuntime.bet : 0;
  if (crashRuntime) crashRuntime.flying = false;
  crashRuntime = null;
  state.activeCrash = null; state.demoCrash = null;
  cleanupLoops();

  const mEl = document.getElementById("crashMult");
  if (mEl) { mEl.textContent = Number(mult).toFixed(2) + "x"; mEl.style.color = isWin ? "#34d399" : "#ef4444"; }
  const sEl = document.getElementById("crashSub");
  if (sEl) sEl.textContent = isWin ? "Успешный вывод!" : "КРАШ!";
  drawCrashGraph(mult, !isWin);
  if (!isWin) playSFX("boom");

  applyBalance(newBal);
  pushGameHistory("crash", `${Number(mult).toFixed(2)}x`, isWin ? "win" : "lose");
  showOutcome("gameResult", bet, win, isWin ? `Забрали на ${Number(mult).toFixed(2)}x` : `Краш на ${Number(mult).toFixed(2)}x`, "crash");
  const btn = document.getElementById("crashBtn");
  if (btn) { btn.className = "action-btn"; btn.textContent = "Запустить ракету"; btn.disabled = false; }
  const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
  const ca = document.getElementById("crashAuto"); if (ca) ca.disabled = false;
}

async function crashAction() {
  const reqTok = screenToken;
  if (crashRuntime && crashRuntime.flying) {
    if (crashRuntime.cashing) return;
    crashRuntime.cashing = true;
    const betVal = crashRuntime.bet;
    const frozenMult = crashRuntime.currentMult || 1.01;
    const bEl = document.getElementById("crashBtn");
    if (bEl) { bEl.disabled = true; bEl.textContent = `Фиксация ${frozenMult.toFixed(2)}x...`; }
    haptic("tap");

    if (state.isDemo) {
      const elapsed = (performance.now() - crashRuntime.localStart) / 1000;
      const mult = Math.max(1.01, Math.round(Math.exp(0.12 * elapsed) * 100) / 100);
      if (mult >= crashRuntime.demoCrashPoint) {
        finishCrash(false, crashRuntime.demoCrashPoint, 0, state.demoBalance);
      } else {
        const win = capDemoWin(crashRuntime.bet * mult);
        finishCrash(true, mult, win, state.demoBalance + win);
      }
      return;
    }
    try {
      const data = await apiFetch("/api/play/crash/cashout", { method: "POST" });
      if (reqTok !== screenToken) {
        state.activeCrash = null;
        applyBalance(data.balance);
        const isWin = data.status === "cashed_out";
        pushGameHistory("crash", `${Number(data.multiplier).toFixed(2)}x`, isWin ? "win" : "lose");
        recordSessionBet("crash", betVal, data.win, isWin ? `Забрали на ${Number(data.multiplier).toFixed(2)}x` : `Краш на ${Number(data.multiplier).toFixed(2)}x`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      finishCrash(data.status === "cashed_out", data.multiplier, data.win, data.balance);
    } catch (e) {
      if (reqTok !== screenToken) return;
      if (crashRuntime) {
        crashRuntime.cashing = false;
        if (bEl) bEl.disabled = false;
      }
      showBanner("gameResult", "lose", e.message);
    }
    return;
  }

  if (crashStarting || state.busy) return;
  crashStarting = true;
  setBtnDisabled("crashBtn", true);
  let prev = null;
  try {
    const bet = getBet();
    const auto_cashout = parseFloat(document.getElementById("crashAuto").value || 0);
    if (auto_cashout !== 0 && auto_cashout < 1.05) throw new Error("Авто-вывод от 1.05x или 0");
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";

    if (state.isDemo) {
      const r = (Math.floor(Math.random() * 999999) + 1) / 1000000;
      const cp = 0.94 / r < 1.01 ? 1.0 : Math.round(Math.min(0.94 / r, 1000) * 100) / 100;
      if (cp <= 1.0) {
        crashRuntime = { bet };
        finishCrash(false, 1.0, 0, prev - bet);
        return;
      }
      const nowPerf = performance.now();
      state.demoCrash = { bet, auto_cashout, crash_point: cp, multiplier: 1.0, startedAt: nowPerf };
      setBtnDisabled("crashBtn", false);
      startCrashLoop(bet, auto_cashout, nowPerf, cp);
      return;
    }

    const data = await apiFetch("/api/play/crash/start", { method: "POST", body: JSON.stringify({ bet, auto_cashout }) });
    applyBalance(data.balance);
    if (reqTok !== screenToken) {
      if (data.status === "crashed") {
        state.activeCrash = null;
        pushGameHistory("crash", `${Number(data.crash_point).toFixed(2)}x`, "lose");
        recordSessionBet("crash", bet, 0, `Краш на ${Number(data.crash_point).toFixed(2)}x`);
      } else {
        state.activeCrash = { bet, auto_cashout, multiplier: 1.0 };
      }
      if (state.currentTab === "lobby") renderGamesGrid();
      return;
    }
    if (data.status === "crashed") {
      crashRuntime = { bet };
      finishCrash(false, data.crash_point, 0, data.balance);
    } else {
      const serverElapsedMs = (data.server_time && data.started_at)
        ? Math.max(0, (data.server_time - data.started_at) * 1000)
        : 0;
      state.activeCrash = { bet, auto_cashout, multiplier: 1.0 };
      setBtnDisabled("crashBtn", false);
      startCrashLoop(bet, auto_cashout, performance.now() - serverElapsedMs, null);
    }
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    setBtnDisabled("crashBtn", false);
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) crashStarting = false;
  }
}

// ==================== 6. ЕВРОПЕЙСКАЯ РУЛЕТКА (0–36) ====================
function roulColor(n) { return n === 0 ? "green" : (RED_NUMS.has(n) ? "red" : "black"); }

function initRouletteStrip() {
  const strip = document.getElementById("roulStrip");
  if (!strip) return;
  const seq = [...ROUL_ORDER, ...ROUL_ORDER, ...ROUL_ORDER, ...ROUL_ORDER];
  strip.innerHTML = seq.map(n => `<div class="roul-tile ${roulColor(n)}">${n}</div>`).join("");
  strip.style.transition = "none";
  strip.style.transform = "translateX(0px)";
}

function setRoulType(t) {
  window._roulType = t;
  document.querySelectorAll('[id^="rt-"]').forEach(b => b.classList.remove("selected"));
  document.getElementById(`rt-${t}`)?.classList.add("selected");
  document.getElementById("roulNumWrap").style.display = t === "number" ? "block" : "none";
  checkCapHint();
}

async function playRoulette() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    const bet_type = window._roulType;
    const number = bet_type === "number" ? parseInt(document.getElementById("roulNumber").value) : null;
    if (bet_type === "number" && (isNaN(number) || number < 0 || number > 36)) throw new Error("Число от 0 до 36");

    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("roulette_spin");

    let data;
    if (state.isDemo) {
      const landed = Math.floor(Math.random() * 37);
      const col = roulColor(landed);
      let is_win = false, mult = 0;
      if (bet_type === "green") { is_win = landed === 0; mult = 34; }
      else if (bet_type === "number") { is_win = landed === number; mult = 34; }
      else if (bet_type === "red") { is_win = col === "red"; mult = 1.95; }
      else if (bet_type === "black") { is_win = col === "black"; mult = 1.95; }
      else if (bet_type === "even") { is_win = landed !== 0 && landed % 2 === 0; mult = 1.95; }
      else if (bet_type === "odd") { is_win = landed % 2 === 1; mult = 1.95; }
      else if (bet_type === "low") { is_win = landed >= 1 && landed <= 18; mult = 1.95; }
      else if (bet_type === "high") { is_win = landed >= 19; mult = 1.95; }
      else if (bet_type === "dozen1") { is_win = landed >= 1 && landed <= 12; mult = 2.85; }
      else if (bet_type === "dozen2") { is_win = landed >= 13 && landed <= 24; mult = 2.85; }
      else if (bet_type === "dozen3") { is_win = landed >= 25 && landed <= 36; mult = 2.85; }
      const win = is_win ? capDemoWin(bet * mult) : 0;
      data = { number: landed, color: col, is_win, multiplier: is_win ? mult : 0, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/roulette", { method: "POST", body: JSON.stringify({ bet, bet_type, number }) });
    }

    const ico = data.color === "green" ? "🟢" : (data.color === "red" ? "🔴" : "⚫");
    const extra = `${ico} Выпало ${data.number}`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("roulette", String(data.number), data.color);
      recordSessionBet("roulette", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "roulette", bet, win: data.win, extra };
    const strip = document.getElementById("roulStrip");
    if (strip && strip.parentElement) {
      const vpW = strip.parentElement.clientWidth;
      const tileW = 60;
      const baseIdx = ROUL_ORDER.indexOf(data.number);
      const targetIdx = ROUL_ORDER.length * 2 + baseIdx;
      const jitter = (Math.random() - 0.5) * 28;
      const offset = -(targetIdx * tileW + tileW / 2 - vpW / 2) + jitter;

      strip.style.transition = "none";
      strip.style.transform = "translateX(0px)";
      strip.offsetHeight;
      strip.style.transition = "transform 3.1s cubic-bezier(0.1, 0.85, 0.15, 1)";
      strip.style.transform = `translateX(${offset}px)`;
    }

    safeTimeout(() => {
      state.pendingBalance = null;
      state.pendingOutcome = null;
      applyBalance(data.balance);
      pushGameHistory("roulette", String(data.number), data.color);
      showOutcome("gameResult", bet, data.win, extra, "roulette");
      state.busy = false; setBtnDisabled("playBtn", false);
    }, 3150);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 7. КОЛЕСО ФОРТУНЫ ====================
function drawWheel(blinkPhase = false) {
  const c = document.getElementById("wheelCanvas");
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const sz = Math.round(266 * dpr);
  if (c.width !== sz || c.height !== sz) { c.width = sz; c.height = sz; }
  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = 133, cy = 133, outerR = 130, wheelR = 115;
  const n = WHEEL_SECTORS.length;
  const arc = (2 * Math.PI) / n;
  ctx.clearRect(0, 0, 266, 266);

  ctx.beginPath(); ctx.arc(cx, cy, outerR, 0, 2 * Math.PI);
  const rim = ctx.createLinearGradient(0, 0, 266, 266);
  rim.addColorStop(0, "#ffe082"); rim.addColorStop(0.5, "#d48817"); rim.addColorStop(1, "#fef08a");
  ctx.fillStyle = rim; ctx.fill();

  for (let i = 0; i < n; i++) {
    const a = i * arc - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, wheelR, a, a + arc);
    ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length]; ctx.fill();
    ctx.strokeStyle = "#070a12"; ctx.lineWidth = 2; ctx.stroke();

    ctx.save(); ctx.translate(cx, cy); ctx.rotate(a + arc / 2);
    ctx.fillStyle = WHEEL_SECTORS[i] >= 2 ? "#fef08a" : "#fff";
    ctx.font = "900 13px sans-serif"; ctx.textAlign = "right";
    ctx.fillText(WHEEL_SECTORS[i] + "x", wheelR - 12, 5);
    ctx.restore();
  }

  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const lx = cx + Math.cos(a) * 122.5;
    const ly = cy + Math.sin(a) * 122.5;
    const lit = (i % 2 === 0) === blinkPhase;
    ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = lit ? "#ffffff" : "#78350f";
    ctx.fill();
  }
}

async function playWheel() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("roulette_spin");

    let data;
    if (state.isDemo) {
      const sector_index = Math.floor(Math.random() * WHEEL_SECTORS.length);
      const mult = WHEEL_SECTORS[sector_index];
      const win = capDemoWin(bet * mult);
      data = { sector_index, multiplier: mult, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/wheel", { method: "POST", body: JSON.stringify({ bet }) });
    }

    const extra = `Сектор ${data.multiplier}x`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("wheel", `${data.multiplier}x`, data.multiplier >= 1.2 ? "win" : (data.multiplier > 0 ? "gold" : "lose"));
      recordSessionBet("wheel", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "wheel", bet, win: data.win, extra };
    const seg = 360 / WHEEL_SECTORS.length;
    const targetAngle = 360 - (data.sector_index * seg + seg / 2);
    state.wheelRotation += 1800 + ((targetAngle - (state.wheelRotation % 360) + 360) % 360);
    const wc = document.getElementById("wheelCanvas");
    if (wc) wc.style.transform = `rotate(${state.wheelRotation}deg)`;

    safeTimeout(() => {
      state.pendingBalance = null;
      state.pendingOutcome = null;
      applyBalance(data.balance);
      pushGameHistory("wheel", `${data.multiplier}x`, data.multiplier >= 1.2 ? "win" : (data.multiplier > 0 ? "gold" : "lose"));
      showOutcome("gameResult", bet, data.win, extra, "wheel");
      state.busy = false; setBtnDisabled("playBtn", false);
    }, 3250);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 8. КАРТЫ HI-LO (СЕРВЕРНАЯ КАРТА) ====================
function cardLabel(v) {
  const map = { 11: "J", 12: "Q", 13: "K", 14: "A" };
  return (map[v] || v) + " ♠️";
}

function updateHiloButtons() {
  const c = state.isDemo ? state.demoHiloCard : state.hiloCard;
  const hiCnt = 14 - c;
  const loCnt = c - 2;
  const hiBtn = document.getElementById("hlHigh");
  const loBtn = document.getElementById("hlLow");
  if (!hiBtn || !loBtn) return;

  if (hiCnt > 0) {
    const hiPct = ((hiCnt / 13) * 100).toFixed(1);
    const hiMult = Math.max(1.03, Math.round((11.7 / hiCnt) * 100) / 100).toFixed(2);
    hiBtn.disabled = false;
    hiBtn.innerHTML = `⬆️ Выше<br><small>${hiPct}% • ${hiMult}x</small>`;
  } else {
    hiBtn.disabled = true; hiBtn.innerHTML = `⬆️ Выше<br><small>0%</small>`;
    window._hiloDir = "low";
  }

  if (loCnt > 0) {
    const loPct = ((loCnt / 13) * 100).toFixed(1);
    const loMult = Math.max(1.03, Math.round((11.7 / loCnt) * 100) / 100).toFixed(2);
    loBtn.disabled = false;
    loBtn.innerHTML = `⬇️ Ниже<br><small>${loPct}% • ${loMult}x</small>`;
  } else {
    loBtn.disabled = true; loBtn.innerHTML = `⬇️ Ниже<br><small>0%</small>`;
    window._hiloDir = "high";
  }
  hiBtn.classList.toggle("selected", window._hiloDir === "high");
  loBtn.classList.toggle("selected", window._hiloDir === "low");
}

function setHilo(d) {
  window._hiloDir = d;
  updateHiloButtons();
}

async function playHilo() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    const guess = window._hiloDir;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("card_flip");

    let data;
    if (state.isDemo) {
      const cur = state.demoHiloCard;
      const count = guess === "high" ? (14 - cur) : (cur - 2);
      if (count <= 0) throw new Error("Невозможный ход для этой карты");
      const mult = Math.max(1.02, Math.round((11.7 / count) * 100) / 100);
      const next_card = Math.floor(Math.random() * 13) + 2;
      const is_win = guess === "high" ? next_card > cur : next_card < cur;
      const win = is_win ? capDemoWin(bet * mult) : 0;
      state.demoHiloCard = next_card;
      data = { next_card, is_win, win, multiplier: mult, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/hilo", { method: "POST", body: JSON.stringify({ bet, guess }) });
      state.hiloCard = data.next_card;
    }

    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("hilo", bet, data.win, `Выпала ${cardLabel(data.next_card)}`);
      return;
    }

    const hc = document.getElementById("hiloCardDisplay");
    if (hc) {
      const suit = ["♠","♥","♦","♣"][Math.floor(Math.random() * 4)];
      const isRed = suit === "♥" || suit === "♦";
      const lbl = cardLabel(data.next_card);
      hc.classList.remove("hilo-flip");
      void hc.offsetWidth;
      hc.className = `hilo-card-3d ${isRed ? 'red' : 'black'} hilo-flip`;
      hc.innerHTML = `<div class="hc-corner top"><span>${lbl}</span><span>${suit}</span></div><div class="hc-center">${suit}</div><div class="hc-rank">${lbl}</div><div class="hc-corner bot"><span>${lbl}</span><span>${suit}</span></div>`;
      window._hiloTrail = [...(window._hiloTrail || []).slice(-5), `${lbl}${suit}`];
      const tr = document.getElementById("hiloTrail");
      if (tr) tr.innerHTML = window._hiloTrail.map(x => `<span class="ht-chip">${x}</span>`).join("");
    }
    updateHiloButtons();
    applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, `Выпала ${cardLabel(data.next_card)}`, "hilo");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); }
  }
}

// ==================== 9. ПЛИНКО (60 FPS, МУЛЬТИ-ШАРИКИ) ====================
const PLINKO_W = 440;
const PLINKO_H = 240;
const PLINKO_MAX_ACTIVE = 150;

const plinkoState = {
  balls: [],
  flashes: [],
  popups: [],
  batches: new Map(),
  nextBatchId: 1,
  animRunning: false,
  requesting: false,
  confirmedBalance: null,
  unsettledWin: 0,
  inFlightCost: 0,
  pegCache: null,
  dpr: 1,
  lastTickSfx: 0,
  lastLandSfx: 0,
  bucketTimers: new Array(9).fill(null)
};

function round2(v) {
  return Math.round(Number(v) * 100) / 100;
}

function getPlinkoBallsCount() {
  const inp = document.getElementById("plinkoBallsInput");
  const raw = inp ? parseInt(inp.value, 10) : (window._plinkoBalls || 1);
  if (isNaN(raw) || raw < 1) return 1;
  return Math.min(50, raw);
}

function setPlinkoBalls(n) {
  const val = Math.max(1, Math.min(50, parseInt(n, 10) || 1));
  window._plinkoBalls = val;
  const inp = document.getElementById("plinkoBallsInput");
  if (inp) inp.value = val;
  [1, 3, 5, 10, 20].forEach(k => {
    document.getElementById(`pb-cnt-${k}`)?.classList.toggle("active", k === val);
  });
  haptic("tap"); playSFX("tap");
  checkCapHint();
}

function onPlinkoBallsInput() {
  const inp = document.getElementById("plinkoBallsInput");
  let v = parseInt(inp?.value || "1", 10);
  if (!isNaN(v)) {
    if (v > 50) { v = 50; inp.value = 50; }
    window._plinkoBalls = Math.max(1, v);
  }
  [1, 3, 5, 10, 20].forEach(k => {
    document.getElementById(`pb-cnt-${k}`)?.classList.toggle("active", k === window._plinkoBalls);
  });
  checkCapHint();
}

function updatePlinkoBtnLabel() {
  if (state.currentGame !== "plinko") return;
  const cnt = getPlinkoBallsCount();
  const bet = parseFloat(document.getElementById("betInput")?.value) || 0;
  const total = round2(bet * cnt);
  const lbl = document.getElementById("plinkoTotalCostLbl");
  if (lbl) lbl.textContent = `Итого: $${total.toFixed(2)}`;
  const btn = document.getElementById("playBtn");
  if (btn) {
    const word = cnt === 1 ? "шарик" : (cnt >= 2 && cnt <= 4 ? "шарика" : "шариков");
    btn.textContent = cnt === 1
      ? `Бросить шарик ($${total.toFixed(2)})`
      : `Бросить ${cnt} ${word} ($${total.toFixed(2)})`;
  }
}

function setPlinkoRiskButtonsLocked(locked) {
  ["low", "medium", "high"].forEach(k => {
    const el = document.getElementById(`pr-${k}`);
    if (el) el.disabled = locked;
  });
}

function setPlinkoRisk(r) {
  if (plinkoState.balls.length > 0 || plinkoState.requesting) {
    showToast("Сменить риск можно после приземления шариков", "warn");
    return;
  }
  window._plinkoRisk = r;
  ["low", "medium", "high"].forEach(k => document.getElementById(`pr-${k}`)?.classList.toggle("selected", k === r));
  renderPlinkoBuckets();
  checkCapHint();
}

function plinkoPegPos(row, col) {
  const topY = 22, gapY = 26, gapX = 42;
  const pegsInRow = row + 3;
  const startX = PLINKO_W / 2 - ((pegsInRow - 1) * gapX) / 2;
  return { x: startX + col * gapX, y: topY + row * gapY };
}

function buildPlinkoPegCache(dpr) {
  const off = document.createElement("canvas");
  off.width = Math.round(PLINKO_W * dpr);
  off.height = Math.round(PLINKO_H * dpr);
  const octx = off.getContext("2d");
  octx.scale(dpr, dpr);

  // Лёгкая направляющая сетка
  octx.fillStyle = "rgba(255,255,255,0.03)";
  octx.beginPath();
  octx.moveTo(PLINKO_W / 2 - 48, 12);
  octx.lineTo(PLINKO_W / 2 + 48, 12);
  octx.lineTo(PLINKO_W - 14, PLINKO_H - 10);
  octx.lineTo(14, PLINKO_H - 10);
  octx.closePath();
  octx.fill();

  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < r + 3; col++) {
      const p = plinkoPegPos(r, col);
      // Тёмный обод
      octx.beginPath();
      octx.arc(p.x, p.y, 4.8, 0, Math.PI * 2);
      octx.fillStyle = "rgba(15, 23, 42, 0.9)";
      octx.fill();
      // Светлый пин
      octx.beginPath();
      octx.arc(p.x, p.y, 3.6, 0, Math.PI * 2);
      octx.fillStyle = "#94a3b8";
      octx.fill();
      // Блик
      octx.beginPath();
      octx.arc(p.x - 1.1, p.y - 1.1, 1.1, 0, Math.PI * 2);
      octx.fillStyle = "rgba(255,255,255,0.55)";
      octx.fill();
    }
  }
  return off;
}

function renderPlinkoBuckets() {
  const bBox = document.getElementById("plinkoBuckets");
  if (!bBox) return;
  const vals = PLINKO_BUCKETS[window._plinkoRisk || "medium"];
  bBox.innerHTML = vals.map((m, i) => {
    const bg = m >= 4 ? "#ef4444" : (m >= 1.2 ? "#f59e0b" : "#38bdf8");
    return `<div class="plinko-b" id="pb-${i}" style="background:${bg}">${m}x</div>`;
  }).join("");
}

function initPlinkoBoard() {
  const c = document.getElementById("plinkoCanvas");
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  plinkoState.dpr = dpr;
  c.width = Math.round(PLINKO_W * dpr);
  c.height = Math.round(PLINKO_H * dpr);
  plinkoState.pegCache = buildPlinkoPegCache(dpr);
  renderPlinkoBuckets();
  drawPlinkoFrame(performance.now());
}

function syncPlinkoVisualBalance(bump = false) {
  if (plinkoState.confirmedBalance === null) return;
  const shown = Math.max(0, round2(plinkoState.confirmedBalance - plinkoState.unsettledWin - plinkoState.inFlightCost));
  if (state.playMode === "demo" || state.isDemo) state.demoBalance = shown;
  else if (state.playMode === "semi") state.semiBalance = shown;
  else state.realBalance = shown;
  updateBalanceUI(bump);
}

function updatePlinkoHud(lastText = null) {
  const el = document.getElementById("plinkoInFlight");
  if (el) el.textContent = `В полёте: ${plinkoState.balls.length}`;
  if (lastText !== null) {
    const lt = document.getElementById("plinkoLastHit");
    if (lt) lt.textContent = lastText;
  }
}

function pulsePlinkoBucket(idx) {
  const el = document.getElementById(`pb-${idx}`);
  if (!el) return;
  el.classList.add("hit");
  if (plinkoState.bucketTimers[idx]) clearTimeout(plinkoState.bucketTimers[idx]);
  plinkoState.bucketTimers[idx] = setTimeout(() => {
    el.classList.remove("hit");
    plinkoState.bucketTimers[idx] = null;
  }, 150);
}

function flushPlinkoOnExit() {
  plinkoState.bucketTimers.forEach((t, i) => {
    if (t) { clearTimeout(t); plinkoState.bucketTimers[i] = null; }
  });
  if (plinkoState.batches.size > 0) {
    plinkoState.batches.forEach(batch => {
      const label = batch.count === 1 ? `Лунка ${batch.lastMult}x` : `${batch.count} шариков`;
      recordSessionBet("plinko", batch.totalBet, batch.totalWin, label);
    });
    plinkoState.batches.clear();
  }
  const finalBal = plinkoState.confirmedBalance;
  plinkoState.balls = [];
  plinkoState.flashes = [];
  plinkoState.popups = [];
  plinkoState.animRunning = false;
  plinkoState.requesting = false;
  plinkoState.confirmedBalance = null;
  plinkoState.unsettledWin = 0;
  plinkoState.inFlightCost = 0;
  if (finalBal !== null) applyBalance(finalBal);
}

function drawPlinkoFrame(now) {
  const c = document.getElementById("plinkoCanvas");
  if (!c) { plinkoState.animRunning = false; return; }
  const ctx = c.getContext("2d");
  const dpr = plinkoState.dpr || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, PLINKO_W, PLINKO_H);

  // 1. Статичное поле из кэша за 1 вызов (0 лагов)
  if (plinkoState.pegCache) {
    ctx.drawImage(plinkoState.pegCache, 0, 0, PLINKO_W, PLINKO_H);
  }

  // 2. Вспышки на пинах (без shadowBlur)
  const flashes = plinkoState.flashes;
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    const age = now - f.start;
    if (age >= 220) {
      flashes.splice(i, 1);
      continue;
    }
    const p = age / 220;
    const alpha = 1 - p;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 4.5 + p * 7, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(245, 185, 66, ${(alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(f.x, f.y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(2)})`;
    ctx.fill();
  }

  // 3. Активные шарики
  const balls = plinkoState.balls;
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    const elapsed = now - b.spawnAt;
    if (elapsed < 0) continue;

    const seg = Math.floor(elapsed / b.stepMs);
    const frac = (elapsed % b.stepMs) / b.stepMs;

    if (seg > b.lastSeg && seg > 0 && seg < b.nodes.length - 1) {
      b.lastSeg = seg;
      const hitNode = b.nodes[seg];
      if (plinkoState.flashes.length < 40) {
        plinkoState.flashes.push({ x: hitNode.px, y: hitNode.py, start: now });
      }
      if (now - plinkoState.lastTickSfx > 55) {
        plinkoState.lastTickSfx = now;
        playSFX("tick");
      }
    }

    if (seg >= b.nodes.length - 1) {
      balls.splice(i, 1);
      onPlinkoBallLanded(b, now);
      continue;
    }

    const a = b.nodes[seg];
    const nxt = b.nodes[seg + 1];
    // Плавный горизонтальный переход + гравитационный отскок по Y
    const x = a.x + (nxt.x - a.x) * frac;
    const y = a.y + (nxt.y - a.y) * (frac * frac) - Math.sin(frac * Math.PI) * 7.5;

    // Мягкий ореол + ядро + блик (без shadowBlur — быстро на мобильных GPU)
    ctx.beginPath();
    ctx.arc(x, y, 8.8, 0, Math.PI * 2);
    ctx.fillStyle = b.haloColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, 5.6, 0, Math.PI * 2);
    ctx.fillStyle = b.coreColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x - 1.7, y - 1.7, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fill();
  }

  // 4. Всплывающие множители
  const popups = plinkoState.popups;
  ctx.font = "900 11px sans-serif";
  ctx.textAlign = "center";
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    const age = now - pop.start;
    if (age >= 520) {
      popups.splice(i, 1);
      continue;
    }
    const p = age / 520;
    ctx.globalAlpha = 1 - p;
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y - p * 22);
    ctx.globalAlpha = 1;
  }
}

function onPlinkoBallLanded(ball, now) {
  plinkoState.unsettledWin = Math.max(0, round2(plinkoState.unsettledWin - ball.win));
  pulsePlinkoBucket(ball.bucket);

  const isBig = ball.mult >= 4;
  const isWin = ball.mult >= 1.1;
  const popColor = isBig ? "#f87171" : (isWin ? "#34d399" : "#94a3b8");
  if (plinkoState.popups.length < 24) {
    plinkoState.popups.push({
      x: Math.max(24, Math.min(PLINKO_W - 24, ball.finalX)),
      y: PLINKO_H - 14,
      text: `${ball.mult}x`,
      color: popColor,
      start: now
    });
  }

  pushGameHistory("plinko", `${ball.mult}x`, isWin ? "win" : "lose");
  updatePlinkoHud(`Последняя лунка: ${ball.mult}x (+$${ball.win.toFixed(2)})`);

  if (now - plinkoState.lastLandSfx > 70) {
    plinkoState.lastLandSfx = now;
    if (isBig) { haptic("win"); playSFX("bigwin"); }
    else if (isWin) { haptic("win"); playSFX("win"); }
    else { playSFX("tap"); }
  }

  const batch = plinkoState.batches.get(ball.batchId);
  if (batch) {
    batch.landed += 1;
    batch.lastMult = ball.mult;
    if (batch.landed >= batch.count) {
      plinkoState.batches.delete(ball.batchId);
      const label = batch.count === 1
        ? `Лунка ${ball.mult}x`
        : `${batch.count} шариков`;
      const profit = round2(batch.totalWin - batch.totalBet);
      recordSessionBet("plinko", batch.totalBet, batch.totalWin, label);
      if (batch.totalWin > batch.totalBet) {
        showBanner("gameResult", "win", `${label} • Выигрыш $${batch.totalWin.toFixed(2)} (+$${profit.toFixed(2)})`);
      } else if (batch.totalWin === batch.totalBet) {
        showBanner("gameResult", "warn", `${label} • Возврат $${batch.totalWin.toFixed(2)}`);
      } else if (batch.totalWin > 0) {
        showBanner("gameResult", "warn", `${label} • Возврат $${batch.totalWin.toFixed(2)} (-$${round2(batch.totalBet - batch.totalWin).toFixed(2)})`);
      } else {
        showBanner("gameResult", "lose", `${label} • Проигрыш -$${batch.totalBet.toFixed(2)}`);
      }
    }
  }

  if (plinkoState.balls.length === 0 && !plinkoState.requesting && plinkoState.inFlightCost === 0) {
    const exact = plinkoState.confirmedBalance;
    plinkoState.confirmedBalance = null;
    plinkoState.unsettledWin = 0;
    if (exact !== null) applyBalance(exact);
    setPlinkoRiskButtonsLocked(false);
  } else {
    syncPlinkoVisualBalance(ball.win > 0);
  }
}

function startPlinkoLoop() {
  if (plinkoState.animRunning) return;
  plinkoState.animRunning = true;
  const loop = (now) => {
    if (!plinkoState.animRunning) return;
    drawPlinkoFrame(now);
    if (plinkoState.balls.length > 0 || plinkoState.flashes.length > 0 || plinkoState.popups.length > 0) {
      safeRAF(loop);
    } else {
      plinkoState.animRunning = false;
    }
  };
  safeRAF(loop);
}

function spawnPlinkoDrops(drops, risk, batchId, betPerBall) {
  const now = performance.now();
  const stagger = drops.length >= 15 ? 45 : (drops.length >= 6 ? 65 : 85);
  const coreColor = risk === "high" ? "#fbbf24" : (risk === "low" ? "#fef08a" : "#fde047");
  const haloColor = risk === "high" ? "rgba(239,68,68,0.28)" : "rgba(245,185,66,0.26)";

  drops.forEach((drop, idx) => {
    const jitter = (Math.random() - 0.5) * 4.5;
    const nodes = [{ x: PLINKO_W / 2 + jitter * 0.5, y: 6, px: PLINKO_W / 2, py: 6 }];
    let rightCount = 0;
    for (let r = 0; r < 8; r++) {
      const peg = plinkoPegPos(r, rightCount + 1);
      const stepJit = (Math.random() - 0.5) * 3.5;
      nodes.push({ x: peg.x + stepJit, y: peg.y - 7, px: peg.x, py: peg.y });
      rightCount += drop.path[r];
    }
    const finalX = PLINKO_W / 2 + (drop.bucket - 4) * 42;
    nodes.push({ x: finalX + jitter * 0.6, y: PLINKO_H - 8, px: finalX, py: PLINKO_H - 8 });

    plinkoState.balls.push({
      nodes,
      spawnAt: now + idx * stagger,
      stepMs: 118 + Math.random() * 14,
      lastSeg: -1,
      bucket: drop.bucket,
      mult: drop.multiplier,
      win: Number(drop.win),
      bet: betPerBall,
      finalX,
      batchId,
      coreColor,
      haloColor
    });
  });

  setPlinkoRiskButtonsLocked(true);
  updatePlinkoHud();
  startPlinkoLoop();
}

async function playPlinko() {
  if (plinkoState.requesting) return;
  const reqTok = screenToken;
  let totalCost = 0;
  let deducted = false;
  let hadConfirmed = plinkoState.confirmedBalance !== null;
  let prevBalSnapshot = getBal();

  try {
    const bet = parseFloat(document.getElementById("betInput").value);
    if (isNaN(bet) || bet <= 0) throw new Error("Введите корректную ставку");
    const betPerBall = round2(bet);
    const count = getPlinkoBallsCount();
    totalCost = round2(betPerBall * count);

    if (state.limits.max_bet_enabled !== false && (betPerBall > state.limits.max_bet || totalCost > state.limits.max_bet)) {
      throw new Error(`Сумма (${count} × $${betPerBall.toFixed(2)} = $${totalCost.toFixed(2)}) превышает лимит $${state.limits.max_bet}`);
    }
    if (plinkoState.balls.length + count > PLINKO_MAX_ACTIVE) {
      throw new Error(`Максимум ${PLINKO_MAX_ACTIVE} шариков в полёте одновременно`);
    }
    if (totalCost > getBal()) throw new Error("Недостаточно средств на балансе");

    const risk = window._plinkoRisk || "medium";
    plinkoState.requesting = true;
    haptic("tap"); playSFX("tap");

    // Мгновенно списываем визуально, сохраняя инвариант с уже летящими шариками
    if (!hadConfirmed) {
      plinkoState.confirmedBalance = prevBalSnapshot;
    }
    plinkoState.inFlightCost = round2(plinkoState.inFlightCost + totalCost);
    deducted = true;
    syncPlinkoVisualBalance(true);

    let data;
    if (state.isDemo) {
      const vals = PLINKO_BUCKETS[risk];
      const drops = [];
      let remCap = state.limits.max_win_enabled !== false ? state.limits.max_win : 1e12;
      let totalWin = 0;
      for (let i = 0; i < count; i++) {
        const path = Array.from({ length: 8 }, () => Math.random() < 0.5 ? 0 : 1);
        const bucket = path.reduce((a, b) => a + b, 0);
        const mult = vals[bucket];
        const rawW = round2(betPerBall * mult);
        const w = Math.min(rawW, remCap);
        remCap = Math.max(0, round2(remCap - w));
        totalWin = round2(totalWin + w);
        drops.push({ path, bucket, multiplier: mult, win: w });
      }
      const nextBal = round2(plinkoState.confirmedBalance - totalCost + totalWin);
      data = { balls: count, total_bet: totalCost, total_win: totalWin, drops, balance: nextBal };
    } else {
      data = await apiFetch("/api/play/plinko", {
        method: "POST",
        body: JSON.stringify({ bet: betPerBall, risk, balls: count })
      });
    }

    const drops = Array.isArray(data.drops) && data.drops.length
      ? data.drops
      : [{ path: data.path, bucket: data.bucket, multiplier: data.multiplier, win: data.win }];
    const batchWin = round2(drops.reduce((acc, d) => acc + Number(d.win || 0), 0));

    // Если игрок вышел из Плинко до прихода ответа — просто фиксируем баланс и историю без запуска шариков
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      const label = drops.length === 1 ? `Лунка ${drops[0].multiplier}x` : `${drops.length} шариков`;
      recordSessionBet("plinko", totalCost, batchWin, label);
      return;
    }

    plinkoState.inFlightCost = Math.max(0, round2(plinkoState.inFlightCost - totalCost));
    plinkoState.confirmedBalance = Number(data.balance);
    plinkoState.unsettledWin = round2(plinkoState.unsettledWin + batchWin);
    syncPlinkoVisualBalance(false);

    const batchId = plinkoState.nextBatchId++;
    plinkoState.batches.set(batchId, {
      count: drops.length,
      landed: 0,
      totalBet: totalCost,
      totalWin: batchWin,
      lastMult: drops[0].multiplier
    });

    spawnPlinkoDrops(drops, risk, batchId, betPerBall);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (deducted && totalCost > 0) {
      plinkoState.inFlightCost = Math.max(0, round2(plinkoState.inFlightCost - totalCost));
    }
    if (plinkoState.balls.length === 0 && plinkoState.inFlightCost === 0) {
      const restore = plinkoState.confirmedBalance !== null ? plinkoState.confirmedBalance : prevBalSnapshot;
      plinkoState.confirmedBalance = null;
      plinkoState.unsettledWin = 0;
      applyBalance(restore);
    } else {
      syncPlinkoVisualBalance(false);
    }
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) plinkoState.requesting = false;
  }
}

// ==================== 10. БАШНЯ (TOWER) ====================
const TOWER_CFG = { easy: [4, 1], medium: [3, 1], hard: [3, 2] };

function setTowerDiff(d) {
  if (state.isDemo ? state.demoTower : state.activeTower) return;
  window._towerDiff = d;
  ["easy","medium","hard"].forEach(k => document.getElementById(`td-${k}`)?.classList.toggle("selected", k === d));
  drawTowerGrid(d, 0, null);
}

function drawTowerGrid(diff, curFloor, revealedTraps) {
  const [cols, traps] = TOWER_CFG[diff];
  const safeP = (cols - traps) / cols;
  const box = document.getElementById("towerGrid");
  if (!box) return;
  let html = "";
  for (let f = 0; f < 8; f++) {
    const mult = (0.94 / Math.pow(safeP, f + 1)).toFixed(2);
    const isActive = (state.isDemo ? state.demoTower : state.activeTower) && f === curFloor && !revealedTraps;
    html += `<div class="tower-row ${isActive ? 'active-floor' : ''}" style="grid-template-columns: repeat(${cols}, 1fr);">`;
    for (let c = 0; c < cols; c++) {
      let cls = "tower-cell", txt = `${mult}x`;
      if (revealedTraps) {
        if (revealedTraps[f]?.includes(c)) { cls += " trap"; txt = icon("skull", 18); }
        else if (f < curFloor) { cls += " safe"; txt = icon("diamond", 18); }
      } else if (f < curFloor) {
        cls += " safe"; txt = "✓";
      }
      html += `<div class="${cls}" onclick="${isActive ? `climbTower(${c})` : ''}">${txt}</div>`;
    }
    html += `</div>`;
  }
  box.innerHTML = html;
}

function restoreTowerUI() {
  const t = state.isDemo ? state.demoTower : state.activeTower;
  const bi = document.getElementById("betInput");
  if (!t) {
    if (bi) bi.disabled = false;
    drawTowerGrid(window._towerDiff, 0, null);
    return;
  }
  if (bi) { bi.value = t.bet; bi.disabled = true; }
  window._towerDiff = t.difficulty;
  ["easy","medium","hard"].forEach(k => document.getElementById(`td-${k}`)?.classList.toggle("selected", k === t.difficulty));
  document.getElementById("towerFloorLbl").textContent = `${t.floor} / 8`;
  document.getElementById("towerMultLbl").textContent = `${(t.multiplier || 1).toFixed(2)}x`;
  document.getElementById("towerAutoBtn").style.display = "block";
  const btn = document.getElementById("towerMainBtn");
  btn.textContent = t.potential_win ? `Забрать $${Number(t.potential_win).toFixed(2)}` : "Забрать выигрыш";
  btn.classList.add("success");
  drawTowerGrid(t.difficulty, t.floor, null);
}

async function startOrCashoutTower() {
  if (state.busy) return;
  const reqTok = screenToken;
  const active = state.isDemo ? state.demoTower : state.activeTower;
  let prev = null;
  state.busy = true;
  try {
    if (active) {
      if (state.isDemo) {
        if (active.floor <= 0) throw new Error("Пройдите хотя бы 1 этаж");
        const win = capDemoWin(active.bet * active.multiplier);
        drawTowerGrid(active.difficulty, active.floor, active.traps);
        applyBalance(state.demoBalance + win);
        showOutcome("gameResult", active.bet, win, `Этаж ${active.floor} (${active.multiplier}x)`, "tower");
        state.demoTower = null;
      } else {
        const data = await apiFetch("/api/play/tower/cashout", { method: "POST" });
        state.activeTower = null;
        applyBalance(data.balance);
        if (reqTok !== screenToken) {
          recordSessionBet("tower", active.bet, data.win, `Этаж ${active.floor} (${data.multiplier}x)`);
          if (state.currentTab === "lobby") renderGamesGrid();
          return;
        }
        drawTowerGrid(active.difficulty, active.floor, data.traps);
        showOutcome("gameResult", active.bet, data.win, `Этаж ${active.floor} (${data.multiplier}x)`, "tower");
      }
      const btn = document.getElementById("towerMainBtn");
      if (btn) { btn.textContent = "Начать подъём"; btn.classList.remove("success"); }
      const ab = document.getElementById("towerAutoBtn");
      if (ab) ab.style.display = "none";
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
      return;
    }

    const bet = getBet();
    const difficulty = window._towerDiff;
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";

    if (state.isDemo) {
      const [cols, trapsN] = TOWER_CFG[difficulty];
      const traps = [];
      for (let f = 0; f < 8; f++) {
        const arr = Array.from({length: cols}, (_, i) => i).sort(() => Math.random() - 0.5);
        traps.push(arr.slice(0, trapsN));
      }
      state.demoTower = { bet, difficulty, floor: 0, multiplier: 1.0, traps };
    } else {
      const data = await apiFetch("/api/play/tower/start", { method: "POST", body: JSON.stringify({ bet, difficulty }) });
      applyBalance(data.balance);
      state.activeTower = { bet: data.bet, difficulty, floor: 0, multiplier: 1.0 };
      if (reqTok !== screenToken) {
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
    }
    restoreTowerUI();
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) state.busy = false; }
}

async function climbTower(col) {
  const active = state.isDemo ? state.demoTower : state.activeTower;
  if (!active || state.busy) return;
  const reqTok = screenToken;
  state.busy = true;
  try {
    if (state.isDemo) {
      const [cols, trapsN] = TOWER_CFG[active.difficulty];
      const chosen = col === -1 ? Math.floor(Math.random() * cols) : col;
      if (active.traps[active.floor].includes(chosen)) {
        drawTowerGrid(active.difficulty, active.floor, active.traps);
        playSFX("boom");
        showOutcome("gameResult", active.bet, 0, `Ловушка на этаже ${active.floor + 1}`, "tower");
        state.demoTower = null;
        const btn = document.getElementById("towerMainBtn");
        if (btn) { btn.textContent = "Начать подъём"; btn.classList.remove("success"); }
        const ab = document.getElementById("towerAutoBtn"); if (ab) ab.style.display = "none";
        const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
      } else {
        active.floor += 1;
        active.multiplier = Math.round((0.94 / Math.pow((cols - trapsN) / cols, active.floor)) * 100) / 100;
        active.potential_win = capDemoWin(active.bet * active.multiplier);
        haptic("tap"); playSFX("tick");
        if (active.floor >= 8 || (state.limits.max_win_enabled !== false && active.potential_win >= state.limits.max_win)) {
          drawTowerGrid(active.difficulty, active.floor, active.traps);
          applyBalance(state.demoBalance + active.potential_win);
          showOutcome("gameResult", active.bet, active.potential_win, "Вершина башни!", "tower");
          state.demoTower = null;
          const btn = document.getElementById("towerMainBtn");
          if (btn) { btn.textContent = "Начать подъём"; btn.classList.remove("success"); }
          const ab = document.getElementById("towerAutoBtn"); if (ab) ab.style.display = "none";
          const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
        } else { restoreTowerUI(); }
      }
      return;
    }

    const data = await apiFetch("/api/play/tower/climb", { method: "POST", body: JSON.stringify({ col }) });
    if (data.status === "boom") {
      state.activeTower = null;
      if (data.balance !== undefined) applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("tower", active.bet, 0, `Ловушка на этаже ${data.floor + 1}`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      drawTowerGrid(active.difficulty, active.floor, data.traps);
      playSFX("boom");
      showOutcome("gameResult", active.bet, 0, `Ловушка на этаже ${data.floor + 1}`, "tower");
      const btn = document.getElementById("towerMainBtn");
      if (btn) { btn.textContent = "Начать подъём"; btn.classList.remove("success"); }
      const ab = document.getElementById("towerAutoBtn"); if (ab) ab.style.display = "none";
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
    } else if (data.status === "win_all") {
      state.activeTower = null;
      applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("tower", active.bet, data.win, `Победа (${data.multiplier}x)`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      drawTowerGrid(active.difficulty, data.floor, data.traps);
      showOutcome("gameResult", active.bet, data.win, `Победа (${data.multiplier}x)`, "tower");
      const btn = document.getElementById("towerMainBtn");
      if (btn) { btn.textContent = "Начать подъём"; btn.classList.remove("success"); }
      const ab = document.getElementById("towerAutoBtn"); if (ab) ab.style.display = "none";
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
    } else {
      if (state.activeTower) {
        state.activeTower.floor = data.floor;
        state.activeTower.multiplier = data.multiplier;
        state.activeTower.potential_win = data.potential_win;
      }
      if (reqTok !== screenToken) return;
      haptic("tap"); playSFX("tick");
      restoreTowerUI();
    }
  } catch (e) {
    if (reqTok !== screenToken) return;
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) state.busy = false; }
}

// ==================== 11. ЛИМБО ====================
function updateLimboChance() {
  const t = Math.max(1.05, parseFloat(document.getElementById("limboTarget")?.value || 2));
  const ch = document.getElementById("limboChance");
  if (ch) ch.textContent = `Шанс: ${Math.min(94, 94 / t).toFixed(1)}%`;
  checkCapHint();
}

async function playLimbo() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    const target = parseFloat(document.getElementById("limboTarget").value);
    if (isNaN(target) || target < 1.05 || target > 1000) throw new Error("Цель от 1.05x до 1000x");
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");

    let data;
    if (state.isDemo) {
      const r = (Math.floor(Math.random() * 999999) + 1) / 1000000;
      const result = 0.94 / r < 1.01 ? 1.0 : Math.round(Math.min(0.94 / r, 1000) * 100) / 100;
      const is_win = result >= target;
      const win = is_win ? capDemoWin(bet * target) : 0;
      data = { result, is_win, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/limbo", { method: "POST", body: JSON.stringify({ bet, target }) });
    }

    const extra = `Выпало ${data.result.toFixed(2)}x`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("limbo", `${data.result.toFixed(2)}x`, data.is_win ? "win" : "lose");
      recordSessionBet("limbo", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "limbo", bet, win: data.win, extra };
    const el = document.getElementById("limboVal");
    const steps = 16;
    let i = 0;
    const iv = safeInterval(() => {
      i++;
      const cur = 1 + (data.result - 1) * (i / steps);
      if (el) el.textContent = cur.toFixed(2) + "x";
      if (i >= steps) {
        clearInterval(iv); timers.intervals.delete(iv);
        if (el) {
          el.textContent = data.result.toFixed(2) + "x";
          el.style.color = data.is_win ? "#34d399" : "#ef4444";
        }
        state.pendingBalance = null;
        state.pendingOutcome = null;
        applyBalance(data.balance);
        pushGameHistory("limbo", `${data.result.toFixed(2)}x`, data.is_win ? "win" : "lose");
        showOutcome("gameResult", bet, data.win, extra, "limbo");
        state.busy = false; setBtnDisabled("playBtn", false);
      }
    }, 22);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 12. КЕНО ====================
function renderKenoPicks(drawn = [], hits = []) {
  const dSet = new Set(drawn), hSet = new Set(hits), pSet = new Set(state.kenoPicks);
  for (let i = 1; i <= 25; i++) {
    const el = document.getElementById(`kc-${i}`);
    if (!el) continue;
    el.className = "keno-cell";
    if (hSet.has(i)) el.classList.add("hit");
    else if (pSet.has(i)) el.classList.add("picked");
    else if (dSet.has(i)) el.classList.add("drawn");
  }
  const cnt = document.getElementById("kenoCount");
  if (cnt) cnt.textContent = state.kenoPicks.length;
  const pb = document.getElementById("kenoPaybar");
  if (pb) {
    const payMap = KENO_PAY[state.kenoPicks.length];
    if (!payMap) {
      pb.innerHTML = '<span>Выберите от 1 до 8 чисел</span>';
    } else {
      pb.innerHTML = Object.entries(payMap).map(([h, m]) => `<span>${h} совп: <b>${m}x</b></span>`).join("");
    }
  }
  checkCapHint();
}

function toggleKeno(n) {
  if (state.busy) return;
  const idx = state.kenoPicks.indexOf(n);
  if (idx >= 0) state.kenoPicks.splice(idx, 1);
  else if (state.kenoPicks.length < 8) state.kenoPicks.push(n);
  playSFX("tap");
  renderKenoPicks();
}

function randomKeno() {
  if (state.busy) return;
  const arr = Array.from({length: 25}, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  state.kenoPicks = arr.slice(0, 5);
  playSFX("tap");
  renderKenoPicks();
}

function clearKeno() {
  if (state.busy) return;
  state.kenoPicks = [];
  renderKenoPicks();
}

async function playKeno() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    if (!state.kenoPicks.length) throw new Error("Выберите хотя бы 1 число");
    const bet = getBet();
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");

    let data;
    if (state.isDemo) {
      const pool = Array.from({length: 25}, (_, i) => i + 1).sort(() => Math.random() - 0.5);
      const drawn = pool.slice(0, 8);
      const hits = state.kenoPicks.filter(n => drawn.includes(n));
      const mult = (KENO_PAY[state.kenoPicks.length] || {})[hits.length] || 0;
      const win = capDemoWin(bet * mult);
      data = { drawn, hits, multiplier: mult, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/keno", { method: "POST", body: JSON.stringify({ bet, picks: state.kenoPicks }) });
    }

    const extra = `Совпадений: ${data.hits.length} (${data.multiplier}x)`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("keno", bet, data.win, extra);
      return;
    }

    renderKenoPicks(data.drawn, data.hits);
    applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, extra, "keno");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); } }
}

// ==================== 13. КЕЙСЫ ====================
function setCaseTier(t) {
  if (state.busy) return;
  window._caseTier = t;
  ["bronze","silver","gold","royal"].forEach(k => document.getElementById(`ct-${k}`)?.classList.toggle("selected", k === t));
  document.getElementById("playBtn").textContent = `Открыть кейс ($${CASE_PRICES[t]})`;
}

function randomCaseItem() {
  let r = Math.floor(Math.random() * 1000), acc = 0;
  for (const it of CASE_ITEMS) { acc += it.weight; if (r < acc) return it; }
  return CASE_ITEMS[0];
}

function initCaseStrip(winItem = null) {
  const strip = document.getElementById("caseStrip");
  if (!strip) return;
  const arr = Array.from({length: 45}, () => randomCaseItem());
  if (winItem) arr[34] = winItem;
  strip.innerHTML = arr.map(it => {
    const nm = it.name || (CASE_ITEMS.find(x => x.label === it.label)?.name) || "";
    const ico = (it.icon && it.icon.length <= 4) ? it.icon : (CASE_ITEMS.find(x => x.label === it.label)?.icon || "🎁");
    return `<div class="case-item rarity-${it.rarity}"><div class="ci-ico">${ico}</div><div class="ci-name">${nm}</div><div class="ci-mult">${it.label}</div></div>`;
  }).join("");
  strip.style.transition = "none";
  strip.style.transform = "translateX(0px)";
}

async function playCase() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const tier = window._caseTier;
    const cost = CASE_PRICES[tier];
    if (state.limits.max_bet_enabled !== false && cost > state.limits.max_bet) throw new Error(`Максимальная ставка — $${state.limits.max_bet}`);
    if (cost > getBal()) throw new Error("Недостаточно средств на балансе");
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(cost); haptic("tap"); playSFX("tap");

    let data;
    if (state.isDemo) {
      const item = randomCaseItem();
      const win = capDemoWin(cost * item.mult);
      data = { tier, cost, item, win, balance: prev - cost + win };
    } else {
      data = await apiFetch("/api/play/cases", { method: "POST", body: JSON.stringify({ tier }) });
    }

    const extra = `${data.item.icon} ${data.item_name || data.item.name || "Предмет"} (${data.item.label})`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("cases", cost, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "cases", bet: cost, win: data.win, extra };
    initCaseStrip(data.item);
    const strip = document.getElementById("caseStrip");
    if (strip && strip.parentElement) {
      const vpW = strip.parentElement.clientWidth;
      const offset = -(34 * 78 + 39 - vpW / 2) + (Math.random() - 0.5) * 30;
      strip.offsetHeight;
      strip.style.transition = "transform 3.2s cubic-bezier(0.1, 0.85, 0.15, 1)";
      strip.style.transform = `translateX(${offset}px)`;
    }

    safeTimeout(() => {
      state.pendingBalance = null;
      state.pendingOutcome = null;
      applyBalance(data.balance);
      showOutcome("gameResult", cost, data.win, extra, "cases");
      state.busy = false; setBtnDisabled("playBtn", false);
    }, 3250);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== 14. БЛЭКДЖЕК 21 ====================
function renderCards(elId, cards) {
  const box = document.getElementById(elId);
  if (!box) return;
  box.innerHTML = cards.map(c => {
    if (c === "🂠") return `<div class="play-card back">🂠</div>`;
    const isRed = c.includes("♥") || c.includes("♦");
    return `<div class="play-card ${isRed ? 'red' : ''}">${escHtml(c)}</div>`;
  }).join("");
}

function demoDeck() {
  const r = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"], s = ["♠️","♥️","♦️","♣️"];
  return r.flatMap(x => s.map(y => x + y)).sort(() => Math.random() - 0.5);
}

function bjCalc(hand) {
  let tot = 0, aces = 0;
  for (const c of hand) {
    const rk = parseCardRank(c);
    if (["J","Q","K","10"].includes(rk)) tot += 10;
    else if (rk === "A") { tot += 11; aces++; }
    else tot += parseInt(rk, 10) || 0;
  }
  while (tot > 21 && aces > 0) { tot -= 10; aces--; }
  return tot;
}

function restoreBjUI() {
  const g = state.isDemo ? state.demoBj : state.activeBj;
  const bi = document.getElementById("betInput");
  const pot = document.getElementById("bjPotPill");
  if (!g) {
    if (bi) bi.disabled = false;
    if (pot) pot.style.display = "none";
    return;
  }
  if (bi) { bi.value = g.bet; bi.disabled = true; }
  if (pot) { pot.style.display = "inline-flex"; pot.textContent = `Ставка: $${Number(g.bet).toFixed(2)}`; }
  renderCards("bjPlayerCards", g.player_hand);
  document.getElementById("bjPlayerScore").textContent = g.player_score;
  renderCards("bjDealerCards", g.dealer_visible);
  document.getElementById("bjDealerScore").textContent = g.dealer_visible_score;
  document.getElementById("bjStartBtn").style.display = "none";
  document.getElementById("bjActionBtns").style.display = "block";
  const can2 = (g.player_hand || []).length === 2;
  const db = document.getElementById("bjDoubleBtn");
  if (db) db.disabled = !can2;
}

function finishBjUI(data, bet) {
  renderCards("bjPlayerCards", data.player_hand);
  document.getElementById("bjPlayerScore").textContent = data.player_score;
  renderCards("bjDealerCards", data.dealer_hand);
  document.getElementById("bjDealerScore").textContent = data.dealer_score;
  document.getElementById("bjStartBtn").style.display = "block";
  document.getElementById("bjActionBtns").style.display = "none";
  const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
  state.activeBj = null; state.demoBj = null;
  applyBalance(data.balance);
  const pot = document.getElementById("bjPotPill"); if (pot) pot.style.display = "none";
  const map = { blackjack: "БЛЭКДЖЕК 2.3×", win: "Победа!", push: "Ничья", bust: "Перебор", lose: "Дилер победил" };
  showOutcome("gameResult", bet, data.win, map[data.outcome] || "", "blackjack");
}

async function bjStart() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    state.busy = true; prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";

    if (state.isDemo) {
      const deck = demoDeck();
      const p = [deck.pop(), deck.pop()], d = [deck.pop(), deck.pop()];
      const ps = bjCalc(p), ds = bjCalc(d);
      if (ps === 21 || ds === 21) {
        let win = 0, outcome = "lose";
        if (ps === 21 && ds === 21) { win = bet; outcome = "push"; }
        else if (ps === 21) { win = capDemoWin(bet * 2.3); outcome = "blackjack"; }
        finishBjUI({ player_hand: p, player_score: ps, dealer_hand: d, dealer_score: ds, outcome, win, balance: prev - bet + win }, bet);
      } else {
        state.demoBj = { bet, deck, player_hand: p, player_score: ps, dealer_hand: d, dealer_visible: [d[0], "🂠"], dealer_visible_score: bjCalc([d[0]]) };
        restoreBjUI();
      }
      return;
    }

    const data = await apiFetch("/api/play/blackjack/start", { method: "POST", body: JSON.stringify({ bet }) });
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      if (data.status === "finished") {
        state.activeBj = null;
        const map = { blackjack: "БЛЭКДЖЕК 2.3×", win: "Победа!", push: "Ничья", bust: "Перебор", lose: "Дилер победил" };
        recordSessionBet("blackjack", bet, data.win, map[data.outcome] || "");
      } else {
        state.activeBj = { ...data, bet };
      }
      if (state.currentTab === "lobby") renderGamesGrid();
      return;
    }
    if (data.status === "finished") finishBjUI(data, bet);
    else { applyBalance(data.balance); state.activeBj = { ...data, bet }; restoreBjUI(); }
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) state.busy = false; }
}

async function bjHit() {
  const g = state.isDemo ? state.demoBj : state.activeBj;
  if (!g || state.busy) return;
  const reqTok = screenToken;
  state.busy = true; playSFX("card_flip");
  try {
    if (state.isDemo) {
      g.player_hand.push(g.deck.pop());
      g.player_score = bjCalc(g.player_hand);
      if (g.player_score > 21) {
        finishBjUI({ player_hand: g.player_hand, player_score: g.player_score, dealer_hand: g.dealer_hand, dealer_score: bjCalc(g.dealer_hand), outcome: "bust", win: 0, balance: state.demoBalance }, g.bet);
      } else if (g.player_score === 21) { await bjStandDemo(g); }
      else { restoreBjUI(); }
      return;
    }
    const data = await apiFetch("/api/play/blackjack/hit", { method: "POST" });
    if (reqTok !== screenToken) {
      if (data.status === "finished") {
        state.activeBj = null;
        applyBalance(data.balance);
        const map = { blackjack: "БЛЭКДЖЕК 2.3×", win: "Победа!", push: "Ничья", bust: "Перебор", lose: "Дилер победил" };
        recordSessionBet("blackjack", g.bet, data.win, map[data.outcome] || "");
        if (state.currentTab === "lobby") renderGamesGrid();
      } else if (state.activeBj) {
        state.activeBj = { ...state.activeBj, ...data };
      }
      return;
    }
    if (data.status === "finished") finishBjUI(data, g.bet);
    else { state.activeBj = { ...state.activeBj, ...data }; restoreBjUI(); }
  } catch (e) {
    if (reqTok !== screenToken) return;
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) state.busy = false; }
}

async function bjStandDemo(g) {
  while (bjCalc(g.dealer_hand) < 17) g.dealer_hand.push(g.deck.pop());
  const ps = bjCalc(g.player_hand), ds = bjCalc(g.dealer_hand);
  const dealerNatural = (g.dealer_hand.length === 2 && ds === 21);
  let win = 0, outcome = "lose";
  if (dealerNatural && !(g.player_hand.length === 2 && ps === 21)) { win = 0; outcome = "lose"; }
  else if (ds > 21 || ps > ds) { win = capDemoWin(g.bet * 1.95); outcome = "win"; }
  else if (ps === ds) { win = g.bet; outcome = "push"; }
  finishBjUI({ player_hand: g.player_hand, player_score: ps, dealer_hand: g.dealer_hand, dealer_score: ds, outcome, win, balance: state.demoBalance + win }, g.bet);
}

async function bjStand() {
  const g = state.isDemo ? state.demoBj : state.activeBj;
  if (!g || state.busy) return;
  const reqTok = screenToken;
  state.busy = true;
  try {
    if (state.isDemo) { await bjStandDemo(g); return; }
    const data = await apiFetch("/api/play/blackjack/stand", { method: "POST" });
    if (reqTok !== screenToken) {
      state.activeBj = null;
      applyBalance(data.balance);
      const map = { blackjack: "БЛЭКДЖЕК 2.3×", win: "Победа!", push: "Ничья", bust: "Перебор", lose: "Дилер победил" };
      recordSessionBet("blackjack", g.bet, data.win, map[data.outcome] || "");
      if (state.currentTab === "lobby") renderGamesGrid();
      return;
    }
    finishBjUI(data, g.bet);
  } catch (e) {
    if (reqTok !== screenToken) return;
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) state.busy = false; }
}

// ==================== 15. БАККАРА (ТОЧНЫЕ ПРАВИЛА 3-Й КАРТЫ) ====================
function setBac(c) {
  window._bacChoice = c;
  ["player","tie","banker"].forEach(k => document.getElementById(`bc-${k}`)?.classList.toggle("selected", k === c));
}

function bacVal(card) {
  const rk = parseCardRank(card);
  if (["10","J","Q","K"].includes(rk)) return 0;
  return rk === "A" ? 1 : (parseInt(rk, 10) || 0);
}

async function bjDouble() {
  if (state.busy) return;
  const reqTok = screenToken;
  try {
    state.busy = true; haptic("tap"); playSFX("card_flip");
    if (state.isDemo) {
      const g = state.demoBj;
      if (!g || g.player_hand.length !== 2) return;
      if (g.bet > getBal()) { showToast("Недостаточно демо-средств для удвоения", "error"); return; }
      deductBetNow(g.bet);
      g.bet = +(g.bet * 2).toFixed(2);
      g.player_hand.push(g.deck.pop());
      g.player_score = bjCalc(g.player_hand);
      if (g.player_score > 21) {
        finishBjUI({ player_hand: g.player_hand, player_score: g.player_score, dealer_hand: g.dealer_hand, dealer_score: bjCalc(g.dealer_hand), outcome: "bust", win: 0, balance: getBal() }, g.bet);
      } else {
        while (bjCalc(g.dealer_hand) < 17) g.dealer_hand.push(g.deck.pop());
        const ds = bjCalc(g.dealer_hand);
        let win = 0, outcome = "lose";
        if (ds > 21 || g.player_score > ds) { win = capDemoWin(g.bet * 1.90); outcome = "win"; }
        else if (g.player_score === ds) { win = g.bet; outcome = "push"; }
        finishBjUI({ player_hand: g.player_hand, player_score: g.player_score, dealer_hand: g.dealer_hand, dealer_score: ds, outcome, win, balance: getBal() + win }, g.bet);
      }
      return;
    }
    const data = await apiFetch("/api/play/blackjack/double", { method: "POST", body: "{}" });
    if (reqTok !== screenToken) { applyBalance(data.balance); state.activeBj = null; return; }
    finishBjUI(data, data.bet || (state.activeBj ? state.activeBj.bet * 2 : 0));
  } catch (e) {
    if (reqTok === screenToken) showToast(e.message, "error");
  } finally {
    if (reqTok === screenToken) state.busy = false;
  }
}

async function playBaccarat() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet(), choice = window._bacChoice;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");

    let data;
    if (state.isDemo) {
      const deck = demoDeck();
      const p = [deck.pop(), deck.pop()], b = [deck.pop(), deck.pop()];
      let ps = (bacVal(p[0]) + bacVal(p[1])) % 10;
      let bs = (bacVal(b[0]) + bacVal(b[1])) % 10;
      if (ps < 8 && bs < 8) {
        let pThird = null;
        if (ps <= 5) {
          pThird = deck.pop();
          p.push(pThird);
          ps = p.reduce((a, c) => a + bacVal(c), 0) % 10;
        }
        if (pThird === null) {
          if (bs <= 5) b.push(deck.pop());
        } else {
          const tv = bacVal(pThird);
          const drawB = (
            bs <= 2
            || (bs === 3 && tv !== 8)
            || (bs === 4 && tv >= 2 && tv <= 7)
            || (bs === 5 && tv >= 4 && tv <= 7)
            || (bs === 6 && (tv === 6 || tv === 7))
          );
          if (drawB) b.push(deck.pop());
        }
        bs = b.reduce((a, c) => a + bacVal(c), 0) % 10;
      }
      const winner = ps > bs ? "player" : (bs > ps ? "banker" : "tie");
      const mults = { player: 1.95, banker: 1.90, tie: 8.0 };
      const win = choice === winner ? capDemoWin(bet * mults[winner]) : 0;
      data = { player_cards: p, banker_cards: b, player_score: ps, banker_score: bs, winner, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/baccarat", { method: "POST", body: JSON.stringify({ bet, choice }) });
    }

    const wMap = { player: "Игрок", banker: "Банкир", tie: "Ничья" };
    const extra = data.winner === "tie" ? "Ничья" : `Победил ${wMap[data.winner]}`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("baccarat", `${wMap[data.winner]} ${data.player_score}:${data.banker_score}`, data.winner === "tie" ? "green" : (data.winner === "banker" ? "red" : "win"));
      recordSessionBet("baccarat", bet, data.win, extra);
      return;
    }

    renderCards("bacPCards", data.player_cards);
    renderCards("bacBCards", data.banker_cards);
    const bp = document.getElementById("bacPScore"); if (bp) bp.textContent = data.player_score;
    const bb = document.getElementById("bacBScore"); if (bb) bb.textContent = data.banker_score;
    applyBalance(data.balance);
    pushGameHistory("baccarat", `${wMap[data.winner]} ${data.player_score}:${data.banker_score}`, data.winner === "tie" ? "green" : (data.winner === "banker" ? "red" : "win"));
    showOutcome("gameResult", bet, data.win, extra, "baccarat");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); } }
}

// ==================== 16. НАПЁРСТКИ ====================
function setThBalls(n) {
  window._thBalls = n;
  document.getElementById("tb-1").classList.toggle("selected", n === 1);
  document.getElementById("tb-2").classList.toggle("selected", n === 2);
}
function setThCup(c) {
  window._thCup = c;
  for (let i = 0; i < 3; i++) {
    const el = document.getElementById(`cup-${i}`);
    el.innerHTML = icon("cup", 36); el.classList.toggle("selected", i === c);
  }
}

async function playThimbles() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet(), cup = window._thCup, balls = window._thBalls;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("thimbles_shuffle");

    let data;
    if (state.isDemo) {
      const pos = [0,1,2].sort(() => Math.random() - 0.5).slice(0, balls);
      const is_win = pos.includes(cup);
      const mult = balls === 1 ? 2.8 : 1.4;
      const win = is_win ? capDemoWin(bet * mult) : 0;
      data = { ball_positions: pos, is_win, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/thimbles", { method: "POST", body: JSON.stringify({ bet, cup, balls }) });
    }

    const extra = data.is_win ? "Шарик найден!" : "Пусто";
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("thimbles", bet, data.win, extra);
      return;
    }

    for (let i = 0; i < 3; i++) {
      const el = document.getElementById(`cup-${i}`);
      if (el) el.innerHTML = data.ball_positions.includes(i) ? icon("goldBall", 34) : icon("cross", 28);
    }
    applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, extra, "thimbles");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); } }
}

// ==================== 17. КНБ ====================
const RPS_ICO = { rock: () => icon("rock", 44), scissors: () => icon("scissors", 44), paper: () => icon("paper", 44) };
function setRps(c) {
  window._rpsChoice = c;
  ["rock","scissors","paper"].forEach(k => document.getElementById(`rps-${k}`)?.classList.toggle("selected", k === c));
  document.getElementById("rpsYou").innerHTML = RPS_ICO[c]();
}

async function playRps() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet(), choice = window._rpsChoice;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("rps_shake");

    let data;
    if (state.isDemo) {
      const opts = ["rock","paper","scissors"];
      const bot_choice = opts[Math.floor(Math.random()*3)];
      let outcome = "lose", mult = 0;
      if (choice === bot_choice) { outcome = "draw"; mult = 1; }
      else if ((choice==="rock"&&bot_choice==="scissors")||(choice==="scissors"&&bot_choice==="paper")||(choice==="paper"&&bot_choice==="rock")) { outcome = "win"; mult = 1.90; }
      const win = capDemoWin(bet * mult);
      data = { bot_choice, outcome, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/rps", { method: "POST", body: JSON.stringify({ bet, choice }) });
    }

    const extra = data.outcome === "draw" ? "Ничья" : (data.outcome === "win" ? "Победа!" : "Бот победил");
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("rps", bet, data.win, extra);
      return;
    }

    const y = document.getElementById("rpsYou"), rb = document.getElementById("rpsBot"), cd = document.getElementById("rpsCountdown");
    const yb = document.getElementById("rpsYouBox"), bb = document.getElementById("rpsBotBox");
    if (yb) yb.classList.remove("rps-win", "rps-lose");
    if (bb) bb.classList.remove("rps-win", "rps-lose");
    if (y && rb) {
      y.textContent = "✊"; rb.textContent = "✊";
      y.classList.add("rps-shake"); rb.classList.add("rps-shake");
      for (const word of ["РАЗ...", "ДВА...", "ТРИ!"]) {
        if (cd) cd.textContent = word;
        playSFX("tick");
        await new Promise(r => setTimeout(r, 175));
      }
      y.classList.remove("rps-shake"); rb.classList.remove("rps-shake");
      y.textContent = (typeof RPS_EMOJI !== "undefined" ? RPS_EMOJI[choice] : "✊") || "✊";
      rb.textContent = (typeof RPS_EMOJI !== "undefined" ? RPS_EMOJI[data.bot_choice] : "✊") || "✊";
      if (cd) cd.textContent = data.outcome === "win" ? "🏆" : (data.outcome === "draw" ? "🤝" : "💥");
      if (data.outcome === "win") { yb?.classList.add("rps-win"); bb?.classList.add("rps-lose"); }
      else if (data.outcome === "lose") { yb?.classList.add("rps-lose"); bb?.classList.add("rps-win"); }
    }
    applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, extra, "rps");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); } }
}

// ==================== 18. ПЕНАЛЬТИ ====================
function setPenDiff(d) {
  window._penDiff = d;
  document.getElementById("pd-normal").classList.toggle("selected", d === "normal");
  document.getElementById("pd-hard").classList.toggle("selected", d === "hard");
}
function setPenZone(z) {
  window._penZone = z;
  for (let i = 0; i < 5; i++) {
    const el = document.getElementById(`pz-${i}`);
    el.className = "goal-zone" + (i === z ? " selected" : "");
  }
}

async function playPenalty() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet(), zone = window._penZone, difficulty = window._penDiff;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");

    let data;
    if (state.isDemo) {
      const blocks = difficulty === "normal" ? 2 : 3;
      const keeper_zones = [0,1,2,3,4].sort(() => Math.random() - 0.5).slice(0, blocks);
      const is_goal = !keeper_zones.includes(zone);
      const mult = difficulty === "normal" ? 1.55 : 2.30;
      const win = is_goal ? capDemoWin(bet * mult) : 0;
      data = { keeper_zones, is_goal, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/penalty", { method: "POST", body: JSON.stringify({ bet, zone, difficulty }) });
    }

    const extra = data.is_goal ? "⚽ ГОООЛ!" : "🧤 Сейв вратаря!";
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("penalty", bet, data.win, extra);
      return;
    }

    for (let i = 0; i < 5; i++) {
      const el = document.getElementById(`pz-${i}`);
      if (!el) continue;
      el.className = "goal-zone";
      if (data.keeper_zones.includes(i)) el.classList.add("goal-save");
      if (i === zone && data.is_goal) el.classList.add("goal-ok");
    }
    applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, extra, "penalty");
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally { if (reqTok === screenToken) { state.busy = false; setBtnDisabled("playBtn", false); } }
}

// ==================== 19. СКРЕТЧ-КАРТА ====================
async function buyScratch() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet();
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";
    for (let i = 0; i < 9; i++) {
      const c = document.getElementById(`sc-${i}`);
      if (c) { c.className = "scratch-cell"; c.textContent = "?"; }
    }

    let data;
    if (state.isDemo) {
      const r = Math.floor(Math.random() * 1000);
      let win_symbol = null, mult = 0;
      if (r < 15) { win_symbol = "👑"; mult = 10; }
      else if (r < 50) { win_symbol = "💎"; mult = 5; }
      else if (r < 110) { win_symbol = "🔔"; mult = 3; }
      else if (r < 220) { win_symbol = "🍒"; mult = 2; }
      else if (r < 380) { win_symbol = "🍋"; mult = 1.2; }
      const syms = ["🍋","🍒","🔔","💎","👑","🍀"];
      let grid = [];
      if (win_symbol) {
        grid.push(win_symbol, win_symbol, win_symbol);
        const rest = syms.filter(s => s !== win_symbol).flatMap(s => [s, s]).sort(() => Math.random() - 0.5);
        grid.push(...rest.slice(0, 6));
      } else {
        grid = syms.flatMap(s => [s, s]).sort(() => Math.random() - 0.5).slice(0, 9);
      }
      grid.sort(() => Math.random() - 0.5);
      const win = capDemoWin(bet * mult);
      data = { grid, win_symbol, multiplier: mult, win, balance: prev - bet + win };
    } else {
      playSFX("scratch_rub");
      data = await apiFetch("/api/play/scratch", { method: "POST", body: JSON.stringify({ bet }) });
    }

    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      recordSessionBet("scratch", bet, data.win, data.win_symbol ? `3x ${data.win_symbol} (${data.multiplier}x)` : "Нет 3 совпадений");
      return;
    }

    state.scratchState = { ...data, bet, opened: new Set() };
    const sa = document.getElementById("scratchAllBtn");
    if (sa) sa.style.display = "block";
    state.busy = false;
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

function scratchCell(i) {
  const s = state.scratchState;
  if (!s || s.opened.has(i)) return;
  s.opened.add(i);
  const c = document.getElementById(`sc-${i}`);
  c.classList.add("opened");
  c.innerHTML = icon(SCRATCH_SYM_TO_SVG[s.grid[i]] || "star", 30);
  haptic("tap"); playSFX("tick");
  if (s.opened.size === 9) finishScratch();
}

function scratchAll() {
  const s = state.scratchState;
  if (!s) return;
  for (let i = 0; i < 9; i++) scratchCell(i);
}

function finishScratch() {
  const s = state.scratchState;
  if (!s) return;
  if (s.win_symbol) {
    for (let i = 0; i < 9; i++) {
      if (s.grid[i] === s.win_symbol) document.getElementById(`sc-${i}`)?.classList.add("matched");
    }
  }
  state.scratchState = null;
  applyBalance(s.balance);
  showOutcome("gameResult", s.bet, s.win, s.win_symbol ? `3x ${s.win_symbol} (${s.multiplier}x)` : "Нет 3 совпадений", "scratch");
  document.getElementById("scratchAllBtn").style.display = "none";
  setBtnDisabled("playBtn", false);
}

// ==================== 20. 2 КУБИКА (БОЛЬШЕ/МЕНЬШЕ 7) ====================
const DIE_FACE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
function setD7(c) {
  window._d7Choice = c;
  ["under","exact7","over","double"].forEach(k => document.getElementById(`d7-${k}`)?.classList.toggle("selected", k === c));
}

async function playDice7() {
  if (state.busy) return;
  const reqTok = screenToken;
  let prev = null;
  try {
    const bet = getBet(), choice = window._d7Choice;
    state.busy = true; setBtnDisabled("playBtn", true);
    prev = deductBetNow(bet); haptic("tap"); playSFX("dice_roll");

    let data;
    if (state.isDemo) {
      const d1 = Math.floor(Math.random()*6)+1, d2 = Math.floor(Math.random()*6)+1, total = d1 + d2;
      let is_win = false, mult = 0;
      if (choice === "under") { is_win = total < 7; mult = 2.2; }
      else if (choice === "over") { is_win = total > 7; mult = 2.2; }
      else if (choice === "exact7") { is_win = total === 7; mult = 5.5; }
      else { is_win = d1 === d2; mult = 5.5; }
      const win = is_win ? capDemoWin(bet * mult) : 0;
      data = { d1, d2, total, is_win, win, balance: prev - bet + win };
    } else {
      data = await apiFetch("/api/play/dice7", { method: "POST", body: JSON.stringify({ bet, choice }) });
    }

    const extra = `Сумма ${data.total}`;
    if (reqTok !== screenToken) {
      applyBalance(data.balance);
      pushGameHistory("dice7", `${data.total}`, data.is_win ? "win" : "lose");
      recordSessionBet("dice7", bet, data.win, extra);
      return;
    }

    state.pendingBalance = data.balance;
    state.pendingOutcome = { gameId: "dice7", bet, win: data.win, extra };
    let ticks = 0;
    const iv = safeInterval(() => {
      ticks++;
      const elA = document.getElementById("d7a"), elB = document.getElementById("d7b");
      if (elA) elA.innerHTML = dieSVG(Math.floor(Math.random()*6)+1, 46);
      if (elB) elB.innerHTML = dieSVG(Math.floor(Math.random()*6)+1, 46);
      if (ticks >= 10) {
        clearInterval(iv); timers.intervals.delete(iv);
        if (elA) elA.innerHTML = dieSVG(data.d1, 46);
        if (elB) elB.innerHTML = dieSVG(data.d2, 46);
        const sEl = document.getElementById("d7Sum");
        if (sEl) sEl.textContent = `Сумма: ${data.total} (${data.d1} + ${data.d2})`;
        state.pendingBalance = null;
        state.pendingOutcome = null;
        applyBalance(data.balance);
        pushGameHistory("dice7", `${data.total}`, data.is_win ? "win" : "lose");
        showOutcome("gameResult", bet, data.win, extra, "dice7");
        state.busy = false; setBtnDisabled("playBtn", false);
      }
    }, 55);
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    state.pendingBalance = null;
    state.pendingOutcome = null;
    state.busy = false; setBtnDisabled("playBtn", false);
    showBanner("gameResult", "lose", e.message);
  }
}

// ==================== КАССА И АДМИНКА ====================
function buyCustomStars() {
  const raw = (document.getElementById("customStars")?.value || "").trim();
  if (!raw || !/^\d+$/.test(raw)) {
    showToast("Введите целое число Stars (1 – 10000)", "error");
    return;
  }
  buyStars(parseInt(raw, 10));
}

async function buyStars(stars) {
  try {
    if (isNaN(stars) || stars < 1 || stars > 10000) throw new Error("Укажите от 1 до 10000 Stars");
    const data = await apiFetch("/api/stars/invoice", { method: "POST", body: JSON.stringify({ stars }) });
    if (tg && tg.openInvoice) {
      tg.openInvoice(data.invoice_url, status => {
        if (status === "paid") {
          playSFX("deposit_stars");
          showToast("Оплата прошла успешно! Обновляем баланс...", "success");
          setTimeout(loadProfile, 1200);
        }
      });
    } else {
      window.open(data.invoice_url, "_blank");
    }
  } catch (e) { showToast(e.message, "error"); }
}

function updateAnnouncementUI() {
  const el = document.getElementById("casinoAnnouncement");
  if (!el) return;
  const txt = (state.limits && state.limits.announcement_text || "").trim();
  if (txt) { el.textContent = txt; el.style.display = "block"; }
  else { el.style.display = "none"; }
}
function updateWalletUI() {
  updateAnnouncementUI();
  const sb = document.getElementById("walletSemiBal"); if (sb) sb.textContent = fmtUSD(state.semiBalance);
  if (typeof loadLiveFeedV8 === "function") loadLiveFeedV8();
  const minW = Number(state.limits.min_withdraw || 1);
  const wdOn = state.limits.withdrawals_enabled !== false;
  const lbl = document.getElementById("withdrawMinLbl");
  if (lbl) {
    lbl.textContent = wdOn
      ? `Сумма вывода ($), мин. $${minW.toFixed(2)}`
      : "Вывод средств временно приостановлен";
  }
  const inp = document.getElementById("withdrawAmount");
  if (inp) {
    inp.min = String(minW);
    inp.disabled = !wdOn;
  }
  const det = document.getElementById("withdrawDetails");
  if (det) det.disabled = !wdOn;
  const btn = document.getElementById("withdrawBtn");
  if (btn) {
    btn.disabled = !wdOn;
    btn.textContent = wdOn ? "Создать заявку на вывод" : "Вывод временно отключён";
  }
}

async function submitWithdraw() {
  setBtnDisabled("withdrawBtn", true);
  try {
    const amount = parseFloat(document.getElementById("withdrawAmount").value);
    const details = document.getElementById("withdrawDetails").value.trim();
    const minW = Number(state.limits.min_withdraw || 1);
    if (state.limits.withdrawals_enabled === false) throw new Error("Вывод средств временно приостановлен");
    if (isNaN(amount) || amount < minW) throw new Error(`Минимальная сумма вывода — $${minW.toFixed(2)}`);
    if (details.length < 3) throw new Error("Укажите реквизиты (от 3 символов)");
    const data = await apiFetch("/api/withdraw", { method: "POST", body: JSON.stringify({ amount, details }) });
    applyBalance(data.balance);
    showBanner("withdrawMsg", "win", `Заявка #${data.id} создана и отправлена администратору!`);
    showToast(`Заявка на вывод #${data.id} создана`, "success");
    loadProfile();
  } catch (e) {
    showBanner("withdrawMsg", "lose", e.message);
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("withdrawBtn", false);
  }
}

async function adminAdjustBalance() {
  try {
    const target_user_id = parseInt(document.getElementById("adminTargetId").value);
    const amount = parseFloat(document.getElementById("adminAmount").value);
    const mode = document.getElementById("adminMode").value;
    if (isNaN(target_user_id) || target_user_id <= 0) throw new Error("Введите Telegram ID игрока");
    if (isNaN(amount) || amount < 0) throw new Error("Введите корректную сумму");
    const data = await apiFetch("/api/admin/balance", { method: "POST", body: JSON.stringify({ target_user_id, amount, mode, balance_type: document.getElementById("admBalType")?.value || "real" }) });
    showBanner("adminMsg", "win", `Новый баланс ID ${data.user_id}: $${Number(data.balance).toFixed(2)}`);
    showToast(`Баланс ID ${data.user_id} обновлён`, "success");
    loadProfile();
  } catch (e) {
    showBanner("adminMsg", "lose", e.message);
    showToast(e.message, "error");
  }
}

async function handleAdminWithdraw(wd_id, action) {
  try {
    await apiFetch("/api/admin/withdraw/handle", { method: "POST", body: JSON.stringify({ wd_id, action }) });
    showToast(action === "approve" ? `Заявка #${wd_id} одобрена` : `Заявка #${wd_id} отклонена`, action === "approve" ? "success" : "warn");
    loadProfile();
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 21. CHICKEN ROAD (RTP 94%) ====================
const CHICKEN_CFG = {
  easy:      { p: 0.10, maxSteps: 15 },
  medium:    { p: 0.20, maxSteps: 12 },
  hard:      { p: 1 / 3, maxSteps: 10 },
  daredevil: { p: 0.50, maxSteps: 8 }
};

function chickenMult(diff, step) {
  if (step <= 0) return 1.0;
  const cfg = CHICKEN_CFG[diff] || CHICKEN_CFG.medium;
  return Math.max(1.02, Math.round((0.94 / Math.pow(1 - cfg.p, step)) * 100) / 100);
}

function setChickenDiff(d) {
  if (state.isDemo ? state.demoChicken : state.activeChicken) return;
  window._chickenDiff = d;
  ["easy", "medium", "hard", "daredevil"].forEach(k => {
    document.getElementById(`cd-${k}`)?.classList.toggle("selected", k === d);
  });
  renderChickenRoad(d, 0, -1);
}

function renderChickenRoad(diff, curStep, crashedStep = -1) {
  const cfg = CHICKEN_CFG[diff] || CHICKEN_CFG.medium;
  const road = document.getElementById("chickenRoad");
  if (!road) return;
  const stepLbl = document.getElementById("chickenStepLbl");
  if (stepLbl) stepLbl.textContent = `${Math.min(curStep, cfg.maxSteps)} / ${cfg.maxSteps}`;
  const multLbl = document.getElementById("chickenMultLbl");
  if (multLbl) multLbl.textContent = `${chickenMult(diff, crashedStep > 0 ? Math.max(0, crashedStep - 1) : curStep).toFixed(2)}x`;

  let html = `
    <div class="cr-lane start-lane ${curStep === 0 && crashedStep < 0 ? 'current' : 'passed'}">
      <div class="cr-step-num">Старт</div>
      <div class="cr-manhole">${curStep === 0 && crashedStep < 0 ? icon("chicken", 32) : icon("check", 20)}</div>
      <div class="cr-mult">1.00x</div>
    </div>
  `;

  for (let s = 1; s <= cfg.maxSteps; s++) {
    const m = chickenMult(diff, s);
    let cls = "cr-lane";
    let center = icon("goldBall", 18);
    if (crashedStep === s) {
      cls += " crashed";
      center = icon("car", 32);
    } else if (curStep === s) {
      cls += " current";
      center = icon("chicken", 32);
    } else if (s < curStep) {
      cls += " passed";
      center = icon("check", 20);
    } else if (s === curStep + 1 && crashedStep < 0) {
      cls += " next-target";
    }
    html += `
      <div class="${cls}" id="cr-lane-${s}">
        <div class="cr-step-num">Полоса ${s}</div>
        <div class="cr-manhole">${center}</div>
        <div class="cr-mult">${m.toFixed(2)}x</div>
      </div>
    `;
  }
  road.innerHTML = html;

  const targetEl = document.getElementById(`cr-lane-${Math.max(1, curStep)}`);
  if (targetEl) {
    targetEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}

function restoreChickenUI() {
  const c = state.isDemo ? state.demoChicken : state.activeChicken;
  const bi = document.getElementById("betInput");
  const mainBtn = document.getElementById("chickenMainBtn");
  const stepBtn = document.getElementById("chickenStepBtn");
  if (!c) {
    if (bi) bi.disabled = false;
    if (mainBtn) { mainBtn.textContent = "Начать забег"; mainBtn.classList.remove("success"); }
    if (stepBtn) stepBtn.style.display = "none";
    renderChickenRoad(window._chickenDiff || "medium", 0, -1);
    return;
  }
  window._chickenDiff = c.difficulty;
  ["easy", "medium", "hard", "daredevil"].forEach(k => {
    document.getElementById(`cd-${k}`)?.classList.toggle("selected", k === c.difficulty);
  });
  if (bi) { bi.value = c.bet; bi.disabled = true; }
  if (mainBtn) {
    mainBtn.textContent = c.step > 0 && c.potential_win
      ? `Забрать $${Number(c.potential_win).toFixed(2)}`
      : "Забрать выигрыш";
    mainBtn.classList.add("success");
  }
  if (stepBtn) stepBtn.style.display = "block";
  renderChickenRoad(c.difficulty, c.step, -1);
}

async function startOrCashoutChicken() {
  if (state.busy) return;
  const reqTok = screenToken;
  const active = state.isDemo ? state.demoChicken : state.activeChicken;
  let prev = null;
  state.busy = true;
  try {
    if (active) {
      if (state.isDemo) {
        if (active.step <= 0) throw new Error("Сделайте хотя бы один шаг по дороге");
        const win = capDemoWin(active.bet * active.multiplier);
        renderChickenRoad(active.difficulty, active.step, -1);
        applyBalance(state.demoBalance + win);
        showOutcome("gameResult", active.bet, win, `Полоса ${active.step} (${active.multiplier}x)`, "chicken");
        state.demoChicken = null;
      } else {
        const data = await apiFetch("/api/play/chicken/cashout", { method: "POST" });
        state.activeChicken = null;
        applyBalance(data.balance);
        if (reqTok !== screenToken) {
          recordSessionBet("chicken", active.bet, data.win, `Полоса ${active.step} (${data.multiplier}x)`);
          if (state.currentTab === "lobby") renderGamesGrid();
          return;
        }
        renderChickenRoad(active.difficulty, active.step, -1);
        showOutcome("gameResult", active.bet, data.win, `Полоса ${active.step} (${data.multiplier}x)`, "chicken");
      }
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
      const mb = document.getElementById("chickenMainBtn");
      if (mb) { mb.textContent = "Начать забег"; mb.classList.remove("success"); }
      const sb = document.getElementById("chickenStepBtn"); if (sb) sb.style.display = "none";
      return;
    }

    const bet = getBet();
    const difficulty = window._chickenDiff || "medium";
    prev = deductBetNow(bet); haptic("tap"); playSFX("tap");
    const gr = document.getElementById("gameResult");
    if (gr) gr.style.display = "none";

    if (state.isDemo) {
      const cfg = CHICKEN_CFG[difficulty] || CHICKEN_CFG.medium;
      let crashStep = cfg.maxSteps + 1;
      for (let s = 1; s <= cfg.maxSteps; s++) {
        if (Math.random() < cfg.p) { crashStep = s; break; }
      }
      state.demoChicken = { bet, difficulty, step: 0, max_steps: cfg.maxSteps, multiplier: 1.0, crashStep };
    } else {
      const data = await apiFetch("/api/play/chicken/start", { method: "POST", body: JSON.stringify({ bet, difficulty }) });
      applyBalance(data.balance);
      state.activeChicken = { bet: data.bet, difficulty, step: 0, max_steps: data.max_steps, multiplier: 1.0 };
      if (reqTok !== screenToken) {
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
    }
    restoreChickenUI();
  } catch (e) {
    if (reqTok !== screenToken) { handleStaleApiError(); return; }
    if (prev !== null) applyBalance(prev);
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) state.busy = false;
  }
}

async function stepChicken() {
  const active = state.isDemo ? state.demoChicken : state.activeChicken;
  if (!active || state.busy) return;
  const reqTok = screenToken;
  state.busy = true; playSFX("chicken_step");
  try {
    if (state.isDemo) {
      const nextStep = active.step + 1;
      if (nextStep >= active.crashStep) {
        renderChickenRoad(active.difficulty, nextStep, nextStep);
        playSFX("boom");
        showOutcome("gameResult", active.bet, 0, `Столкновение на полосе ${nextStep}`, "chicken");
        state.demoChicken = null;
        const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
        const mb = document.getElementById("chickenMainBtn");
        if (mb) { mb.textContent = "Начать забег"; mb.classList.remove("success"); }
        const sb = document.getElementById("chickenStepBtn"); if (sb) sb.style.display = "none";
      } else {
        active.step = nextStep;
        active.multiplier = chickenMult(active.difficulty, nextStep);
        active.potential_win = capDemoWin(active.bet * active.multiplier);
        haptic("tap"); playSFX("tick");
        if (nextStep >= active.max_steps || (state.limits.max_win_enabled !== false && active.potential_win >= state.limits.max_win)) {
          renderChickenRoad(active.difficulty, nextStep, -1);
          applyBalance(state.demoBalance + active.potential_win);
          showOutcome("gameResult", active.bet, active.potential_win, `Финиш (${active.multiplier}x)`, "chicken");
          state.demoChicken = null;
          const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
          const mb = document.getElementById("chickenMainBtn");
          if (mb) { mb.textContent = "Начать забег"; mb.classList.remove("success"); }
          const sb = document.getElementById("chickenStepBtn"); if (sb) sb.style.display = "none";
        } else {
          restoreChickenUI();
        }
      }
      return;
    }

    const data = await apiFetch("/api/play/chicken/step", { method: "POST" });
    if (data.status === "boom") {
      state.activeChicken = null;
      if (data.balance !== undefined) applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("chicken", active.bet, 0, `Столкновение на полосе ${data.step}`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      renderChickenRoad(active.difficulty, data.step, data.step);
      playSFX("boom");
      showOutcome("gameResult", active.bet, 0, `Столкновение на полосе ${data.step}`, "chicken");
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
      const mb = document.getElementById("chickenMainBtn");
      if (mb) { mb.textContent = "Начать забег"; mb.classList.remove("success"); }
      const sb = document.getElementById("chickenStepBtn"); if (sb) sb.style.display = "none";
    } else if (data.status === "win_all") {
      state.activeChicken = null;
      applyBalance(data.balance);
      if (reqTok !== screenToken) {
        recordSessionBet("chicken", active.bet, data.win, `Финиш (${data.multiplier}x)`);
        if (state.currentTab === "lobby") renderGamesGrid();
        return;
      }
      renderChickenRoad(active.difficulty, data.step, -1);
      showOutcome("gameResult", active.bet, data.win, `Финиш (${data.multiplier}x)`, "chicken");
      const bi = document.getElementById("betInput"); if (bi) bi.disabled = false;
      const mb = document.getElementById("chickenMainBtn");
      if (mb) { mb.textContent = "Начать забег"; mb.classList.remove("success"); }
      const sb = document.getElementById("chickenStepBtn"); if (sb) sb.style.display = "none";
    } else {
      if (state.activeChicken) {
        state.activeChicken.step = data.step;
        state.activeChicken.multiplier = data.multiplier;
        state.activeChicken.potential_win = data.potential_win;
      }
      if (reqTok !== screenToken) return;
      haptic("tap"); playSFX("tick");
      restoreChickenUI();
    }
  } catch (e) {
    if (reqTok !== screenToken) return;
    showBanner("gameResult", "lose", e.message);
  } finally {
    if (reqTok === screenToken) state.busy = false;
  }
}

// ==================== УПРАВЛЕНИЕ ПЕРСОНАЛОМ (RBAC) ====================
async function loadAdminStaff() {
  if (!hasPerm("manage_staff")) return;
  try {
    const data = await apiFetch("/api/admin/staff");
    state.adminStaffCache = data.staff || [];
    renderAdminStaff();
  } catch {}
}

function renderAdminStaff() {
  const box = document.getElementById("adminStaffList");
  if (!box) return;
  if (!state.adminStaffCache.length) {
    box.innerHTML = '<div style="color:var(--muted);font-size:12.5px;">Сотрудников пока нет</div>';
    return;
  }
  box.innerHTML = state.adminStaffCache.map(st => {
    const badges = (st.permissions || []).map(p =>
      `<span class="perm-pill ${st.is_owner ? 'owner' : ''}">${escHtml(PERM_LABELS[p] || p)}</span>`
    ).join("");
    const actions = st.is_owner
      ? `<span class="badge approved">Владелец</span>`
      : `<div style="display:flex;gap:5px;">
           <button class="mini-btn ok" onclick="editAdminStaff(${Number(st.user_id)})">Изм.</button>
           <button class="mini-btn no" onclick="deleteAdminStaff(${Number(st.user_id)})">${icon("cross", 13)}</button>
         </div>`;
    return `
      <div class="row-item">
        <div style="min-width:0;flex:1;">
          <strong>${escHtml(st.username)}</strong>
          <span style="font-size:10.5px;color:var(--gold);margin-left:4px;">${escHtml(st.role_name)}</span>
          <div style="font-size:10.5px;color:var(--muted);">ID: ${st.user_id}</div>
          <div class="staff-badges">${badges}</div>
        </div>
        ${actions}
      </div>
    `;
  }).join("");
}

function editAdminStaff(uid) {
  const st = state.adminStaffCache.find(x => Number(x.user_id) === Number(uid));
  if (!st || st.is_owner) return;
  document.getElementById("staffTargetId").value = st.user_id;
  document.getElementById("staffRoleName").value = st.role_name || "Модератор";
  const perms = new Set(st.permissions || []);
  ["view_stats", "manage_balance", "manage_withdrawals", "manage_staff"].forEach(p => {
    const cb = document.getElementById(`perm-${p}`);
    if (cb) cb.checked = perms.has(p);
  });
  showToast(`Редактирование прав ID ${st.user_id}`, "info");
}

async function saveAdminStaff() {
  try {
    const user_id = parseInt(document.getElementById("staffTargetId").value, 10);
    const role_name = (document.getElementById("staffRoleName").value || "Модератор").trim();
    if (isNaN(user_id) || user_id <= 0) throw new Error("Введите Telegram ID сотрудника");
    const permissions = ["view_stats", "manage_balance", "manage_withdrawals", "manage_staff"]
      .filter(p => document.getElementById(`perm-${p}`)?.checked);
    if (!permissions.length) throw new Error("Выберите хотя бы одну функцию");

    await apiFetch("/api/admin/staff/save", {
      method: "POST",
      body: JSON.stringify({ user_id, role_name, permissions })
    });
    showBanner("staffMsg", "win", `Сотрудник ID ${user_id} сохранён`);
    showToast(`Права для ID ${user_id} обновлены`, "success");
    loadAdminStaff();
    if (state.isOwner && state.ownerPin) loadOwnerAudit();
  } catch (e) {
    showBanner("staffMsg", "lose", e.message);
    showToast(e.message, "error");
  }
}

async function deleteAdminStaff(user_id) {
  try {
    await apiFetch("/api/admin/staff/delete", {
      method: "POST",
      body: JSON.stringify({ user_id })
    });
    showToast(`Сотрудник ID ${user_id} удалён`, "warn");
    loadAdminStaff();
    if (state.isOwner && state.ownerPin) loadOwnerAudit();
  } catch (e) {
    showToast(e.message, "error");
  }
}

// ==================== ПАНЕЛЬ УПРАВЛЕНИЯ ГЛАВНОГО АДМИНА ====================
const AUDIT_ACTION_META = {
  balance_add:     { label: "Пополнение баланса", cls: "ok" },
  balance_sub:     { label: "Списание баланса",   cls: "warn" },
  balance_set:     { label: "Задание баланса",    cls: "warn" },
  withdraw_approve:{ label: "Одобрен вывод",      cls: "ok" },
  withdraw_reject: { label: "Отклонён вывод",     cls: "bad" },
  staff_save:      { label: "Персонал изменён",   cls: "warn" },
  staff_delete:    { label: "Персонал удалён",    cls: "bad" },
  settings_update: { label: "Настройки казино",   cls: "" }
};

async function ownerFetch(path, options = {}) {
  return apiFetch(path, {
    ...options,
    headers: { "X-Owner-Pin": state.ownerPin, ...(options.headers || {}) }
  });
}

async function unlockOwnerPanel() {
  const inp = document.getElementById("ownerPinInput");
  const pin = (inp?.value || "").trim();
  if (!pin) {
    showBanner("ownerPinMsg", "lose", "Введите пароль");
    return;
  }
  try {
    const data = await apiFetch("/api/owner/verify", {
      method: "POST",
      body: JSON.stringify({ pin })
    });
    state.ownerPin = pin;
    if (inp) inp.value = "";
    const msg = document.getElementById("ownerPinMsg");
    if (msg) msg.style.display = "none";
    document.getElementById("ownerLockBox").style.display = "none";
    document.getElementById("ownerUnlockedBox").style.display = "block";
    document.getElementById("ownerLockBtn").style.display = "inline-block";
    if (data.settings) applyOwnerSettingsToForm(data.settings);
    showToast("Панель управления открыта", "success");
    haptic("win"); playSFX("tap");
    loadOwnerAudit();
  } catch (e) {
    showBanner("ownerPinMsg", "lose", e.message);
    haptic("lose"); playSFX("lose");
  }
}

function lockOwnerPanel() {
  state.ownerPin = "";
  state.ownerAuditCache = [];
  document.getElementById("ownerLockBox").style.display = "block";
  document.getElementById("ownerUnlockedBox").style.display = "none";
  document.getElementById("ownerLockBtn").style.display = "none";
  showToast("Панель управления заблокирована", "info");
}

function applyOwnerSettingsToForm(st) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = !!v; };
  setChk("ownMaxBetOn", st.max_bet_enabled);
  setVal("ownMaxBetVal", st.max_bet_usd);
  setChk("ownMaxWinOn", st.max_win_enabled);
  setVal("ownMaxWinVal", st.max_win_usd);
  setChk("ownWithdrawOn", st.withdrawals_enabled);
  setVal("ownMinWithdraw", st.min_withdraw_usd);
  setVal("ownMaxPending", st.max_pending_withdrawals);
  setChk("ownMaintenanceOn", st.maintenance_mode);
  const mb = document.getElementById("ownMinBet"); if (mb && st.min_bet_usd != null) mb.value = st.min_bet_usd;
  const zs = document.getElementById("ownZeroSoundOn"); if (zs) zs.checked = st.zero_sound_enabled !== false;
  const bb = document.getElementById("ownBonusBuyOn"); if (bb) bb.checked = st.bonus_buy_enabled !== false;
  const pv = document.getElementById("ownPvPOn"); if (pv) pv.checked = st.pvp_enabled !== false;
  const an = document.getElementById("ownAnnouncement"); if (an) an.value = st.announcement_text || "";
  const lf = document.getElementById("ownLiveFeedOn"); if (lf) lf.checked = st.live_feed_enabled !== false;
  const he = document.getElementById("ownHardEdgeOn"); if (he) he.checked = !!st.hard_edge_mode;

}

async function saveOwnerSettings() {
  if (!state.ownerPin) return;
  try {
    const payload = {
      max_bet_enabled: !!document.getElementById("ownMaxBetOn")?.checked,
      max_bet_usd: parseFloat(document.getElementById("ownMaxBetVal")?.value || "100"),
      max_win_enabled: !!document.getElementById("ownMaxWinOn")?.checked,
      max_win_usd: parseFloat(document.getElementById("ownMaxWinVal")?.value || "1000"),
      withdrawals_enabled: !!document.getElementById("ownWithdrawOn")?.checked,
      min_withdraw_usd: parseFloat(document.getElementById("ownMinWithdraw")?.value || "1"),
      max_pending_withdrawals: parseInt(document.getElementById("ownMaxPending")?.value || "2", 10),
      maintenance_mode: !!document.getElementById("ownMaintenanceOn")?.checked,
      min_bet_usd: parseFloat(document.getElementById("ownMinBet")?.value || "0.10"),
      zero_sound_enabled: !!document.getElementById("ownZeroSoundOn")?.checked,
      bonus_buy_enabled: !!document.getElementById("ownBonusBuyOn")?.checked,
      pvp_enabled: !!document.getElementById("ownPvPOn")?.checked,
      announcement_text: (document.getElementById("ownAnnouncement")?.value || "").trim(),
      live_feed_enabled: !!document.getElementById("ownLiveFeedOn")?.checked,
      hard_edge_mode: !!document.getElementById("ownHardEdgeOn")?.checked
    };
    const data = await ownerFetch("/api/owner/settings", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    if (data.settings) {
      applyOwnerSettingsToForm(data.settings);
      state.limits = {
        ...state.limits,
        max_bet: data.settings.max_bet_usd,
        max_win: data.settings.max_win_usd,
        max_bet_enabled: data.settings.max_bet_enabled,
        max_win_enabled: data.settings.max_win_enabled,
        withdrawals_enabled: data.settings.withdrawals_enabled,
        min_withdraw: data.settings.min_withdraw_usd,
        max_pending_withdrawals: data.settings.max_pending_withdrawals,
        maintenance_mode: data.settings.maintenance_mode,
        min_bet: data.settings.min_bet_usd,
        zero_sound_enabled: data.settings.zero_sound_enabled,
        bonus_buy_enabled: data.settings.bonus_buy_enabled,
        pvp_enabled: data.settings.pvp_enabled,
        announcement_text: data.settings.announcement_text,
        live_feed_enabled: data.settings.live_feed_enabled
      };
    }
    updateWalletUI();
    showBanner("ownerSettingsMsg", "win", "Настройки сохранены и сразу применены");
    showToast("Настройки казино обновлены", "success");
    haptic("win"); playSFX("tap");
    loadOwnerAudit();
  } catch (e) {
    showBanner("ownerSettingsMsg", "lose", e.message);
    showToast(e.message, "error");
  }
}

async function loadOwnerAudit() {
  if (!state.ownerPin) return;
  const box = document.getElementById("ownerAuditList");
  if (box) box.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const data = await ownerFetch("/api/owner/audit");
    state.ownerAuditCache = data.logs || [];
    renderOwnerAudit();
  } catch (e) {
    if (box) box.innerHTML = `<div style="color:#f87171;font-size:12px;">${escHtml(e.message)}</div>`;
  }
}

function renderOwnerAudit() {
  const box = document.getElementById("ownerAuditList");
  if (!box) return;
  const q = (document.getElementById("ownerAuditSearch")?.value || "").trim().toLowerCase();
  const list = state.ownerAuditCache.filter(item => {
    if (!q) return true;
    const meta = AUDIT_ACTION_META[item.action] || { label: item.action };
    return String(item.actor_id).includes(q)
      || String(item.target_id).includes(q)
      || String(item.actor_name || "").toLowerCase().includes(q)
      || String(meta.label).toLowerCase().includes(q)
      || String(item.details || "").toLowerCase().includes(q);
  });
  if (!list.length) {
    box.innerHTML = '<div style="color:var(--muted);font-size:12.5px;">Записей в журнале пока нет</div>';
    return;
  }
  box.innerHTML = list.map(item => {
    const meta = AUDIT_ACTION_META[item.action] || { label: item.action, cls: "" };
    const tgt = item.target_id ? ` → цель ID ${item.target_id}` : "";
    return `
      <div class="audit-item">
        <div class="audit-top">
          <span class="audit-badge ${meta.cls}">${escHtml(meta.label)}</span>
          <span class="audit-meta">${escHtml(item.created_at)}</span>
        </div>
        <div class="audit-meta"><strong>${escHtml(item.actor_name)}</strong> (ID ${item.actor_id})${tgt}</div>
        <div class="audit-details">${escHtml(item.details)}</div>
      </div>
    `;
  }).join("");
}

hydrateStaticIcons();
updateSoundUI();
initAgeGate();
renderGamesGrid();
renderSessionHistory();
loadProfile();
