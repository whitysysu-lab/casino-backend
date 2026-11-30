// ==================== T CASINO v8.0.5 — 30 SKIN CASES + PRO VECTOR GRAPHICS + EXACT ROULETTE + UPGRADER ====================

let skinsCatalogV8 = { cases: [], skins: [] };
let skinsInvV8 = [];
let skinsDemoInvV8 = [];
let skinsInvModeV8 = null;
let skinsTabV8 = "cases"; // "cases" | "upgrader" | "inventory"
let skinsFilterV8 = "all";
let activeCaseV8 = null;
let upgSrcV8 = null;
let upgTgtV8 = null;
let skinsBusyV8 = false;
let liveFeedTimerV8 = null;
let _svgUidV8 = 0;

function fmtMoneyV8(v) {
  if (typeof window.fmtUSD === "function") return window.fmtUSD(v);
  const n = Number(v || 0);
  const parts = n.toFixed(2).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return "$" + parts.join(".");
}

function _skinPaletteV8(skinName = "", fallback = "#38bdf8") {
  const s = (skinName || "").toLowerCase();
  if (s.includes("градиент") || s.includes("мрамор")) return ["#f43f5e", "#f59e0b", "#8b5cf6"];
  if (s.includes("изумруд") || s.includes("гамма") || s.includes("малахит") || s.includes("яд") || s.includes("кислот") || s.includes("живая")) return ["#10b981", "#34d399", "#047857"];
  if (s.includes("сапфир") || s.includes("кобальт") || s.includes("синий") || s.includes("голубой")) return ["#2563eb", "#38bdf8", "#1e3a8a"];
  if (s.includes("рубин") || s.includes("кровав") || s.includes("красн") || s.includes("демон") || s.includes("вой")) return ["#e11d48", "#fb7185", "#881337"];
  if (s.includes("золот") || s.includes("принц") || s.includes("дракон") || s.includes("легенд") || s.includes("тигр") || s.includes("арабеск")) return ["#f59e0b", "#fde047", "#b45309"];
  if (s.includes("неон") || s.includes("кибер") || s.includes("синт") || s.includes("гипер") || s.includes("ультра") || s.includes("порок") || s.includes("сакура")) return ["#ec4899", "#a855f7", "#22d3ee"];
  if (s.includes("лёд") || s.includes("лед") || s.includes("иней") || s.includes("снеж") || s.includes("метель") || s.includes("поляр")) return ["#38bdf8", "#e0f2fe", "#0284c7"];
  if (s.includes("огн") || s.includes("плам") || s.includes("вулкан") || s.includes("инферно") || s.includes("угл") || s.includes("адск")) return ["#f97316", "#facc15", "#dc2626"];
  if (s.includes("азимов")) return ["#f97316", "#f8fafc", "#1e293b"];
  if (s.includes("допплер") || s.includes("космос") || s.includes("туман") || s.includes("звёзд") || s.includes("пандор")) return ["#7c3aed", "#c084fc", "#312e81"];
  if (s.includes("ноч") || s.includes("тень") || s.includes("графит") || s.includes("чёрн") || s.includes("ворон")) return ["#475569", "#94a3b8", "#0f172a"];
  return [fallback, "#f8fafc", fallback];
}

