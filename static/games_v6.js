// ==================== T CASINO v6.3 — SMOOTH 60FPS, FIXED PLINKO & VERTICAL STREET CHASE ====================
// Covers: Sugar Rush FX + Bonus Buy, Sweet Bonanza, Zeus Olympus, The Dog House,
// Shared MP Crash (2 simultaneous bets, 60fps interpolation), Fixed HiDPI Plinko (8-16 rows + smooth physics + Turbo),
// Penalty Pro (9 zones + 5-shot series), Crypto Mines, Crypto Merge,
// Vertical Street Chase (2 cars driving vertically, bet on #1 and/or #2, independent police bust + cashout),
// Minecraft (pickaxe upgrade + workbench), PvP Arena (live rooms vs other players).

let v6PollTimer = null;
let v6PollBusy = false;
let v6RafId = null;
let v6SlotBusy = false;
let v6AnteOn = false;

function injectV6SmoothStyles() {
  if (document.getElementById("v6SmoothStyles")) return;
  const st = document.createElement("style");
  st.id = "v6SmoothStyles";
  st.textContent = `
    .plinko-wrap { position: relative; width: 100%; overflow: hidden; }
    #plinkoCanvasV6 { display: block; width: 100%; height: 256px; touch-action: manipulation; }
    .plinko-buckets-dyn {
      display: grid; gap: 3px; width: 100%; margin-top: 4px;
      will-change: transform;
    }
    .plinko-b {
      text-align: center; font-weight: 800; font-family: var(--font-mono, monospace);
      font-size: 10px; line-height: 1; padding: 6px 1px; border-radius: 5px;
      transition: transform 0.14s cubic-bezier(.22,1,.36,1), filter 0.14s ease, box-shadow 0.14s ease;
      will-change: transform; user-select: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .plinko-b.compact { font-size: 8.5px; padding: 5px 0; }
    .plinko-b.hit {
      transform: translateY(3px) scale(1.1);
      filter: brightness(1.35);
      box-shadow: 0 0 12px rgba(255,255,255,0.55);
      z-index: 2;
    }
    .sc-stage {
      position: relative; width: 100%; border-radius: 14px; overflow: hidden;
      background: #090d16; border: 1px solid rgba(255,255,255,0.08);
      margin-bottom: 10px;
    }
    #raceCanvasV6 { display: block; width: 100%; height: 292px; }
    .sc-hud-top {
      position: absolute; top: 8px; left: 8px; right: 8px;
      display: flex; justify-content: space-between; align-items: center; gap: 6px;
      pointer-events: none; z-index: 2;
    }
    .sc-pill {
      background: rgba(9,13,22,0.78); backdrop-filter: blur(6px);
      border: 1px solid rgba(255,255,255,0.12); border-radius: 999px;
      padding: 4px 10px; font-size: 11px; font-weight: 700; color: #f8fafc;
    }
    .sc-lane-badges {
      position: absolute; top: 38px; left: 8px; right: 8px;
      display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
      pointer-events: none; z-index: 2;
    }
    .sc-lane-badge {
      background: rgba(9,13,22,0.72); border: 1px solid rgba(255,255,255,0.1);
      border-radius: 10px; padding: 5px 8px; text-align: center;
      transition: border-color 0.2s ease, background 0.2s ease;
    }
    .sc-lane-badge.busted {
      background: rgba(127,29,29,0.72); border-color: rgba(244,63,94,0.7);
    }
    .sc-lane-badge .sc-lb-name { font-size: 10px; font-weight: 700; opacity: 0.85; }
    .sc-lane-badge .sc-lb-mult {
      font-size: 18px; font-weight: 900; font-family: var(--font-mono, monospace);
      line-height: 1.15;
    }
    .sr-cell, .slot-tile, .mine-cell, .goal-9-btn {
      will-change: transform, opacity;
      transition: transform 0.16s cubic-bezier(.22,1,.36,1), opacity 0.16s ease, background-color 0.16s ease;
    }
  `;
  document.head.appendChild(st);
}

function setupHiDPICanvas(canvas, cssHeight) {
  if (!canvas) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(260, Math.round(rect.width || canvas.clientWidth || 360));
  const cssH = cssHeight || Math.round(rect.height || 240);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W: cssW, H: cssH, dpr };
}

function v6SafeBet() {
  try {
    return getBet();
  } catch (e) {
    showToast(e.message || "Введите корректную ставку", "error");
    showBanner("gameResult", "lose", e.message || "Введите корректную ставку");
    return null;
  }
}

function v6SafeBet() {
  try {
    return getBet();
  } catch (e) {
    showToast(e.message || "Введите корректную ставку", "error");
    showBanner("gameResult", "lose", e.message || "Введите корректную ставку");
    return null;
  }
}

function cleanupV6() {
  if (v6PollTimer) {
    clearInterval(v6PollTimer);
    v6PollTimer = null;
  }
  if (v6RafId) {
    cancelAnimationFrame(v6RafId);
    v6RafId = null;
  }
  v6PollBusy = false;
  v6SlotBusy = false;
  plinkoV6StopAnim();
}

function v6Sleep(ms) {
  return new Promise(res => safeTimeout(res, ms));
}

function v6BonusBarHTML(fnName) {
  const b = parseFloat((document.getElementById("betInput") || {}).value || "1") || 1;
  return `
    <div class="bonus-bar">
      <button class="bonus-pill ${v6AnteOn ? 'ante-on' : ''}" id="v6AnteBtn" onclick="toggleV6Ante()">
        <span>⚡ 2× ШАНС БОНУСКИ</span>
        <small id="v6AnteCost">${v6AnteOn ? 'ВКЛ (+25%)' : '+25% к ставке'}</small>
      </button>
      <button class="bonus-pill buy-btn" id="v6BuyBtn" onclick="${fnName}('buy')">
        <span>🎁 КУПИТЬ БОНУСКУ</span>
        <small id="v6BuyCost">$${(b * 50).toFixed(2)} (50×)</small>
      </button>
    </div>`;
}

function toggleV6Ante() {
  v6AnteOn = !v6AnteOn;
  const btn = document.getElementById("v6AnteBtn");
  const sub = document.getElementById("v6AnteCost");
  if (btn) btn.classList.toggle("ante-on", v6AnteOn);
  if (sub) sub.textContent = v6AnteOn ? "ВКЛ (+25%)" : "+25% к ставке";
  haptic("light");
}

function syncV6BuyCost() {
  const b = parseFloat((document.getElementById("betInput") || {}).value || "1") || 1;
  const el = document.getElementById("v6BuyCost");
  if (el) el.textContent = `$${(b * 50).toFixed(2)} (50×)`;
}

function showSlotBigWin(boardId, title, val) {
  const board = document.getElementById(boardId);
  if (!board) return;
  const ov = document.createElement("div");
  ov.className = "slot-bigwin-overlay";
  ov.innerHTML = `<div class="bw-title">${escHtml(title)}</div><div class="bw-val">+$${Number(val).toFixed(2)}</div>`;
  board.appendChild(ov);
  safeTimeout(() => ov.remove(), 1450);
}

function spawnFloatTag(boardId, text) {
  const board = document.getElementById(boardId);
  if (!board) return;
  const tag = document.createElement("div");
  tag.className = "sr-float-tag";
  tag.textContent = text;
  board.appendChild(tag);
  safeTimeout(() => tag.remove(), 820);
}

// ==================== DISPATCHER ====================

function openGameV6(game, box, histHtml, maxBetTxt, maxAttr, maxWinTxt) {
  injectV6SmoothStyles();
  cleanupV6();
  v6AnteOn = false;
  if (game === "slots") {
    renderSugarRushV6(box, histHtml);
    return true;
  }
  if (game === "sweetbonanza") {
    renderPayAnywhereSlotV6(box, histHtml, "sweetbonanza", "Sweet Bonanza 6×5", ["🍌","🍇","🍉","🍑","🍎","🍬","🍏","🟣","❤️"], "playSweetBonanzaV6");
    return true;
  }
  if (game === "zeus") {
    renderPayAnywhereSlotV6(box, histHtml, "zeus", "Zeus Olympus 6×5", ["💎","🔷","🟢","🟡","🔴","🏺","💍","⏳","👑"], "playZeusV6");
    return true;
  }
  if (game === "doghouse") {
    renderDogHouseV6(box, histHtml);
    return true;
  }
  if (game === "crash") {
    renderMPCrashV6(box, histHtml);
    return true;
  }
  if (game === "plinko") {
    renderPlinkoV6(box, histHtml);
    return true;
  }
  if (game === "penalty") {
    renderPenaltyProV6(box, histHtml);
    return true;
  }
  if (game === "cryptomines") {
    renderCryptoMinesV6(box, histHtml);
    return true;
  }
  if (game === "cryptomerge") {
    renderCryptoMergeV6(box, histHtml);
    return true;
  }
  if (game === "race") {
    renderStreetChaseV6(box, histHtml);
    return true;
  }
  if (game === "minecraft") {
    renderMinecraftV6(box, histHtml);
    return true;
  }
  if (game === "pvp") {
    renderPvPArenaV6(box, histHtml);
    return true;
  }
  return false;
}

// ==================== 1. SUGAR RUSH 7×7 (SNAPPY FX + ANTE 2X + BONUS BUY) ====================

function renderSugarRushV6(box, histHtml) {
  box.innerHTML = `
    ${histHtml}
    <div class="fs-banner" id="srFsBanner"><span>🎁 FREE SPINS (множители сохраняются!)</span><span id="srFsCounter">1 / 8</span></div>
    <div class="sr-board" id="srBoard">
      <div class="sr-hud">
        <span>Кластеры 5+ • Споты до 128×</span>
        <span class="sr-cascade-pill" id="srCascadeLbl">Готов</span>
      </div>
      <div class="sr-grid" id="srGrid"></div>
    </div>
    ${betControlsHTML("КРУТИТЬ SUGAR RUSH", "playSugarV6('normal')", "syncV6BuyCost()")}
    ${v6BonusBarHTML("playSugarV6")}
  `;
  const init = Array.from({ length: 49 }, () => Math.floor(Math.random() * 7));
  drawSugarGridV6(init, new Array(49).fill(0), [], false);
}

function drawSugarGridV6(grid, mults, exploded = [], tumble = false) {
  const el = document.getElementById("srGrid");
  if (!el) return;
  const expSet = new Set(exploded);
  el.innerHTML = grid.map((sym, idx) => {
    const m = mults[idx] || 0;
    const cls = [
      "sr-cell",
      m === 1 ? "marked" : "",
      m >= 2 ? "has-mult" : "",
      expSet.has(idx) ? "fx-burst" : "",
      tumble ? "tumble-in" : ""
    ].filter(Boolean).join(" ");
    const badge = m >= 2 ? `<span class="sr-spot-badge">${m}×</span>` : "";
    const svg = typeof candySVG === "function" ? candySVG(sym) : "🍬";
    return `<div class="${cls}">${svg}${badge}</div>`;
  }).join("");
}

async function animateSugarSpinV6(spinData, hitsState, labelPrefix) {
  const lbl = document.getElementById("srCascadeLbl");
  drawSugarGridV6(spinData.initial_grid, hitsState, [], true);
  await v6Sleep(150);
  for (let i = 0; i < (spinData.steps || []).length; i++) {
    const st = spinData.steps[i];
    if (lbl) lbl.textContent = `${labelPrefix}Каскад ${i + 1} • +${st.step_mult}×`;
    drawSugarGridV6(i === 0 ? spinData.initial_grid : spinData.steps[i - 1].next_grid, hitsState, st.exploded, false);
    playSFX("win");
    haptic("light");
    spawnFloatTag("srBoard", `+${st.step_mult}× ($${Number(st.step_win).toFixed(2)})`);
    await v6Sleep(250);
    for (let k = 0; k < 49; k++) hitsState[k] = st.multipliers[k] || hitsState[k];
    drawSugarGridV6(st.next_grid, hitsState, [], true);
    await v6Sleep(160);
  }
}

async function playSugarV6(modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? bet * 50 : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  if (state.isDemo) {
    if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    v6SlotBusy = true;
    setBtnDisabled("playBtn", true);
    deductBetNow(cost);
    const mult = mode === "buy" ? +(12 + Math.random() * 65).toFixed(2) : (Math.random() < 0.36 ? +(0.8 + Math.random() * 4.5).toFixed(2) : 0);
    const win = capDemoWin(+(bet * mult).toFixed(2));
    drawSugarGridV6(Array.from({ length: 49 }, () => Math.floor(Math.random() * 7)), new Array(49).fill(0), [], true);
    await v6Sleep(240);
    if (win > 0) {
      applyBalance(getBal() + win);
      spawnFloatTag("srBoard", `+${mult}×`);
      if (mult >= 10) showSlotBigWin("srBoard", "SUGAR BIG WIN!", win);
    }
    showOutcome("gameResult", cost, win, `${mult}× (ДЕМО)`, "slots");
    pushGameHistory("slots", `${mult}×`, win > 0 ? "win" : "lose");
    setBtnDisabled("playBtn", false);
    v6SlotBusy = false;
    return;
  }

  v6SlotBusy = true;
  setBtnDisabled("playBtn", true);
  try {
    const data = await apiFetch("/api/play/slots", {
      method: "POST",
      body: JSON.stringify({ bet, mode })
    });
    const hits = new Array(49).fill(0);
    if (data.steps && data.steps.length) {
      await animateSugarSpinV6({ initial_grid: data.initial_grid, steps: data.steps }, hits, "");
    } else if (data.initial_grid) {
      drawSugarGridV6(data.initial_grid, hits, [], true);
      await v6Sleep(150);
    }

    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("srFsBanner");
      const fc = document.getElementById("srFsCounter");
      if (fb) fb.classList.add("show");
      showToast("🎁 БОНУСКА SUGAR RUSH: 8 FREE SPINS!", "success");
      for (let i = 0; i < data.free_spins.length; i++) {
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length}`;
        await animateSugarSpinV6(data.free_spins[i], hits, `FS ${i + 1}: `);
      }
      if (fb) fb.classList.remove("show");
    }

    applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("srBoard", data.bonus_triggered ? "BONUS WIN!" : "BIG WIN!", data.win);
    const lbl = document.getElementById("srCascadeLbl");
    if (lbl) lbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Нет кластера";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}`, "slots");
    pushGameHistory("slots", `${data.multiplier}×`, data.win > 0 ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false);
    v6SlotBusy = false;
  }
}

// ==================== 2 & 3. SWEET BONANZA & ZEUS OLYMPUS (6×5 + BOMBS + FREE SPINS) ====================

