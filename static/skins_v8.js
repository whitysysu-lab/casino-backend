// ==================== T CASINO v8.0 — 30 SKIN CASES + INVENTORY + CIRCULAR UPGRADER + LIVE FEED ====================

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

function fmtMoneyV8(v) {
  if (typeof window.fmtUSD === "function") return window.fmtUSD(v);
  const n = Number(v || 0);
  const parts = n.toFixed(2).split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return "$" + parts.join(".");
}

function skinWeaponSVG(weapon, color = "#38bdf8") {
  const w = (weapon || "").toLowerCase();
  let path = "M6 20 L22 14 L46 14 L54 18 L52 24 L40 24 L36 32 L28 32 L30 24 L14 26 L6 24 Z"; // rifle
  if (w.includes("knife") || w.includes("karambit") || w.includes("bayonet") || w.includes("daggers")) {
    path = "M10 34 L22 24 C32 14 44 10 56 12 C48 22 38 28 26 30 L16 38 Z"; // blade
  } else if (w.includes("gloves") || w.includes("wraps")) {
    path = "M18 12 H24 V24 H27 V10 H33 V24 H36 V11 H42 V25 H45 V16 H50 V34 C50 40 44 44 34 44 H26 C18 44 14 38 14 30 V18 H18 Z"; // glove
  } else if (w.includes("awp") || w.includes("ssg")) {
    path = "M4 24 L18 18 H32 V14 H42 V18 H58 V22 H42 L38 30 H30 L32 23 H16 L8 28 Z"; // sniper
  } else if (w.includes("glock") || w.includes("usp") || w.includes("p250") || w.includes("eagle") || w.includes("tec") || w.includes("five")) {
    path = "M14 14 H48 V22 H34 L30 36 H20 L24 22 H14 Z"; // pistol
  }
  return `<svg width="56" height="44" viewBox="0 0 64 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="${path}" fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>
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
          <div class="sk-case-art">${skinWeaponSVG(topItem.weapon, c.accent)}</div>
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
        <div class="roul-pointer"></div>
        <div class="roul-strip" id="skCaseStrip"></div>
      </div>
      <button id="skOpenBtn" class="action-btn" onclick="openSkinCaseV8('${c.id}')">🎁 ОТКРЫТЬ КЕЙС (${fmtMoneyV8(c.price)})</button>
      <div id="skDropBox"></div>
      <div class="section-title" style="margin-top:12px;"><span>СОДЕРЖИМОЕ КЕЙСА (7 СКИНОВ)</span></div>
      <div class="sk-loot-grid">
        ${c.items.map(it => `
          <div class="sk-item-card" style="border-color:${it.color}66;">
            ${skinWeaponSVG(it.weapon, it.color)}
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

function fillSkinCaseStripV8(c, winItem) {
  const strip = document.getElementById("skCaseStrip");
  if (!strip) return;
  const arr = Array.from({ length: 44 }, () => c.items[Math.floor(Math.random() * c.items.length)]);
  if (winItem) arr[34] = winItem;
  strip.innerHTML = arr.map(it => `
    <div class="case-item sk-strip-item" style="border-bottom:3px solid ${it.color};">
      ${skinWeaponSVG(it.weapon, it.color)}
      <div class="ci-name">${escHtml(it.name)}</div>
      <div class="ci-mult">${fmtMoneyV8(it.price)}</div>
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
  playSFX("chip");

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
      data = { item, balance: getBal(), cost: c.price };
    } else {
      data = await apiFetch("/api/skins/open", { method: "POST", body: JSON.stringify({ case_id: caseId }) });
      skinsInvV8.unshift(data.item);
    }

    fillSkinCaseStripV8(c, data.item);
    const strip = document.getElementById("skCaseStrip");
    if (strip) {
      void strip.offsetWidth;
      const itemW = strip.firstElementChild ? strip.firstElementChild.getBoundingClientRect().width + 8 : 88;
      const wrapW = strip.parentElement ? strip.parentElement.clientWidth : 320;
      const offset = 34 * itemW - wrapW / 2 + itemW / 2 + (Math.random() - 0.5) * 26;
      strip.style.transition = "transform 3.2s cubic-bezier(0.12, 0.85, 0.18, 1)";
      strip.style.transform = `translateX(-${Math.max(0, offset)}px)`;
    }
    await v6Sleep(3300);

    if (!state.isDemo) applyBalance(data.balance);
    const it = data.item;
    const isWin = it.price >= c.price;
    playSFX(it.price >= c.price * 2.5 ? "bigwin" : (isWin ? "win" : "lose"));
    haptic(isWin ? "win" : "tap");

    if (dropBox) {
      dropBox.innerHTML = `
        <div class="sk-drop-card" style="border-color:${it.color};box-shadow:0 0 28px ${it.color}44;">
          <div class="skd-label">ВЫПАЛ СКИН!</div>
          ${skinWeaponSVG(it.weapon, it.color)}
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
        <div class="upg-wheel" id="upgWheel" style="background:conic-gradient(#10b981 0deg ${deg}deg, rgba(244,63,94,0.32) ${deg}deg 360deg);">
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
          ${upgSrcV8 ? `${skinWeaponSVG(upgSrcV8.weapon, upgSrcV8.color)}<div class="ski-name" style="color:${upgSrcV8.color};">${escHtml(upgSrcV8.name)}</div><div class="ski-price">${fmtMoneyV8(upgSrcV8.price)}</div>` : `<div style="font-size:11px;color:var(--muted);padding:14px 0;">Откройте кейс, чтобы получить скин</div>`}
        </div>
        <div class="upg-arrow">➔</div>
        <div class="upg-slot">
          <div class="upg-slot-lbl">ЦЕЛЬ АПГРЕЙДА</div>
          ${upgTgtV8 ? `${skinWeaponSVG(upgTgtV8.weapon, upgTgtV8.color)}<div class="ski-name" style="color:${upgTgtV8.color};">${escHtml(upgTgtV8.name)}</div><div class="ski-price">${fmtMoneyV8(upgTgtV8.price)}</div>` : `<div style="font-size:11px;color:var(--muted);padding:14px 0;">Нет доступных целей</div>`}
        </div>
      </div>

      <button id="upgRunBtn" class="action-btn gold-btn" ${(!upgSrcV8 || !upgTgtV8) ? "disabled" : ""} onclick="runUpgradeV8()">⚡ ЗАПУСТИТЬ АПГРЕЙД (${chance.toFixed(1)}%)</button>
      <div id="upgResBanner" class="result-banner"></div>
    </div>

    <div class="section-title"><span>1. ВЫБЕРИТЕ СВОЙ СКИН (${skinsInvV8.length})</span></div>
    <div class="sk-pick-strip">
      ${skinsInvV8.length ? skinsInvV8.map(s => `
        <div class="sk-pick-chip ${upgSrcV8 && upgSrcV8.id===s.id ? 'sel' : ''}" style="border-color:${s.color}66;" onclick="pickUpgSrcV8(${s.id})">
          <div class="ski-name" style="color:${s.color};">${escHtml(s.name)}</div>
          <div class="ski-price">${fmtMoneyV8(s.price)}</div>
        </div>
      `).join("") : `<div style="font-size:12px;color:var(--muted);">Инвентарь пуст — откройте любой из 30 кейсов!</div>`}
    </div>

    <div class="section-title"><span>2. ВЫБЕРИТЕ ЦЕЛЕВОЙ СКИН (1.2× – 20×)</span></div>
    <div class="sk-pick-strip">
      ${targets.length ? targets.map(t => `
        <div class="sk-pick-chip ${upgTgtV8 && upgTgtV8.id===t.id ? 'sel' : ''}" style="border-color:${t.color}66;" onclick="pickUpgTgtV8('${t.id}')">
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
  playSFX("chip");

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
      const totalDeg = 1440 + Number(data.stop_angle || 0);
      arm.style.transition = "transform 3.3s cubic-bezier(0.14, 0.88, 0.2, 1)";
      arm.style.transform = `rotate(${totalDeg}deg)`;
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
        <div class="sk-item-card" style="border-color:${it.color}77;">
          ${skinWeaponSVG(it.weapon, it.color)}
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