function skinWeaponSVG(weapon, color = "#38bdf8", skinName = "", size = "md") {
  const w = (weapon || "").toLowerCase();
  const uid = "skg" + (++_svgUidV8);
  const [c1, c2, c3] = _skinPaletteV8(skinName, color);
  const dims = size === "lg" ? 'width="136" height="82"' : (size === "sm" ? 'width="74" height="46"' : 'width="96" height="58"');

  let body = "";
  if (w.includes("karambit") || w.includes("talon")) {
    body = `
      <path d="M18 52 C34 46 56 36 74 20 C84 12 96 10 108 14 C94 26 76 42 54 50 C42 54 30 56 18 52 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="1.4"/>
      <path d="M22 50 C44 43 70 28 102 15" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.3" fill="none"/>
      <path d="M14 54 C16 46 22 44 29 47 L38 54 C30 58 21 60 14 54 Z" fill="#1e293b" stroke="${c1}" stroke-width="1.4"/>
      <circle cx="15" cy="57" r="6" fill="none" stroke="${c2}" stroke-width="3"/>
    `;
  } else if (w.includes("butterfly")) {
    body = `
      <path d="M52 34 L108 18 C104 28 92 36 74 39 L52 40 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.75" stroke-width="1.4"/>
      <path d="M56 35 L103 21" stroke="#ffffff" stroke-opacity="0.5" stroke-width="1.2"/>
      <rect x="12" y="21" width="42" height="9" rx="4" transform="rotate(-14 33 25)" fill="#1e293b" stroke="${c1}" stroke-width="1.6"/>
      <rect x="12" y="42" width="42" height="9" rx="4" transform="rotate(14 33 46)" fill="#0f172a" stroke="${c2}" stroke-width="1.6"/>
      <circle cx="22" cy="28" r="1.8" fill="${c2}"/><circle cx="32" cy="25" r="1.8" fill="${c2}"/>
      <circle cx="22" cy="44" r="1.8" fill="${c1}"/><circle cx="32" cy="47" r="1.8" fill="${c1}"/>
      <circle cx="51" cy="36" r="3" fill="#e2e8f0"/>
    `;
  } else if (w.includes("daggers")) {
    body = `
      <g transform="translate(8,4)">
        <path d="M18 18 L52 10 L42 28 L18 26 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="1.3"/>
        <rect x="10" y="13" width="9" height="18" rx="3" fill="#1e293b" stroke="${c1}" stroke-width="1.5"/>
        <path d="M54 44 L98 34 L86 54 L54 52 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="1.3"/>
        <rect x="46" y="39" width="9" height="18" rx="3" fill="#1e293b" stroke="${c2}" stroke-width="1.5"/>
      </g>
    `;
  } else if (w.includes("knife") || w.includes("bayonet")) {
    body = `
      <path d="M44 30 L108 22 C106 32 95 40 76 42 L44 42 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.75" stroke-width="1.4"/>
      <path d="M52 29 L62 27 L64 30 L74 26 L76 29 L88 25" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.2" fill="none"/>
      <rect x="40" y="24" width="6" height="24" rx="2" fill="#e2e8f0"/>
      <path d="M12 31 H40 V41 H14 C10 41 9 33 12 31 Z" fill="#1e293b" stroke="${c1}" stroke-width="1.6"/>
      <path d="M18 31 V41 M24 31 V41 M30 31 V41 M36 31 V41" stroke="${c2}" stroke-opacity="0.55" stroke-width="1.4"/>
    `;
  } else if (w.includes("gloves") || w.includes("wraps")) {
    body = `
      <g transform="translate(8,4)">
        <path d="M22 24 V12 C22 10 27 10 27 12 V24 M28 22 V8 C28 6 34 6 34 8 V22 M35 22 V9 C35 7 41 7 41 9 V23 M42 25 V14 C42 12 47 12 47 14 V32 C47 45 40 52 28 52 H20 C13 52 10 45 10 36 V26 C10 23 15 23 16 26 L19 32 V24 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="1.4"/>
        <rect x="15" y="45" width="27" height="7" rx="3" fill="#0f172a" stroke="${c2}" stroke-width="1.3"/>
        <path d="M64 26 V14 C64 12 69 12 69 14 V26 M70 24 V10 C70 8 76 8 76 10 V24 M77 24 V11 C77 9 83 9 83 11 V25 M84 27 V16 C84 14 89 14 89 16 V34 C89 47 82 54 70 54 H62 C55 54 52 47 52 38 V28 C52 25 57 25 58 28 L61 34 V26 Z" fill="url(#${uid})" fill-opacity="0.85" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.4"/>
        <rect x="57" y="47" width="27" height="7" rx="3" fill="#0f172a" stroke="${c1}" stroke-width="1.3"/>
      </g>
    `;
  } else if (w.includes("awp") || w.includes("ssg")) {
    body = `
      <rect x="74" y="29" width="42" height="4.5" rx="1.5" fill="#cbd5e1"/>
      <rect x="111" y="27.5" width="6" height="7.5" rx="1" fill="#475569"/>
      <path d="M8 32 L28 28 H76 V38 H56 L51 48 H42 L45 39 H26 L12 46 L6 43 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.3"/>
      <rect x="38" y="15" width="32" height="8" rx="3" fill="#0f172a" stroke="${c2}" stroke-width="1.5"/>
      <circle cx="68" cy="19" r="3" fill="${c1}"/>
      <rect x="46" y="23" width="3.5" height="5" fill="#94a3b8"/>
      <rect x="58" y="23" width="3.5" height="5" fill="#94a3b8"/>
      <rect x="53" y="38" width="9" height="10" rx="1.5" fill="#1e293b"/>
    `;
  } else if (w.includes("ak-47")) {
    body = `
      <rect x="76" y="27" width="36" height="4" rx="1.5" fill="#94a3b8"/>
      <rect x="76" y="23" width="24" height="3" rx="1" fill="#64748b"/>
      <path d="M108 27 L111 21 L113 27 Z" fill="#cbd5e1"/>
      <path d="M8 34 L28 28 H78 V38 H50 L45 48 H37 L40 38 H26 L10 47 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.3"/>
      <path d="M56 38 L66 56 L58 59 L48 38 Z" fill="#1e293b" stroke="${c2}" stroke-width="1.4"/>
      <rect x="33" y="29" width="22" height="5" rx="1" fill="#0f172a" fill-opacity="0.35"/>
    `;
  } else if (w.includes("m4a1") || w.includes("m4a4")) {
    const sup = w.includes("m4a1") ? `<rect x="92" y="26" width="24" height="7" rx="2.5" fill="#1e293b" stroke="${c2}" stroke-width="1.3"/>` : `<rect x="92" y="27.5" width="20" height="4" rx="1" fill="#94a3b8"/>`;
    body = `
      ${sup}
      <path d="M10 29 H30 V25 H74 L92 27 V36 H74 L70 38 H50 L46 49 H38 L41 38 H28 L10 42 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.3"/>
      <rect x="34" y="21" width="28" height="4" rx="1.5" fill="#0f172a" stroke="${c1}" stroke-width="1.2"/>
      <path d="M56 38 L62 55 H54 L49 38 Z" fill="#1e293b" stroke="${c2}" stroke-width="1.3"/>
    `;
  } else if (w.includes("eagle")) {
    body = `
      <path d="M24 20 H94 L98 28 L94 34 H56 L48 56 H32 L40 34 H24 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.75" stroke-width="1.5"/>
      <rect x="28" y="23" width="60" height="4" rx="1.5" fill="#ffffff" fill-opacity="0.22"/>
      <path d="M52 34 H64 L60 42 H50 Z" fill="none" stroke="#cbd5e1" stroke-width="1.6"/>
      <rect x="34" y="38" width="12" height="15" rx="2" fill="#0f172a" fill-opacity="0.5"/>
    `;
  } else if (w.includes("glock") || w.includes("usp") || w.includes("p250") || w.includes("p2000") || w.includes("five") || w.includes("tec")) {
    const sup = w.includes("usp") ? `<rect x="82" y="22" width="26" height="7" rx="2.5" fill="#1e293b" stroke="${c2}" stroke-width="1.3"/>` : "";
    body = `
      ${sup}
      <path d="M26 21 H84 V33 H54 L47 55 H33 L39 33 H26 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.7" stroke-width="1.4"/>
      <path d="M31 24 H79" stroke="#ffffff" stroke-opacity="0.4" stroke-width="1.6"/>
      <path d="M51 33 H62 L59 41 H49 Z" fill="none" stroke="#94a3b8" stroke-width="1.5"/>
    `;
  } else if (w.includes("mp9") || w.includes("mac") || w.includes("ump") || w.includes("mp7") || w.includes("p90")) {
    body = `
      <rect x="80" y="28" width="22" height="4.5" rx="1.5" fill="#94a3b8"/>
      <path d="M20 26 H82 V40 H60 L56 54 H46 L49 40 H36 L31 53 H23 L27 40 H20 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.3"/>
      <rect x="32" y="22" width="38" height="4" rx="1.5" fill="#0f172a" stroke="${c2}" stroke-width="1.2"/>
    `;
  } else {
    body = `
      <rect x="82" y="27" width="26" height="4.5" rx="1.5" fill="#94a3b8"/>
      <path d="M12 29 H84 V40 H58 L54 52 H45 L48 40 H26 L12 45 Z" fill="url(#${uid})" stroke="#f8fafc" stroke-opacity="0.65" stroke-width="1.3"/>
      <rect x="36" y="20" width="28" height="6" rx="2" fill="#0f172a" stroke="${c2}" stroke-width="1.3"/>
      <path d="M62 40 L67 54 H59 L55 40 Z" fill="#1e293b" stroke="${c1}" stroke-width="1.3"/>
    `;
  }

  return `<svg ${dims} viewBox="0 0 120 72" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 10px ${color}66);">
    <defs>
      <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="52%" stop-color="${c2}"/>
        <stop offset="100%" stop-color="${c3}"/>
      </linearGradient>
      <radialGradient id="${uid}bg" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.30"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="60" cy="38" rx="48" ry="26" fill="url(#${uid}bg)"/>
    ${body}
  </svg>`;
}

