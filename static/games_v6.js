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

// ==================== 1. SUGAR RUSH 7×7 + REEL ANIMATIONS & FULL BONUS ====================

const SR_SYMS = ["🐻", "🍬", "🍭", "🍩", "🧁", "🍓", "⭐"];
const PA_BONANZA_SYMS = ["🍌", "🍇", "🍉", "🍑", "🍎", "🍬", "🍏", "🟣", "❤️"];
const PA_ZEUS_SYMS = ["💎", "🔷", "🟢", "🟡", "🔴", "🏺", "💍", "⏳", "👑"];
const DOG_SYMS = ["10", "J", "Q", "K", "🦴", "📿", "🐶", "🌭", "🐕", "🏠"];

function showSlotBonusIntroV6(boardId, title, sub) {
  const board = document.getElementById(boardId);
  if (!board) return;
  const old = board.querySelector(".slot-bonus-intro");
  if (old) old.remove();
  const el = document.createElement("div");
  el.className = "slot-bonus-intro";
  el.innerHTML = `<div class="sbi-card"><div class="sbi-title">${escHtml(title)}</div><div class="sbi-sub">${escHtml(sub)}</div></div>`;
  board.appendChild(el);
  playSFX("bigwin");
  haptic("win");
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1050);
}

async function spinGridAnimV6(gridId, cols, syms, finalRenderFn) {
  const el = document.getElementById(gridId);
  if (!el) return;
  const total = el.children.length || (cols * 5);
  el.classList.add("slot-spinning");
  playSFX("tick");
  for (let f = 0; f < 4; f++) {
    for (let i = 0; i < el.children.length; i++) {
      const tile = el.children[i];
      if (!tile.classList.contains("wild-sticky")) {
        const sp = tile.querySelector("span") || tile;
        sp.textContent = syms[Math.floor(Math.random() * syms.length)];
      }
    }
    await v6Sleep(55);
  }
  el.classList.remove("slot-spinning");
  finalRenderFn();
  const tiles = el.children;
  for (let i = 0; i < tiles.length; i++) {
    const col = i % cols;
    tiles[i].style.animationDelay = `${col * 38}ms`;
    tiles[i].classList.add("slot-drop-in");
  }
  await v6Sleep(cols * 38 + 150);
}

function renderSugarRushV6(box, histHtml) {
  box.innerHTML = `
    ${histHtml}
    <div class="fs-banner" id="srFsBanner"><span>🍬 FREE SPINS (Липкие ×2–×128)</span><span id="srFsCounter">1 / 8</span></div>
    <div class="sr-board" id="srBoard">
      <div class="sr-hud">
        <span>Sugar Rush 7×7 • Кластеры 5+</span>
        <span class="sr-cascade-pill" id="srStatusLbl">Готов</span>
      </div>
      <div class="sr-grid" id="srGrid"></div>
    </div>
    ${betControlsHTML("КРУТИТЬ SUGAR RUSH", "playSugarV6('normal')", "syncV6BuyCost()")}
    ${v6BonusBarHTML("playSugarV6")}
  `;
  drawSugarGridV6(Array.from({ length: 49 }, () => Math.floor(Math.random() * 7)), new Array(49).fill(0), []);
}

function drawSugarGridV6(grid, mults, exploded) {
  const el = document.getElementById("srGrid");
  if (!el) return;
  const exSet = new Set(exploded || []);
  el.innerHTML = grid.map((sym, i) => {
    const m = (mults && mults[i]) || 0;
    const spotCls = m >= 2 ? "spot-active" : (m === 1 ? "spot-marked" : "");
    return `<div class="sr-cell ${spotCls} ${exSet.has(i) ? 'hit' : ''}">
      <span>${SR_SYMS[sym] || "🍬"}</span>
      ${m >= 2 ? `<span class="sr-spot-x">${m}×</span>` : (m === 1 ? `<span class="sr-spot-dot"></span>` : "")}
    </div>`;
  }).join("");
}

function simSugarDemoSpinV6(hits) {
  const grid = Array.from({ length: 49 }, () => Math.floor(Math.random() * 7));
  const initial_grid = [...grid];
  const steps = [];
  let mult = 0;
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  for (let c = 0; c < 6; c++) {
    const vis = new Array(49).fill(false), exploded = new Set();
    let step_mult = 0;
    for (let idx = 0; idx < 49; idx++) {
      if (vis[idx]) continue;
      const sym = grid[idx], q = [idx], comp = [];
      vis[idx] = true;
      while (q.length) {
        const cur = q.pop(); comp.push(cur);
        const r0 = Math.floor(cur / 7), c0 = cur % 7;
        for (const [dr, dc] of dirs) {
          const nr = r0 + dr, nc = c0 + dc;
          if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
            const ni = nr * 7 + nc;
            if (!vis[ni] && grid[ni] === sym) { vis[ni] = true; q.push(ni); }
          }
        }
      }
      if (comp.length >= 5) {
        let spot = 0;
        for (const ci of comp) {
          exploded.add(ci);
          if (hits[ci] >= 2) spot += Math.min(128, 1 << (hits[ci] - 1));
        }
        if (spot === 0) spot = 1;
        step_mult += +(0.45 * (1 + sym * 0.25) * (1 + (comp.length - 5) * 0.35) * spot).toFixed(2);
      }
    }
    if (!exploded.size) break;
    step_mult = +step_mult.toFixed(2);
    mult = +(mult + step_mult).toFixed(2);
    for (const ci of exploded) hits[ci]++;
    for (let col = 0; col < 7; col++) {
      const surv = [];
      for (let row = 6; row >= 0; row--) if (!exploded.has(row * 7 + col)) surv.push(grid[row * 7 + col]);
      while (surv.length < 7) surv.push(Math.floor(Math.random() * 7));
      for (let row = 6; row >= 0; row--) grid[row * 7 + col] = surv[6 - row];
    }
    const multSnap = hits.map(h => h >= 2 ? Math.min(128, 1 << (h - 1)) : (h === 1 ? 1 : 0));
    steps.push({ exploded: [...exploded], multipliers: multSnap, step_mult, next_grid: [...grid] });
  }
  return { initial_grid, steps, mult };
}

async function animateSugarSpinV6(spinData, hitsState, labelPrefix) {
  if (!spinData || !spinData.initial_grid) return;
  const lbl = document.getElementById("srStatusLbl");
  await spinGridAnimV6("srGrid", 7, SR_SYMS, () => drawSugarGridV6(spinData.initial_grid, hitsState, []));
  for (let i = 0; i < (spinData.steps || []).length; i++) {
    const st = spinData.steps[i];
    if (lbl) lbl.textContent = `${labelPrefix}Каскад ${i + 1} • +${st.step_mult}×`;
    drawSugarGridV6(i === 0 ? spinData.initial_grid : spinData.steps[i - 1].next_grid, hitsState, st.exploded);
    playSFX("win");
    haptic("tap");
    await v6Sleep(260);
    if (st.multipliers) {
      for (let k = 0; k < 49; k++) hitsState[k] = st.multipliers[k];
    }
    drawSugarGridV6(st.next_grid, hitsState, []);
    await v6Sleep(180);
  }
}

async function playSugarV6(modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? +(bet * 50).toFixed(2) : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  v6SlotBusy = true; setBtnDisabled("playBtn", true);
  try {
    let data;
    if (state.isDemo) {
      if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
      deductBetNow(cost);
      const hits = new Array(49).fill(0);
      const base = mode === "buy" ? { initial_grid: Array.from({ length: 49 }, () => Math.floor(Math.random() * 7)), steps: [], mult: 0 } : simSugarDemoSpinV6(hits);
      const bonus = mode === "buy" || (mode === "ante" ? Math.random() < 0.04 : Math.random() < 0.02);
      const free_spins = [];
      let totalMult = base.mult;
      if (bonus) {
        const fsHits = new Array(49).fill(1);
        [16, 17, 23, 24].forEach(ci => fsHits[ci] = 2);
        for (let i = 0; i < 8; i++) {
          const sp = simSugarDemoSpinV6(fsHits);
          free_spins.push(sp);
          totalMult = +(totalMult + sp.mult).toFixed(2);
        }
      }
      const win = capDemoWin(+(bet * totalMult).toFixed(2));
      if (win > 0) applyBalance(getBal() + win);
      data = { mode, cost, initial_grid: base.initial_grid, steps: base.steps, bonus_triggered: bonus, free_spins, multiplier: totalMult, win, balance: getBal() };
    } else {
      data = await apiFetch("/api/play/slots", { method: "POST", body: JSON.stringify({ bet, mode }) });
    }

    const hitsState = new Array(49).fill(0);
    const lbl = document.getElementById("srStatusLbl");
    if (mode !== "buy") {
      await animateSugarSpinV6({ initial_grid: data.initial_grid, steps: data.steps }, hitsState, "");
    }
    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("srFsBanner");
      const fc = document.getElementById("srFsCounter");
      for (let k = 0; k < 49; k++) if (hitsState[k] < 1) hitsState[k] = 1;
      [16, 17, 23, 24].forEach(ci => { if (hitsState[ci] < 2) hitsState[ci] = 2; });
      showSlotBonusIntroV6("srBoard", "🍬 SUGAR FREE SPINS!", `${data.free_spins.length} вращений • Липкие ×2–×128`);
      await v6Sleep(950);
      if (fb) fb.classList.add("show");
      let fsCum = 0;
      for (let i = 0; i < data.free_spins.length; i++) {
        const fs = data.free_spins[i];
        fsCum = +(fsCum + (fs.mult || 0)).toFixed(2);
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length} • +${fsCum}×`;
        await animateSugarSpinV6(fs, hitsState, `FS ${i + 1}: `);
        await v6Sleep(140);
      }
      if (fb) fb.classList.remove("show");
    }
    if (!state.isDemo) applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("srBoard", "SUGAR MEGA WIN!", data.win);
    if (lbl) lbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Нет кластеров";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}${state.isDemo ? " (ДЕМО)" : ""}`, "slots");
    pushGameHistory("slots", `${data.multiplier}×`, data.win > 0 ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
  }
}