function renderPayAnywhereSlotV6(box, histHtml, gameId, title, syms, playFn) {
  window._paSyms = syms;
  box.innerHTML = `
    ${histHtml}
    <div class="fs-banner" id="paFsBanner"><span>⚡ FREE SPINS (10 вращений)</span><span id="paFsCounter">1 / 10</span></div>
    <div class="sr-board" id="paBoard">
      <div class="sr-hud">
        <span>${escHtml(title)} • 8+ символов</span>
        <span class="sr-cascade-pill" id="paStatusLbl">Готов</span>
      </div>
      <div class="slot65-grid" id="paGrid"></div>
      <div class="bombs-strip" id="paBombs"></div>
    </div>
    ${betControlsHTML("КРУТИТЬ", `${playFn}('normal')`, "syncV6BuyCost()")}
    ${v6BonusBarHTML(playFn)}
  `;
  const init = Array.from({ length: 30 }, () => Math.floor(Math.random() * syms.length));
  drawPAGridV6(init, [], syms);
}

function drawPAGridV6(grid, hitIdx = [], syms = window._paSyms) {
  const el = document.getElementById("paGrid");
  if (!el) return;
  const hitSet = new Set(hitIdx);
  el.innerHTML = grid.map((s, i) => `<div class="slot-tile ${hitSet.has(i) ? 'hit' : ''}">${syms[s] || "⭐"}</div>`).join("");
}

async function runPASlotCallV6(gameId, endpoint, syms, modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? bet * 50 : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  if (state.isDemo) {
    if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    v6SlotBusy = true; setBtnDisabled("playBtn", true);
    deductBetNow(cost);
    drawPAGridV6(Array.from({ length: 30 }, () => Math.floor(Math.random() * syms.length)), [], syms);
    await v6Sleep(220);
    const mult = mode === "buy" ? +(14 + Math.random() * 80).toFixed(2) : (Math.random() < 0.35 ? +(1 + Math.random() * 6).toFixed(2) : 0);
    const win = capDemoWin(+(bet * mult).toFixed(2));
    if (win > 0) applyBalance(getBal() + win);
    showOutcome("gameResult", cost, win, `${mult}× (ДЕМО)`, gameId);
    pushGameHistory(gameId, `${mult}×`, win > 0 ? "win" : "lose");
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
    return;
  }

  v6SlotBusy = true; setBtnDisabled("playBtn", true);
  try {
    const data = await apiFetch(endpoint, { method: "POST", body: JSON.stringify({ bet, mode }) });
    const statusLbl = document.getElementById("paStatusLbl");
    const bombsEl = document.getElementById("paBombs");

    const playOne = async (sp, tag) => {
      if (!sp || !sp.initial_grid) return;
      drawPAGridV6(sp.initial_grid, [], syms);
      if (bombsEl) bombsEl.innerHTML = (sp.bombs || []).map(b => `<span class="bomb-chip">${gameId === "zeus" ? "⚡" : "💣"} ${b}×</span>`).join("");
      await v6Sleep(150);
      for (let i = 0; i < (sp.steps || []).length; i++) {
        const st = sp.steps[i];
        if (statusLbl) statusLbl.textContent = `${tag}Каскад ${i + 1} • +${st.step_mult}×`;
        drawPAGridV6(i === 0 ? sp.initial_grid : sp.steps[i - 1].next_grid, st.exploded, syms);
        playSFX("win");
        await v6Sleep(220);
        drawPAGridV6(st.next_grid, [], syms);
        await v6Sleep(140);
      }
      if (sp.bomb_mult > 0 && sp.base_mult > 0) {
        const gTxt = sp.global_mult ? `Глобал ${sp.global_mult}×` : `Бомбы ×${sp.bomb_mult}`;
        spawnFloatTag("paBoard", `${gTxt} → ${sp.total_mult}×`);
        await v6Sleep(240);
      }
    };

    if (data.base_spin && (data.base_spin.steps || []).length) {
      await playOne(data.base_spin, "");
    } else if (data.base_spin) {
      drawPAGridV6(data.base_spin.initial_grid, [], syms);
    }

    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("paFsBanner");
      const fc = document.getElementById("paFsCounter");
      if (fb) fb.classList.add("show");
      showToast(`🎁 БОНУСКА: ${data.free_spins.length} FREE SPINS!`, "success");
      for (let i = 0; i < data.free_spins.length; i++) {
        const fs = data.free_spins[i];
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length}` + (fs.global_mult ? ` • ⚡${fs.global_mult}×` : "");
        await playOne(fs, `FS ${i + 1}: `);
      }
      if (fb) fb.classList.remove("show");
    }

    applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("paBoard", gameId === "zeus" ? "ZEUS MEGA WIN!" : "SWEET BIG WIN!", data.win);
    if (statusLbl) statusLbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Нет совпадений";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}`, gameId);
    pushGameHistory(gameId, `${data.multiplier}×`, data.win > 0 ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
  }
}

function playSweetBonanzaV6(m) {
  runPASlotCallV6("sweetbonanza", "/api/play/sweetbonanza", ["🍌","🍇","🍉","🍑","🍎","🍬","🍏","🟣","❤️"], m);
}
function playZeusV6(m) {
  runPASlotCallV6("zeus", "/api/play/zeus", ["💎","🔷","🟢","🟡","🔴","🏺","💍","⏳","👑"], m);
}

// ==================== 4. THE DOG HOUSE 5×3 (20 LINES + STICKY WILD 2x/3x) ====================

const DOG_SYMS = ["10", "J", "Q", "K", "🦴", "📿", "🐶", "🌭", "🐕", "🏠"];

function renderDogHouseV6(box, histHtml) {
  box.innerHTML = `
    ${histHtml}
    <div class="fs-banner" id="dhFsBanner"><span>🏠 FREE SPINS (Липкие Wild 2×/3×)</span><span id="dhFsCounter">1 / 9</span></div>
    <div class="sr-board" id="dhBoard">
      <div class="sr-hud">
        <span>The Dog House • 20 линий</span>
        <span class="sr-cascade-pill" id="dhStatusLbl">Готов</span>
      </div>
      <div class="slot53-grid" id="dhGrid"></div>
    </div>
    ${betControlsHTML("КРУТИТЬ DOG HOUSE", "playDogHouseV6('normal')", "syncV6BuyCost()")}
    ${v6BonusBarHTML("playDogHouseV6")}
  `;
  drawDogGridV6(Array.from({ length: 15 }, () => Math.floor(Math.random() * 9)), new Array(15).fill(0), []);
}

function drawDogGridV6(grid, wilds, winCells) {
  const el = document.getElementById("dhGrid");
  if (!el) return;
  const winSet = new Set(winCells || []);
  el.innerHTML = grid.map((sym, i) => {
    const wm = (wilds && wilds[i]) || 0;
    const isW = sym === 9 || wm > 0;
    return `<div class="slot-tile ${isW ? 'wild-sticky' : ''} ${winSet.has(i) ? 'hit' : ''}">
      <span>${DOG_SYMS[sym] || "🐶"}</span>
      ${wm > 0 ? `<span class="wild-x">${wm}×</span>` : ""}
    </div>`;
  }).join("");
}

async function playDogHouseV6(modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? bet * 50 : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  if (state.isDemo) {
    if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    v6SlotBusy = true; setBtnDisabled("playBtn", true);
    deductBetNow(cost);
    drawDogGridV6(Array.from({ length: 15 }, () => Math.floor(Math.random() * 10)), new Array(15).fill(0), []);
    await v6Sleep(220);
    const mult = mode === "buy" ? +(15 + Math.random() * 70).toFixed(2) : (Math.random() < 0.36 ? +(0.8 + Math.random() * 5).toFixed(2) : 0);
    const win = capDemoWin(+(bet * mult).toFixed(2));
    if (win > 0) applyBalance(getBal() + win);
    showOutcome("gameResult", cost, win, `${mult}× (ДЕМО)`, "doghouse");
    pushGameHistory("doghouse", `${mult}×`, win > 0 ? "win" : "lose");
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
    return;
  }

  v6SlotBusy = true; setBtnDisabled("playBtn", true);
  try {
    const data = await apiFetch("/api/play/doghouse", { method: "POST", body: JSON.stringify({ bet, mode }) });
    const lbl = document.getElementById("dhStatusLbl");
    if (data.base_spin) {
      drawDogGridV6(data.base_spin.grid, data.base_spin.wild_mults, data.base_spin.win_cells);
      await v6Sleep(210);
    }
    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("dhFsBanner");
      const fc = document.getElementById("dhFsCounter");
      if (fb) fb.classList.add("show");
      showToast("🏠 БОНУСКА DOG HOUSE: 9 FREE SPINS С ЛИПКИМИ WILD!", "success");
      for (let i = 0; i < data.free_spins.length; i++) {
        const fs = data.free_spins[i];
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length}`;
        drawDogGridV6(fs.grid, fs.wild_mults, fs.win_cells);
        if (fs.mult > 0) { playSFX("win"); spawnFloatTag("dhBoard", `+${fs.mult}×`); }
        await v6Sleep(280);
      }
      if (fb) fb.classList.remove("show");
    }
    applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("dhBoard", "DOG HOUSE BIG WIN!", data.win);
    if (lbl) lbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Мимо";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}`, "doghouse");
    pushGameHistory("doghouse", `${data.multiplier}×`, data.win > 0 ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
  }
}

// ==================== 5. SHARED MULTIPLAYER CRASH (2 SIMULTANEOUS BETS + 60FPS INTERPOLATION) ====================

let mpCrashLastState = null;
let mpCrashSyncPerf = 0;
let mpCrashFeedKey = "";
let mpCrashHistKey = "";

function renderMPCrashV6(box, histHtml) {
  mpCrashLastState = null;
  mpCrashFeedKey = "";
  mpCrashHistKey = "";
  box.innerHTML = `
    <div class="history-strip" id="mpCrashHist"></div>
    <div class="crash-canvas-wrap">
      <canvas id="crashCanvas" width="460" height="190"></canvas>
      <div class="crash-overlay">
        <div class="crash-mult" id="mpCrashMult">1.00×</div>
        <div class="crash-sub" id="mpCrashSub">Подключение к общему раунду...</div>
      </div>
    </div>
    <div class="dual-crash-grid">
      <div class="crash-slot-card" id="csCard1">
        <div class="crash-slot-title"><span>СТАВКА #1</span><span id="csStatus1">Готов</span></div>
        <div class="crash-slot-inputs">
          <input type="number" id="csBet1" value="1" min="0.1" step="0.5" placeholder="Ставка $">
          <input type="number" id="csAuto1" value="2.0" min="0" step="0.1" placeholder="Авто ×">
        </div>
        <button class="action-btn" id="csBtn1" onclick="handleMPCrashBtn(1)">СТАВКА #1</button>
      </div>
      <div class="crash-slot-card" id="csCard2">
        <div class="crash-slot-title"><span>СТАВКА #2</span><span id="csStatus2">Готов</span></div>
        <div class="crash-slot-inputs">
          <input type="number" id="csBet2" value="1" min="0.1" step="0.5" placeholder="Ставка $">
          <input type="number" id="csAuto2" value="5.0" min="0" step="0.1" placeholder="Авто ×">
        </div>
        <button class="action-btn primary" id="csBtn2" onclick="handleMPCrashBtn(2)">СТАВКА #2</button>
      </div>
    </div>
    <div class="section-title"><span>ЖИВЫЕ СТАВКИ В РАУНДЕ</span><span id="mpCrashPlayers">0</span></div>
    <div class="mp-feed" id="mpCrashFeed"><div style="color:var(--muted);font-size:11.5px;">Ожидание ставок...</div></div>
  `;
  pollMPCrashState();
  v6PollTimer = setInterval(pollMPCrashState, 250);
  startMPCrashRaf();
}

function startMPCrashRaf() {
  if (v6RafId) cancelAnimationFrame(v6RafId);
  const frame = () => {
    if (state.currentGame !== "crash") { v6RafId = null; return; }
    const st = mpCrashLastState;
    if (st) {
      const dtSec = Math.max(0, (performance.now() - mpCrashSyncPerf) / 1000);
      const multEl = document.getElementById("mpCrashMult");
      const subEl = document.getElementById("mpCrashSub");
      let liveMult = Number(st.mult) || 1.0;

      if (st.phase === "betting") {
        const rem = Math.max(0, (st.time_left_ms || 0) / 1000 - dtSec);
        if (multEl) { multEl.textContent = `${rem.toFixed(1)}s`; multEl.style.color = "var(--gold)"; }
        if (subEl) subEl.textContent = `Раунд #${st.round_id} • Приём ставок (2 слота)`;
        liveMult = 1.0;
      } else if (st.phase === "flying") {
        const speed = Number(st.crash_speed) || 0.085;
        const baseElapsed = Number(st.elapsed) || 0;
        liveMult = Math.max(liveMult, Math.exp(speed * (baseElapsed + dtSec)));
        if (multEl) { multEl.textContent = `${liveMult.toFixed(2)}×`; multEl.style.color = "#00e701"; }
        if (subEl) subEl.textContent = `Раунд #${st.round_id} • ПОЛЁТ (общий для всех)`;

        // Live 60fps cashout button amount update
        [1, 2].forEach(slot => {
          const b = st.my_bets && st.my_bets[String(slot)];
          if (b && !b.cashed_out && !b.lost) {
            const btn = document.getElementById(`csBtn${slot}`);
            if (btn) btn.textContent = `ЗАБРАТЬ $${(b.bet * liveMult).toFixed(2)}`;
          }
        });
      } else {
        const rem = Math.max(0, (st.time_left_ms || 0) / 1000 - dtSec);
        liveMult = Number(st.crash_point || st.mult) || 1.0;
        if (multEl) { multEl.textContent = `💥 ${liveMult.toFixed(2)}×`; multEl.style.color = "#f43f5e"; }
        if (subEl) subEl.textContent = `КРАШ! Новый раунд через ${rem.toFixed(1)}s`;
      }

      if (typeof drawCrashGraph === "function") {
        drawCrashGraph(liveMult, st.phase === "crashed");
      }
    }
    v6RafId = requestAnimationFrame(frame);
  };
  v6RafId = requestAnimationFrame(frame);
}