// ==================== OPEN SKINS & UPGRADER HUB ====================

async function openSkinsHubV8(initialTab = "cases") {
  skinsTabV8 = initialTab;
  activeCaseV8 = null;
  if (typeof stopV6Loops === "function") stopV6Loops();
  state.currentTab = "game";
  state.currentGame = "skins_hub";
  document.querySelectorAll(".view").forEach(s => s.classList.remove("active"));
  const gs = document.getElementById("view-game");
  if (gs) gs.classList.add("active");
  document.querySelectorAll("nav .nav-btn").forEach(b => b.classList.toggle("active", b.id === "nav-skins"));
  try { if (tg && tg.BackButton) tg.BackButton.show(); } catch {}
  const titleEl = document.getElementById("activeGameTitle");
  if (titleEl) titleEl.textContent = "🎁 Скины & Апгрейдер";
  const box = document.getElementById("gameContainer");
  if (!box) return;
  box.innerHTML = `<div class="skins-loading">Загрузка 30 кейсов и инвентаря...</div>`;
  try {
    if (!skinsCatalogV8.cases.length) {
      const cat = await apiFetch("/api/skins/catalog");
      skinsCatalogV8 = { cases: cat.cases || [], skins: cat.skins || [] };
    }
    if (state.isDemo) {
      skinsInvV8 = skinsDemoInvV8;
      skinsInvModeV8 = "demo";
    } else {
      const inv = await apiFetch("/api/skins/inventory");
      skinsInvV8 = inv.inventory || [];
      skinsInvModeV8 = state.playMode || "real";
    }
  } catch (e) {
    showToast(e.message, "error");
  }
  renderSkinsHubV8();
}