// ==================== 2 & 3. SWEET BONANZA & ZEUS OLYMPUS (6×5 + REELS + FULL BONUS) ====================

function renderPayAnywhereSlotV6(box, histHtml, gameId, title, syms, playFn) {
  window._paSyms = syms;
  box.innerHTML = `
    ${histHtml}
    <div class="fs-banner" id="paFsBanner"><span>${gameId === "zeus" ? "⚡ ZEUS FREE SPINS (Глобал ×)" : "🍭 SWEET FREE SPINS (Бомбы до 100×)"}</span><span id="paFsCounter">1 / 10</span></div>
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
  el.innerHTML = grid.map((s, i) => `<div class="slot-tile ${hitSet.has(i) ? 'hit' : ''}"><span>${syms[s] || "⭐"}</span></div>`).join("");
}

function simPASpinDemoV6(isFS, isZeus) {
  const pool = isZeus ? [2, 2, 3, 4, 5, 8, 10, 15, 25, 50] : [2, 2, 3, 4, 5, 8, 10, 15, 25, 50, 100];
  const drawSym = () => {
    const r = Math.random();
    if (r < 0.22) return 0; if (r < 0.42) return 1; if (r < 0.58) return 2;
    if (r < 0.72) return 3; if (r < 0.83) return 4; if (r < 0.90) return 5;
    if (r < 0.95) return 6; if (r < 0.985) return 7; return 8;
  };
  const grid = Array.from({ length: 30 }, drawSym);
  const initial_grid = [...grid];
  const steps = [];
  let base_mult = 0;
  for (let t = 0; t < 6; t++) {
    const cnt = new Array(9).fill(0);
    grid.forEach(s => cnt[s]++);
    const exploded = new Set();
    let step_mult = 0;
    for (let sym = 0; sym < 9; sym++) {
      if (cnt[sym] >= 8) {
        step_mult += +(0.25 * (1 + sym * 0.45) * (cnt[sym] >= 12 ? 3 : cnt[sym] >= 10 ? 1.8 : 1)).toFixed(2);
        grid.forEach((gs, idx) => { if (gs === sym) exploded.add(idx); });
      }
    }
    if (!exploded.size) break;
    step_mult = +step_mult.toFixed(2);
    base_mult = +(base_mult + step_mult).toFixed(2);
    for (let col = 0; col < 6; col++) {
      const surv = [];
      for (let row = 4; row >= 0; row--) if (!exploded.has(row * 6 + col)) surv.push(grid[row * 6 + col]);
      while (surv.length < 5) surv.push(drawSym());
      for (let row = 4; row >= 0; row--) grid[row * 6 + col] = surv[4 - row];
    }
    steps.push({ exploded: [...exploded], step_mult, next_grid: [...grid] });
  }
  const bombs = [];
  let bomb_mult = 0;
  if (base_mult > 0 && Math.random() < (isFS ? 0.50 : 0.14)) {
    const nb = 1 + Math.floor(Math.random() * (isFS ? (isZeus ? 2 : 3) : 1));
    for (let i = 0; i < nb; i++) {
      const b = pool[Math.floor(Math.random() * pool.length)];
      bombs.push(b);
      bomb_mult += b;
    }
  }
  const total_mult = bomb_mult > 0 ? +(base_mult * bomb_mult).toFixed(2) : base_mult;
  return { initial_grid, steps, bombs, bomb_mult, base_mult, total_mult };
}

async function runPASlotCallV6(gameId, endpoint, syms, modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? +(bet * 50).toFixed(2) : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  v6SlotBusy = true; setBtnDisabled("playBtn", true);
  try {
    let data;
    if (state.isDemo) {
      if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
      deductBetNow(cost);
      const isZeus = gameId === "zeus";
      const base_spin = mode === "buy" ? { initial_grid: Array.from({ length: 30 }, () => Math.floor(Math.random() * 9)), steps: [], bombs: [], bomb_mult: 0, base_mult: 0, total_mult: 0 } : simPASpinDemoV6(false, isZeus);
      const bonus = mode === "buy" || (mode === "ante" ? Math.random() < 0.04 : Math.random() < 0.02);
      const free_spins = [];
      let totalMult = base_spin.total_mult;
      let globalMult = 0;
      if (bonus) {
        for (let i = 0; i < 10; i++) {
          const sp = simPASpinDemoV6(true, isZeus);
          if (isZeus && sp.base_mult > 0 && sp.bomb_mult > 0) {
            globalMult = Math.min(150, globalMult + sp.bomb_mult);
            sp.total_mult = +(sp.base_mult * globalMult).toFixed(2);
          }
          if (isZeus) sp.global_mult = globalMult;
          free_spins.push(sp);
          totalMult = +(totalMult + sp.total_mult).toFixed(2);
        }
      }
      const win = capDemoWin(+(bet * totalMult).toFixed(2));
      if (win > 0) applyBalance(getBal() + win);
      data = { mode, cost, base_spin, bonus_triggered: bonus, free_spins, multiplier: totalMult, win, balance: getBal() };
    } else {
      data = await apiFetch(endpoint, { method: "POST", body: JSON.stringify({ bet, mode }) });
    }

    const statusLbl = document.getElementById("paStatusLbl");
    const bombsEl = document.getElementById("paBombs");

    const playOne = async (sp, tag) => {
      if (!sp || !sp.initial_grid) return;
      if (bombsEl) bombsEl.innerHTML = "";
      await spinGridAnimV6("paGrid", 6, syms, () => drawPAGridV6(sp.initial_grid, [], syms));
      if (bombsEl && sp.bombs && sp.bombs.length) {
        bombsEl.innerHTML = sp.bombs.map(b => `<span class="bomb-chip bomb-pop">${gameId === "zeus" ? "⚡" : "💣"} ${b}×</span>`).join("");
      }
      for (let i = 0; i < (sp.steps || []).length; i++) {
        const st = sp.steps[i];
        if (statusLbl) statusLbl.textContent = `${tag}Каскад ${i + 1} • +${st.step_mult}×`;
        drawPAGridV6(i === 0 ? sp.initial_grid : sp.steps[i - 1].next_grid, st.exploded, syms);
        playSFX("win");
        haptic("tap");
        await v6Sleep(260);
        drawPAGridV6(st.next_grid, [], syms);
        await v6Sleep(180);
      }
      if (sp.bomb_mult > 0 && sp.base_mult > 0) {
        const gTxt = sp.global_mult ? `⚡ Глобал ${sp.global_mult}×` : `💣 Бомбы ×${sp.bomb_mult}`;
        playSFX("bigwin");
        spawnFloatTag("paBoard", `${gTxt} → ${sp.total_mult}×`);
        await v6Sleep(320);
      }
    };

    if (mode !== "buy" && data.base_spin) {
      await playOne(data.base_spin, "");
    }

    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("paFsBanner");
      const fc = document.getElementById("paFsCounter");
      showSlotBonusIntroV6("paBoard", gameId === "zeus" ? "⚡ GATES OF OLYMPUS BONUS!" : "🍭 SWEET BONANZA BONUS!", `${data.free_spins.length} FREE SPINS`);
      await v6Sleep(950);
      if (fb) fb.classList.add("show");
      let fsCum = 0;
      for (let i = 0; i < data.free_spins.length; i++) {
        const fs = data.free_spins[i];
        fsCum = +(fsCum + (fs.total_mult || 0)).toFixed(2);
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length} • +${fsCum}×` + (fs.global_mult ? ` • ⚡${fs.global_mult}×` : "");
        await playOne(fs, `FS ${i + 1}: `);
        await v6Sleep(140);
      }
      if (fb) fb.classList.remove("show");
    }

    if (!state.isDemo) applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("paBoard", gameId === "zeus" ? "ZEUS MEGA WIN!" : "SWEET BIG WIN!", data.win);
    if (statusLbl) statusLbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Нет совпадений";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}${state.isDemo ? " (ДЕМО)" : ""}`, gameId);
    pushGameHistory(gameId, `${data.multiplier}×`, data.win > 0 ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false); v6SlotBusy = false;
  }
}