async function pollMPCrashState() {
  if (state.currentGame !== "crash" || v6PollBusy) return;
  v6PollBusy = true;
  try {
    const st = await apiFetch("/api/mp/crash/state");
    if (state.currentGame !== "crash") return;
    mpCrashLastState = st;
    mpCrashSyncPerf = performance.now();

    const histEl = document.getElementById("mpCrashHist");
    if (histEl && st.history) {
      const hKey = st.history.join(",");
      if (hKey !== mpCrashHistKey) {
        mpCrashHistKey = hKey;
        histEl.innerHTML = st.history.map(v => `<span class="hist-pill ${v >= 2 ? 'win' : 'lose'}">${Number(v).toFixed(2)}×</span>`).join("");
      }
    }

    // Update Slot 1 & Slot 2 cards independently
    [1, 2].forEach(slot => {
      const b = st.my_bets && st.my_bets[String(slot)];
      const card = document.getElementById(`csCard${slot}`);
      const btn = document.getElementById(`csBtn${slot}`);
      const stLbl = document.getElementById(`csStatus${slot}`);
      if (!btn || !stLbl || !card) return;
      if (b && !b.cashed_out && !b.lost) {
        card.classList.add("active-bet");
        if (st.phase === "flying") {
          btn.className = "action-btn success";
          btn.disabled = false;
          stLbl.textContent = `В игре ($${b.bet})`;
        } else {
          btn.textContent = `ПРИНЯТА ($${b.bet})`;
          btn.className = "action-btn";
          btn.disabled = true;
          stLbl.textContent = "Ожидание старта";
        }
      } else if (b && b.cashed_out) {
        card.classList.remove("active-bet");
        btn.textContent = `+$${Number(b.win).toFixed(2)} (${b.cashout_mult}×)`;
        btn.className = "action-btn";
        btn.disabled = true;
        stLbl.textContent = "Забрано ✓";
      } else {
        card.classList.remove("active-bet");
        btn.textContent = st.phase === "betting" ? `СТАВКА #${slot}` : "ЖДИТЕ РАУНД";
        btn.className = slot === 1 ? "action-btn" : "action-btn primary";
        btn.disabled = st.phase !== "betting";
        stLbl.textContent = b && b.lost ? "Сгорела 💥" : "Готов";
      }
    });

    const cntEl = document.getElementById("mpCrashPlayers");
    const feedEl = document.getElementById("mpCrashFeed");
    if (cntEl) cntEl.textContent = String(st.players_cnt || 0);
    if (feedEl) {
      const fKey = JSON.stringify(st.bets || []);
      if (fKey !== mpCrashFeedKey) {
        mpCrashFeedKey = fKey;
        if (!st.bets || !st.bets.length) {
          feedEl.innerHTML = `<div style="color:var(--muted);font-size:11.5px;">Ставок в раунде пока нет — будьте первым!</div>`;
        } else {
          feedEl.innerHTML = st.bets.map(b => {
            const badge = b.cashed_out
              ? `<span style="color:#00e701;font-family:var(--font-mono);">+${b.win.toFixed(2)}$ (${b.cashout_mult}×)</span>`
              : (b.lost ? `<span style="color:#f43f5e;">💥</span>` : `<span style="color:var(--gold);">$${b.bet.toFixed(2)}</span>`);
            return `<div class="mp-feed-row"><span><b>${escHtml(b.username)}</b> <small style="color:var(--muted);">#${b.slot}</small></span>${badge}</div>`;
          }).join("");
        }
      }
    }
  } catch {}
  finally {
    v6PollBusy = false;
  }
}