function setSkinsTabV8(tab) {
  skinsTabV8 = tab;
  activeCaseV8 = null;
  renderSkinsHubV8();
}

function setSkinsFilterV8(f) {
  skinsFilterV8 = f;
  renderSkinsHubV8();
}

function renderSkinsHubV8() {
  const box = document.getElementById("gameContainer");
  if (!box || state.currentGame !== "skins_hub") return;
  const modeTag = state.playMode === "semi"
    ? `<span class="sk-mode-badge semi">💎 Полу-Демо (${fmtMoneyV8(getBal())})</span>`
    : (state.isDemo ? `<span class="sk-mode-badge demo">🎮 Демо (${fmtMoneyV8(getBal())})</span>` : `<span class="sk-mode-badge real">💵 Реал (${fmtMoneyV8(getBal())})</span>`);

  const invTotal = skinsInvV8.reduce((s, x) => s + Number(x.price || 0), 0);
  box.innerHTML = `
    <div class="sk-top-bar">
      <div class="sk-tabs">
        <button class="sk-tab ${skinsTabV8==='cases'?'active':''}" onclick="setSkinsTabV8('cases')">🎁 30 Кейсов</button>
        <button class="sk-tab ${skinsTabV8==='upgrader'?'active':''}" onclick="setSkinsTabV8('upgrader')">⚡ Апгрейдер</button>
        <button class="sk-tab ${skinsTabV8==='inventory'?'active':''}" onclick="setSkinsTabV8('inventory')">🎒 Инвентарь (${skinsInvV8.length})</button>
      </div>
      <div class="sk-mode-row">${modeTag}<span style="font-size:11px;color:var(--muted);">Инвентарь: ${fmtMoneyV8(invTotal)}</span></div>
    </div>
    <div id="skHubContent"></div>
  `;

  const cont = document.getElementById("skHubContent");
  if (skinsTabV8 === "cases") {
    if (activeCaseV8) renderSingleCaseV8(cont, activeCaseV8);
    else renderCasesGridV8(cont);
  } else if (skinsTabV8 === "upgrader") {
    renderUpgraderV8(cont);
  } else {
    renderInventoryV8(cont);
  }
}

function renderCasesGridV8(cont) {
  const filters = [
    ["all", "Все (30)"],
    ["low", "До $5"],
    ["mid", "$5 – $50"],
    ["vip", "VIP $50+"]
  ];
  const list = skinsCatalogV8.cases.filter(c => {
    if (skinsFilterV8 === "low") return c.price < 5;
    if (skinsFilterV8 === "mid") return c.price >= 5 && c.price <= 50;
    if (skinsFilterV8 === "vip") return c.price > 50;
    return true;
  });

  cont.innerHTML = `
    <div class="sk-filters">
      ${filters.map(([k, lbl]) => `<button class="chip-btn ${skinsFilterV8===k?'active':''}" onclick="setSkinsFilterV8('${k}')">${lbl}</button>`).join("")}
    </div>
    <div class="sk-cases-grid">
      ${list.map(c => {
        const topItem = c.items[c.items.length - 1];
        return `<div class="sk-case-card" style="--ac:${c.accent};" onclick="selectCaseV8('${c.id}')">
          <div class="sk-case-tag">${escHtml(c.tag)}</div>
          <div class="sk-case-art">${skinWeaponSVG(topItem.weapon, c.accent, topItem.name, "md")}</div>
          <div class="sk-case-name">${escHtml(c.name)}</div>
          <div class="sk-case-max">до ${fmtMoneyV8(topItem.price)}</div>
          <div class="sk-case-price">${fmtMoneyV8(c.price)}</div>
        </div>`;
      }).join("")}
    </div>
  `;
}

function selectCaseV8(caseId) {
  activeCaseV8 = skinsCatalogV8.cases.find(c => c.id === caseId) || null;
  renderSkinsHubV8();
}

