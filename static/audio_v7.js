// ==================== T CASINO AUDIO ENGINE v7.2 (AudioContext MP3 + v8 ULTRA Physical Modeling) ====================
// Plays decoded MP3 samples from /static/sfx/ (100% iOS/Android Telegram WebView safe even after await)
// with automatic fallback to studio-mastered Modal Resonance + Karplus-Strong synthesis.

(function () {
  let ctx = null;
  let masterGain = null;
  let dryGain = null;
  let wetGain = null;
  let compressor = null;
  let reverbNode = null;
  let noiseBuf = null;
  let pinkBuf = null;
  let impulseClickBuf = null;
  let satCurve = null;

  const mp3Buffers = {};
  const mp3Loading = {};
  const MP3_MANIFEST = {
    mc_upgrade:    "/static/sfx/mc_upgrade.mp3",
    mc_repair:     "/static/sfx/mc_repair.mp3",
    mc_break:      "/static/sfx/mc_break.mp3",
    zero_balance:  "/static/sfx/zero_balance.mp3",
    win:           "/static/sfx/win.mp3",
    bigwin:        "/static/sfx/bigwin.mp3",
    lose:          "/static/sfx/lose.mp3",
    tap:           "/static/sfx/tap.mp3",
    chip:          "/static/sfx/chip.mp3",
    case_open:     "/static/sfx/case_open.mp3",
    bonus_trigger: "/static/sfx/bonus_trigger.mp3",
    boom:          "/static/sfx/boom.mp3",
    card_flip:     "/static/sfx/card_flip.mp3",
    cascade:       "/static/sfx/cascade.mp3",
    plinko_peg:    "/static/sfx/plinko_peg.mp3",
    peg:           "/static/sfx/plinko_peg.mp3",
    cashout:       "/static/sfx/cashout.mp3",
    chicken_step:  "/static/sfx/chicken_step.mp3",
    coin_flip:     "/static/sfx/coin_flip.mp3",
    deposit_stars: "/static/sfx/deposit_stars.mp3",
    dice_roll:     "/static/sfx/dice_roll.mp3",
    kick_goal:     "/static/sfx/kick_goal.mp3",
    kick_save:     "/static/sfx/kick_save.mp3",
    merge_fuse:    "/static/sfx/merge_fuse.mp3",
    mine_safe:        "/static/sfx/mine_safe.mp3",
    gem:              "/static/sfx/mine_safe.mp3",
    pvp_match:        "/static/sfx/pvp_match.mp3",
    race_engine:      "/static/sfx/race_engine.mp3",
    roulette_spin:    "/static/sfx/roulette_spin.mp3",
    rps_shake:        "/static/sfx/rps_shake.mp3",
    scratch_rub:      "/static/sfx/scratch_rub.mp3",
    skin_drop_rare:   "/static/sfx/skin_drop_rare.mp3",
    spin_start:       "/static/sfx/spin_start.mp3",
    thimbles_shuffle: "/static/sfx/thimbles_shuffle.mp3",
    thunder:          "/static/sfx/thunder.mp3",
    tick:             "/static/sfx/tick.mp3",
    upgrade_spin:     "/static/sfx/upgrade_spin.mp3"
  };

  let activeVoiceCount = 0;
  const MAX_VOICES = 24;

  function makeSatCurve(amount = 18) {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * (1 + amount * 0.08));
    }
    return curve;
  }

  function buildStudioRoomIR(c, duration, decay) {
    const sr = c.sampleRate;
    const len = Math.floor(sr * duration);
    const buf = c.createBuffer(2, len, sr);
    const earlyTaps = [0.008, 0.015, 0.023, 0.034];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      earlyTaps.forEach((sec, idx) => {
        const pos = Math.floor((sec + ch * 0.0025) * sr);
        if (pos < len) d[pos] += (idx % 2 === 0 ? 1 : -1) * (0.38 / (idx + 1));
      });
      let lp = 0;
      for (let i = Math.floor(0.02 * sr); i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const w = (Math.random() * 2 - 1) * env * 0.4;
        lp = lp * 0.76 + w * 0.24;
        d[i] += lp;
      }
    }
    return buf;
  }

  function buildImpulseClick(c) {
    const len = Math.floor(c.sampleRate * 0.006);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    return buf;
  }

  function buildNoiseBuffer(c, seconds) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function buildPinkBuffer(c, seconds) {
    const len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  function ensureCtx() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      ctx = new Ctx();

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 35;

      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 95;
      lowShelf.gain.value = 2.8;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.value = 5800;
      highShelf.gain.value = 2.4;

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;

      dryGain = ctx.createGain();
      dryGain.gain.value = 1.0;

      wetGain = ctx.createGain();
      wetGain.gain.value = 0.24;

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = buildStudioRoomIR(ctx, 1.15, 3.1);

      dryGain.connect(hp);
      wetGain.connect(reverbNode);
      reverbNode.connect(hp);
      hp.connect(lowShelf);
      lowShelf.connect(highShelf);
      highShelf.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      noiseBuf = buildNoiseBuffer(ctx, 2.0);
      pinkBuf = buildPinkBuffer(ctx, 2.5);
      impulseClickBuf = buildImpulseClick(ctx);
      satCurve = makeSatCurve(20);

      preloadAllMP3s();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function preloadMP3(key, url) {
    if (mp3Buffers[key] || mp3Loading[key]) return;
    mp3Loading[key] = true;
    fetch(url)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(arr => {
        if (!arr || !ctx) return null;
        return ctx.decodeAudioData(arr);
      })
      .then(buf => {
        if (buf) mp3Buffers[key] = buf;
      })
      .catch(() => {})
      .finally(() => { mp3Loading[key] = false; });
  }

  function preloadAllMP3s() {
    Object.keys(MP3_MANIFEST).forEach(k => preloadMP3(k, MP3_MANIFEST[k]));
  }

  // Unlock Web Audio on the very first touch/click inside Telegram WebView (iOS & Android)
  function unlockAudio() {
    const c = ensureCtx();
    if (!c) return;
    if (c.state === "suspended") c.resume().catch(() => {});
    try {
      const b = c.createBuffer(1, 1, 22050);
      const s = c.createBufferSource();
      s.buffer = b;
      s.connect(c.destination);
      s.start(0);
    } catch {}
    preloadAllMP3s();
  }
  ["pointerdown", "touchstart", "click"].forEach(ev => {
    window.addEventListener(ev, unlockAudio, { passive: true, once: true });
  });

  function playMP3Buffer(key, { gain = 0.85, rate = 1.0, pan = 0 } = {}) {
    const c = ensureCtx();
    const buf = mp3Buffers[key];
    if (!c || !buf) return false;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g);
    routeOut(g, pan, 0.08, false);
    src.start(c.currentTime);
    return true;
  }

  function routeOut(node, pan = 0, wetScale = 0.35, drive = false) {
    const c = ensureCtx();
    if (!c) return;
    let cur = node;
    if (drive) {
      const shaper = c.createWaveShaper();
      shaper.curve = satCurve;
      cur.connect(shaper);
      cur = shaper;
    }
    if (typeof c.createStereoPanner === "function" && pan !== 0) {
      const panner = c.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      cur.connect(panner);
      cur = panner;
    }
    cur.connect(dryGain);
    if (wetScale > 0) {
      const w = c.createGain();
      w.gain.value = wetScale;
      cur.connect(w);
      w.connect(wetGain);
    }
  }

  function trackVoice(durSec) {
    if (activeVoiceCount >= MAX_VOICES) return false;
    activeVoiceCount++;
    setTimeout(() => { activeVoiceCount = Math.max(0, activeVoiceCount - 1); }, Math.ceil(durSec * 1000) + 50);
    return true;
  }

  function modalStrike({ modes, gain = 0.5, delay = 0, pan = 0, wet = 0.35, drive = false }) {
    const c = ensureCtx();
    if (!c || !trackVoice(0.25)) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = impulseClickBuf;
    const sum = c.createGain();
    sum.gain.value = gain;
    modes.forEach(([freq, q, amp]) => {
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(freq, t0);
      bp.Q.setValueAtTime(q, t0);
      const mg = c.createGain();
      mg.gain.value = amp;
      src.connect(bp); bp.connect(mg); mg.connect(sum);
    });
    routeOut(sum, pan, wet, drive);
    src.start(t0);
  }

  function karplusPluck({ freq = 440, dur = 0.55, damping = 0.994, brightness = 0.6, gain = 0.24, delay = 0, pan = 0, wet = 0.65 }) {
    const c = ensureCtx();
    if (!c || !trackVoice(dur)) return;
    const sr = c.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = c.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(period);
    let prev = 0;
    for (let i = 0; i < period; i++) {
      const r = Math.random() * 2 - 1;
      prev = prev * (1 - brightness) + r * brightness;
      ring[i] = prev;
    }
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const nxt = (idx + 1) % period;
      const val = ring[idx];
      out[i] = val * (1 - i / len);
      ring[idx] = 0.5 * (val + ring[nxt]) * damping;
      idx = nxt;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(g);
    routeOut(g, pan, wet, false);
    src.start(c.currentTime + delay);
  }

  function noiseHit({ pink = false, dur = 0.12, gain = 0.25, delay = 0, attack = 0.004, filterType = "bandpass", f1 = 1600, f2 = null, q = 2.0, pan = 0, wet = 0.35, drive = false }) {
    const c = ensureCtx();
    if (!c || !trackVoice(dur)) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = pink ? pinkBuf : noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(f1, t0);
    if (f2 !== null) filt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + dur);
    filt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g);
    routeOut(g, pan, wet, drive);
    src.start(t0, Math.random() * 0.4);
    src.stop(t0 + dur + 0.03);
  }

  function subPunch({ f1 = 140, f2 = 34, dur = 0.3, gain = 0.45, delay = 0, drive = true }) {
    const c = ensureCtx();
    if (!c || !trackVoice(dur)) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f1, t0);
    osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    routeOut(g, 0, 0.2, drive);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function realCoin(delay = 0, pan = 0, vol = 0.55) {
    const s = 0.94 + Math.random() * 0.14;
    const modes = [[2940 * s, 55, 0.9], [4610 * s, 60, 0.8], [6320 * s, 65, 0.65], [8140 * s, 55, 0.45]];
    modalStrike({ modes, gain: vol, delay, pan, wet: 0.5 });
    modalStrike({ modes, gain: vol * 0.5, delay: delay + 0.036, pan: pan * 0.9, wet: 0.45 });
  }

  const synth = {
    tap() {
      modalStrike({ modes: [[1180, 14, 0.65], [2850, 18, 0.75], [5200, 12, 0.35]], gain: 0.65, wet: 0.1 });
      subPunch({ f1: 210, f2: 75, dur: 0.022, gain: 0.14, drive: false });
    },
    tick() {
      const s = 0.94 + Math.random() * 0.12;
      modalStrike({ modes: [[860 * s, 18, 0.8], [2320 * s, 22, 0.75], [4200 * s, 20, 0.45]], gain: 0.68, wet: 0.25 });
    },
    chip() {
      const clay = [[2180, 26, 0.85], [3490, 32, 0.95], [4920, 38, 0.85], [6480, 30, 0.6]];
      modalStrike({ modes: clay, gain: 0.9, wet: 0.25 });
      modalStrike({ modes: clay.map(([f, q, a]) => [f * 1.03, q, a]), gain: 0.6, delay: 0.03, pan: 0.15, wet: 0.22 });
    },
    win() {
      [392.0, 493.88, 587.33, 739.99].forEach((f, i) => {
        karplusPluck({ freq: f, dur: 0.55, damping: 0.994, brightness: 0.62, gain: 0.2, delay: i * 0.04, pan: (i - 1.5) * 0.25, wet: 0.65 });
      });
      realCoin(0.14, 0.2, 0.5);
    },
    bigwin() {
      subPunch({ f1: 135, f2: 38, dur: 0.35, gain: 0.48, drive: true });
      [261.63, 329.63, 392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
        karplusPluck({ freq: f, dur: 0.85, damping: 0.995, brightness: 0.74, gain: 0.19, delay: 0.02 + i * 0.035, pan: (i - 2.5) * 0.24, wet: 0.8 });
      });
      for (let i = 0; i < 8; i++) realCoin(0.15 + i * 0.075, (Math.random() - 0.5) * 1.4, 0.48);
    },
    lose() {
      subPunch({ f1: 110, f2: 46, dur: 0.24, gain: 0.3, drive: false });
      karplusPluck({ freq: 146.83, dur: 0.32, damping: 0.985, brightness: 0.25, gain: 0.18, delay: 0.05, wet: 0.45 });
    },
    boom() {
      noiseHit({ dur: 0.04, gain: 0.48, attack: 0.001, filterType: "highpass", f1: 1400, q: 0.7, wet: 0.45, drive: true });
      subPunch({ f1: 180, f2: 26, dur: 0.65, gain: 0.6, drive: true });
      noiseHit({ pink: true, dur: 0.7, gain: 0.48, delay: 0.012, attack: 0.008, filterType: "lowpass", f1: 1500, f2: 90, q: 1.2, wet: 0.75, drive: true });
    },
    cashout() {
      modalStrike({ modes: [[1420, 14, 0.65], [3200, 18, 0.75]], gain: 0.65, wet: 0.2 });
      modalStrike({ modes: [[2120, 62, 0.95], [3480, 68, 0.8], [5120, 58, 0.6]], gain: 0.95, delay: 0.04, wet: 0.75 });
      realCoin(0.08, 0.2, 0.5);
    },
    siren() {
      const c = ensureCtx();
      if (!c || !trackVoice(1.0)) return;
      const t0 = c.currentTime;
      const osc = c.createOscillator();
      const filt = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(660, t0);
      osc.frequency.exponentialRampToValueAtTime(1380, t0 + 0.22);
      osc.frequency.exponentialRampToValueAtTime(620, t0 + 0.44);
      osc.frequency.exponentialRampToValueAtTime(1340, t0 + 0.66);
      osc.frequency.exponentialRampToValueAtTime(590, t0 + 0.9);
      filt.type = "bandpass"; filt.frequency.value = 1280; filt.Q.value = 2.6;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.28, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.92);
      osc.connect(filt); filt.connect(g);
      routeOut(g, 0, 0.65, true);
      osc.start(t0); osc.stop(t0 + 0.94);
    },
    thunder() {
      noiseHit({ dur: 0.03, gain: 0.5, attack: 0.001, filterType: "highpass", f1: 2600, q: 0.7, pan: -0.35, wet: 0.85, drive: true });
      subPunch({ f1: 92, f2: 26, dur: 0.95, gain: 0.52, delay: 0.02, drive: true });
      noiseHit({ pink: true, dur: 1.1, gain: 0.44, delay: 0.03, attack: 0.015, filterType: "lowpass", f1: 680, f2: 75, q: 1.0, wet: 1.1, drive: true });
    },
    card() {
      noiseHit({ dur: 0.045, gain: 0.24, attack: 0.004, filterType: "bandpass", f1: 4600, f2: 2100, q: 2.8, wet: 0.15 });
      noiseHit({ dur: 0.018, gain: 0.34, delay: 0.04, attack: 0.001, filterType: "bandpass", f1: 2600, f2: 900, q: 2.0, wet: 0.2 });
    },
    mc_hit() {
      noiseHit({ dur: 0.045, gain: 0.36, attack: 0.001, filterType: "bandpass", f1: 2100, f2: 600, q: 2.4, wet: 0.22, drive: true });
      modalStrike({ modes: [[760, 14, 0.75], [1840, 18, 0.65]], gain: 0.68, wet: 0.2 });
      subPunch({ f1: 220, f2: 85, dur: 0.045, gain: 0.24, drive: true });
    },
    mc_ore() {
      modalStrike({ modes: [[1568, 55, 0.9], [2349, 60, 0.75], [3520, 50, 0.5]], gain: 0.75, pan: 0.15, wet: 0.75 });
    },
    plinko_peg(opts) {
      const pan = (opts && typeof opts.pan === "number") ? opts.pan : (Math.random() - 0.5) * 0.6;
      const s = 0.93 + Math.random() * 0.15;
      modalStrike({ modes: [[840 * s, 18, 0.85], [2290 * s, 24, 0.8], [4180 * s, 22, 0.5]], gain: 0.72, pan, wet: 0.3 });
    },
    cascade(opts) {
      const step = (opts && Number(opts.step)) || 0;
      const f = 523.25 * Math.pow(2, Math.min(step, 11) / 12);
      karplusPluck({ freq: f, dur: 0.34, damping: 0.994, brightness: 0.72, gain: 0.22, wet: 0.65 });
    },
    gem(opts) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
      const f = scale[((opts && Number(opts.step)) || 0) % scale.length];
      modalStrike({ modes: [[f * 2, 48, 0.75], [f * 4.1, 55, 0.55]], gain: 0.78, wet: 0.65 });
      karplusPluck({ freq: f, dur: 0.45, damping: 0.995, brightness: 0.72, gain: 0.2, wet: 0.7 });
    }
  };

  // Global unified playSFX(kind, opts) — replaces legacy 6-beep synth across the entire app!
  window.playSFX = function (kind, opts) {
    if (typeof state !== "undefined" && !state.soundOn) return;
    if (!ensureCtx()) return;
    // 1. If a real MP3 buffer is loaded for this sound key, play it via AudioContext!
    if (mp3Buffers[kind]) {
      playMP3Buffer(kind, opts || {});
      return;
    }
    // 2. Otherwise use studio physical-modeling synth
    const fn = synth[kind] || synth.tap;
    try { fn(opts || {}); } catch {}
  };

  // Dedicated Minecraft sound router using decoded AudioBuffer MP3s (iOS/Android WebView safe!)
  window.playMCSfxV7 = function (kind) {
    if (typeof state !== "undefined" && !state.soundOn) return;
    if (!ensureCtx()) return;
    const map = { upgrade: "mc_upgrade", repair: "mc_repair", broken: "mc_break" };
    const mp3Key = map[kind];
    if (mp3Key && mp3Buffers[mp3Key]) {
      playMP3Buffer(mp3Key, { gain: 0.9 });
      return;
    }
    if (kind === "upgrade") synth.bigwin();
    else if (kind === "repair") synth.cashout();
    else if (kind === "broken") synth.boom();
    else if (kind === "ore") synth.mc_ore();
    else synth.mc_hit();
  };
})();