async function handleMPCrashBtn(slot) {
  if (state.isDemo) {
    showToast("Общий Краш работает на реальный баланс (выключите ДЕМО)", "warn");
    return;
  }
  const st = mpCrashLastState;
  const myB = st && st.my_bets && st.my_bets[String(slot)];
  if (myB && !myB.cashed_out && !myB.lost && st.phase === "flying") {
    try {
      const res = await apiFetch("/api/mp/crash/cashout", { method: "POST", body: JSON.stringify({ slot }) });
      applyBalance(res.balance);
      playSFX("win");
      haptic("medium");
      showToast(`Ставка #${slot}: +$${res.win.toFixed(2)} (${res.multiplier}×)!`, "success");
      pollMPCrashState();
    } catch (e) { showToast(e.message, "error"); }
    return;
  }
  const bet = parseFloat((document.getElementById(`csBet${slot}`) || {}).value || "0");
  const auto = parseFloat((document.getElementById(`csAuto${slot}`) || {}).value || "0") || 0;
  if (!bet || bet <= 0) { showToast("Введите корректную ставку", "error"); return; }
  try {
    const res = await apiFetch("/api/mp/crash/bet", { method: "POST", body: JSON.stringify({ bet, slot, auto_cashout: auto }) });
    applyBalance(res.balance);
    haptic("light");
    showToast(`Ставка #${slot} ($${bet.toFixed(2)}) принята!`, "success");
    pollMPCrashState();
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 6. FIXED & SMOOTH 60FPS PLINKO (8–16 ROWS + PARABOLIC PHYSICS + TURBO) ====================

const PLINKO_V6_BUCKETS = {
  8:  { low: [4,1.8,1.1,0.85,0.6,0.85,1.1,1.8,4], medium: [10,3,1.4,0.6,0.35,0.6,1.4,3,10], high: [22,4.5,1.3,0.3,0.2,0.3,1.3,4.5,22] },
  10: { low: [7,2.6,1.4,1.1,0.85,0.55,0.85,1.1,1.4,2.6,7], medium: [20,5,2,1.3,0.55,0.35,0.55,1.3,2,5,20], high: [60,9,2.9,0.9,0.3,0.2,0.3,0.9,2.9,9,60] },
  12: { low: [9.5,3,1.6,1.3,1.1,0.9,0.5,0.9,1.1,1.3,1.6,3,9.5], medium: [30,10,4,2,1.1,0.5,0.3,0.5,1.1,2,4,10,30], high: [140,22,7.5,2,0.7,0.2,0.2,0.2,0.7,2,7.5,22,140] },
  14: { low: [12,4,1.9,1.4,1.2,1,0.85,0.5,0.85,1,1.2,1.4,1.9,4,12], medium: [48,13,6.2,3.6,1.7,1,0.5,0.25,0.5,1,1.7,3.6,6.2,13,48], high: [320,48,15,4.8,1.7,0.4,0.2,0.2,0.2,0.4,1.7,4.8,15,48,320] },
  16: { low: [15,8,2,1.4,1.3,1.1,1,0.9,0.5,0.9,1,1.1,1.3,1.4,2,8,15], medium: [95,36,9.5,4.8,2.8,1.4,1,0.45,0.25,0.45,1,1.4,2.8,4.8,9.5,36,95], high: [750,105,23,8.2,3.6,1.8,0.3,0.2,0.2,0.2,0.3,1.8,3.6,8.2,23,105,750] }
};

const plinkoV6Engine = {
  rafId: null,
  activeBalls: [],
  pegPulses: new Map(),
  busy: false
};

function plinkoV6StopAnim() {
  if (plinkoV6Engine.rafId) {
    cancelAnimationFrame(plinkoV6Engine.rafId);
    plinkoV6Engine.rafId = null;
  }
  plinkoV6Engine.activeBalls = [];
  plinkoV6Engine.pegPulses.clear();
  plinkoV6Engine.busy = false;
}

function renderPlinkoV6(box, histHtml) {
  window._pv6Rows = PLINKO_V6_BUCKETS[window._pv6Rows] ? window._pv6Rows : 8;
  window._pv6Risk = window._pv6Risk || "medium";
  window._pv6Turbo = !!window._pv6Turbo;
  window._pv6BallsCnt = window._pv6BallsCnt || 1;
  plinkoV6StopAnim();

  box.innerHTML = `
    ${histHtml}
    <div class="choice-group">
      <button class="choice-btn ${window._pv6Rows===8&&window._pv6Risk==='low'?'selected':''}" id="pv6-small" onclick="setPlinkoPresetV6(8,'low')">Small (8)</button>
      <button class="choice-btn ${window._pv6Rows===12&&window._pv6Risk==='medium'?'selected':''}" id="pv6-mid" onclick="setPlinkoPresetV6(12,'medium')">Classic (12)</button>
      <button class="choice-btn ${window._pv6Rows===16&&window._pv6Risk==='high'?'selected':''}" id="pv6-big" onclick="setPlinkoPresetV6(16,'high')">Big (16•800×)</button>
    </div>
    <div class="choice-group">
      ${[8,10,12,14,16].map(r => `<button class="choice-btn ${window._pv6Rows===r?'selected':''}" id="pv6r-${r}" onclick="setPlinkoRowsV6(${r})">${r} рядов</button>`).join("")}
    </div>
    <div class="choice-group">
      <button class="choice-btn ${window._pv6Risk==='low'?'selected':''}" id="pv6k-low" onclick="setPlinkoRiskV6('low')">Низкий</button>
      <button class="choice-btn ${window._pv6Risk==='medium'?'selected':''}" id="pv6k-medium" onclick="setPlinkoRiskV6('medium')">Средний</button>
      <button class="choice-btn ${window._pv6Risk==='high'?'selected':''}" id="pv6k-high" onclick="setPlinkoRiskV6('high')">Высокий</button>
      <button class="choice-btn ${window._pv6Turbo?'selected':''}" id="pv6-turbo" onclick="togglePlinkoTurboV6()">⚡ TURBO</button>
    </div>
    <div class="plinko-wrap">
      <canvas id="plinkoCanvasV6"></canvas>
      <div class="plinko-buckets-dyn" id="plinkoBucketsV6"></div>
    </div>
    <div class="bet-row">
      <div class="bet-label"><span>Шариков (1–50)</span><span id="pv6BallsLbl">${window._pv6BallsCnt} шт.</span></div>
      <div class="plinko-balls-row">
        <input type="number" id="pv6Balls" value="${window._pv6BallsCnt}" min="1" max="50" oninput="window._pv6BallsCnt=Math.max(1,Math.min(50,parseInt(this.value||'1',10)||1));document.getElementById('pv6BallsLbl').textContent=this.value+' шт.'">
        <button class="chip-btn" onclick="setPv6Balls(1)">1</button>
        <button class="chip-btn" onclick="setPv6Balls(5)">5</button>
        <button class="chip-btn" onclick="setPv6Balls(10)">10</button>
        <button class="chip-btn" onclick="setPv6Balls(25)">25</button>
      </div>
    </div>
    ${betControlsHTML("БРОСИТЬ ШАРИКИ", "playPlinkoV6()")}
  `;
  renderPlinkoBucketsV6();
  drawPlinkoCanvasV6(performance.now());
}

function syncPlinkoSelectionUI() {
  const r = window._pv6Rows || 8;
  const rk = window._pv6Risk || "medium";
  [8,10,12,14,16].forEach(x => { const b = document.getElementById(`pv6r-${x}`); if (b) b.classList.toggle("selected", x === r); });
  ["low","medium","high"].forEach(x => { const b = document.getElementById(`pv6k-${x}`); if (b) b.classList.toggle("selected", x === rk); });
  const sm = document.getElementById("pv6-small");
  const md = document.getElementById("pv6-mid");
  const bg = document.getElementById("pv6-big");
  if (sm) sm.classList.toggle("selected", r === 8 && rk === "low");
  if (md) md.classList.toggle("selected", r === 12 && rk === "medium");
  if (bg) bg.classList.toggle("selected", r === 16 && rk === "high");
}

function setPv6Balls(n) {
  window._pv6BallsCnt = n;
  const i = document.getElementById("pv6Balls");
  if (i) i.value = n;
  const l = document.getElementById("pv6BallsLbl");
  if (l) l.textContent = n + " шт.";
}

function setPlinkoPresetV6(rows, risk) {
  if (plinkoV6Engine.busy) return;
  window._pv6Rows = rows;
  window._pv6Risk = risk;
  syncPlinkoSelectionUI();
  renderPlinkoBucketsV6();
  drawPlinkoCanvasV6(performance.now());
}

function setPlinkoRowsV6(r) {
  if (plinkoV6Engine.busy) return;
  window._pv6Rows = r;
  syncPlinkoSelectionUI();
  renderPlinkoBucketsV6();
  drawPlinkoCanvasV6(performance.now());
}

function setPlinkoRiskV6(rk) {
  if (plinkoV6Engine.busy) return;
  window._pv6Risk = rk;
  syncPlinkoSelectionUI();
  renderPlinkoBucketsV6();
  drawPlinkoCanvasV6(performance.now());
}

function togglePlinkoTurboV6() {
  window._pv6Turbo = !window._pv6Turbo;
  const b = document.getElementById("pv6-turbo");
  if (b) b.classList.toggle("selected", window._pv6Turbo);
  haptic("light");
}

function getPlinkoLayout(W, H, rows) {
  const topY = 20;
  const botY = H - 14;
  const stepY = (botY - topY) / rows;
  const maxPegsBottom = rows + 2;
  const dx = Math.min(28, (W - 24) / (maxPegsBottom - 0.5));
  return { topY, botY, stepY, dx };
}

function renderPlinkoBucketsV6() {
  const rows = window._pv6Rows || 8;
  const risk = window._pv6Risk || "medium";
  const buckets = (PLINKO_V6_BUCKETS[rows] || PLINKO_V6_BUCKETS[8])[risk] || PLINKO_V6_BUCKETS[8].medium;
  const bEl = document.getElementById("plinkoBucketsV6");
  if (!bEl) return;
  const compact = buckets.length >= 13 ? " compact" : "";
  bEl.style.gridTemplateColumns = `repeat(${buckets.length}, minmax(0, 1fr))`;
  bEl.innerHTML = buckets.map((m, i) => {
    const bg = m >= 10 ? "#e11d48" : (m >= 2 ? "#f59e0b" : (m >= 1 ? "#10b981" : "#334155"));
    const label = m >= 100 ? String(m) : (buckets.length >= 15 && m < 1 ? String(m) : `${m}×`);
    return `<div class="plinko-b${compact}" id="pv6b-${i}" style="background:${bg};color:#fff;">${label}</div>`;
  }).join("");
}

function triggerPlinkoBucketHit(bucketIdx) {
  const b = document.getElementById(`pv6b-${bucketIdx}`);
  if (!b) return;
  b.classList.remove("hit");
  void b.offsetWidth;
  b.classList.add("hit");
  safeTimeout(() => b.classList.remove("hit"), 260);
}

function normalizePlinkoPath(rawPath, rows, bucket) {
  const safeBucket = Math.max(0, Math.min(rows, Number.isFinite(Number(bucket)) ? Math.round(Number(bucket)) : Math.floor(rows / 2)));
  if (Array.isArray(rawPath) && rawPath.length === rows) {
    const converted = rawPath.map(v => (v === 1 || v === "1" || v === "R" || v === "r" || v === "right" || v === true) ? 1 : 0);
    const sum = converted.reduce((a, b) => a + b, 0);
    if (sum === safeBucket) return converted;
  }
  // Synthesize a valid shuffled binomial path of length `rows` landing exactly in `safeBucket`
  const arr = [];
  for (let i = 0; i < rows; i++) arr.push(i < safeBucket ? 1 : 0);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}

function normalizePlinkoResponse(data, requestedRows, risk) {
  const bTable = PLINKO_V6_BUCKETS[requestedRows] || PLINKO_V6_BUCKETS[8];
  const mults = bTable[risk] || bTable.medium;
  let rawDrops = [];
  if (Array.isArray(data.drops) && data.drops.length > 0) {
    rawDrops = data.drops;
  } else if (typeof data.bucket === "number" || Array.isArray(data.path)) {
    rawDrops = [{
      path: data.path,
      bucket: typeof data.bucket === "number" ? data.bucket : 0,
      multiplier: data.multiplier,
      win: data.win
    }];
  }
  // If server returned a different row count than requested, align visually to server's row count if valid
  let actualRows = requestedRows;
  if (typeof data.rows === "number" && PLINKO_V6_BUCKETS[data.rows]) {
    actualRows = data.rows;
  } else if (rawDrops.length && Array.isArray(rawDrops[0].path) && PLINKO_V6_BUCKETS[rawDrops[0].path.length]) {
    actualRows = rawDrops[0].path.length;
  }

  const normalized = rawDrops.map(d => {
    const b = Math.max(0, Math.min(actualRows, Number.isFinite(Number(d.bucket)) ? Math.round(Number(d.bucket)) : 0));
    const path = normalizePlinkoPath(d.path, actualRows, b);
    const m = typeof d.multiplier === "number" ? d.multiplier : (mults[b] || 0);
    return { path, bucket: b, multiplier: m, win: Number(d.win) || 0 };
  });
  return { drops: normalized, rows: actualRows };
}

function drawPlinkoCanvasV6(now) {
  const c = document.getElementById("plinkoCanvasV6");
  const setup = setupHiDPICanvas(c, 256);
  if (!setup) return;
  const { ctx, W, H } = setup;
  const rows = window._pv6Rows || 8;
  const { topY, stepY, dx } = getPlinkoLayout(W, H, rows);

  ctx.clearRect(0, 0, W, H);

  // Subtle radial backdrop
  const bg = ctx.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.5, W * 0.6);
  bg.addColorStop(0, "rgba(79,70,229,0.12)");
  bg.addColorStop(1, "rgba(15,23,42,0)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const pegR = rows >= 14 ? 2.6 : (rows >= 12 ? 3.1 : 3.6);

  // Draw pegs + hit ripples
  for (let r = 0; r < rows; r++) {
    const pegs = r + 3;
    const rowW = (pegs - 1) * dx;
    const startX = (W - rowW) / 2;
    const y = topY + r * stepY;
    for (let p = 0; p < pegs; p++) {
      const x = startX + p * dx;
      const key = `${r}_${p}`;
      const pulseT = plinkoV6Engine.pegPulses.get(key);
      if (pulseT !== undefined) {
        const age = now - pulseT;
        if (age < 260) {
          const prog = age / 260;
          ctx.beginPath();
          ctx.arc(x, y, pegR + prog * 7, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(0, 231, 1, ${(1 - prog) * 0.7})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else {
          plinkoV6Engine.pegPulses.delete(key);
        }
      }
      ctx.beginPath();
      ctx.arc(x, y, pegR, 0, Math.PI * 2);
      ctx.fillStyle = pulseT !== undefined && (now - pulseT) < 160 ? "#fef08a" : "#cbd5e1";
      ctx.fill();
    }
  }

  // Draw animated balls with smooth parabolic arcs between rows
  const ballR = rows >= 14 ? 4.4 : (rows >= 12 ? 5.2 : 6.0);
  for (let i = 0; i < plinkoV6Engine.activeBalls.length; i++) {
    const b = plinkoV6Engine.activeBalls[i];
    if (now < b.startTime) continue;
    const elapsed = now - b.startTime;
    const stepF = elapsed / b.msPerRow;
    if (stepF >= b.rows) continue;

    const curRow = Math.floor(stepF);
    const localT = stepF - curRow;

    // Trigger peg glow when crossing a row boundary
    if (curRow > b.lastPegRow && curRow < b.rows) {
      b.lastPegRow = curRow;
      let sumSoFar = 0;
      for (let k = 0; k < curRow; k++) sumSoFar += b.path[k];
      const pegIdx = sumSoFar + 1; // aligns with pegs = curRow + 3
      plinkoV6Engine.pegPulses.set(`${curRow}_${pegIdx}`, now);
    }

    const x0 = W / 2 + (b.cumSum[curRow] - curRow / 2) * dx;
    const x1 = W / 2 + (b.cumSum[curRow + 1] - (curRow + 1) / 2) * dx;
    const y0 = topY + curRow * stepY;
    const y1 = topY + (curRow + 1) * stepY;

    // Smooth ease-in-out horizontally + gentle gravity bounce arc vertically
    const easeX = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
    const arcLift = Math.sin(localT * Math.PI) * Math.min(7, stepY * 0.28);
    const bx = x0 + (x1 - x0) * easeX;
    const by = y0 + (y1 - y0) * (localT * localT * 0.65 + localT * 0.35) - arcLift;

    // Soft glow
    ctx.beginPath();
    ctx.arc(bx, by, ballR + 3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 231, 1, 0.24)";
    ctx.fill();

    // Ball body
    const g = ctx.createRadialGradient(bx - ballR * 0.3, by - ballR * 0.3, 1, bx, by, ballR);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.35, "#4ade80");
    g.addColorStop(1, "#00c805");
    ctx.beginPath();
    ctx.arc(bx, by, ballR, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

function runPlinkoAnimationV6(drops, rows, turbo) {
  return new Promise(resolve => {
    const now = performance.now();
    const msPerRow = turbo ? 26 : (rows >= 14 ? 58 : 74);
    const staggerMs = turbo ? 14 : Math.max(24, Math.min(65, 360 / Math.max(1, drops.length)));
    const visualDrops = drops.slice(0, 24);

    plinkoV6Engine.activeBalls = visualDrops.map((d, idx) => {
      const cumSum = [0];
      let s = 0;
      for (let k = 0; k < rows; k++) {
        s += d.path[k];
        cumSum.push(s);
      }
      return {
        path: d.path,
        cumSum,
        bucket: d.bucket,
        rows,
        msPerRow,
        startTime: now + idx * staggerMs,
        lastPegRow: -1,
        landed: false
      };
    });

    const tick = (t) => {
      if (state.currentGame !== "plinko") {
        plinkoV6StopAnim();
        resolve();
        return;
      }
      let remaining = 0;
      for (let i = 0; i < plinkoV6Engine.activeBalls.length; i++) {
        const b = plinkoV6Engine.activeBalls[i];
        if (!b.landed) {
          if (t >= b.startTime + b.rows * b.msPerRow) {
            b.landed = true;
            triggerPlinkoBucketHit(b.bucket);
            if (!turbo && i < 6) playSFX("tick");
          } else {
            remaining++;
          }
        }
      }
      drawPlinkoCanvasV6(t);
      if (remaining > 0 || plinkoV6Engine.pegPulses.size > 0) {
        if (remaining > 0) {
          plinkoV6Engine.rafId = requestAnimationFrame(tick);
        } else {
          // One final clean frame after all balls land
          plinkoV6Engine.activeBalls = [];
          drawPlinkoCanvasV6(t + 300);
          plinkoV6Engine.rafId = null;
          resolve();
        }
      } else {
        plinkoV6Engine.activeBalls = [];
        plinkoV6Engine.rafId = null;
        resolve();
      }
    };
    plinkoV6Engine.rafId = requestAnimationFrame(tick);
  });
}

async function playPlinkoV6() {
  if (plinkoV6Engine.busy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  let rows = window._pv6Rows || 8;
  const risk = window._pv6Risk || "medium";
  const balls = Math.max(1, Math.min(50, parseInt((document.getElementById("pv6Balls") || {}).value || "1", 10) || 1));
  const totalBet = +(bet * balls).toFixed(2);

  plinkoV6Engine.busy = true;
  setBtnDisabled("playBtn", true);
  try {
    let drops, totalWin, newBal;
    if (state.isDemo) {
      if (totalBet > getBal()) {
        showToast("Недостаточно демо-средств", "error");
        return;
      }
      deductBetNow(totalBet);
      const bCfg = (PLINKO_V6_BUCKETS[rows] || PLINKO_V6_BUCKETS[8])[risk];
      drops = [];
      totalWin = 0;
      for (let i = 0; i < balls; i++) {
        let bucket = 0;
        const path = [];
        for (let s = 0; s < rows; s++) {
          const d = Math.random() < 0.5 ? 0 : 1;
          path.push(d);
          bucket += d;
        }
        const mult = bCfg[bucket];
        const w = +(bet * mult).toFixed(2);
        totalWin += w;
        drops.push({ path, bucket, multiplier: mult, win: w });
      }
      totalWin = capDemoWin(+totalWin.toFixed(2));
      newBal = +(getBal() + totalWin).toFixed(2);
    } else {
      const data = await apiFetch("/api/play/plinko", {
        method: "POST",
        body: JSON.stringify({ bet, risk, rows, balls })
      });
      const norm = normalizePlinkoResponse(data, rows, risk);
      drops = norm.drops;
      if (norm.rows !== rows) {
        rows = norm.rows;
        window._pv6Rows = rows;
        syncPlinkoSelectionUI();
        renderPlinkoBucketsV6();
      }
      totalWin = Number(data.win) || 0;
      newBal = Number(data.balance);
    }

    if (drops && drops.length > 0) {
      await runPlinkoAnimationV6(drops, rows, !!window._pv6Turbo);
    }
    if (Number.isFinite(newBal)) applyBalance(newBal);
    const effM = totalBet > 0 ? (totalWin / totalBet).toFixed(2) : "0.00";
    if (totalWin >= totalBet) playSFX("win");
    showOutcome("gameResult", totalBet, totalWin, `${rows} ряд. • ${balls} ш. • ${effM}×`, "plinko");
    pushGameHistory("plinko", `${effM}×`, totalWin >= totalBet ? "win" : "lose");
  } catch (e) {
    showToast(e.message || "Ошибка Плинко", "error");
  } finally {
    plinkoV6Engine.busy = false;
    setBtnDisabled("playBtn", false);
  }
}

// ==================== 7. PENALTY PRO (9 ZONES + 5-SHOT SERIES WITH CASHOUT) ====================

const PEN_MULTS = [1.40, 2.10, 3.15, 5.65, 10.20];
let penV6 = { active: false, bet: 0, step: 0, mult: 1.0, history: [] };

function renderPenaltyProV6(box, histHtml) {
  const saved = !state.isDemo ? state.activePenalty : null;
  penV6 = saved
    ? { active: true, bet: Number(saved.bet) || 1, step: Number(saved.step) || 0, mult: Number(saved.multiplier) || 1.0, history: [...(saved.history || [])] }
    : { active: false, bet: 0, step: 0, mult: 1.0, history: [] };
  const zones = ["↖ Девятка", "⬆ Верх", "↗ Девятка", "⬅ Лево", "🎯 Центр", "➡ Право", "↙ Низ Л", "⬇ Низ", "↘ Низ П"];
  box.innerHTML = `
    ${histHtml}
    <div class="bet-label"><span>Серия из 5 ударов • 9 зон</span><span id="penMultLbl" style="color:var(--volt);">1.00×</span></div>
    <div class="series-dots" id="penDots">${[1,2,3,4,5].map(i => `<div class="series-dot">${i}</div>`).join("")}</div>
    <div class="goal-9" id="penGoal9">
      ${zones.map((z, i) => `<button class="goal-9-btn" id="penZ-${i}" onclick="kickPenaltyV6(${i})">${z}</button>`).join("")}
    </div>
    ${betControlsHTML("НАЧАТЬ СЕРИЮ ПЕНАЛЬТИ", "startPenaltyV6()")}
    <button class="action-btn success" id="penCashBtn" style="display:none;margin-top:8px;" onclick="cashoutPenaltyV6()">ЗАБРАТЬ ВЫИГРЫШ</button>
  `;
  if (saved) {
    const bi = document.getElementById("betInput");
    if (bi) bi.value = penV6.bet;
    updatePenDots();
    const ml = document.getElementById("penMultLbl");
    if (ml) ml.textContent = penV6.step > 0 ? `${penV6.mult}× (след. ${PEN_MULTS[penV6.step] || penV6.mult}×)` : `След. гол: ${PEN_MULTS[0]}×`;
    const cb = document.getElementById("penCashBtn");
    if (cb && penV6.step > 0) {
      cb.style.display = "block";
      cb.textContent = `ЗАБРАТЬ $${Number(saved.potential_win || penV6.bet * penV6.mult).toFixed(2)} (${penV6.mult}×)`;
    }
  }
}

function updatePenDots() {
  const el = document.getElementById("penDots");
  if (!el) return;
  el.innerHTML = [0,1,2,3,4].map(i => {
    const h = penV6.history[i];
    if (!h) return `<div class="series-dot">${PEN_MULTS[i]}×</div>`;
    return `<div class="series-dot ${h.goal ? 'ok' : 'miss'}">${h.goal ? '⚽' : '🧤'}</div>`;
  }).join("");
}

async function startPenaltyV6() {
  const bet = v6SafeBet();
  if (!bet) return;
  if (state.isDemo) {
    if (bet > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    deductBetNow(bet);
    penV6 = { active: true, bet, step: 0, mult: 1.0, history: [] };
    updatePenDots();
    showToast("Выберите любую из 9 зон ворот!", "success");
    return;
  }
  try {
    const d = await apiFetch("/api/play/penalty_series/start", { method: "POST", body: JSON.stringify({ bet }) });
    applyBalance(d.balance);
    penV6 = { active: true, bet, step: 0, mult: 1.0, history: [] };
    state.activePenalty = { bet, step: 0, multiplier: 1.0, history: [], potential_win: bet };
    updatePenDots();
    document.getElementById("penMultLbl").textContent = `След. гол: ${d.next_mult}×`;
    showToast("Серия началась! Бейте по любой из 9 зон", "success");
  } catch (e) { showToast(e.message, "error"); }
}

async function kickPenaltyV6(zone) {
  if (!penV6.active) { showToast("Сначала нажмите «Начать серию»", "warn"); return; }
  for (let i = 0; i < 9; i++) {
    const b = document.getElementById(`penZ-${i}`);
    if (b) b.classList.remove("goal-hit", "keeper-save");
  }
  let res;
  if (state.isDemo) {
    const kCount = penV6.step >= 3 ? 4 : 3;
    const saved = Math.random() < (kCount / 9);
    penV6.history.push({ zone, goal: !saved });
    if (saved) {
      res = { status: "saved", zone, keeper: zone, balance: getBal() };
    } else {
      const m = PEN_MULTS[penV6.step];
      penV6.step++; penV6.mult = m;
      const win = capDemoWin(+(penV6.bet * m).toFixed(2));
      if (penV6.step >= 5) {
        applyBalance(getBal() + win);
        res = { status: "won", zone, multiplier: m, win, balance: getBal() };
      } else {
        res = { status: "goal", zone, step: penV6.step, multiplier: m, next_mult: PEN_MULTS[penV6.step], potential_win: win };
      }
    }
  } else {
    try {
      res = await apiFetch("/api/play/penalty_series/kick", { method: "POST", body: JSON.stringify({ zone }) });
      penV6.history = res.history || penV6.history;
    } catch (e) { showToast(e.message, "error"); return; }
  }

  const btn = document.getElementById(`penZ-${zone}`);
  const cashBtn = document.getElementById("penCashBtn");
  updatePenDots();

  if (res.status === "saved") {
    penV6.active = false;
    if (!state.isDemo) state.activePenalty = null;
    if (btn) btn.classList.add("keeper-save");
    if (cashBtn) cashBtn.style.display = "none";
    playSFX("lose");
    showOutcome("gameResult", penV6.bet, 0, "🧤 Вратарь потащил!", "penalty");
    pushGameHistory("penalty", "🧤", "lose");
  } else if (res.status === "won") {
    penV6.active = false;
    if (!state.isDemo) state.activePenalty = null;
    if (btn) btn.classList.add("goal-hit");
    if (cashBtn) cashBtn.style.display = "none";
    applyBalance(res.balance);
    playSFX("win");
    showOutcome("gameResult", penV6.bet, res.win, `5/5 ГОЛОВ • ${res.multiplier}×`, "penalty");
    pushGameHistory("penalty", `${res.multiplier}×`, "win");
  } else {
    if (btn) btn.classList.add("goal-hit");
    penV6.step = res.step; penV6.mult = res.multiplier;
    if (!state.isDemo) state.activePenalty = { bet: penV6.bet, step: res.step, multiplier: res.multiplier, history: penV6.history, potential_win: res.potential_win };
    document.getElementById("penMultLbl").textContent = `${res.multiplier}× (след. ${res.next_mult}×)`;
    if (cashBtn) {
      cashBtn.style.display = "block";
      cashBtn.textContent = `ЗАБРАТЬ $${Number(res.potential_win).toFixed(2)} (${res.multiplier}×)`;
    }
    playSFX("win");
  }
}

async function cashoutPenaltyV6() {
  if (!penV6.active || penV6.step < 1) return;
  if (state.isDemo) {
    const win = capDemoWin(+(penV6.bet * penV6.mult).toFixed(2));
    applyBalance(getBal() + win);
    penV6.active = false;
    document.getElementById("penCashBtn").style.display = "none";
    showOutcome("gameResult", penV6.bet, win, `Кэшаут ${penV6.mult}×`, "penalty");
    pushGameHistory("penalty", `${penV6.mult}×`, "win");
    return;
  }
  try {
    const res = await apiFetch("/api/play/penalty_series/cashout", { method: "POST" });
    penV6.active = false;
    state.activePenalty = null;
    document.getElementById("penCashBtn").style.display = "none";
    applyBalance(res.balance);
    playSFX("win");
    showOutcome("gameResult", penV6.bet, res.win, `Кэшаут ${res.multiplier}×`, "penalty");
    pushGameHistory("penalty", `${res.multiplier}×`, "win");
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 8. CRYPTO MINES (5×5 TOKENS VS RUGPULLS) ====================

const CRYPTO_ICONS = ["₿", "Ξ", "◎", "💎", "🪙"];
let cmV6 = { active: false, bet: 0, minesCount: 3, revealed: [], mult: 1.0, demoMines: [] };

function renderCryptoMinesV6(box, histHtml) {
  const saved = !state.isDemo ? state.activeCryptoMines : null;
  cmV6 = saved
    ? { active: true, bet: Number(saved.bet) || 1, minesCount: saved.mines_count || 3, revealed: [...(saved.revealed || [])], mult: Number(saved.multiplier) || 1.0, demoMines: [] }
    : { active: false, bet: 0, minesCount: 3, revealed: [], mult: 1.0, demoMines: [] };
  box.innerHTML = `
    ${histHtml}
    <div class="bet-label"><span>Crypto Mines • Рагпулов:</span><span id="cmMultLbl" style="color:var(--volt);">1.00×</span></div>
    <div class="choice-group">
      ${[2,3,5,10,15].map(n => `<button class="choice-btn ${n===3?'selected':''}" id="cmCnt-${n}" onclick="setCMCount(${n})">${n} RUG</button>`).join("")}
    </div>
    <div class="mines-grid" id="cmGrid">
      ${Array.from({ length: 25 }, (_, i) => `<button class="mine-cell" id="cmC-${i}" onclick="revealCM(${i})">?</button>`).join("")}
    </div>
    ${betControlsHTML("СТАРТ CRYPTO MINES", "startCMV6()")}
    <button class="action-btn success" id="cmCashBtn" style="display:none;margin-top:8px;" onclick="cashoutCMV6()">ЗАБРАТЬ</button>
  `;
  if (saved) {
    setCMCount(cmV6.minesCount);
    const bi = document.getElementById("betInput");
    if (bi) bi.value = cmV6.bet;
    cmV6.revealed.forEach(cell => {
      const el = document.getElementById(`cmC-${cell}`);
      if (el) { el.className = "mine-cell safe"; el.textContent = CRYPTO_ICONS[cell % CRYPTO_ICONS.length]; }
    });
    const ml = document.getElementById("cmMultLbl");
    if (ml) ml.textContent = `${cmV6.mult}× (активная игра)`;
    const cb = document.getElementById("cmCashBtn");
    if (cb && cmV6.revealed.length > 0) {
      cb.style.display = "block";
      cb.textContent = `ЗАБРАТЬ $${Number(saved.potential_win || cmV6.bet * cmV6.mult).toFixed(2)} (${cmV6.mult}×)`;
    }
  }
}

function setCMCount(n) {
  cmV6.minesCount = n;
  [1,3,5,10,15].forEach(x => { const b = document.getElementById(`cmCnt-${x}`); if (b) b.classList.toggle("selected", x === n); });
}

async function startCMV6() {
  const bet = v6SafeBet();
  if (!bet) return;
  for (let i = 0; i < 25; i++) {
    const c = document.getElementById(`cmC-${i}`);
    if (c) { c.className = "mine-cell"; c.textContent = "?"; }
  }
  if (state.isDemo) {
    if (bet > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    deductBetNow(bet);
    const pool = Array.from({ length: 25 }, (_, i) => i).sort(() => Math.random() - 0.5);
    cmV6 = { active: true, bet, minesCount: cmV6.minesCount, revealed: [], mult: 1.0, demoMines: pool.slice(0, cmV6.minesCount) };
    showToast("Открывайте крипто-токены!", "success");
    return;
  }
  try {
    const d = await apiFetch("/api/play/cryptomines/start", { method: "POST", body: JSON.stringify({ bet, mines_count: cmV6.minesCount }) });
    applyBalance(d.balance);
    cmV6 = { active: true, bet, minesCount: cmV6.minesCount, revealed: [], mult: 1.0, demoMines: [] };
    state.activeCryptoMines = { bet, mines_count: cmV6.minesCount, revealed: [], multiplier: 1.0, potential_win: bet };
    document.getElementById("cmMultLbl").textContent = `След. ${d.next_mult}×`;
  } catch (e) { showToast(e.message, "error"); }
}

async function revealCM(cell) {
  if (!cmV6.active || cmV6.revealed.includes(cell)) return;
  let d;
  if (state.isDemo) {
    if (cmV6.demoMines.includes(cell)) {
      d = { status: "boom", mines: cmV6.demoMines, balance: getBal() };
    } else {
      cmV6.revealed.push(cell);
      let p = 1;
      for (let i = 0; i < cmV6.revealed.length; i++) p *= (25 - cmV6.minesCount - i) / (25 - i);
      const m = Math.max(1.02, +(0.94 / p).toFixed(2));
      cmV6.mult = m;
      d = { status: "safe", multiplier: m, potential_win: capDemoWin(+(cmV6.bet * m).toFixed(2)) };
    }
  } else {
    try {
      d = await apiFetch("/api/play/cryptomines/reveal", { method: "POST", body: JSON.stringify({ cell }) });
    } catch (e) { showToast(e.message, "error"); return; }
  }

  const el = document.getElementById(`cmC-${cell}`);
  const cashBtn = document.getElementById("cmCashBtn");
  if (d.status === "boom") {
    cmV6.active = false;
    if (!state.isDemo) state.activeCryptoMines = null;
    if (cashBtn) cashBtn.style.display = "none";
    (d.mines || []).forEach(mi => {
      const mEl = document.getElementById(`cmC-${mi}`);
      if (mEl) { mEl.className = mi === cell ? "mine-cell boom" : "mine-cell bomb-reveal"; mEl.textContent = "💀"; }
    });
    playSFX("lose");
    showOutcome("gameResult", cmV6.bet, 0, "RUGPULL! 💀", "cryptomines");
    pushGameHistory("cryptomines", "RUG", "lose");
  } else if (d.status === "won") {
    cmV6.active = false;
    if (!state.isDemo) state.activeCryptoMines = null;
    if (el) { el.className = "mine-cell safe"; el.textContent = CRYPTO_ICONS[cell % CRYPTO_ICONS.length]; }
    if (cashBtn) cashBtn.style.display = "none";
    applyBalance(d.balance);
    playSFX("win");
    showOutcome("gameResult", cmV6.bet, d.win, `Все токены! ${d.multiplier}×`, "cryptomines");
    pushGameHistory("cryptomines", `${d.multiplier}×`, "win");
  } else {
    cmV6.revealed.push(cell); cmV6.mult = d.multiplier;
    if (!state.isDemo) state.activeCryptoMines = { bet: cmV6.bet, mines_count: cmV6.minesCount, revealed: [...cmV6.revealed], multiplier: d.multiplier, potential_win: d.potential_win };
    if (el) { el.className = "mine-cell safe"; el.textContent = CRYPTO_ICONS[cell % CRYPTO_ICONS.length]; }
    document.getElementById("cmMultLbl").textContent = `${d.multiplier}×`;
    if (cashBtn) { cashBtn.style.display = "block"; cashBtn.textContent = `ЗАБРАТЬ $${Number(d.potential_win).toFixed(2)} (${d.multiplier}×)`; }
    playSFX("win");
  }
}

async function cashoutCMV6() {
  if (!cmV6.active || !cmV6.revealed.length) return;
  if (state.isDemo) {
    const win = capDemoWin(+(cmV6.bet * cmV6.mult).toFixed(2));
    applyBalance(getBal() + win);
    cmV6.active = false;
    document.getElementById("cmCashBtn").style.display = "none";
    showOutcome("gameResult", cmV6.bet, win, `Кэшаут ${cmV6.mult}×`, "cryptomines");
    pushGameHistory("cryptomines", `${cmV6.mult}×`, "win");
    return;
  }
  try {
    const d = await apiFetch("/api/play/cryptomines/cashout", { method: "POST" });
    cmV6.active = false;
    state.activeCryptoMines = null;
    document.getElementById("cmCashBtn").style.display = "none";
    applyBalance(d.balance);
    playSFX("win");
    showOutcome("gameResult", cmV6.bet, d.win, `Кэшаут ${d.multiplier}×`, "cryptomines");
    pushGameHistory("cryptomines", `${d.multiplier}×`, "win");
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 9. CRYPTO MERGE (8 TIERS: DOGE -> WHALE 85x) ====================

const MERGE_TIERS = [
  { name: "DOGE", mult: 1.0, ch: 100 }, { name: "TON", mult: 1.45, ch: 65 },
  { name: "SOL", mult: 2.25, ch: 60 },  { name: "BNB", mult: 3.80, ch: 56 },
  { name: "ETH", mult: 6.80, ch: 52 },  { name: "BTC", mult: 13.5, ch: 48 },
  { name: "SATOSHI", mult: 30.0, ch: 42 }, { name: "WHALE", mult: 85.0, ch: 34 }
];
let mgV6 = { active: false, bet: 0, tier: 0, mult: 1.0 };

function renderCryptoMergeV6(box, histHtml) {
  const saved = !state.isDemo ? state.activeCryptoMerge : null;
  mgV6 = saved
    ? { active: true, bet: Number(saved.bet) || 1, tier: Number(saved.tier) || 0, mult: Number(saved.multiplier) || 1.0 }
    : { active: false, bet: 0, tier: 0, mult: 1.0 };
  box.innerHTML = `
    ${histHtml}
    <div class="bet-label"><span>Уровень слияния</span><span id="mgMultLbl" style="color:var(--volt);">DOGE • 1.00×</span></div>
    <div class="merge-ladder" id="mgLadder"></div>
    ${betControlsHTML("НАЧАТЬ CRYPTO MERGE", "startMergeV6()")}
    <div class="btn-row" id="mgActRow" style="display:none;">
      <button class="action-btn" id="mgFuseBtn" onclick="fuseMergeV6()">⚡ СЛИЯНИЕ → TON (65%)</button>
      <button class="action-btn success" id="mgCashBtn" onclick="cashoutMergeV6()">ЗАБРАТЬ</button>
    </div>
    <div id="gameResult" class="result-banner"></div>
  `;
  drawMergeLadder();
  if (saved) {
    const bi = document.getElementById("betInput");
    if (bi) bi.value = mgV6.bet;
    const row = document.getElementById("mgActRow");
    if (row) row.style.display = "flex";
    const curT = MERGE_TIERS[mgV6.tier] || MERGE_TIERS[0];
    const nxtT = MERGE_TIERS[mgV6.tier + 1];
    const ml = document.getElementById("mgMultLbl");
    if (ml) ml.textContent = `${curT.name} • ${mgV6.mult}×`;
    const fb = document.getElementById("mgFuseBtn");
    if (fb && nxtT) fb.textContent = `⚡ → ${nxtT.name} (${nxtT.ch}%)`;
    const cb = document.getElementById("mgCashBtn");
    if (cb) {
      cb.disabled = mgV6.tier < 1;
      if (mgV6.tier >= 1) cb.textContent = `ЗАБРАТЬ $${Number(saved.potential_win || mgV6.bet * mgV6.mult).toFixed(2)}`;
    }
  }
}

function drawMergeLadder() {
  const el = document.getElementById("mgLadder");
  if (!el) return;
  el.innerHTML = MERGE_TIERS.map((t, i) => {
    const cls = i === mgV6.tier && mgV6.active ? "cur" : (i < mgV6.tier && mgV6.active ? "passed" : "");
    return `<div class="merge-tier-box ${cls}"><div>${t.name}</div><div style="font-family:var(--font-mono);color:var(--gold);">${t.mult}×</div></div>`;
  }).join("");
}

async function startMergeV6() {
  const bet = v6SafeBet();
  if (!bet) return;
  if (state.isDemo) {
    if (bet > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    deductBetNow(bet);
    mgV6 = { active: true, bet, tier: 0, mult: 1.0 };
  } else {
    try {
      const d = await apiFetch("/api/play/cryptomerge/start", { method: "POST", body: JSON.stringify({ bet }) });
      applyBalance(d.balance);
      mgV6 = { active: true, bet, tier: 0, mult: 1.0 };
      state.activeCryptoMerge = { bet, tier: 0, multiplier: 1.0, potential_win: bet };
    } catch (e) { showToast(e.message, "error"); return; }
  }
  drawMergeLadder();
  document.getElementById("mgActRow").style.display = "flex";
  document.getElementById("mgFuseBtn").textContent = `⚡ СЛИЯНИЕ → ${MERGE_TIERS[1].name} (${MERGE_TIERS[1].ch}%)`;
  document.getElementById("mgCashBtn").disabled = true;
}

async function fuseMergeV6() {
  if (!mgV6.active) return;
  let d;
  if (state.isDemo) {
    const nt = mgV6.tier + 1;
    const cfg = MERGE_TIERS[nt];
    if (Math.random() * 100 >= cfg.ch) {
      d = { status: "burned", balance: getBal() };
    } else {
      mgV6.tier = nt; mgV6.mult = cfg.mult;
      const win = capDemoWin(+(mgV6.bet * cfg.mult).toFixed(2));
      if (nt === MERGE_TIERS.length - 1) {
        applyBalance(getBal() + win);
        d = { status: "won", tier: nt, token: cfg.name, multiplier: cfg.mult, win, balance: getBal() };
      } else {
        const nxt = MERGE_TIERS[nt + 1];
        d = { status: "merged", tier: nt, token: cfg.name, multiplier: cfg.mult, potential_win: win, next_token: nxt.name, next_chance: nxt.ch };
      }
    }
  } else {
    try { d = await apiFetch("/api/play/cryptomerge/fuse", { method: "POST" }); }
    catch (e) { showToast(e.message, "error"); return; }
  }

  if (d.status === "burned") {
    mgV6.active = false;
    if (!state.isDemo) state.activeCryptoMerge = null;
    document.getElementById("mgActRow").style.display = "none";
    playSFX("lose");
    showOutcome("gameResult", mgV6.bet, 0, "🔥 Ликвидация токена!", "cryptomerge");
    pushGameHistory("cryptomerge", "BURN", "lose");
  } else if (d.status === "won") {
    mgV6.active = false;
    if (!state.isDemo) state.activeCryptoMerge = null;
    document.getElementById("mgActRow").style.display = "none";
    applyBalance(d.balance);
    playSFX("win");
    showOutcome("gameResult", mgV6.bet, d.win, `WHALE 85×!`, "cryptomerge");
    pushGameHistory("cryptomerge", "85×", "win");
  } else {
    mgV6.tier = d.tier; mgV6.mult = d.multiplier;
    if (!state.isDemo) state.activeCryptoMerge = { bet: mgV6.bet, tier: d.tier, multiplier: d.multiplier, potential_win: d.potential_win };
    document.getElementById("mgMultLbl").textContent = `${d.token} • ${d.multiplier}×`;
    document.getElementById("mgFuseBtn").textContent = `⚡ → ${d.next_token} (${d.next_chance}%)`;
    const cb = document.getElementById("mgCashBtn");
    cb.disabled = false;
    cb.textContent = `ЗАБРАТЬ $${Number(d.potential_win).toFixed(2)}`;
    playSFX("win");
  }
  drawMergeLadder();
}

async function cashoutMergeV6() {
  if (!mgV6.active || mgV6.tier < 1) return;
  if (state.isDemo) {
    const win = capDemoWin(+(mgV6.bet * mgV6.mult).toFixed(2));
    applyBalance(getBal() + win);
    mgV6.active = false;
    document.getElementById("mgActRow").style.display = "none";
    showOutcome("gameResult", mgV6.bet, win, `${MERGE_TIERS[mgV6.tier].name} ${mgV6.mult}×`, "cryptomerge");
    pushGameHistory("cryptomerge", `${mgV6.mult}×`, "win");
    return;
  }
  try {
    const d = await apiFetch("/api/play/cryptomerge/cashout", { method: "POST" });
    mgV6.active = false;
    state.activeCryptoMerge = null;
    document.getElementById("mgActRow").style.display = "none";
    applyBalance(d.balance);
    playSFX("win");
    showOutcome("gameResult", mgV6.bet, d.win, `${d.token} ${d.multiplier}×`, "cryptomerge");
    pushGameHistory("cryptomerge", `${d.multiplier}×`, "win");
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 10. VERTICAL STREET CHASE (2 CARS DRIVING VERTICALLY, DUAL BETS, INDEPENDENT POLICE BUST) ====================

let mpRaceLastState = null;
let mpRaceSyncPerf = 0;
let mpRaceFeedKey = "";
let mpRaceHistKey = "";
let raceRoadScroll = 0;
let raceLastFrameT = 0;

function renderStreetChaseV6(box, histHtml) {
  mpRaceLastState = null;
  mpRaceFeedKey = "";
  mpRaceHistKey = "";
  raceRoadScroll = 0;
  raceLastFrameT = performance.now();

  box.innerHTML = `
    <div class="history-strip" id="raceHistStrip"></div>
    <div class="sc-stage">
      <canvas id="raceCanvasV6"></canvas>
      <div class="sc-hud-top">
        <span class="sc-pill" id="racePhaseLbl">Подключение...</span>
        <span class="sc-pill" id="raceTimerLbl" style="color:var(--gold);">--</span>
      </div>
      <div class="sc-lane-badges">
        <div class="sc-lane-badge" id="scBadge1">
          <div class="sc-lb-name" style="color:#f87171;">🏎️ АВТО #1</div>
          <div class="sc-lb-mult" id="scMult1" style="color:#fff;">1.00×</div>
        </div>
        <div class="sc-lane-badge" id="scBadge2">
          <div class="sc-lb-name" style="color:#4ade80;">🚗 АВТО #2</div>
          <div class="sc-lb-mult" id="scMult2" style="color:#fff;">1.00×</div>
        </div>
      </div>
    </div>

    <div class="dual-crash-grid">
      <div class="crash-slot-card" id="rcCard1">
        <div class="crash-slot-title"><span style="color:#f87171;">🏎️ АВТО #1</span><span id="rcStatus1">Готов</span></div>
        <div class="crash-slot-inputs">
          <input type="number" id="rcBet1" value="1" min="0.1" step="0.5" placeholder="Ставка $">
          <input type="number" id="rcAuto1" value="2.0" min="0" step="0.1" placeholder="Авто ×">
        </div>
        <button class="action-btn" id="rcBtn1" onclick="handleMPRaceBtn(1)">СТАВКА #1</button>
      </div>
      <div class="crash-slot-card" id="rcCard2">
        <div class="crash-slot-title"><span style="color:#4ade80;">🚗 АВТО #2</span><span id="rcStatus2">Готов</span></div>
        <div class="crash-slot-inputs">
          <input type="number" id="rcBet2" value="1" min="0.1" step="0.5" placeholder="Ставка $">
          <input type="number" id="rcAuto2" value="3.0" min="0" step="0.1" placeholder="Авто ×">
        </div>
        <button class="action-btn primary" id="rcBtn2" onclick="handleMPRaceBtn(2)">СТАВКА #2</button>
      </div>
    </div>

    <div class="section-title"><span>СТАВКИ В ЗАЕЗДЕ</span><span id="racePlayersCnt">0</span></div>
    <div class="mp-feed" id="raceFeed"><div style="color:var(--muted);font-size:11.5px;">Ожидание ставок...</div></div>
  `;
  pollRaceStateV6();
  v6PollTimer = setInterval(pollRaceStateV6, 250);
  startRaceRafV6();
}

function drawVerticalCar(ctx, x, y, primaryColor, accentColor, isEscaping, t) {
  ctx.save();
  ctx.translate(x, y);

  // Soft shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect(-17, -26, 34, 56, 10);
  ctx.fill();

  // Headlight beams (pointing UP — vertical driving!)
  if (isEscaping) {
    const beam = ctx.createLinearGradient(0, -28, 0, -92);
    beam.addColorStop(0, "rgba(254, 240, 138, 0.36)");
    beam.addColorStop(1, "rgba(254, 240, 138, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-12, -26); ctx.lineTo(-26, -92); ctx.lineTo(-2, -92); ctx.lineTo(-5, -26);
    ctx.moveTo(5, -26); ctx.lineTo(2, -92); ctx.lineTo(26, -92); ctx.lineTo(12, -26);
    ctx.fill();

    // Nitro exhaust flames (pointing DOWN)
    const flameH = 11 + Math.sin(t * 0.045) * 5;
    const fg = ctx.createLinearGradient(0, 26, 0, 26 + flameH);
    fg.addColorStop(0, "#38bdf8");
    fg.addColorStop(0.55, "#f59e0b");
    fg.addColorStop(1, "rgba(239,68,68,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-8, 26); ctx.lineTo(-4, 26 + flameH); ctx.lineTo(0, 26);
    ctx.moveTo(0, 26); ctx.lineTo(4, 26 + flameH); ctx.lineTo(8, 26);
    ctx.fill();
  }

  // Wheels
  ctx.fillStyle = "#09090b";
  ctx.fillRect(-18, -19, 4, 12);
  ctx.fillRect(14, -19, 4, 12);
  ctx.fillRect(-18, 9, 4, 12);
  ctx.fillRect(14, 9, 4, 12);

  // Car body
  ctx.fillStyle = primaryColor;
  ctx.beginPath();
  ctx.roundRect(-15, -27, 30, 54, 9);
  ctx.fill();

  // Center racing stripe
  ctx.fillStyle = accentColor;
  ctx.fillRect(-2.5, -26, 5, 52);

  // Windshield & rear window
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(-11, -13, 22, 11, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-10, 7, 20, 8, 3);
  ctx.fill();

  // Headlights & taillights
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(-12, -27, 6, 3);
  ctx.fillRect(6, -27, 6, 3);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(-12, 24, 6, 3);
  ctx.fillRect(6, 24, 6, 3);

  ctx.restore();
}

function drawPoliceCar(ctx, x, y, t, strobeActive) {
  ctx.save();
  ctx.translate(x, y);

  // Shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect(-16, -24, 32, 52, 9);
  ctx.fill();

  // Body (dark navy + white doors/roof)
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.roundRect(-14, -25, 28, 50, 8);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(-13, -8, 26, 17);

  // Windshield
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.roundRect(-10, -14, 20, 9, 3);
  ctx.fill();

  // Flashing red/blue siren bar
  const redOn = Math.floor(t / 130) % 2 === 0;
  ctx.fillStyle = redOn ? "#ef4444" : "#3b82f6";
  ctx.fillRect(-10, -2, 10, 5);
  ctx.fillStyle = redOn ? "#3b82f6" : "#ef4444";
  ctx.fillRect(0, -2, 10, 5);

  if (strobeActive) {
    const glowColor = redOn ? "rgba(239,68,68,0.42)" : "rgba(59,130,246,0.42)";
    const sg = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
    sg.addColorStop(0, glowColor);
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawStreetChaseFrameV6(now, c1Mult, c2Mult, c1Busted, c2Busted, phase) {
  const canvas = document.getElementById("raceCanvasV6");
  const setup = setupHiDPICanvas(canvas, 292);
  if (!setup) return;
  const { ctx, W, H } = setup;

  const dt = Math.min(0.05, Math.max(0.001, (now - raceLastFrameT) / 1000));
  raceLastFrameT = now;

  const anyoneMoving = phase === "racing" && (!c1Busted || !c2Busted);
  const speedPx = phase === "betting" ? 55 : (anyoneMoving ? 280 + Math.min(240, Math.max(c1Mult, c2Mult) * 28) : 0);
  raceRoadScroll = (raceRoadScroll + speedPx * dt) % 44;

  // Background asphalt
  ctx.fillStyle = "#0b101d";
  ctx.fillRect(0, 0, W, H);

  const roadMargin = Math.max(18, W * 0.08);
  const roadX = roadMargin;
  const roadW = W - roadMargin * 2;
  const lane1X = roadX + roadW * 0.25;
  const lane2X = roadX + roadW * 0.75;

  // Road surface
  ctx.fillStyle = "#161d2f";
  ctx.fillRect(roadX, 0, roadW, H);

  // Subtle busted lane tint
  if (c1Busted) {
    ctx.fillStyle = "rgba(225, 29, 72, 0.14)";
    ctx.fillRect(roadX, 0, roadW / 2, H);
  }
  if (c2Busted) {
    ctx.fillStyle = "rgba(225, 29, 72, 0.14)";
    ctx.fillRect(roadX + roadW / 2, 0, roadW / 2, H);
  }

  // Glowing side curbs
  ctx.fillStyle = "#f43f5e";
  ctx.fillRect(roadX - 3, 0, 3, H);
  ctx.fillStyle = "#00e701";
  ctx.fillRect(roadX + roadW, 0, 3, H);

  // Scrolling dashed center lane divider
  ctx.strokeStyle = "rgba(253, 224, 71, 0.65)";
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 22]);
  ctx.lineDashOffset = -raceRoadScroll;
  ctx.beginPath();
  ctx.moveTo(W / 2, -44);
  ctx.lineTo(W / 2, H + 44);
  ctx.stroke();
  ctx.setLineDash([]);

  // Speed streaks on sides when moving
  if (anyoneMoving) {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const sy = ((raceRoadScroll * 4 + i * 52) % (H + 40)) - 20;
      const sx = i % 2 === 0 ? roadX + 10 : roadX + roadW - 10;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 18);
      ctx.stroke();
    }
  }

  // Compute vertical positions of Car #1 and Car #2
  const baseCarY = H * 0.64;
  const c1Climb = phase === "racing" && !c1Busted ? Math.min(48, Math.log(Math.max(1, c1Mult)) * 22) : 0;
  const c2Climb = phase === "racing" && !c2Busted ? Math.min(48, Math.log(Math.max(1, c2Mult)) * 22) : 0;
  const c1Bob = phase === "racing" && !c1Busted ? Math.sin(now * 0.0055) * 4 : 0;
  const c2Bob = phase === "racing" && !c2Busted ? Math.cos(now * 0.0061 + 1.1) * 4 : 0;
  const c1Sway = phase === "racing" && !c1Busted ? Math.sin(now * 0.0032) * 5 : 0;
  const c2Sway = phase === "racing" && !c2Busted ? Math.cos(now * 0.0036) * 5 : 0;

  const car1Y = baseCarY - c1Climb + c1Bob;
  const car2Y = baseCarY - c2Climb + c2Bob;

  // Draw Car #1 (Red GT) + Police #1
  drawVerticalCar(ctx, lane1X + c1Sway, car1Y, "#ef4444", "#fecaca", phase === "racing" && !c1Busted, now);
  if (c1Busted) {
    drawPoliceCar(ctx, lane1X + 20, car1Y - 12, now, true);
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.beginPath();
    ctx.roundRect(lane1X - 48, car1Y + 26, 96, 22, 6);
    ctx.fill();
    ctx.fillStyle = "#fb7185";
    ctx.font = "800 10.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🚨 ЗАДЕРЖАНО", lane1X, car1Y + 41);
  } else if (phase === "racing") {
    const chaseOffset = 78 - Math.sin(now * 0.0024) * 14;
    drawPoliceCar(ctx, lane1X - 4, Math.min(H - 14, car1Y + chaseOffset), now, true);
  }

  // Draw Car #2 (Neon Green GT) + Police #2
  drawVerticalCar(ctx, lane2X + c2Sway, car2Y, "#10b981", "#bbf7d0", phase === "racing" && !c2Busted, now);
  if (c2Busted) {
    drawPoliceCar(ctx, lane2X - 20, car2Y - 12, now, true);
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.beginPath();
    ctx.roundRect(lane2X - 48, car2Y + 26, 96, 22, 6);
    ctx.fill();
    ctx.fillStyle = "#fb7185";
    ctx.font = "800 10.5px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🚨 ЗАДЕРЖАНО", lane2X, car2Y + 41);
  } else if (phase === "racing") {
    const chaseOffset = 78 - Math.cos(now * 0.0027 + 0.7) * 14;
    drawPoliceCar(ctx, lane2X + 4, Math.min(H - 14, car2Y + chaseOffset), now, true);
  }
}

function startRaceRafV6() {
  if (v6RafId) cancelAnimationFrame(v6RafId);
  const frame = (now) => {
    if (state.currentGame !== "race") { v6RafId = null; return; }
    const st = mpRaceLastState;
    let c1Mult = 1.0, c2Mult = 1.0, c1Busted = false, c2Busted = false, phase = "betting";

    if (st) {
      phase = st.phase || "betting";
      const dtSec = Math.max(0, (now - mpRaceSyncPerf) / 1000);
      const speed = Number(st.race_speed) || 0.09;
      const baseElapsed = Number(st.elapsed) || 0;
      const c1 = st.car1 || {};
      const c2 = st.car2 || {};
      c1Busted = !!c1.busted;
      c2Busted = !!c2.busted;

      const pLbl = document.getElementById("racePhaseLbl");
      const tLbl = document.getElementById("raceTimerLbl");

      if (phase === "betting") {
        const rem = Math.max(0, (st.time_left_ms || 0) / 1000 - dtSec);
        if (pLbl) pLbl.textContent = `Заезд #${st.round_id} • Ставки`;
        if (tLbl) tLbl.textContent = `${rem.toFixed(1)}s`;
      } else if (phase === "racing") {
        const estMult = Math.exp(speed * (baseElapsed + dtSec));
        c1Mult = c1Busted ? Number(c1.bust_point || c1.mult || 1) : Math.max(Number(c1.mult || 1), estMult);
        c2Mult = c2Busted ? Number(c2.bust_point || c2.mult || 1) : Math.max(Number(c2.mult || 1), estMult);
        if (pLbl) pLbl.textContent = `Заезд #${st.round_id} • ПОГОНЯ`;
        if (tLbl) tLbl.textContent = "LIVE";

        // Live 60fps cashout button text
        [1, 2].forEach(car => {
          const b = st.my_bets && st.my_bets[String(car)];
          const busted = car === 1 ? c1Busted : c2Busted;
          const m = car === 1 ? c1Mult : c2Mult;
          if (b && !b.cashed_out && !b.lost && !busted) {
            const btn = document.getElementById(`rcBtn${car}`);
            if (btn) btn.textContent = `ЗАБРАТЬ $${(b.bet * m).toFixed(2)}`;
          }
        });
      } else {
        const rem = Math.max(0, (st.time_left_ms || 0) / 1000 - dtSec);
        c1Mult = Number(c1.bust_point || c1.mult || 1);
        c2Mult = Number(c2.bust_point || c2.mult || 1);
        if (pLbl) pLbl.textContent = "🚨 ОБЕ МАШИНЫ ЗАДЕРЖАНЫ";
        if (tLbl) tLbl.textContent = `${rem.toFixed(1)}s`;
      }

      const m1El = document.getElementById("scMult1");
      const m2El = document.getElementById("scMult2");
      const b1El = document.getElementById("scBadge1");
      const b2El = document.getElementById("scBadge2");
      if (m1El) {
        m1El.textContent = c1Busted ? `🚨 ${c1Mult.toFixed(2)}×` : `${c1Mult.toFixed(2)}×`;
        m1El.style.color = c1Busted ? "#fb7185" : (phase === "racing" ? "#00e701" : "#f8fafc");
      }
      if (m2El) {
        m2El.textContent = c2Busted ? `🚨 ${c2Mult.toFixed(2)}×` : `${c2Mult.toFixed(2)}×`;
        m2El.style.color = c2Busted ? "#fb7185" : (phase === "racing" ? "#00e701" : "#f8fafc");
      }
      if (b1El) b1El.classList.toggle("busted", c1Busted);
      if (b2El) b2El.classList.toggle("busted", c2Busted);
    }

    drawStreetChaseFrameV6(now, c1Mult, c2Mult, c1Busted, c2Busted, phase);
    v6RafId = requestAnimationFrame(frame);
  };
  v6RafId = requestAnimationFrame(frame);
}

async function pollRaceStateV6() {
  if (state.currentGame !== "race" || v6PollBusy) return;
  v6PollBusy = true;
  try {
    const st = await apiFetch("/api/mp/race/state");
    if (state.currentGame !== "race") return;
    mpRaceLastState = st;
    mpRaceSyncPerf = performance.now();

    const hEl = document.getElementById("raceHistStrip");
    if (hEl && st.history) {
      const hKey = JSON.stringify(st.history);
      if (hKey !== mpRaceHistKey) {
        mpRaceHistKey = hKey;
        hEl.innerHTML = st.history.map(item => {
          if (typeof item === "string") {
            return `<span class="hist-pill">${escHtml(item)}</span>`;
          }
          const c1 = Number(item.car1 || 1).toFixed(2);
          const c2 = Number(item.car2 || 1).toFixed(2);
          return `<span class="hist-pill ${item.car1 >= 2 || item.car2 >= 2 ? 'win' : 'lose'}">#1 ${c1}× | #2 ${c2}×</span>`;
        }).join("");
      }
    }

    // Update Car #1 & Car #2 bet cards independently
    [1, 2].forEach(car => {
      const b = st.my_bets && st.my_bets[String(car)];
      const carObj = car === 1 ? (st.car1 || {}) : (st.car2 || {});
      const busted = !!carObj.busted;
      const card = document.getElementById(`rcCard${car}`);
      const btn = document.getElementById(`rcBtn${car}`);
      const stLbl = document.getElementById(`rcStatus${car}`);
      if (!btn || !stLbl || !card) return;

      if (b && !b.cashed_out && !b.lost && !busted) {
        card.classList.add("active-bet");
        if (st.phase === "racing") {
          btn.className = "action-btn success";
          btn.disabled = false;
          stLbl.textContent = `В погоне ($${b.bet})`;
        } else {
          btn.textContent = `ПРИНЯТА ($${b.bet})`;
          btn.className = "action-btn";
          btn.disabled = true;
          stLbl.textContent = "Ожидание старта";
        }
      } else if (b && b.cashed_out) {
        card.classList.remove("active-bet");
        btn.textContent = `+$${Number(b.win).toFixed(2)} (${b.cashout_mult}×)`;
        btn.className = "action-btn";
        btn.disabled = true;
        stLbl.textContent = "Ушёл от копов ✓";
      } else {
        card.classList.remove("active-bet");
        if (st.phase === "betting") {
          btn.textContent = `СТАВКА #${car}`;
          btn.className = car === 1 ? "action-btn" : "action-btn primary";
          btn.disabled = false;
          stLbl.textContent = "Готов";
        } else {
          btn.textContent = busted ? "🚨 ЗАДЕРЖАНО" : "ЖДИТЕ ЗАЕЗД";
          btn.className = car === 1 ? "action-btn" : "action-btn primary";
          btn.disabled = true;
          stLbl.textContent = (b && b.lost) ? "Задержано 🚨" : (busted ? "Задержано" : "В пути");
        }
      }
    });

    const cntEl = document.getElementById("racePlayersCnt");
    const feed = document.getElementById("raceFeed");
    if (cntEl) cntEl.textContent = String(st.players_cnt || 0);
    if (feed) {
      const fKey = JSON.stringify(st.bets || []);
      if (fKey !== mpRaceFeedKey) {
        mpRaceFeedKey = fKey;
        if (!st.bets || !st.bets.length) {
          feed.innerHTML = `<div style="color:var(--muted);font-size:11.5px;">Ставок в заезде пока нет — ставьте на #1 и/или #2!</div>`;
        } else {
          feed.innerHTML = st.bets.map(b => {
            const carTag = b.car === 1 ? `<span style="color:#f87171;">🏎️#1</span>` : `<span style="color:#4ade80;">🚗#2</span>`;
            const badge = b.cashed_out
              ? `<span style="color:#00e701;font-family:var(--font-mono);">+${Number(b.win).toFixed(2)}$ (${b.cashout_mult}×)</span>`
              : (b.lost ? `<span style="color:#f43f5e;">🚨</span>` : `<span style="color:var(--gold);">$${Number(b.bet).toFixed(2)}</span>`);
            return `<div class="mp-feed-row"><span><b>${escHtml(b.username)}</b> ${carTag}</span>${badge}</div>`;
          }).join("");
        }
      }
    }
  } catch {}
  finally {
    v6PollBusy = false;
  }
}

async function handleMPRaceBtn(car) {
  if (state.isDemo) {
    showToast("Street Chase работает на реальный баланс (выключите ДЕМО)", "warn");
    return;
  }
  const st = mpRaceLastState;
  const myB = st && st.my_bets && st.my_bets[String(car)];
  const carObj = car === 1 ? (st && st.car1) : (st && st.car2);
  if (myB && !myB.cashed_out && !myB.lost && st && st.phase === "racing" && !(carObj && carObj.busted)) {
    try {
      const res = await apiFetch("/api/mp/race/cashout", { method: "POST", body: JSON.stringify({ car }) });
      applyBalance(res.balance);
      playSFX("win");
      haptic("medium");
      showToast(`Авто #${car}: +$${Number(res.win).toFixed(2)} (${res.multiplier}×)!`, "success");
      pollRaceStateV6();
    } catch (e) { showToast(e.message, "error"); }
    return;
  }
  const bet = parseFloat((document.getElementById(`rcBet${car}`) || {}).value || "0");
  const auto = parseFloat((document.getElementById(`rcAuto${car}`) || {}).value || "0") || 0;
  if (!bet || bet <= 0) { showToast("Введите корректную ставку", "error"); return; }
  try {
    const res = await apiFetch("/api/mp/race/bet", {
      method: "POST",
      body: JSON.stringify({ bet, car, pick: `car${car}`, auto_cashout: auto })
    });
    applyBalance(res.balance);
    haptic("light");
    showToast(`Ставка на Авто #${car} ($${bet.toFixed(2)}) принята!`, "success");
    pollRaceStateV6();
  } catch (e) { showToast(e.message, "error"); }
}

// ==================== 11. MINECRAFT (КИРКА: АПГРЕЙД + ВЕРСТАК + ПОЛОМКА) ====================

const MC_TIERS_UI = [
  { id: "wood",      name: "Деревянная",  mult: 1.0,  maxDur: 6,  color: "#b45309", icon: "🪵" },
  { id: "stone",     name: "Каменная",    mult: 1.6,  maxDur: 7,  color: "#94a3b8", icon: "🪨" },
  { id: "iron",      name: "Железная",    mult: 2.6,  maxDur: 8,  color: "#e2e8f0", icon: "⛏️" },
  { id: "gold",      name: "Золотая",     mult: 4.2,  maxDur: 8,  color: "#facc15", icon: "🟨" },
  { id: "diamond",   name: "Алмазная",    mult: 7.5,  maxDur: 9,  color: "#38bdf8", icon: "💎" },
  { id: "netherite", name: "Незеритовая", mult: 15.0, maxDur: 10, color: "#a855f7", icon: "🔥" }
];

const MC_BLOCKS_UI = {
  dirt:      { ico: "🟫", cls: "mcb-dirt",      short: "Земля" },
  stone:     { ico: "🪨", cls: "mcb-stone",     short: "Камень" },
  coal:      { ico: "⬛", cls: "mcb-coal",      short: "Уголь" },
  iron:      { ico: "⛓️", cls: "mcb-iron",      short: "Железо" },
  gold:      { ico: "🟨", cls: "mcb-gold",      short: "Золото" },
  diamond:   { ico: "💎", cls: "mcb-diamond",   short: "Алмаз" },
  obsidian:  { ico: "🟪", cls: "mcb-obsidian",  short: "Обсидиан" },
  upgrade:   { ico: "⬆️", cls: "mcb-upgrade",   short: "Апгрейд" },
  workbench: { ico: "🛠️", cls: "mcb-workbench", short: "Верстак" }
};

let mcBusy = false;
let mcTurbo = false;

function renderMinecraftV6(box, histHtml) {
  mcBusy = false;
  box.innerHTML = `
    ${histHtml}
    <div class="mc-stage" id="mcStage">
      <div class="mc-hud">
        <div class="mc-pick-info">
          <span class="mc-pick-badge" id="mcPickBadge" style="border-color:#b45309;color:#fbbf24;">⛏️ Деревянная • 1.0×</span>
          <span class="mc-loot-val" id="mcLootVal">$0.00</span>
        </div>
        <div class="mc-dur-wrap">
          <div class="mc-dur-lbl"><span>Прочность кирки</span><span id="mcDurTxt">6 / 6</span></div>
          <div class="mc-dur-bar"><div class="mc-dur-fill" id="mcDurFill" style="width:100%;"></div></div>
        </div>
      </div>

      <div class="mc-arena" id="mcArena">
        <div class="mc-pickaxe-actor" id="mcPickaxe">⛏️</div>
        <div class="mc-active-block mcb-stone" id="mcCurBlock">
          <span class="mc-blk-ico" id="mcCurIco">🪨</span>
          <span class="mc-blk-name" id="mcCurName">Готов к добыче</span>
        </div>
      </div>

      <div class="mc-trail" id="mcTrail">
        <span style="font-size:11px;color:var(--muted);">⬆️ Апгрейд улучшает кирку • 🛠️ Верстак чинит до 100%</span>
      </div>
    </div>

    <div class="choice-group" style="margin-top:8px;">
      <button class="choice-btn ${!mcTurbo?'selected':''}" id="mcSpd-norm" onclick="setMCTurboV6(false)">Обычная скорость</button>
      <button class="choice-btn ${mcTurbo?'selected':''}" id="mcSpd-turbo" onclick="setMCTurboV6(true)">⚡ TURBO</button>
    </div>

    ${betControlsHTML("⛏️ ЗАПУСТИТЬ КИРКУ", "playMinecraftV6()")}
  `;
}

function setMCTurboV6(on) {
  mcTurbo = !!on;
  const a = document.getElementById("mcSpd-norm");
  const b = document.getElementById("mcSpd-turbo");
  if (a) a.classList.toggle("selected", !mcTurbo);
  if (b) b.classList.toggle("selected", mcTurbo);
}

function simMinecraftDemoV6(bet) {
  const pool = [
    ["dirt","Земля",24,0.03,1], ["stone","Камень",22,0.05,1], ["coal","Уголь",16,0.07,1],
    ["iron","Железная руда",11,0.12,1], ["gold","Золотая руда",6,0.25,1], ["diamond","Алмаз",3,0.58,1],
    ["obsidian","Обсидиан",8,0.10,2], ["upgrade","Блок апгрейда",6,0,0], ["workbench","Верстак",4,0,0]
  ];
  let tier = 0, dur = MC_TIERS_UI[0].maxDur, maxTier = 0, repairs = 0, totalMult = 0;
  const events = [];
  for (let step = 1; step <= 60 && dur > 0; step++) {
    let r = Math.floor(Math.random() * 100), acc = 0, blk = pool[0];
    for (const p of pool) { acc += p[2]; if (r < acc) { blk = p; break; } }
    let ev = "mine", payMult = 0;
    if (blk[0] === "upgrade") {
      if (tier < MC_TIERS_UI.length - 1) {
        tier++; maxTier = Math.max(maxTier, tier);
        dur = Math.min(MC_TIERS_UI[tier].maxDur, dur + 2);
        ev = "upgrade";
      } else {
        payMult = +(0.45 * MC_TIERS_UI[tier].mult).toFixed(2);
        totalMult = +(totalMult + payMult).toFixed(2);
        dur--;
      }
    } else if (blk[0] === "workbench") {
      dur = MC_TIERS_UI[tier].maxDur; repairs++; ev = "repair";
    } else {
      payMult = +(blk[3] * MC_TIERS_UI[tier].mult).toFixed(2);
      totalMult = +(totalMult + payMult).toFixed(2);
      dur = Math.max(0, dur - blk[4]);
    }
    if (dur === 0) ev = "broken";
    const tObj = MC_TIERS_UI[tier];
    events.push({
      step, block_id: blk[0], block_name: blk[1], event: ev,
      tier, tier_id: tObj.id, tier_name: tObj.name, tier_mult: tObj.mult,
      durability: dur, max_dur: tObj.maxDur,
      payout_mult: payMult, payout: +(bet * payMult).toFixed(2),
      total_win: capDemoWin(+(bet * totalMult).toFixed(2))
    });
  }
  const win = capDemoWin(+(bet * totalMult).toFixed(2));
  return { bet, events, blocks_broken: events.length, max_tier: MC_TIERS_UI[maxTier].name, repairs, multiplier: totalMult, win };
}

async function playMinecraftV6() {
  if (mcBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;

  let data;
  if (state.isDemo) {
    if (bet > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
    mcBusy = true; setBtnDisabled("playBtn", true);
    deductBetNow(bet);
    data = simMinecraftDemoV6(bet);
    data.balance = +(getBal() + data.win).toFixed(2);
  } else {
    mcBusy = true; setBtnDisabled("playBtn", true);
    try {
      data = await apiFetch("/api/play/minecraft", { method: "POST", body: JSON.stringify({ bet }) });
    } catch (e) {
      showToast(e.message, "error");
      setBtnDisabled("playBtn", false); mcBusy = false;
      return;
    }
  }

  const badge = document.getElementById("mcPickBadge");
  const lootEl = document.getElementById("mcLootVal");
  const durTxt = document.getElementById("mcDurTxt");
  const durFill = document.getElementById("mcDurFill");
  const pickEl = document.getElementById("mcPickaxe");
  const blkEl = document.getElementById("mcCurBlock");
  const icoEl = document.getElementById("mcCurIco");
  const nameEl = document.getElementById("mcCurName");
  const trailEl = document.getElementById("mcTrail");

  if (trailEl) trailEl.innerHTML = "";
  if (lootEl) lootEl.textContent = "$0.00";
  if (badge) { badge.textContent = "🪵 Деревянная • 1.0×"; badge.style.borderColor = "#b45309"; badge.style.color = "#fbbf24"; }
  if (durTxt) durTxt.textContent = "6 / 6";
  if (durFill) { durFill.style.width = "100%"; durFill.style.background = "#00e701"; }

  const stepMs = mcTurbo ? 70 : 210;
  for (let i = 0; i < (data.events || []).length; i++) {
    const ev = data.events[i];
    const bMeta = MC_BLOCKS_UI[ev.block_id] || MC_BLOCKS_UI.stone;
    const tMeta = MC_TIERS_UI[ev.tier] || MC_TIERS_UI[0];

    if (pickEl && typeof pickEl.animate === "function") {
      pickEl.animate([
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(-42deg) scale(1.12)" },
        { transform: "rotate(12deg) scale(0.96)" },
        { transform: "rotate(0deg) scale(1)" }
      ], { duration: Math.min(180, stepMs), easing: "ease-out" });
    }
    if (blkEl && icoEl && nameEl) {
      blkEl.className = `mc-active-block ${bMeta.cls}`;
      icoEl.textContent = bMeta.ico;
      nameEl.textContent = ev.event === "upgrade"
        ? `АПГРЕЙД → ${ev.tier_name.toUpperCase()}!`
        : (ev.event === "repair" ? "ВЕРСТАК • ПОЧИНКА 100%!" : `${ev.block_name} (+$${ev.payout.toFixed(2)})`);
    }
    if (badge) {
      badge.textContent = `${tMeta.icon} ${ev.tier_name} • ${ev.tier_mult}×`;
      badge.style.borderColor = tMeta.color;
      badge.style.color = tMeta.color;
    }
    if (lootEl) lootEl.textContent = `$${ev.total_win.toFixed(2)}`;
    const pct = Math.max(0, Math.round((ev.durability / ev.max_dur) * 100));
    if (durTxt) durTxt.textContent = `${ev.durability} / ${ev.max_dur}`;
    if (durFill) {
      durFill.style.width = `${pct}%`;
      durFill.style.background = pct > 50 ? "#00e701" : (pct > 25 ? "#f59e0b" : "#f43f5e");
    }

    if (ev.event === "upgrade") {
      playSFX("win"); haptic("medium");
      spawnFloatTag("mcStage", `⬆️ ${ev.tier_name} (${ev.tier_mult}×)!`);
    } else if (ev.event === "repair") {
      playSFX("win"); haptic("light");
      spawnFloatTag("mcStage", `🛠️ Починка ${ev.max_dur}/${ev.max_dur}!`);
    } else if (ev.event === "broken") {
      playSFX("lose"); haptic("medium");
      if (blkEl) blkEl.classList.add("broken-flash");
      spawnFloatTag("mcStage", `💥 Кирка сломалась!`);
    } else if (ev.payout > 0 && !mcTurbo) {
      playSFX("tick");
    }

    if (trailEl) {
      const chip = document.createElement("span");
      chip.className = `mc-chip ${ev.event}`;
      chip.textContent = ev.event === "upgrade" ? `⬆️${tMeta.icon}` : (ev.event === "repair" ? "🛠️100%" : `${bMeta.ico}+$${ev.payout.toFixed(2)}`);
      trailEl.appendChild(chip);
      trailEl.scrollLeft = trailEl.scrollWidth;
    }

    await v6Sleep(stepMs);
  }

  applyBalance(data.balance);
  if (data.multiplier >= 5) showSlotBigWin("mcStage", `${data.max_tier.toUpperCase()} КИРКА!`, data.win);
  showOutcome("gameResult", bet, data.win, `${data.blocks_broken} бл. • ${data.max_tier} • ${data.multiplier}×`, "minecraft");
  pushGameHistory("minecraft", `${data.multiplier}×`, data.win >= bet ? "win" : "lose");
  setBtnDisabled("playBtn", false);
  mcBusy = false;
}

// ==================== 12. PvP ARENA (PLAY AGAINST OTHER PLAYERS) ====================

function renderPvPArenaV6(box, histHtml) {
  window._pvpType = "coinflip";
  box.innerHTML = `
    <div class="choice-group">
      <button class="choice-btn selected" id="pvpT-coinflip" onclick="setPvPType('coinflip')">🪙 Монетка</button>
      <button class="choice-btn" id="pvpT-dice" onclick="setPvPType('dice')">🎲 Кубики</button>
      <button class="choice-btn" id="pvpT-rps" onclick="setPvPType('rps')">✂️ КНБ</button>
    </div>
    ${betControlsHTML("СОЗДАТЬ PvP КОМНАТУ (1.90×)", "createPvPRoomV6()")}
    <div class="section-title"><span>ОТКРЫТЫЕ КОМНАТЫ ИГРОКОВ</span><button class="chip-btn" onclick="loadPvPRoomsV6()">↻</button></div>
    <div id="pvpOpenList"><div style="color:var(--muted);font-size:12px;">Загрузка комнат...</div></div>
    <div class="section-title"><span>ПОСЛЕДНИЕ ДУЭЛИ</span></div>
    <div id="pvpRecentList"></div>
    <div id="gameResult" class="result-banner"></div>
  `;
  loadPvPRoomsV6();
  v6PollTimer = setInterval(loadPvPRoomsV6, 3000);
}

function setPvPType(t) {
  window._pvpType = t;
  ["coinflip","dice","rps"].forEach(x => { const b = document.getElementById(`pvpT-${x}`); if (b) b.classList.toggle("selected", x === t); });
}

async function loadPvPRoomsV6() {
  if (state.currentGame !== "pvp" || v6PollBusy) return;
  v6PollBusy = true;
  try {
    const d = await apiFetch("/api/pvp/list");
    if (state.currentGame !== "pvp") return;
    const myId = state.user ? state.user.user_id : 0;
    const openEl = document.getElementById("pvpOpenList");
    const recEl = document.getElementById("pvpRecentList");
    const names = { coinflip: "🪙 Монетка", dice: "🎲 Кубики", rps: "✂️ КНБ" };
    if (openEl) {
      openEl.innerHTML = (d.open && d.open.length) ? d.open.map(r => {
        const isMine = r.creator_id === myId;
        const btn = isMine
          ? `<button class="mini-btn no" onclick="cancelPvPRoomV6(${r.id})">Отмена</button>`
          : `<button class="mini-btn ok" onclick="joinPvPRoomV6(${r.id})">ИГРАТЬ $${r.bet.toFixed(2)}</button>`;
        return `<div class="pvp-room-card">
          <div><b>${names[r.game_type] || r.game_type}</b> • <span style="color:var(--volt);font-family:var(--font-mono);">$${r.bet.toFixed(2)}</span><div style="font-size:11px;color:var(--muted);">Создал: ${escHtml(r.creator_name)}</div></div>
          ${btn}
        </div>`;
      }).join("") : `<div style="color:var(--muted);font-size:12px;padding:6px 0;">Нет открытых комнат — создайте первую!</div>`;
    }
    if (recEl) {
      recEl.innerHTML = (d.recent && d.recent.length) ? d.recent.slice(0, 10).map(r =>
        `<div class="row-item"><span style="font-size:11.5px;">${escHtml(r.result_detail)}</span><span style="color:var(--gold);font-family:var(--font-mono);font-size:11.5px;">$${(r.bet * 1.9).toFixed(2)}</span></div>`
      ).join("") : "";
    }
  } catch {}
  finally {
    v6PollBusy = false;
  }
}

async function createPvPRoomV6() {
  if (state.isDemo) { showToast("PvP-дуэли работают на реальный баланс (выключите ДЕМО)", "warn"); return; }
  const bet = v6SafeBet();
  if (!bet) return;
  try {
    const d = await apiFetch("/api/pvp/create", { method: "POST", body: JSON.stringify({ game_type: window._pvpType || "coinflip", bet }) });
    applyBalance(d.balance);
    showToast(`Комната #${d.room_id} создана! Ждём соперника`, "success");
    loadPvPRoomsV6();
  } catch (e) { showToast(e.message, "error"); }
}

async function joinPvPRoomV6(roomId) {
  if (state.isDemo) { showToast("Выключите ДЕМО для игры против людей", "warn"); return; }
  try {
    const d = await apiFetch("/api/pvp/join", { method: "POST", body: JSON.stringify({ room_id: roomId }) });
    applyBalance(d.balance);
    playSFX(d.i_won ? "win" : "lose");
    showBanner("gameResult", d.i_won ? "win" : "lose", (d.i_won ? `🏆 ПОБЕДА +$${d.payout.toFixed(2)}! ` : "😔 Проигрыш. ") + d.result_detail);
    loadPvPRoomsV6();
  } catch (e) { showToast(e.message, "error"); }
}

async function cancelPvPRoomV6(roomId) {
  try {
    const d = await apiFetch("/api/pvp/cancel", { method: "POST", body: JSON.stringify({ room_id: roomId }) });
    applyBalance(d.balance);
    showToast("Комната отменена, ставка возвращена", "info");
    loadPvPRoomsV6();
  } catch (e) { showToast(e.message, "error"); }
}