function renderSingleCaseV8(cont, c) {
  cont.innerHTML = `
    <div class="sk-case-view">
      <div class="sk-cv-head">
        <button class="chip-btn" onclick="activeCaseV8=null;renderSkinsHubV8()">← Все 30 кейсов</button>
        <div class="sk-cv-title" style="color:${c.accent};">${escHtml(c.name)} • ${fmtMoneyV8(c.price)}</div>
      </div>
      <div class="case-strip-wrap sk-roulette-wrap">
        <div class="roul-pointer sk-roul-pointer"></div>
        <div class="roul-strip sk-roul-strip" id="skCaseStrip"></div>
      </div>
      <button id="skOpenBtn" class="action-btn" onclick="openSkinCaseV8('${c.id}')">🎁 ОТКРЫТЬ КЕЙС (${fmtMoneyV8(c.price)})</button>
      <div id="skDropBox"></div>
      <div class="section-title" style="margin-top:12px;"><span>СОДЕРЖИМОЕ КЕЙСА (7 СКИНОВ)</span></div>
      <div class="sk-loot-grid">
        ${c.items.map(it => `
          <div class="sk-item-card" style="--rc:${it.color};border-color:${it.color}77;">
            ${skinWeaponSVG(it.weapon, it.color, it.name, "md")}
            <div class="ski-weap">${escHtml(it.weapon)}</div>
            <div class="ski-name" style="color:${it.color};">${escHtml(it.name)}</div>
            <div class="ski-price">${fmtMoneyV8(it.price)}</div>
          </div>
        `).join("")}
      </div>
    </div>
  `;
  fillSkinCaseStripV8(c, null);
}

const SK_WIN_INDEX_V8 = 34;

function fillSkinCaseStripV8(c, winItem) {
  const strip = document.getElementById("skCaseStrip");
  if (!strip) return;
  const arr = Array.from({ length: 48 }, () => c.items[Math.floor(Math.random() * c.items.length)]);
  if (winItem) arr[SK_WIN_INDEX_V8] = winItem;
  strip.innerHTML = arr.map((it, idx) => `
    <div class="sk-strip-item" data-idx="${idx}" style="--rc:${it.color};border-bottom:3px solid ${it.color};">
      ${skinWeaponSVG(it.weapon, it.color, it.name, "sm")}
      <div class="sks-weap">${escHtml(it.weapon)}</div>
      <div class="sks-name" style="color:${it.color};">${escHtml(it.name)}</div>
      <div class="sks-price">${fmtMoneyV8(it.price)}</div>
    </div>
  `).join("");
  strip.style.transition = "none";
  strip.style.transform = "translateX(0px)";
}

async function openSkinCaseV8(caseId) {
  if (skinsBusyV8) return;
  const c = skinsCatalogV8.cases.find(x => x.id === caseId);
  if (!c) return;
  skinsBusyV8 = true;
  const btn = document.getElementById("skOpenBtn");
  const dropBox = document.getElementById("skDropBox");
  if (btn) btn.disabled = true;
  if (dropBox) dropBox.innerHTML = "";
  playSFX("case_open");

  try {
    let data;
    if (state.isDemo) {
      if (c.price > getBal()) throw new Error("Недостаточно демо-средств");
      deductBetNow(c.price);
      const weights = [360, 270, 175, 100, 55, 30, 10];
      let r = Math.floor(Math.random() * 1000), acc = 0, picked = c.items[0];
      for (let i = 0; i < c.items.length; i++) { acc += weights[i]; if (r < acc) { picked = c.items[i]; break; } }
      const item = { ...picked, id: Date.now(), case_id: c.id };
      skinsInvV8.unshift(item);
      skinsDemoInvV8 = skinsInvV8;
      data = { item, balance: getBal(), cost: c.price };
    } else {
      data = await apiFetch("/api/skins/open", { method: "POST", body: JSON.stringify({ case_id: caseId }) });
      skinsInvV8.unshift(data.item);
    }

    fillSkinCaseStripV8(c, data.item);
    const strip = document.getElementById("skCaseStrip");
    let winEl = null;
    if (strip) {
      void strip.offsetWidth;
      winEl = strip.children[SK_WIN_INDEX_V8] || null;
      const wrapW = strip.parentElement ? strip.parentElement.clientWidth : 320;
      const cardCenter = winEl ? (winEl.offsetLeft + winEl.offsetWidth / 2) : (SK_WIN_INDEX_V8 * 104 + 52);
      const maxJitter = winEl ? Math.floor(winEl.offsetWidth * 0.16) : 14;
      const jitter = (Math.random() * 2 - 1) * maxJitter;
      const offset = Math.max(0, cardCenter - wrapW / 2 + jitter);
      strip.style.transition = "transform 3.3s cubic-bezier(0.10, 0.88, 0.16, 1)";
      strip.style.transform = `translateX(-${offset.toFixed(1)}px)`;
    }
    await v6Sleep(3380);
    if (winEl) winEl.classList.add("sk-strip-winner");

    if (!state.isDemo) applyBalance(data.balance);
    const it = data.item;
    const isWin = it.price >= c.price;
    playSFX(it.price >= c.price * 2.5 ? "skin_drop_rare" : (isWin ? "win" : "lose"));
    haptic(isWin ? "win" : "tap");

    if (dropBox) {
      dropBox.innerHTML = `
        <div class="sk-drop-card" style="--rc:${it.color};border-color:${it.color};box-shadow:0 0 32px ${it.color}55;">
          <div class="skd-label">ВЫПАЛ СКИН!</div>
          ${skinWeaponSVG(it.weapon, it.color, it.name, "lg")}
          <div class="skd-name" style="color:${it.color};">${escHtml(it.weapon)} | ${escHtml(it.name)}</div>
          <div class="skd-price">${fmtMoneyV8(it.price)}</div>
          <div class="btn-row" style="margin-top:10px;">
            <button class="action-btn success" onclick="sellSkinV8(${it.id}, true)">💵 Продать (${fmtMoneyV8(it.price)})</button>
            <button class="action-btn gold-btn" onclick="sendToUpgraderV8(${it.id})">⚡ В Апгрейдер</button>
          </div>
        </div>
      `;
    }
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    skinsBusyV8 = false;
    if (btn) btn.disabled = false;
  }
}