function playSweetBonanzaV6(m) {
  runPASlotCallV6("sweetbonanza", "/api/play/sweetbonanza", PA_BONANZA_SYMS, m);
}
function playZeusV6(m) {
  runPASlotCallV6("zeus", "/api/play/zeus", PA_ZEUS_SYMS, m);
}

// ==================== 4. THE DOG HOUSE 5×3 (REELS + STICKY WILD 2x/3x BONUS) ====================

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

function simDogDemoSpinV6(isFS, sticky) {
  const lines = [
    [1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],
    [0,0,1,0,0],[2,2,1,2,2],[1,0,0,0,1],[1,2,2,2,1],[1,0,1,0,1],
    [1,2,1,2,1],[0,1,0,1,0],[2,1,2,1,2],[0,1,1,1,0],[2,1,1,1,2]
  ];
  const grid = new Array(15).fill(0), wild_mults = new Array(15).fill(0);
  const wc = isFS ? 0.08 : 0.08;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      const idx = row * 5 + col;
      if (isFS && sticky[idx] > 0) {
        grid[idx] = 9; wild_mults[idx] = sticky[idx];
      } else if (col >= 1 && col <= 3 && Math.random() < wc) {
        const wm = Math.random() < 0.35 ? 3 : 2;
        grid[idx] = 9; wild_mults[idx] = wm;
        if (isFS) sticky[idx] = wm;
      } else {
        grid[idx] = Math.floor(Math.random() * 9);
      }
    }
  }
  let mult = 0;
  const winSet = new Set();
  for (const ln of lines) {
    const t = grid[ln[0] * 5];
    if (t === 9) continue;
    let cnt = 1, wb = 0, cells = [ln[0] * 5];
    for (let col = 1; col < 5; col++) {
      const idx = ln[col] * 5 + col;
      if (grid[idx] === t || grid[idx] === 9) {
        cnt++; cells.push(idx);
        if (grid[idx] === 9) wb += wild_mults[idx];
      } else break;
    }
    if (cnt >= 3) {
      let p = (0.12 + t * 0.09) * (cnt === 5 ? 6 : cnt === 4 ? 2.2 : 1);
      if (wb > 0) p *= wb;
      mult += p;
      cells.forEach(c => winSet.add(c));
    }
  }
  return { grid, wild_mults, win_cells: [...winSet], mult: +mult.toFixed(2) };
}