async function sellSkinV8(invId, fromDrop = false) {
  if (skinsBusyV8) return;
  try {
    if (state.isDemo) {
      const idx = skinsInvV8.findIndex(x => x.id === invId);
      if (idx === -1) return;
      const [item] = skinsInvV8.splice(idx, 1);
      skinsDemoInvV8 = skinsInvV8;
      applyBalance(getBal() + item.price);
      showToast(`Продано за ${fmtMoneyV8(item.price)}`, "success");
    } else {
      const d = await apiFetch("/api/skins/sell", { method: "POST", body: JSON.stringify({ inv_id: invId }) });
      skinsInvV8 = skinsInvV8.filter(x => x.id !== invId);
      applyBalance(d.balance);
      showToast(`Продано за ${fmtMoneyV8(d.sold_price)}`, "success");
    }
    playSFX("cashout");
    if (fromDrop) {
      const db = document.getElementById("skDropBox");
      if (db) db.innerHTML = "";
    }
    renderSkinsHubV8();
  } catch (e) {
    showToast(e.message, "error");
  }
}

function sendToUpgraderV8(invId) {
  upgSrcV8 = skinsInvV8.find(x => x.id === invId) || null;
  upgTgtV8 = null;
  skinsTabV8 = "upgrader";
  activeCaseV8 = null;
  renderSkinsHubV8();
}

// ==================== CIRCULAR UPGRADER (RTP 93%, HE +7%) ====================

function renderUpgraderV8(cont) {
  if (upgSrcV8 && !skinsInvV8.some(x => x.id === upgSrcV8.id)) upgSrcV8 = null;
  if (!upgSrcV8 && skinsInvV8.length) upgSrcV8 = skinsInvV8[0];

  const targets = upgSrcV8
    ? skinsCatalogV8.skins.filter(s => s.price >= upgSrcV8.price * 1.2 && s.price <= upgSrcV8.price * 20).slice(0, 36)
    : [];
  if (upgTgtV8 && !targets.some(t => t.id === upgTgtV8.id)) upgTgtV8 = null;
  if (!upgTgtV8 && targets.length) upgTgtV8 = targets[Math.min(2, targets.length - 1)];

  const ratio = (upgSrcV8 && upgTgtV8) ? (upgTgtV8.price / upgSrcV8.price) : 0;
  const chance = ratio >= 1.2 ? Math.max(4.5, Math.min(77.5, +(93.0 / ratio).toFixed(2))) : 0;
  const deg = (chance * 3.6).toFixed(1);

  cont.innerHTML = `
    <div class="upg-stage">
      <div class="upg-wheel-wrap">
        <div class="upg-wheel" id="upgWheel" style="background:conic-gradient(#10b981 0deg ${deg}deg, rgba(244,63,94,0.34) ${deg}deg 360deg);">
          <div class="upg-wheel-inner">
            <div class="upg-chance-num">${chance > 0 ? chance.toFixed(1) + "%" : "—"}</div>
            <div class="upg-chance-sub">${ratio > 0 ? ratio.toFixed(2) + "×" : "Выберите скины"}</div>
          </div>
          <div class="upg-pointer-arm" id="upgArm"><div class="upg-pointer-tip"></div></div>
        </div>
      </div>

      <div class="upg-pair">
        <div class="upg-slot">
          <div class="upg-slot-lbl">ВАШ СКИН</div>
          ${upgSrcV8 ? `${skinWeaponSVG(upgSrcV8.weapon, upgSrcV8.color, upgSrcV8.name, "sm")}<div class="ski-weap">${escHtml(upgSrcV8.weapon)}</div><div class="ski-name" style="color:${upgSrcV8.color};">${escHtml(upgSrcV8.name)}</div><div class="ski-price">${fmtMoneyV8(upgSrcV8.price)}</div>` : `<div style="font-size:11px;color:var(--muted);padding:14px 0;">Откройте кейс, чтобы получить скин</div>`}
        </div>
        <div class="upg-arrow">➔</div>
        <div class="upg-slot">
          <div class="upg-slot-lbl">ЦЕЛЬ АПГРЕЙДА</div>
          ${upgTgtV8 ? `${skinWeaponSVG(upgTgtV8.weapon, upgTgtV8.color, upgTgtV8.name, "sm")}<div class="ski-weap">${escHtml(upgTgtV8.weapon)}</div><div class="ski-name" style="color:${upgTgtV8.color};">${escHtml(upgTgtV8.name)}</div><div class="ski-price">${fmtMoneyV8(upgTgtV8.price)}</div>` : `<div style="font-size:11px;color:var(--muted);padding:14px 0;">Нет доступных целей</div>`}
        </div>
      </div>

      <button id="upgRunBtn" class="action-btn gold-btn" ${(!upgSrcV8 || !upgTgtV8) ? "disabled" : ""} onclick="runUpgradeV8()">⚡ ЗАПУСТИТЬ АПГРЕЙД (${chance.toFixed(1)}%)</button>
      <div id="upgResBanner" class="result-banner"></div>
    </div>

    <div class="section-title"><span>1. ВЫБЕРИТЕ СВОЙ СКИН (${skinsInvV8.length})</span></div>
    <div class="sk-pick-strip">
      ${skinsInvV8.length ? skinsInvV8.map(s => `
        <div class="sk-pick-chip ${upgSrcV8 && upgSrcV8.id===s.id ? 'sel' : ''}" style="border-color:${s.color}66;" onclick="pickUpgSrcV8(${s.id})">
          ${skinWeaponSVG(s.weapon, s.color, s.name, "sm")}
          <div class="ski-weap">${escHtml(s.weapon)}</div>
          <div class="ski-name" style="color:${s.color};">${escHtml(s.name)}</div>
          <div class="ski-price">${fmtMoneyV8(s.price)}</div>
        </div>
      `).join("") : `<div style="font-size:12px;color:var(--muted);">Инвентарь пуст — откройте любой из 30 кейсов!</div>`}
    </div>

    <div class="section-title"><span>2. ВЫБЕРИТЕ ЦЕЛЕВОЙ СКИН (1.2× – 20×)</span></div>
    <div class="sk-pick-strip">
      ${targets.length ? targets.map(t => `
        <div class="sk-pick-chip ${upgTgtV8 && upgTgtV8.id===t.id ? 'sel' : ''}" style="border-color:${t.color}66;" onclick="pickUpgTgtV8('${t.id}')">
          ${skinWeaponSVG(t.weapon, t.color, t.name, "sm")}
          <div class="ski-weap">${escHtml(t.weapon)}</div>
          <div class="ski-name" style="color:${t.color};">${escHtml(t.name)}</div>
          <div class="ski-price">${fmtMoneyV8(t.price)}</div>
        </div>
      `).join("") : `<div style="font-size:12px;color:var(--muted);">Выберите свой скин выше</div>`}
    </div>
  `;
}

function pickUpgSrcV8(id) { upgSrcV8 = skinsInvV8.find(x => x.id === id) || null; upgTgtV8 = null; renderSkinsHubV8(); }
function pickUpgTgtV8(id) { upgTgtV8 = skinsCatalogV8.skins.find(x => x.id === id) || null; renderSkinsHubV8(); }

async function runUpgradeV8() {
  if (skinsBusyV8 || !upgSrcV8 || !upgTgtV8) return;
  skinsBusyV8 = true;
  const btn = document.getElementById("upgRunBtn");
  if (btn) btn.disabled = true;
  playSFX("upgrade_spin");

  try {
    let data;
    if (state.isDemo) {
      const ratio = upgTgtV8.price / upgSrcV8.price;
      const chance = Math.max(4.5, Math.min(77.5, +(93.0 / ratio).toFixed(2)));
      const roll = +(Math.random() * 100).toFixed(2);
      const won = roll < chance;
      skinsInvV8 = skinsInvV8.filter(x => x.id !== upgSrcV8.id);
      let new_skin = null;
      if (won) {
        new_skin = { ...upgTgtV8, id: Date.now(), case_id: "upgrader" };
        skinsInvV8.unshift(new_skin);
      }
      skinsDemoInvV8 = skinsInvV8;
      data = { won, chance, roll, stop_angle: +(roll * 3.6).toFixed(2), new_skin };
    } else {
      data = await apiFetch("/api/skins/upgrade", {
        method: "POST",
        body: JSON.stringify({ inv_id: upgSrcV8.id, target_skin_id: upgTgtV8.id })
      });
      skinsInvV8 = skinsInvV8.filter(x => x.id !== upgSrcV8.id);
      if (data.won && data.new_skin) skinsInvV8.unshift(data.new_skin);
    }

    const arm = document.getElementById("upgArm");
    if (arm) {
      arm.style.transition = "none";
      arm.style.transform = "rotate(0deg)";
      void arm.offsetWidth;
      const winArc = Number(data.chance || 0) * 3.6;
      let stopDeg = Number(data.stop_angle || 0);
      if (data.won) stopDeg = Math.max(2, Math.min(Math.max(2, winArc - 2), stopDeg));
      else stopDeg = Math.max(Math.min(358, winArc + 2), Math.min(358, stopDeg));
      const totalDeg = 1440 + stopDeg;
      arm.style.transition = "transform 3.3s cubic-bezier(0.14, 0.88, 0.2, 1)";
      arm.style.transform = `rotate(${totalDeg.toFixed(1)}deg)`;
    }
    await v6Sleep(3400);

    playSFX(data.won ? "bigwin" : "lose");
    haptic(data.won ? "win" : "lose");
    showToast(data.won ? `⚡ АПГРЕЙД УСПЕШЕН! Получен ${upgTgtV8.weapon} | ${upgTgtV8.name}` : "😔 Апгрейд не прошёл — скин сгорел", data.won ? "success" : "error");
    upgSrcV8 = data.won && data.new_skin ? data.new_skin : (skinsInvV8[0] || null);
    upgTgtV8 = null;
    renderSkinsHubV8();
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    skinsBusyV8 = false;
    if (btn) btn.disabled = false;
  }
}