async function playDogHouseV6(modeOverride) {
  if (v6SlotBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  const mode = modeOverride === "buy" ? "buy" : (v6AnteOn ? "ante" : "normal");
  const cost = mode === "buy" ? +(bet * 50).toFixed(2) : (mode === "ante" ? +(bet * 1.25).toFixed(2) : bet);

  v6SlotBusy = true; setBtnDisabled("playBtn", true);
  try {
    let data;
    if (state.isDemo) {
      if (cost > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
      deductBetNow(cost);
      const sticky = new Array(15).fill(0);
      const base_spin = mode === "buy" ? { grid: Array.from({ length: 15 }, () => Math.floor(Math.random() * 9)), wild_mults: new Array(15).fill(0), win_cells: [], mult: 0 } : simDogDemoSpinV6(false, sticky);
      const bonus = mode === "buy" || (mode === "ante" ? Math.random() < 0.04 : Math.random() < 0.02);
      const free_spins = [];
      let totalMult = base_spin.mult;
      if (bonus) {
        const fsSticky = new Array(15).fill(0);
        for (let i = 0; i < 9; i++) {
          const sp = simDogDemoSpinV6(true, fsSticky);
          free_spins.push(sp);
          totalMult = +(totalMult + sp.mult).toFixed(2);
        }
      }
      const win = capDemoWin(+(bet * totalMult).toFixed(2));
      if (win > 0) applyBalance(getBal() + win);
      data = { mode, cost, base_spin, bonus_triggered: bonus, free_spins, multiplier: totalMult, win, balance: getBal() };
    } else {
      data = await apiFetch("/api/play/doghouse", { method: "POST", body: JSON.stringify({ bet, mode }) });
    }

    const lbl = document.getElementById("dhStatusLbl");
    if (mode !== "buy" && data.base_spin) {
      await spinGridAnimV6("dhGrid", 5, DOG_SYMS, () => drawDogGridV6(data.base_spin.grid, data.base_spin.wild_mults, data.base_spin.win_cells));
      if (data.base_spin.mult > 0) {
        playSFX("win");
        spawnFloatTag("dhBoard", `+${data.base_spin.mult}×`);
      }
      await v6Sleep(220);
    }

    if (data.bonus_triggered && data.free_spins && data.free_spins.length) {
      const fb = document.getElementById("dhFsBanner");
      const fc = document.getElementById("dhFsCounter");
      showSlotBonusIntroV6("dhBoard", "🏠 DOG HOUSE BONUS!", `${data.free_spins.length} FREE SPINS • Липкие Wild 2×/3×`);
      await v6Sleep(950);
      if (fb) fb.classList.add("show");
      let fsCum = 0;
      for (let i = 0; i < data.free_spins.length; i++) {
        const fs = data.free_spins[i];
        fsCum = +(fsCum + (fs.mult || 0)).toFixed(2);
        if (fc) fc.textContent = `${i + 1} / ${data.free_spins.length} • +${fsCum}×`;
        if (lbl) lbl.textContent = `FS ${i + 1}: ${fs.mult > 0 ? `+${fs.mult}×` : "Крутим..."}`;
        await spinGridAnimV6("dhGrid", 5, DOG_SYMS, () => drawDogGridV6(fs.grid, fs.wild_mults, fs.win_cells));
        if (fs.mult > 0) {
          playSFX(fs.mult >= 5 ? "bigwin" : "win");
          haptic("tap");
          spawnFloatTag("dhBoard", `+${fs.mult}×`);
        }
        await v6Sleep(260);
      }
      if (fb) fb.classList.remove("show");
    }

    if (!state.isDemo) applyBalance(data.balance);
    if (data.multiplier >= 10) showSlotBigWin("dhBoard", "DOG HOUSE BIG WIN!", data.win);
    if (lbl) lbl.textContent = data.win > 0 ? `Итого ${data.multiplier}×` : "Мимо";
    showOutcome("gameResult", data.cost, data.win, `${data.multiplier}×${data.bonus_triggered ? " • БОНУС" : ""}${state.isDemo ? " (ДЕМО)" : ""}`, "doghouse");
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

// ==================== 9. CRYPTO MERGE (NEON FUSION REACTOR • 8 TIERS) ====================

const MERGE_TIERS = [
  { name: "DOGE",    ico: "🐕", color: "#eab308", mult: 1.0,  ch: 100 },
  { name: "TON",     ico: "💎", color: "#38bdf8", mult: 1.45, ch: 65 },
  { name: "SOL",     ico: "🟣", color: "#a855f7", mult: 2.25, ch: 60 },
  { name: "BNB",     ico: "🟡", color: "#f59e0b", mult: 3.80, ch: 56 },
  { name: "ETH",     ico: "🔷", color: "#60a5fa", mult: 6.80, ch: 52 },
  { name: "BTC",     ico: "₿",  color: "#f97316", mult: 13.5, ch: 48 },
  { name: "SATOSHI", ico: "⚡", color: "#22d3ee", mult: 30.0, ch: 42 },
  { name: "WHALE",   ico: "🐋", color: "#10b981", mult: 85.0, ch: 34 }
];
let mgV6 = { active: false, bet: 0, tier: 0, mult: 1.0 };

function renderCryptoMergeV6(box, histHtml) {
  const saved = !state.isDemo ? state.activeCryptoMerge : null;
  mgV6 = saved
    ? { active: true, bet: Number(saved.bet) || 1, tier: Number(saved.tier) || 0, mult: Number(saved.multiplier) || 1.0 }
    : { active: false, bet: 0, tier: 0, mult: 1.0 };
  box.innerHTML = `
    ${histHtml}
    <div class="cm-reactor" id="mgReactor">
      <div class="cm-reactor-hud">
        <span class="cm-tier-pill" id="mgMultLbl">🐕 DOGE • 1.00×</span>
        <span class="cm-chance-pill" id="mgChanceLbl">Шанс: 65%</span>
      </div>
      <div class="cm-core-stage">
        <div class="cm-ring-outer"></div>
        <div class="cm-orb cm-orb-l" id="mgOrbL">🐕</div>
        <div class="cm-core-token" id="mgCoreToken">
          <div class="cm-core-ico" id="mgCoreIco">🐕</div>
          <div class="cm-core-name" id="mgCoreName">DOGE</div>
          <div class="cm-core-mult" id="mgCoreMult">1.00×</div>
        </div>
        <div class="cm-orb cm-orb-r" id="mgOrbR">🐕</div>
      </div>
      <div class="cm-prob-track"><div class="cm-prob-fill" id="mgProbFill" style="width:65%;"></div></div>
    </div>
    <div class="merge-ladder" id="mgLadder"></div>
    ${betControlsHTML("⚡ ЗАПУСТИТЬ РЕАКТОР", "startMergeV6()")}
    <div class="btn-row" id="mgActRow" style="display:none;">
      <button class="action-btn" id="mgFuseBtn" onclick="fuseMergeV6()">⚡ СЛИЯНИЕ → TON (65%)</button>
      <button class="action-btn success" id="mgCashBtn" onclick="cashoutMergeV6()">ЗАБРАТЬ</button>
    </div>
    <div id="gameResult" class="result-banner"></div>
  `;
  updateMergeReactorUI();
  if (saved) {
    const bi = document.getElementById("betInput");
    if (bi) bi.value = mgV6.bet;
    const row = document.getElementById("mgActRow");
    if (row) row.style.display = "flex";
    const cb = document.getElementById("mgCashBtn");
    if (cb) {
      cb.disabled = mgV6.tier < 1;
      if (mgV6.tier >= 1) cb.textContent = `ЗАБРАТЬ $${Number(saved.potential_win || mgV6.bet * mgV6.mult).toFixed(2)}`;
    }
  }
}

function updateMergeReactorUI() {
  const cur = MERGE_TIERS[mgV6.tier] || MERGE_TIERS[0];
  const nxt = MERGE_TIERS[mgV6.tier + 1];
  const core = document.getElementById("mgCoreToken");
  if (core) core.style.setProperty("--cm-accent", cur.color);
  const ico = document.getElementById("mgCoreIco"); if (ico) ico.textContent = cur.ico;
  const nm = document.getElementById("mgCoreName"); if (nm) nm.textContent = cur.name;
  const mt = document.getElementById("mgCoreMult"); if (mt) mt.textContent = `${mgV6.mult}×`;
  const oL = document.getElementById("mgOrbL"); if (oL) oL.textContent = cur.ico;
  const oR = document.getElementById("mgOrbR"); if (oR) oR.textContent = nxt ? nxt.ico : cur.ico;
  const ml = document.getElementById("mgMultLbl"); if (ml) ml.textContent = `${cur.ico} ${cur.name} • ${mgV6.mult}×`;
  const cl = document.getElementById("mgChanceLbl"); if (cl) cl.textContent = nxt ? `След. ${nxt.name}: ${nxt.ch}%` : "МАКС. УРОВЕНЬ!";
  const pf = document.getElementById("mgProbFill"); if (pf) pf.style.width = `${nxt ? nxt.ch : 100}%`;
  const fb = document.getElementById("mgFuseBtn"); if (fb && nxt) fb.textContent = `⚡ СЛИЯНИЕ → ${nxt.ico} ${nxt.name} (${nxt.ch}%)`;
  drawMergeLadder();
}

function drawMergeLadder() {
  const el = document.getElementById("mgLadder");
  if (!el) return;
  el.innerHTML = MERGE_TIERS.map((t, i) => {
    const cls = i === mgV6.tier && mgV6.active ? "cur" : (i < mgV6.tier && mgV6.active ? "passed" : "");
    return `<div class="merge-tier-box ${cls}" style="${cls === 'cur' ? `border-color:${t.color};box-shadow:0 0 12px ${t.color}55;` : ''}"><div>${t.ico} ${t.name}</div><div style="font-family:var(--font-mono);color:var(--gold);">${t.mult}×</div></div>`;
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
  playSFX("tap");
  updateMergeReactorUI();
  document.getElementById("mgActRow").style.display = "flex";
  document.getElementById("mgCashBtn").disabled = true;
  document.getElementById("mgCashBtn").textContent = "ЗАБРАТЬ";
}

async function fuseMergeV6() {
  if (!mgV6.active) return;
  const reactor = document.getElementById("mgReactor");
  const fb = document.getElementById("mgFuseBtn");
  if (fb) fb.disabled = true;
  if (reactor) { reactor.classList.remove("cm-win-fx", "cm-rug-fx"); reactor.classList.add("cm-fusing"); }
  playSFX("tick");
  await v6Sleep(380);

  let d;
  if (state.isDemo) {
    const nt = mgV6.tier + 1;
    const cfg = MERGE_TIERS[nt];
    if (Math.random() * 100 >= cfg.ch) {
      d = { status: "rug", balance: getBal() };
    } else if (nt === MERGE_TIERS.length - 1) {
      const win = capDemoWin(+(mgV6.bet * cfg.mult).toFixed(2));
      applyBalance(getBal() + win);
      d = { status: "max_win", tier: nt, token: cfg.name, multiplier: cfg.mult, win, balance: getBal() };
    } else {
      d = { status: "merged", tier: nt, token: cfg.name, multiplier: cfg.mult, potential_win: capDemoWin(+(mgV6.bet * cfg.mult).toFixed(2)) };
    }
  } else {
    try {
      d = await apiFetch("/api/play/cryptomerge/fuse", { method: "POST", body: "{}" });
    } catch (e) {
      if (reactor) reactor.classList.remove("cm-fusing");
      if (fb) fb.disabled = false;
      showToast(e.message, "error");
      return;
    }
  }

  if (reactor) reactor.classList.remove("cm-fusing");
  if (fb) fb.disabled = false;

  if (d.status === "rug") {
    mgV6.active = false;
    state.activeCryptoMerge = null;
    if (reactor) { reactor.classList.add("cm-rug-fx"); setTimeout(() => reactor.classList.remove("cm-rug-fx"), 650); }
    playSFX("boom"); haptic("lose");
    document.getElementById("mgActRow").style.display = "none";
    showOutcome("gameResult", mgV6.bet, 0, "💀 RUG PULL — токен сгорел", "cryptomerge");
    pushGameHistory("cryptomerge", "RUG", "lose");
  } else if (d.status === "max_win") {
    mgV6.tier = d.tier; mgV6.mult = d.multiplier; mgV6.active = false;
    state.activeCryptoMerge = null;
    applyBalance(d.balance);
    if (reactor) reactor.classList.add("cm-win-fx");
    playSFX("bigwin"); haptic("win");
    document.getElementById("mgActRow").style.display = "none";
    showOutcome("gameResult", mgV6.bet, d.win, `🐋 WHALE ${d.multiplier}×!`, "cryptomerge");
    pushGameHistory("cryptomerge", `${d.multiplier}×`, "win");
  } else {
    mgV6.tier = d.tier; mgV6.mult = d.multiplier;
    if (!state.isDemo) state.activeCryptoMerge = { bet: mgV6.bet, tier: mgV6.tier, multiplier: mgV6.mult, potential_win: d.potential_win };
    if (reactor) { reactor.classList.add("cm-win-fx"); setTimeout(() => reactor.classList.remove("cm-win-fx"), 500); }
    playSFX("win"); haptic("tap");
    spawnFloatTag("mgReactor", `${MERGE_TIERS[mgV6.tier].ico} ${d.multiplier}×`);
    const cb = document.getElementById("mgCashBtn");
    if (cb) { cb.disabled = false; cb.textContent = `ЗАБРАТЬ $${Number(d.potential_win).toFixed(2)}`; }
  }
  updateMergeReactorUI();
}

async function cashoutMergeV6() {
  if (!mgV6.active || mgV6.tier < 1) return;
  let d;
  if (state.isDemo) {
    const win = capDemoWin(+(mgV6.bet * mgV6.mult).toFixed(2));
    applyBalance(getBal() + win);
    d = { multiplier: mgV6.mult, win, balance: getBal() };
  } else {
    try {
      d = await apiFetch("/api/play/cryptomerge/cashout", { method: "POST", body: "{}" });
      applyBalance(d.balance);
    } catch (e) { showToast(e.message, "error"); return; }
  }
  mgV6.active = false;
  state.activeCryptoMerge = null;
  document.getElementById("mgActRow").style.display = "none";
  playSFX("bigwin"); haptic("win");
  showOutcome("gameResult", mgV6.bet, d.win, `Фиксация ${d.multiplier}×`, "cryptomerge");
  pushGameHistory("cryptomerge", `${d.multiplier}×`, "win");
  updateMergeReactorUI();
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

// ==================== 11. MINECRAFT (SVG-ГРАФИКА БЛОКОВ И КИРОК + ЛУТ НА КАЖДОМ БЛОКЕ + MP3) ====================

const MC_TIERS_UI = [
  { id: "wood",      name: "Деревянная",  mult: 1.0,  maxDur: 14, color: "#d97706", blade: "#b45309", hi: "#f59e0b" },
  { id: "stone",     name: "Каменная",    mult: 1.6,  maxDur: 18, color: "#94a3b8", blade: "#64748b", hi: "#cbd5e1" },
  { id: "iron",      name: "Железная",    mult: 2.6,  maxDur: 22, color: "#e2e8f0", blade: "#cbd5e1", hi: "#ffffff" },
  { id: "gold",      name: "Золотая",     mult: 4.2,  maxDur: 24, color: "#facc15", blade: "#eab308", hi: "#fef08a" },
  { id: "diamond",   name: "Алмазная",    mult: 7.5,  maxDur: 28, color: "#38bdf8", blade: "#0284c7", hi: "#7dd3fc" },
  { id: "netherite", name: "Незеритовая", mult: 15.0, maxDur: 34, color: "#c084fc", blade: "#6b21a8", hi: "#e879f9" }
];

const MC_BLOCKS_UI = {
  dirt:      { cls: "mcb-dirt",      short: "Земля",    hp: 2 },
  stone:     { cls: "mcb-stone",     short: "Камень",   hp: 3 },
  coal:      { cls: "mcb-coal",      short: "Уголь",    hp: 3 },
  iron:      { cls: "mcb-iron",      short: "Железо",   hp: 4 },
  gold:      { cls: "mcb-gold",      short: "Золото",   hp: 4 },
  diamond:   { cls: "mcb-diamond",   short: "Алмаз",    hp: 5 },
  obsidian:  { cls: "mcb-obsidian",  short: "Обсидиан", hp: 7 },
  upgrade:   { cls: "mcb-upgrade",   short: "Апгрейд",  hp: 2 },
  workbench: { cls: "mcb-workbench", short: "Верстак",  hp: 2 }
};

function mcPickaxeSVG(tierId, size = 54) {
  const t = MC_TIERS_UI.find(x => x.id === tierId) || MC_TIERS_UI[0];
  return `<svg class="mc-svg-pick" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="pg-${t.id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="${t.color}" flood-opacity="0.55"/></filter></defs>
    <g filter="url(#pg-${t.id})">
      <rect x="12" y="44" width="8" height="8" rx="1.5" fill="#78350f"/>
      <rect x="18" y="38" width="8" height="8" rx="1.5" fill="#92400e"/>
      <rect x="24" y="32" width="8" height="8" rx="1.5" fill="#78350f"/>
      <rect x="30" y="26" width="8" height="8" rx="1.5" fill="#92400e"/>
      <rect x="36" y="20" width="8" height="8" rx="1.5" fill="#78350f"/>
      <path d="M18 10 H44 V18 H54 V42 H46 V24 H36 V18 H18 Z" fill="${t.blade}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M21 12 H42 V16 H21 Z M48 20 H52 V38 H48 Z" fill="${t.hi}" opacity="0.85"/>
    </g>
  </svg>`;
}

function mcBlockSVG(blockId, size = 62) {
  const pal = {
    dirt:      { top: "#22c55e", left: "#92400e", right: "#78350f", ore: null },
    stone:     { top: "#94a3b8", left: "#64748b", right: "#475569", ore: null },
    coal:      { top: "#64748b", left: "#475569", right: "#334155", ore: "#0f172a" },
    iron:      { top: "#94a3b8", left: "#64748b", right: "#475569", ore: "#f8fafc" },
    gold:      { top: "#94a3b8", left: "#64748b", right: "#475569", ore: "#facc15" },
    diamond:   { top: "#64748b", left: "#475569", right: "#334155", ore: "#38bdf8" },
    obsidian:  { top: "#4c1d95", left: "#2e1065", right: "#1e1b4b", ore: "#a855f7" },
    upgrade:   { top: "#38bdf8", left: "#0284c7", right: "#0369a1", ore: "#fde047" },
    workbench: { top: "#f59e0b", left: "#b45309", right: "#78350f", ore: "#fef3c7" }
  };
  const p = pal[blockId] || pal.stone;
  const ores = p.ore ? `
    <rect x="16" y="31" width="6" height="5" rx="1" fill="${p.ore}"/>
    <rect x="24" y="42" width="5" height="5" rx="1" fill="${p.ore}"/>
    <rect x="38" y="34" width="6" height="5" rx="1" fill="${p.ore}"/>
    <rect x="44" y="43" width="5" height="4" rx="1" fill="${p.ore}"/>
    <rect x="28" y="14" width="7" height="4" rx="1" fill="${p.ore}" opacity="0.9"/>
  ` : (blockId === "dirt" ? `<path d="M10 22 L32 33 L54 22 L54 28 L32 39 L10 28 Z" fill="#16a34a"/>` : "");
  const badge = blockId === "upgrade"
    ? `<path d="M32 10 L40 19 H35 V26 H29 V19 H24 Z" fill="#fde047"/>`
    : (blockId === "workbench" ? `<path d="M22 14 H42 M32 9 V23" stroke="#78350f" stroke-width="2.5" stroke-linecap="round"/>` : "");
  return `<svg class="mc-svg-block" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
    <polygon points="32,6 56,19 32,32 8,19" fill="${p.top}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="8,19 32,32 32,58 8,45" fill="${p.left}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="56,19 32,32 32,58 56,45" fill="${p.right}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
    ${ores}${badge}
  </svg>`;
}

const _mcAudioCache = {};
function playMCSfx(kind) {
  if (!state.soundOn) return;
  const files = {
    upgrade: "/static/sfx/mc_upgrade.mp3",
    repair:  "/static/sfx/mc_repair.mp3",
    broken:  "/static/sfx/mc_break.mp3"
  };
  const url = files[kind];
  if (url) {
    try {
      if (!_mcAudioCache[kind]) _mcAudioCache[kind] = new Audio(url);
      const a = _mcAudioCache[kind].cloneNode();
      a.volume = 0.72;
      a.play().catch(() => playSFX(kind === "broken" ? "boom" : "bigwin"));
      return;
    } catch {}
  }
  playSFX(kind === "hit" ? "tick" : (kind === "ore" ? "win" : "tap"));
}

let mcBusy = false;
let mcTurbo = false;

function renderMinecraftV6(box, histHtml) {
  mcBusy = false;
  box.innerHTML = `
    ${histHtml}
    <div class="mc-stage" id="mcStage">
      <div class="mc-hud">
        <div class="mc-pick-info">
          <span class="mc-pick-badge" id="mcPickBadge" style="border-color:#d97706;color:#fbbf24;">Деревянная • 1.0×</span>
          <span class="mc-loot-val" id="mcLootVal">$0.00</span>
        </div>
        <div class="mc-dur-wrap">
          <div class="mc-dur-lbl"><span>Прочность кирки</span><span id="mcDurTxt">14 / 14</span></div>
          <div class="mc-dur-bar"><div class="mc-dur-fill" id="mcDurFill" style="width:100%;"></div></div>
        </div>
      </div>

      <div class="mc-arena" id="mcArena">
        <div class="mc-pickaxe-actor" id="mcPickaxe">${mcPickaxeSVG("wood", 56)}</div>
        <div class="mc-block-wrap">
          <div class="mc-active-block mcb-stone" id="mcCurBlock">
            <div class="mc-cracks" id="mcCracks"></div>
            <div class="mc-blk-ico" id="mcCurIco">${mcBlockSVG("stone", 62)}</div>
            <span class="mc-blk-name" id="mcCurName">Готов к добыче</span>
          </div>
          <div class="mc-bhp-wrap">
            <div class="mc-bhp-bar"><div class="mc-bhp-fill" id="mcBhpFill" style="width:100%;"></div></div>
            <span class="mc-bhp-txt" id="mcBhpTxt">HP блока: —</span>
          </div>
        </div>
      </div>

      <div class="mc-trail" id="mcTrail">
        <span style="font-size:11px;color:var(--muted);">Апгрейд усиливает кирку • Верстак чинит до 100% • У каждого блока свой HP</span>
      </div>
    </div>

    <div class="choice-group" style="margin-top:8px;">
      <button class="choice-btn ${!mcTurbo?'selected':''}" id="mcSpd-norm" onclick="setMCTurboV6(false)">Обычная скорость</button>
      <button class="choice-btn ${mcTurbo?'selected':''}" id="mcSpd-turbo" onclick="setMCTurboV6(true)">⚡ TURBO</button>
    </div>

    ${betControlsHTML("ЗАПУСТИТЬ КИРКУ", "playMinecraftV6()")}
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
    ["dirt","Земля",24,0.014,1,2], ["stone","Камень",22,0.024,2,3], ["coal","Уголь",16,0.033,2,3],
    ["iron","Железная руда",11,0.057,2,4], ["gold","Золотая руда",6,0.119,2,4], ["diamond","Алмаз",3,0.277,3,5],
    ["obsidian","Обсидиан",8,0.048,4,7], ["upgrade","Блок апгрейда",6,0,0,2], ["workbench","Верстак",4,0,0,2]
  ];
  let tier = 0, dur = MC_TIERS_UI[0].maxDur, maxTier = 0, repairs = 0, totalMult = 0;
  const events = [];
  for (let step = 1; step <= 80 && dur > 0; step++) {
    let r = Math.floor(Math.random() * 100), acc = 0, blk = pool[0];
    for (const p of pool) { acc += p[2]; if (r < acc) { blk = p; break; } }
    let ev = "mine", payMult = 0;
    if (blk[0] === "upgrade") {
      if (tier < MC_TIERS_UI.length - 1) {
        tier++; if (tier > maxTier) maxTier = tier;
        dur = Math.min(MC_TIERS_UI[tier].maxDur, dur + 4);
        ev = "upgrade";
      } else {
        payMult = +(0.215 * MC_TIERS_UI[tier].mult).toFixed(2);
        totalMult = +(totalMult + payMult).toFixed(2);
        dur = Math.max(0, dur - 2);
      }
    } else if (blk[0] === "workbench") {
      dur = MC_TIERS_UI[tier].maxDur; repairs++; ev = "repair";
    } else {
      payMult = +(blk[3] * MC_TIERS_UI[tier].mult).toFixed(2);
      totalMult = +(totalMult + payMult).toFixed(2);
      dur = Math.max(0, dur - blk[4]);
    }
    if (dur === 0) ev = "broken";
    const curT = MC_TIERS_UI[tier];
    events.push({
      step, block_id: blk[0], block_name: blk[1], block_hp: blk[5], event: ev,
      tier, tier_id: curT.id, tier_name: curT.name, tier_mult: curT.mult,
      durability: dur, max_dur: curT.maxDur,
      payout_mult: payMult, payout: +(bet * payMult).toFixed(2),
      total_win: capDemoWin(+(bet * totalMult).toFixed(2))
    });
  }
  const win = capDemoWin(+(bet * totalMult).toFixed(2));
  return { events, multiplier: totalMult, win, max_tier_name: MC_TIERS_UI[maxTier].name, repairs };
}

async function playMinecraftV6() {
  if (mcBusy) return;
  const bet = v6SafeBet();
  if (!bet) return;
  mcBusy = true; setBtnDisabled("playBtn", true);
  try {
    let data;
    if (state.isDemo) {
      if (bet > getBal()) { showToast("Недостаточно демо-средств", "error"); return; }
      deductBetNow(bet);
      data = simMinecraftDemoV6(bet);
      if (data.win > 0) applyBalance(getBal() + data.win);
      data.balance = getBal();
    } else {
      data = await apiFetch("/api/play/minecraft", { method: "POST", body: JSON.stringify({ bet }) });
    }

    const pickEl = document.getElementById("mcPickaxe");
    const blkEl = document.getElementById("mcCurBlock");
    const icoEl = document.getElementById("mcCurIco");
    const nameEl = document.getElementById("mcCurName");
    const badgeEl = document.getElementById("mcPickBadge");
    const lootEl = document.getElementById("mcLootVal");
    const durTxt = document.getElementById("mcDurTxt");
    const durFill = document.getElementById("mcDurFill");
    const trailEl = document.getElementById("mcTrail");
    const cracksEl = document.getElementById("mcCracks");
    const bhpFill = document.getElementById("mcBhpFill");
    const bhpTxt = document.getElementById("mcBhpTxt");

    if (trailEl) trailEl.innerHTML = "";
    if (lootEl) lootEl.textContent = "$0.00";
    let curTierId = "wood";
    if (pickEl) pickEl.innerHTML = mcPickaxeSVG("wood", 56);
    const hitDelay = mcTurbo ? 58 : 175;

    for (const ev of (data.events || [])) {
      if (state.currentGame !== "minecraft") break;
      const bUI = MC_BLOCKS_UI[ev.block_id] || MC_BLOCKS_UI.stone;
      const tUI = MC_TIERS_UI[ev.tier] || MC_TIERS_UI[0];
      const totalHP = ev.block_hp || bUI.hp || 3;

      if (blkEl) {
        blkEl.className = `mc-active-block ${bUI.cls}`;
        blkEl.classList.remove("mc-shatter");
      }
      if (icoEl) icoEl.innerHTML = mcBlockSVG(ev.block_id, 62);
      if (nameEl) nameEl.textContent = ev.block_name;
      if (cracksEl) cracksEl.style.opacity = "0";
      if (bhpFill) bhpFill.style.width = "100%";
      if (bhpTxt) bhpTxt.textContent = `HP блока: ${totalHP} / ${totalHP}`;

      for (let h = 1; h <= totalHP; h++) {
        if (state.currentGame !== "minecraft") break;
        if (pickEl) {
          pickEl.classList.remove("swing");
          void pickEl.offsetWidth;
          pickEl.classList.add("swing");
        }
        if (blkEl) {
          blkEl.classList.remove("hit-shake");
          void blkEl.offsetWidth;
          blkEl.classList.add("hit-shake");
        }
        const rem = totalHP - h;
        const crackPct = Math.min(0.9, (h / totalHP) * 0.92);
        if (cracksEl) cracksEl.style.opacity = crackPct.toFixed(2);
        if (bhpFill) bhpFill.style.width = `${Math.max(0, (rem / totalHP) * 100)}%`;
        if (bhpTxt) bhpTxt.textContent = `HP блока: ${rem} / ${totalHP}`;
        if (h < totalHP) {
          playMCSfx("hit");
          await v6Sleep(hitDelay);
        }
      }

      if (blkEl) blkEl.classList.add("mc-shatter");
      const blockPay = Number(ev.payout || 0);
      const cumWin = Number(ev.total_win || 0);

      if (ev.tier_id && ev.tier_id !== curTierId) {
        curTierId = ev.tier_id;
        if (pickEl) pickEl.innerHTML = mcPickaxeSVG(curTierId, 56);
      }

      if (ev.event === "upgrade") {
        playMCSfx("upgrade"); haptic("win");
        spawnFloatTag("mcStage", `АПГРЕЙД: ${ev.tier_name} (${ev.tier_mult}×)`);
      } else if (ev.event === "repair") {
        playMCSfx("repair"); haptic("win");
        spawnFloatTag("mcStage", `ПОЧИНКА 100%`);
      } else if (ev.event === "broken") {
        playMCSfx("broken"); haptic("lose");
        spawnFloatTag("mcStage", blockPay > 0 ? `+$${blockPay.toFixed(2)} • Кирка сломалась!` : "Кирка сломалась!");
      } else {
        playMCSfx(ev.block_id === "diamond" || ev.block_id === "gold" ? "ore" : "hit");
        if (blockPay > 0) {
          spawnFloatTag("mcStage", `+$${blockPay.toFixed(2)}`);
        }
      }

      if (badgeEl) {
        badgeEl.textContent = `${ev.tier_name} • ${ev.tier_mult}×`;
        badgeEl.style.borderColor = tUI.color;
        badgeEl.style.color = tUI.color;
      }
      if (lootEl) {
        lootEl.textContent = `$${cumWin.toFixed(2)}`;
        lootEl.classList.remove("mc-loot-pop");
        void lootEl.offsetWidth;
        lootEl.classList.add("mc-loot-pop");
      }
      if (durTxt) durTxt.textContent = `${ev.durability} / ${ev.max_dur}`;
      if (durFill) {
        const pct = Math.max(0, Math.min(100, (ev.durability / Math.max(1, ev.max_dur)) * 100));
        durFill.style.width = `${pct}%`;
        durFill.style.background = pct > 50 ? "var(--green)" : (pct > 25 ? "var(--gold)" : "var(--red)");
      }
      if (trailEl) {
        const chip = document.createElement("span");
        chip.className = "mc-trail-chip";
        chip.innerHTML = `${mcBlockSVG(ev.block_id, 18)}<span>${blockPay > 0 ? `+$${blockPay.toFixed(2)}` : bUI.short}</span>`;
        trailEl.appendChild(chip);
        trailEl.scrollLeft = trailEl.scrollWidth;
      }
      await v6Sleep(mcTurbo ? 90 : 230);
    }

    if (!state.isDemo) applyBalance(data.balance);
    showOutcome("gameResult", bet, data.win, `${data.multiplier}× • ${data.max_tier_name}${state.isDemo ? " (ДЕМО)" : ""}`, "minecraft");
    pushGameHistory("minecraft", `${data.multiplier}×`, data.win >= bet ? "win" : "lose");
  } catch (e) {
    showToast(e.message, "error");
  } finally {
    setBtnDisabled("playBtn", false); mcBusy = false;
  }
}

// ==================== 12. PvP ARENA (ФИКС НИКОВ + РЕАЛЬНЫЙ РЕВАНШ С ПОДТВЕРЖДЕНИЕМ) ====================

let pvpActiveRoom = null; // { id, game_type, bet, state: 'waiting'|'animating'|'finished'|'rematch_waiting', opponent_id, opponent, i_won, payout, detail, rematch_id }
let pvpIncomingRematch = null;

function renderPvPArenaV6(box, histHtml) {
  window._pvpType = window._pvpType || "coinflip";
  box.innerHTML = `
    <div id="pvpRematchBannerWrap"></div>
    <div id="pvpDuelWrap" style="display:none;"></div>
    <div id="pvpLobbyWrap">
      <div class="choice-group">
        <button class="choice-btn ${window._pvpType==='coinflip'?'selected':''}" id="pvpT-coinflip" onclick="setPvPType('coinflip')">🪙 Монетка</button>
        <button class="choice-btn ${window._pvpType==='dice'?'selected':''}" id="pvpT-dice" onclick="setPvPType('dice')">🎲 Кубики</button>
        <button class="choice-btn ${window._pvpType==='rps'?'selected':''}" id="pvpT-rps" onclick="setPvPType('rps')">✂️ КНБ</button>
      </div>
      ${betControlsHTML("⚔️ СОЗДАТЬ PvP КОМНАТУ (1.90×)", "createPvPRoomV6()")}
      <div class="section-title"><span>ОТКРЫТЫЕ КОМНАТЫ ИГРОКОВ</span><button class="chip-btn" onclick="loadPvPRoomsV6()">↻</button></div>
      <div id="pvpOpenList"><div style="color:var(--muted);font-size:12px;">Загрузка комнат...</div></div>
      <div class="section-title"><span>ПОСЛЕДНИЕ ДУЭЛИ</span></div>
      <div id="pvpRecentList"></div>
    </div>
    <div id="gameResult" class="result-banner"></div>
  `;
  if (pvpActiveRoom && pvpActiveRoom.state !== "waiting" && pvpActiveRoom.state !== "rematch_waiting") {
    pvpActiveRoom = null;
  }
  if (pvpActiveRoom) renderPvPDuelStageV6();
  renderPvPRematchBannerV6();
  loadPvPRoomsV6();
  v6PollTimer = setInterval(loadPvPRoomsV6, 1500);
}

function setPvPType(t) {
  window._pvpType = t;
  ["coinflip","dice","rps"].forEach(x => { const b = document.getElementById(`pvpT-${x}`); if (b) b.classList.toggle("selected", x === t); });
}

function renderPvPRematchBannerV6() {
  const el = document.getElementById("pvpRematchBannerWrap");
  if (!el) return;
  const inc = pvpIncomingRematch;
  if (!inc || inc.status !== "pending") {
    el.innerHTML = "";
    return;
  }
  const gNames = { coinflip: "🪙 Монетка", dice: "🎲 Кубики", rps: "✂️ КНБ" };
  el.innerHTML = `
    <div class="pvp-rematch-banner">
      <div class="prb-title">⚔️ ${escHtml(inc.from_name)} предлагает РЕВАНШ!</div>
      <div class="prb-sub">${gNames[inc.game_type] || inc.game_type} • Ставка $${Number(inc.bet).toFixed(2)} (выигрыш $${(inc.bet * 1.9).toFixed(2)})</div>
      <div class="btn-row" style="margin-top:8px;">
        <button class="action-btn success" onclick="respondPvPRematchV6(${inc.id}, true)">✅ ПРИНЯТЬ</button>
        <button class="action-btn danger-soft" onclick="respondPvPRematchV6(${inc.id}, false)">✕ ОТКЛОНИТЬ</button>
      </div>
    </div>
  `;
}

function renderPvPDuelStageV6() {
  const wrap = document.getElementById("pvpDuelWrap");
  const lobby = document.getElementById("pvpLobbyWrap");
  if (!wrap || !lobby) return;
  if (!pvpActiveRoom) {
    wrap.style.display = "none";
    lobby.style.display = "block";
    return;
  }
  lobby.style.display = "none";
  wrap.style.display = "block";
  const r = pvpActiveRoom;
  const gNames = { coinflip: "🪙 Монетка", dice: "🎲 Кубики", rps: "✂️ КНБ" };
  const myName = escHtml(state.username || "Вы");
  const oppName = r.opponent ? escHtml(r.opponent) : "Поиск соперника...";
  const potWin = +(r.bet * 1.9).toFixed(2);

  let centerHtml = "";
  let btnsHtml = "";
  if (r.state === "waiting") {
    centerHtml = `
      <div class="pvp-radar-wrap">
        <div class="pvp-radar-ring"></div>
        <div class="pvp-radar-ico">${r.game_type === "dice" ? "🎲" : (r.game_type === "rps" ? "✊" : "🪙")}</div>
      </div>
      <div class="pvp-wait-txt">Ожидаем второго игрока в комнате #${r.id}...</div>
    `;
    btnsHtml = `<button class="action-btn danger" onclick="cancelPvPRoomV6(${r.id})">✕ ОТМЕНИТЬ И ВЕРНУТЬ $${r.bet.toFixed(2)}</button>`;
  } else if (r.state === "rematch_waiting") {
    centerHtml = `
      <div class="pvp-radar-wrap">
        <div class="pvp-radar-ring"></div>
        <div class="pvp-radar-ico">⚔️</div>
      </div>
      <div class="pvp-wait-txt">Предложение реванша отправлено <b>${oppName}</b>... Ждём ответа</div>
    `;
    btnsHtml = `<button class="action-btn danger" onclick="cancelPvPRematchOfferV6(${r.rematch_id})">✕ ОТМЕНИТЬ РЕВАНШ</button>`;
  } else if (r.state === "animating") {
    const animIco = r.game_type === "dice" ? `<div class="pvp-anim-dice">🎲 <span>VS</span> 🎲</div>`
      : (r.game_type === "rps" ? `<div class="pvp-anim-rps">✊ <span>VS</span> ✊</div>`
      : `<div class="pvp-anim-coin">🪙</div>`);
    centerHtml = `${animIco}<div class="pvp-wait-txt" style="color:var(--gold);">Идёт дуэль с ${oppName}...</div>`;
    btnsHtml = `<button class="action-btn" disabled>⚔️ Определяем победителя...</button>`;
  } else {
    centerHtml = `
      <div class="pvp-res-badge ${r.i_won ? 'win' : 'lose'}">
        ${r.i_won ? `🏆 ПОБЕДА! +$${Number(r.payout || potWin).toFixed(2)}` : `😔 ПОРАЖЕНИЕ (-$${r.bet.toFixed(2)})`}
      </div>
      <div class="pvp-res-detail">${escHtml(r.detail || "")}</div>
    `;
    const rematchBtn = r.opponent_id
      ? `<button class="action-btn success" onclick="offerPvPRematchV6()">⚔️ РЕВАНШ ($${r.bet.toFixed(2)})</button>`
      : "";
    btnsHtml = `
      <div class="btn-row">
        ${rematchBtn}
        <button class="action-btn" onclick="leavePvPStageV6()">← В ЛОББИ</button>
      </div>
    `;
  }

  wrap.innerHTML = `
    <div class="pvp-duel-stage">
      <div class="pvp-duel-top">
        <span>${gNames[r.game_type] || r.game_type}${r.id ? ` • Комната #${r.id}` : ""}</span>
        <span style="color:var(--gold);font-family:var(--font-mono);">Банк $${potWin.toFixed(2)}</span>
      </div>
      <div class="pvp-versus-row">
        <div class="pvp-fighter me"><div class="pvp-avatar">😎</div><div class="pvp-fname">${myName}</div></div>
        <div class="pvp-vs-pill">VS</div>
        <div class="pvp-fighter ${r.opponent ? 'ready' : 'searching'}"><div class="pvp-avatar">${r.opponent ? "🔥" : "⏳"}</div><div class="pvp-fname">${oppName}</div></div>
      </div>
      <div class="pvp-stage-center">${centerHtml}</div>
      <div class="pvp-stage-actions">${btnsHtml}</div>
    </div>
  `;
}

async function playPvPDuelAnimationV6(roomObj) {
  pvpActiveRoom = { ...roomObj, state: "animating" };
  renderPvPDuelStageV6();
  playSFX("tick"); haptic("tap");
  await v6Sleep(500);
  playSFX("tick");
  await v6Sleep(650);
  pvpActiveRoom.state = "finished";
  renderPvPDuelStageV6();
  playSFX(pvpActiveRoom.i_won ? "bigwin" : "lose");
  haptic(pvpActiveRoom.i_won ? "win" : "lose");
  if (typeof fetchMe === "function") fetchMe().catch(() => {});
}

function leavePvPStageV6() {
  if (pvpIncomingRematch && pvpIncomingRematch.status === "pending") {
    apiFetch("/api/pvp/rematch/respond", { method: "POST", body: JSON.stringify({ rematch_id: pvpIncomingRematch.id, accept: false }) }).catch(() => {});
    pvpIncomingRematch = null;
    renderPvPRematchBannerV6();
  }
  pvpActiveRoom = null;
  renderPvPDuelStageV6();
  loadPvPRoomsV6();
}

async function offerPvPRematchV6() {
  if (!pvpActiveRoom || !pvpActiveRoom.opponent_id) return;
  try {
    const d = await apiFetch("/api/pvp/rematch/offer", {
      method: "POST",
      body: JSON.stringify({
        opponent_id: pvpActiveRoom.opponent_id,
        game_type: pvpActiveRoom.game_type,
        bet: pvpActiveRoom.bet
      })
    });
    pvpActiveRoom = { ...pvpActiveRoom, state: "rematch_waiting", rematch_id: d.rematch_id };
    renderPvPDuelStageV6();
    showToast(`⚔️ Предложение реванша отправлено ${d.to_name}`, "info");
  } catch (e) { showToast(e.message, "error"); }
}

async function cancelPvPRematchOfferV6(rematchId) {
  try {
    await apiFetch("/api/pvp/rematch/respond", { method: "POST", body: JSON.stringify({ rematch_id: rematchId, accept: false }) });
  } catch {}
  pvpActiveRoom = null;
  renderPvPDuelStageV6();
  showToast("Реванш отменён", "info");
}

async function respondPvPRematchV6(rematchId, accept) {
  try {
    const d = await apiFetch("/api/pvp/rematch/respond", { method: "POST", body: JSON.stringify({ rematch_id: rematchId, accept }) });
    pvpIncomingRematch = null;
    renderPvPRematchBannerV6();
    if (!accept) {
      showToast("Вы отклонили реванш", "info");
      pvpActiveRoom = null;
      renderPvPDuelStageV6();
      return;
    }
    applyBalance(d.balance);
    await playPvPDuelAnimationV6({
      id: d.room_id, game_type: d.game_type, bet: d.bet,
      opponent_id: d.opponent_id, opponent: d.opponent_name,
      i_won: !!d.i_won, payout: d.payout || 0, detail: d.result_detail
    });
  } catch (e) {
    pvpIncomingRematch = null;
    renderPvPRematchBannerV6();
    showToast(e.message, "error");
  }
}

async function loadPvPRoomsV6() {
  if (state.currentGame !== "pvp" || v6PollBusy) return;
  v6PollBusy = true;
  try {
    const d = await apiFetch("/api/pvp/list");
    if (state.currentGame !== "pvp") return;
    const myId = Number(state.userId || 0);

    // 1. Incoming rematch offer for me
    pvpIncomingRematch = (d.rematch_incoming && d.rematch_incoming.status === "pending") ? d.rematch_incoming : null;
    renderPvPRematchBannerV6();

    // 2. Outgoing rematch offer status (I offered rematch and am waiting)
    if (pvpActiveRoom && pvpActiveRoom.state === "rematch_waiting" && d.rematch_outgoing && d.rematch_outgoing.id === pvpActiveRoom.rematch_id) {
      const out = d.rematch_outgoing;
      if (out.status === "accepted") {
        await playPvPDuelAnimationV6({
          id: out.room_id, game_type: out.game_type, bet: out.bet,
          opponent_id: out.to_id, opponent: out.to_name,
          i_won: out.winner_id === myId, payout: out.winner_id === myId ? out.payout : 0,
          detail: out.result_detail
        });
        return;
      } else if (out.status === "declined" || out.status === "expired") {
        pvpActiveRoom = null;
        renderPvPDuelStageV6();
        showToast("Соперник отказался от реванша или вышел из арены", "warn");
      }
    }

    // 3. Waiting in my open room: check if opponent joined & finished
    if (pvpActiveRoom && pvpActiveRoom.state === "waiting") {
      const done = (d.recent || []).find(r => r.id === pvpActiveRoom.id && r.status === "finished");
      if (done) {
        const isCreator = Number(done.creator_id) === myId;
        const oppId = isCreator ? Number(done.opponent_id) : Number(done.creator_id);
        const oppName = isCreator ? done.opponent_name : done.creator_name;
        const iWon = Number(done.winner_id) === myId;
        await playPvPDuelAnimationV6({
          id: done.id, game_type: done.game_type, bet: done.bet,
          opponent_id: oppId, opponent: oppName || "Соперник",
          i_won: iWon, payout: iWon ? +(done.bet * 1.9).toFixed(2) : 0,
          detail: done.result_detail
        });
        return;
      }
    } else if (!pvpActiveRoom && myId) {
      const myOpen = (d.open || []).find(r => Number(r.creator_id) === myId);
      if (myOpen) {
        pvpActiveRoom = { id: myOpen.id, game_type: myOpen.game_type, bet: myOpen.bet, state: "waiting", opponent_id: 0, opponent: null };
        renderPvPDuelStageV6();
      }
    }

    window._pvpRoomsMap = {};
    (d.open || []).forEach(r => { window._pvpRoomsMap[r.id] = r; });

    const openEl = document.getElementById("pvpOpenList");
    const recEl = document.getElementById("pvpRecentList");
    const names = { coinflip: "🪙 Монетка", dice: "🎲 Кубики", rps: "✂️ КНБ" };
    if (openEl) {
      openEl.innerHTML = (d.open && d.open.length) ? d.open.map(r => {
        const isMine = Number(r.creator_id) === myId;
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
  const gt = window._pvpType || "coinflip";
  try {
    const d = await apiFetch("/api/pvp/create", { method: "POST", body: JSON.stringify({ game_type: gt, bet }) });
    applyBalance(d.balance);
    pvpActiveRoom = { id: d.room_id, game_type: gt, bet, state: "waiting", opponent_id: 0, opponent: null };
    renderPvPDuelStageV6();
    playSFX("tap");
    showToast(`Комната #${d.room_id} создана — ждём соперника!`, "success");
  } catch (e) { showToast(e.message, "error"); }
}

async function joinPvPRoomV6(roomId) {
  if (state.isDemo) { showToast("Выключите ДЕМО для игры против людей", "warn"); return; }
  const meta = (window._pvpRoomsMap && window._pvpRoomsMap[roomId]) || {};
  try {
    const d = await apiFetch("/api/pvp/join", { method: "POST", body: JSON.stringify({ room_id: roomId }) });
    applyBalance(d.balance);
    await playPvPDuelAnimationV6({
      id: roomId, game_type: meta.game_type || "coinflip", bet: Number(meta.bet) || 1,
      opponent_id: Number(meta.creator_id || 0), opponent: meta.creator_name || "Соперник",
      i_won: !!d.i_won, payout: d.payout || 0, detail: d.result_detail
    });
  } catch (e) { showToast(e.message, "error"); }
}

async function cancelPvPRoomV6(roomId) {
  try {
    const d = await apiFetch("/api/pvp/cancel", { method: "POST", body: JSON.stringify({ room_id: roomId }) });
    applyBalance(d.balance);
    pvpActiveRoom = null;
    renderPvPDuelStageV6();
    showToast("Комната отменена, ставка возвращена", "info");
    loadPvPRoomsV6();
  } catch (e) { showToast(e.message, "error"); }
}