function renderInventoryV8(cont) {
  if (!skinsInvV8.length) {
    cont.innerHTML = `<div style="text-align:center;padding:28px 12px;color:var(--muted);font-size:13px;">Инвентарь пока пуст.<br><button class="action-btn" style="margin-top:12px;" onclick="setSkinsTabV8('cases')">🎁 Открыть кейсы</button></div>`;
    return;
  }
  cont.innerHTML = `
    <div class="sk-loot-grid">
      ${skinsInvV8.map(it => `
        <div class="sk-item-card" style="--rc:${it.color};border-color:${it.color}77;">
          ${skinWeaponSVG(it.weapon, it.color, it.name, "md")}
          <div class="ski-weap">${escHtml(it.weapon)}</div>
          <div class="ski-name" style="color:${it.color};">${escHtml(it.name)}</div>
          <div class="ski-price">${fmtMoneyV8(it.price)}</div>
          <div class="sk-inv-btns">
            <button class="mini-btn ok" onclick="sellSkinV8(${it.id})">Продать</button>
            <button class="mini-btn" style="background:rgba(245,158,11,0.22);color:#fde047;" onclick="sendToUpgraderV8(${it.id})">⚡ Апгрейд</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

// ==================== GLOBAL LIVE FEED (VISIBLE TO ALL PLAYERS) ====================

async function loadLiveFeedV8() {
  const sec = document.getElementById("liveFeedSection");
  const listEl = document.getElementById("liveFeedList");
  if (!sec || !listEl) return;
  if (state.limits && state.limits.live_feed_enabled === false) {
    sec.style.display = "none";
    return;
  }
  try {
    const d = await apiFetch("/api/live_feed");
    if (!d.enabled) {
      sec.style.display = "none";
      return;
    }
    sec.style.display = "block";
    const items = d.items || [];
    if (!items.length) {
      listEl.innerHTML = `<div style="font-size:11.5px;color:var(--muted);padding:4px 0;">Пока нет завершённых игр</div>`;
      return;
    }
    const gNames = {
      slots: "🍬 Sugar Rush", sweetbonanza: "🍭 Bonanza", zeus: "⚡ Zeus", doghouse: "🏠 Dog House",
      plinko: "🔴 Plinko", dice: "🎲 Dice", coinflip: "🪙 Coinflip", limbo: "🚀 Limbo",
      mines: "💣 Mines", blackjack: "🃏 Blackjack", minecraft: "⛏️ Minecraft",
      skin_case: "🎁 Скин-кейс", skin_upgrade: "⚡ Апгрейдер", roulette: "🎡 Рулетка",
      hilo: "🃏 Hi-Lo", rps: "✂️ КНБ", keno: "🔢 Keno", cases: "📦 Кейсы"
    };
    listEl.innerHTML = items.slice(0, 12).map(it => {
      const pos = Number(it.net) >= 0;
      const amt = (pos ? "+" : "-") + fmtMoneyV8(Math.abs(it.net));
      return `<div class="lf-row">
        <span class="lf-user"><b>${escHtml(it.username)}</b> <small>${gNames[it.game] || escHtml(it.game)}</small></span>
        <span class="lf-net ${pos ? 'win' : 'lose'}">${amt}</span>
      </div>`;
    }).join("");
  } catch {}
}

window.startLiveFeedLoopV8 = function () {
  if (liveFeedTimerV8) clearInterval(liveFeedTimerV8);
  loadLiveFeedV8();
  liveFeedTimerV8 = setInterval(() => {
    const lobby = document.getElementById("view-lobby");
    if (lobby && lobby.classList.contains("active")) loadLiveFeedV8();
  }, 9000);
};
