// ==================== T CASINO v5.0 — STUDIO VERTICAL GAME POSTERS ====================
// Every game has bespoke multi-layer vector artwork with unique gradient IDs (zero DOM collisions).

const POSTER_THEMES = {
  chicken: {
    bg1: "#431407", bg2: "#ea580c", glow: "#fbbf24", accent: "#fde047",
    art: `
      <rect x="0" y="138" width="180" height="92" fill="#18181b" opacity="0.72"/>
      <line x1="22" y1="158" x2="158" y2="158" stroke="#f59e0b" stroke-width="3" stroke-dasharray="16 12" opacity="0.65"/>
      <ellipse cx="90" cy="144" rx="46" ry="11" fill="#000" opacity="0.35"/>
      <g transform="translate(90,98)">
        <ellipse cx="0" cy="16" rx="30" ry="25" fill="#fff7ed" stroke="#fed7aa" stroke-width="2.5"/>
        <path d="M-24 14c-10-4-14 4-8 12 6 4 14 2 16-4z" fill="#ffedd5"/>
        <circle cx="15" cy="-12" r="18" fill="#ffffff" stroke="#fed7aa" stroke-width="2"/>
        <path d="M8 -29c0-9 7-11 10-6 3-7 11-5 9 4 5-2 8 3 4 8" fill="#ef4444"/>
        <polygon points="31,-14 46,-8 30,-2" fill="#f59e0b"/>
        <circle cx="21" cy="-14" r="3.4" fill="#09090b"/>
        <circle cx="22.2" cy="-15.2" r="1.1" fill="#fff"/>
        <path d="M-9 39v11M11 39v11" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
      </g>`
  },
  slots: {
    bg1: "#3b0764", bg2: "#db2777", glow: "#f472b6", accent: "#fde047",
    art: `
      <g opacity="0.22" stroke="#fbcfe8" stroke-width="1">
        <line x1="45" y1="0" x2="45" y2="230"/><line x1="90" y1="0" x2="90" y2="230"/><line x1="135" y1="0" x2="135" y2="230"/>
        <line x1="0" y1="60" x2="180" y2="60"/><line x1="0" y1="105" x2="180" y2="105"/><line x1="0" y1="150" x2="180" y2="150"/>
      </g>
      <circle cx="44" cy="68" r="20" fill="#fb923c" stroke="#fed7aa" stroke-width="2"/>
      <circle cx="136" cy="72" r="18" fill="#38bdf8" stroke="#bae6fd" stroke-width="2"/>
      <circle cx="48" cy="128" r="17" fill="#4ade80" stroke="#bbf7d0" stroke-width="2"/>
      <g transform="translate(94,96)">
        <line x1="0" y1="24" x2="0" y2="56" stroke="#f8fafc" stroke-width="6" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="32" fill="#f5b942" stroke="#fef08a" stroke-width="3"/>
        <path d="M0 0a9 9 0 1 1 9-9 17 17 0 1 1-17 17" fill="none" stroke="#92400e" stroke-width="4.5" stroke-linecap="round"/>
      </g>
      <rect x="114" y="114" width="44" height="22" rx="7" fill="#09090b" fill-opacity="0.72" stroke="#fde047" stroke-width="1.5"/>
      <text x="136" y="129" text-anchor="middle" font-size="11" font-weight="800" fill="#fde047" font-family="monospace">128x</text>`
  },
  crash: {
    bg1: "#022c22", bg2: "#059669", glow: "#00e701", accent: "#34d399",
    art: `
      <g opacity="0.18" stroke="#6ee7b7" stroke-width="1">
        <line x1="0" y1="55" x2="180" y2="55"/><line x1="0" y1="95" x2="180" y2="95"/><line x1="0" y1="135" x2="180" y2="135"/>
        <line x1="45" y1="0" x2="45" y2="180"/><line x1="90" y1="0" x2="90" y2="180"/><line x1="135" y1="0" x2="135" y2="180"/>
      </g>
      <path d="M16 154 Q84 150 138 56 L138 154 Z" fill="#00e701" opacity="0.16"/>
      <path d="M16 154 Q84 150 138 56" fill="none" stroke="#00e701" stroke-width="5" stroke-linecap="round"/>
      <g transform="translate(138,56) rotate(-52)">
        <polygon points="-14,0 -32,-7 -26,0 -32,7" fill="#f59e0b"/>
        <path d="M22 0 Q6 -12 -14 -9 L-18 0 L-14 9 Q6 12 22 0 Z" fill="#f8fafc"/>
        <circle cx="4" cy="0" r="4.5" fill="#0284c7"/>
      </g>`
  },
  mines: {
    bg1: "#0c1938", bg2: "#1d4ed8", glow: "#38bdf8", accent: "#60a5fa",
    art: `
      <g transform="translate(26,38)">
        <rect x="0" y="0" width="38" height="38" rx="9" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
        <rect x="45" y="0" width="38" height="38" rx="9" fill="#0f2942" stroke="#38bdf8" stroke-width="1.8"/>
        <polygon points="64,9 75,18 64,31 53,18" fill="#38bdf8"/>
        <rect x="90" y="0" width="38" height="38" rx="9" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
        <rect x="0" y="45" width="38" height="38" rx="9" fill="#0f2942" stroke="#38bdf8" stroke-width="1.8"/>
        <polygon points="19,54 30,63 19,76 8,63" fill="#67e8f9"/>
        <rect x="45" y="45" width="38" height="38" rx="9" fill="#3f131b" stroke="#ef4444" stroke-width="1.8"/>
        <circle cx="64" cy="66" r="10" fill="#09090b" stroke="#f87171" stroke-width="2"/>
        <circle cx="72" cy="55" r="3" fill="#fbbf24"/>
        <rect x="90" y="45" width="38" height="38" rx="9" fill="#0f2942" stroke="#38bdf8" stroke-width="1.8"/>
        <polygon points="109,54 120,63 109,76 98,63" fill="#38bdf8"/>
      </g>`
  },
  plinko: {
    bg1: "#1e1b4b", bg2: "#4f46e5", glow: "#818cf8", accent: "#a5b4fc",
    art: `
      <g fill="#e2e8f0" opacity="0.9">
        <circle cx="90" cy="48" r="3.5"/>
        <circle cx="72" cy="72" r="3.5"/><circle cx="108" cy="72" r="3.5"/>
        <circle cx="54" cy="96" r="3.5"/><circle cx="90" cy="96" r="3.5"/><circle cx="126" cy="96" r="3.5"/>
        <circle cx="36" cy="120" r="3.5"/><circle cx="72" cy="120" r="3.5"/><circle cx="108" cy="120" r="3.5"/><circle cx="144" cy="120" r="3.5"/>
      </g>
      <path d="M90 30 Q106 54 90 72 Q74 88 94 108" fill="none" stroke="#f5b942" stroke-width="2.5" stroke-dasharray="4 4" opacity="0.8"/>
      <circle cx="94" cy="108" r="9" fill="#fde047" stroke="#fff" stroke-width="2"/>
      <g transform="translate(22,138)">
        <rect x="0" y="0" width="24" height="16" rx="4" fill="#ef4444"/><rect x="28" y="0" width="24" height="16" rx="4" fill="#f97316"/>
        <rect x="56" y="0" width="24" height="16" rx="4" fill="#f59e0b"/><rect x="84" y="0" width="24" height="16" rx="4" fill="#f97316"/>
        <rect x="112" y="0" width="24" height="16" rx="4" fill="#ef4444"/>
      </g>`
  },
  roulette: {
    bg1: "#064e3b", bg2: "#991b1b", glow: "#f59e0b", accent: "#fbbf24",
    art: `
      <g transform="translate(90,94)">
        <circle r="54" fill="#18181b" stroke="#f5b942" stroke-width="5"/>
        <path d="M0 0 L0 -49 A49 49 0 0 1 42 -24 Z" fill="#dc2626"/>
        <path d="M0 0 L42 24 A49 49 0 0 1 0 49 Z" fill="#dc2626"/>
        <path d="M0 0 L-42 24 A49 49 0 0 1 -42 -24 Z" fill="#10b981"/>
        <path d="M0 0 L42 -24 A49 49 0 0 1 42 24 Z" fill="#0f172a"/>
        <path d="M0 0 L0 49 A49 49 0 0 1 -42 24 Z" fill="#0f172a"/>
        <path d="M0 0 L-42 -24 A49 49 0 0 1 0 -49 Z" fill="#dc2626"/>
        <circle r="21" fill="#f5b942" stroke="#18181b" stroke-width="3"/>
        <circle cx="28" cy="-22" r="5" fill="#ffffff"/>
      </g>`
  },
  tower: {
    bg1: "#2e1065", bg2: "#7c3aed", glow: "#c084fc", accent: "#ddd6fe",
    art: `
      <g transform="translate(46,34)">
        <path d="M12 122V34l-12-8V6h18v12h16V6h20v12h16V6h18v20l-12 8v88z" fill="#1e1b4b" stroke="#c4b5fd" stroke-width="2.5" stroke-linejoin="round"/>
        <rect x="26" y="44" width="14" height="18" rx="3" fill="#fde047"/>
        <rect x="48" y="44" width="14" height="18" rx="3" fill="#fde047"/>
        <rect x="34" y="84" width="20" height="38" rx="10" fill="#09090b" stroke="#a78bfa" stroke-width="2"/>
      </g>`
  },
  wheel: {
    bg1: "#172554", bg2: "#0284c7", glow: "#38bdf8", accent: "#fde047",
    art: `
      <g transform="translate(90,96)">
        <circle r="52" fill="#0f172a" stroke="#f5b942" stroke-width="4.5"/>
        <path d="M0 0 L0 -47 A47 47 0 0 1 41 -23 Z" fill="#3b82f6"/>
        <path d="M0 0 L41 -23 A47 47 0 0 1 41 23 Z" fill="#10b981"/>
        <path d="M0 0 L41 23 A47 47 0 0 1 0 47 Z" fill="#f59e0b"/>
        <path d="M0 0 L0 47 A47 47 0 0 1 -41 23 Z" fill="#8b5cf6"/>
        <path d="M0 0 L-41 23 A47 47 0 0 1 -41 -23 Z" fill="#ec4899"/>
        <path d="M0 0 L-41 -23 A47 47 0 0 1 0 -47 Z" fill="#06b6d4"/>
        <circle r="15" fill="#f5b942" stroke="#0f172a" stroke-width="3"/>
        <polygon points="0,-40 -10,-62 10,-62" fill="#fde047" stroke="#0f172a" stroke-width="1.5"/>
      </g>`
  },
  blackjack: {
    bg1: "#052e16", bg2: "#15803d", glow: "#4ade80", accent: "#fef08a",
    art: `
      <g transform="translate(90,94)">
        <g transform="rotate(-12) translate(-34,-44)">
          <rect width="54" height="76" rx="8" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
          <text x="10" y="20" font-size="16" font-weight="900" fill="#dc2626">K</text>
          <path d="M27 32c-7 9-11 13-11 18a7 7 0 0 0 11 5 7 7 0 0 0 11-5c0-5-4-9-11-18z" fill="#dc2626"/>
        </g>
        <g transform="rotate(10) translate(-12,-40)">
          <rect width="54" height="76" rx="8" fill="#ffffff" stroke="#f5b942" stroke-width="2"/>
          <text x="10" y="20" font-size="16" font-weight="900" fill="#09090b">A</text>
          <path d="M27 30c-8 10-12 14-12 19a7.5 7.5 0 0 0 12 5.5 7.5 7.5 0 0 0 12-5.5c0-5-4-9-12-19z" fill="#09090b"/>
        </g>
      </g>`
  },
  dice: {
    bg1: "#082f49", bg2: "#0369a1", glow: "#38bdf8", accent: "#7dd3fc",
    art: `
      <g transform="translate(90,92) rotate(-14)">
        <rect x="-38" y="-38" width="76" height="76" rx="16" fill="#f8fafc" stroke="#38bdf8" stroke-width="3"/>
        <circle cx="-18" cy="-18" r="6.5" fill="#0f172a"/><circle cx="18" cy="-18" r="6.5" fill="#0f172a"/>
        <circle cx="0" cy="0" r="6.5" fill="#0284c7"/>
        <circle cx="-18" cy="18" r="6.5" fill="#0f172a"/><circle cx="18" cy="18" r="6.5" fill="#0f172a"/>
      </g>`
  },
  coinflip: {
    bg1: "#451a03", bg2: "#d97706", glow: "#fbbf24", accent: "#fef08a",
    art: `
      <g transform="translate(90,94)">
        <circle r="48" fill="#f5b942" stroke="#fef08a" stroke-width="4"/>
        <circle r="36" fill="none" stroke="#92400e" stroke-width="2" stroke-dasharray="5 4"/>
        <path d="M0 -24l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#78350f"/>
      </g>`
  },
  hilo: {
    bg1: "#0f172a", bg2: "#2563eb", glow: "#60a5fa", accent: "#34d399",
    art: `
      <g transform="translate(90,94)">
        <rect x="-34" y="-46" width="68" height="92" rx="10" fill="#1e293b" stroke="#60a5fa" stroke-width="2.5"/>
        <path d="M-16 -8L0 -26L16 -8" fill="none" stroke="#34d399" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M-16 10L0 28L16 10" fill="none" stroke="#f87171" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`
  },
  limbo: {
    bg1: "#422006", bg2: "#ca8a04", glow: "#facc15", accent: "#fef08a",
    art: `
      <polygon points="104,28 48,100 88,100 74,158 134,84 94,84" fill="#fde047" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`
  },
  keno: {
    bg1: "#3b0764", bg2: "#9333ea", glow: "#d8b4fe", accent: "#f3e8ff",
    art: `
      <g transform="translate(90,94)">
        <circle r="46" fill="#7e22ce" stroke="#e9d5ff" stroke-width="3"/>
        <circle r="24" fill="#ffffff"/>
        <text x="0" y="10" text-anchor="middle" font-size="28" font-weight="900" fill="#1e1b4b">8</text>
      </g>`
  },
  cases: {
    bg1: "#3f1d0b", bg2: "#b45309", glow: "#fbbf24", accent: "#fde047",
    art: `
      <g transform="translate(90,98)">
        <rect x="-44" y="-20" width="88" height="58" rx="10" fill="#f5b942" stroke="#fef08a" stroke-width="2.5"/>
        <rect x="-48" y="-34" width="96" height="18" rx="6" fill="#fbbf24" stroke="#fef08a" stroke-width="2"/>
        <rect x="-8" y="-34" width="16" height="72" fill="#dc2626"/>
        <path d="M0 -34c-10-18-28-14-24-2 3 8 15 6 24 2zM0 -34c10-18 28-14 24-2-3 8-15 6-24 2z" fill="#ef4444"/>
      </g>`
  },
  baccarat: {
    bg1: "#083344", bg2: "#0891b2", glow: "#22d3ee", accent: "#a5f3fc",
    art: `
      <g transform="translate(90,94)">
        <polygon points="0,-46 46,-8 0,48 -46,-8" fill="#22d3ee" stroke="#ecfeff" stroke-width="2.5" stroke-linejoin="round"/>
        <polyline points="-46,-8 0,6 46,-8" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.8"/>
        <line x1="0" y1="-46" x2="0" y2="48" stroke="#ffffff" stroke-width="1.5" opacity="0.5"/>
      </g>`
  },
  thimbles: {
    bg1: "#450a0a", bg2: "#dc2626", glow: "#f87171", accent: "#fde047",
    art: `
      <g transform="translate(90,98)">
        <path d="M-30,-38 h60 l12,72 h-84 z" fill="#ef4444" stroke="#fecaca" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="0" cy="-38" rx="30" ry="8" fill="#fca5a5"/>
        <circle cx="32" cy="34" r="14" fill="#fde047" stroke="#fff" stroke-width="2"/>
      </g>`
  },
  rps: {
    bg1: "#1e293b", bg2: "#475569", glow: "#94a3b8", accent: "#f5b942",
    art: `
      <g transform="translate(90,94)">
        <polygon points="-44,-6 -16,-24 4,2 -14,28 -44,20" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2"/>
        <rect x="6" y="-42" width="38" height="48" rx="6" fill="#f8fafc" stroke="#93c5fd" stroke-width="2"/>
        <path d="M8 18 L42 40 M42 18 L8 40" stroke="#f5b942" stroke-width="6" stroke-linecap="round"/>
      </g>`
  },
  penalty: {
    bg1: "#064e3b", bg2: "#16a34a", glow: "#4ade80", accent: "#ffffff",
    art: `
      <rect x="26" y="42" width="128" height="72" rx="4" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.35"/>
      <g transform="translate(90,96)">
        <circle r="38" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2.5"/>
        <polygon points="0,-16 15,-5 9,13 -9,13 -15,-5" fill="#0f172a"/>
        <path d="M0 -38v22M36 -12l-21 7M23 30l-14-17M-23 30l14-17M-36 -12l21 7" stroke="#0f172a" stroke-width="2.5"/>
      </g>`
  },
  scratch: {
    bg1: "#422006", bg2: "#b45309", glow: "#fbbf24", accent: "#fef08a",
    art: `
      <g transform="translate(90,94) rotate(-6)">
        <rect x="-50" y="-36" width="100" height="72" rx="12" fill="#f5b942" stroke="#fef08a" stroke-width="2.5"/>
        <path d="M-30 2 L-12 18 L8 -14 L24 16 L34 -2" fill="none" stroke="#78350f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`
  },
  dice7: {
    bg1: "#450a0a", bg2: "#991b1b", glow: "#f87171", accent: "#fef08a",
    art: `
      <g transform="translate(64,82) rotate(-14)">
        <rect x="-24" y="-24" width="48" height="48" rx="10" fill="#ef4444" stroke="#fecaca" stroke-width="2"/>
        <circle cx="-10" cy="-10" r="4" fill="#fff"/><circle cx="10" cy="10" r="4" fill="#fff"/>
      </g>
      <g transform="translate(114,108) rotate(12)">
        <rect x="-24" y="-24" width="48" height="48" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
        <circle cx="-10" cy="-10" r="4" fill="#0f172a"/><circle cx="0" cy="0" r="4" fill="#0f172a"/><circle cx="10" cy="10" r="4" fill="#0f172a"/>
      </g>`
  },
  sweetbonanza: {
    bg1: "#4c0519", bg2: "#ec4899", glow: "#f472b6", accent: "#fde047",
    art: `
      <circle cx="48" cy="70" r="22" fill="#f43f5e" stroke="#fecdd3" stroke-width="2.5"/>
      <circle cx="132" cy="74" r="20" fill="#a855f7" stroke="#e9d5ff" stroke-width="2.5"/>
      <circle cx="54" cy="134" r="18" fill="#4ade80" stroke="#bbf7d0" stroke-width="2"/>
      <g transform="translate(96,102)">
        <circle r="30" fill="#09090b" stroke="#fde047" stroke-width="3"/>
        <text x="0" y="7" text-anchor="middle" font-size="18" font-weight="900" fill="#fde047" font-family="monospace">100x</text>
        <path d="M0 -30 Q8 -44 20 -38" fill="none" stroke="#f97316" stroke-width="4" stroke-linecap="round"/>
        <circle cx="22" cy="-38" r="5" fill="#fde047"/>
      </g>`
  },
  zeus: {
    bg1: "#172554", bg2: "#1d4ed8", glow: "#38bdf8", accent: "#fde047",
    art: `
      <g opacity="0.22" stroke="#bae6fd" stroke-width="2">
        <line x1="34" y1="24" x2="34" y2="164"/><line x1="146" y1="24" x2="146" y2="164"/>
      </g>
      <circle cx="90" cy="92" r="46" fill="#0ea5e9" opacity="0.22"/>
      <polygon points="104,24 52,98 88,98 72,162 134,82 96,82" fill="#fde047" stroke="#ffffff" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="110" y="122" width="46" height="22" rx="7" fill="#09090b" fill-opacity="0.78" stroke="#38bdf8" stroke-width="1.5"/>
      <text x="133" y="137" text-anchor="middle" font-size="11" font-weight="800" fill="#38bdf8" font-family="monospace">250x</text>`
  },
  doghouse: {
    bg1: "#451a03", bg2: "#d97706", glow: "#fbbf24", accent: "#fef08a",
    art: `
      <g transform="translate(90,98)">
        <polygon points="0,-54 56,-12 44,-12 44,44 -44,44 -44,-12 -56,-12" fill="#92400e" stroke="#fde68a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M-20 44 V10 A20 20 0 0 1 20 10 V44 Z" fill="#1c1917"/>
        <circle cx="0" cy="14" r="14" fill="#fbbf24"/>
        <circle cx="-5" cy="12" r="2.5" fill="#09090b"/><circle cx="5" cy="12" r="2.5" fill="#09090b"/>
        <rect x="-26" y="-32" width="52" height="18" rx="6" fill="#00e701"/>
        <text x="0" y="-19" text-anchor="middle" font-size="10" font-weight="900" fill="#041506">WILD 3x</text>
      </g>`
  },
  cryptomines: {
    bg1: "#042f2e", bg2: "#0d9488", glow: "#2dd4bf", accent: "#fde047",
    art: `
      <g transform="translate(26,38)">
        <rect x="0" y="0" width="38" height="38" rx="9" fill="#0f172a" stroke="#14b8a6" stroke-width="1.8"/>
        <text x="19" y="25" text-anchor="middle" font-size="16" font-weight="900" fill="#fbbf24">₿</text>
        <rect x="45" y="0" width="38" height="38" rx="9" fill="#0f172a" stroke="#38bdf8" stroke-width="1.8"/>
        <text x="64" y="25" text-anchor="middle" font-size="16" font-weight="900" fill="#38bdf8">Ξ</text>
        <rect x="90" y="0" width="38" height="38" rx="9" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
        <rect x="0" y="45" width="38" height="38" rx="9" fill="#3f131b" stroke="#f43f5e" stroke-width="1.8"/>
        <text x="19" y="69" text-anchor="middle" font-size="15" font-weight="900" fill="#fb7185">RUG</text>
        <rect x="45" y="45" width="38" height="38" rx="9" fill="#0f172a" stroke="#2dd4bf" stroke-width="1.8"/>
        <text x="64" y="70" text-anchor="middle" font-size="15" font-weight="900" fill="#2dd4bf">TON</text>
        <rect x="90" y="45" width="38" height="38" rx="9" fill="#0f172a" stroke="#a855f7" stroke-width="1.8"/>
        <text x="109" y="70" text-anchor="middle" font-size="15" font-weight="900" fill="#c084fc">SOL</text>
      </g>`
  },
  cryptomerge: {
    bg1: "#1e1b4b", bg2: "#6d28d9", glow: "#a855f7", accent: "#fde047",
    art: `
      <g transform="translate(90,94)">
        <circle cx="-30" cy="0" r="24" fill="#38bdf8" fill-opacity="0.85" stroke="#bae6fd" stroke-width="2.5"/>
        <circle cx="30" cy="0" r="24" fill="#a855f7" fill-opacity="0.85" stroke="#e9d5ff" stroke-width="2.5"/>
        <circle cx="0" cy="0" r="22" fill="#f59e0b" stroke="#fef08a" stroke-width="3"/>
        <text x="0" y="7" text-anchor="middle" font-size="20" font-weight="900" fill="#1c1002">₿</text>
      </g>`
  },
  race: {
    bg1: "#09090b", bg2: "#dc2626", glow: "#3b82f6", accent: "#fde047",
    art: `
      <rect x="0" y="44" width="180" height="104" fill="#111827" opacity="0.72"/>
      <line x1="12" y1="96" x2="168" y2="96" stroke="#fde047" stroke-width="3" stroke-dasharray="14 10" opacity="0.7"/>
      <rect x="28" y="60" width="54" height="22" rx="7" fill="#ef4444" stroke="#fecaca" stroke-width="2"/>
      <rect x="64" y="108" width="54" height="22" rx="7" fill="#00e701" stroke="#bbf7d0" stroke-width="2"/>
      <rect x="116" y="60" width="44" height="18" rx="5" fill="#1e293b" stroke="#60a5fa" stroke-width="2"/>
      <circle cx="132" cy="69" r="4" fill="#ef4444"/><circle cx="144" cy="69" r="4" fill="#3b82f6"/>`
  },
  minecraft: {
    bg1: "#14532d", bg2: "#16a34a", glow: "#4ade80", accent: "#38bdf8",
    art: `
      <g transform="translate(46,44)">
        <rect x="0" y="0" width="88" height="24" fill="#22c55e" stroke="#052e16" stroke-width="2.5"/>
        <rect x="0" y="24" width="88" height="64" fill="#78350f" stroke="#052e16" stroke-width="2.5"/>
        <rect x="16" y="38" width="16" height="16" fill="#38bdf8" stroke="#0284c7" stroke-width="1.5"/>
        <rect x="54" y="52" width="18" height="18" fill="#38bdf8" stroke="#0284c7" stroke-width="1.5"/>
        <rect x="34" y="64" width="14" height="14" fill="#fde047"/>
      </g>`
  },
  pvp: {
    bg1: "#312e81", bg2: "#e11d48", glow: "#fb7185", accent: "#fde047",
    art: `
      <g transform="translate(90,94)">
        <line x1="-38" y1="36" x2="38" y2="-36" stroke="#f8fafc" stroke-width="8" stroke-linecap="round"/>
        <line x1="38" y1="36" x2="-38" y2="-36" stroke="#fde047" stroke-width="8" stroke-linecap="round"/>
        <circle cx="0" cy="0" r="18" fill="#09090b" stroke="#00e701" stroke-width="3"/>
        <text x="0" y="5" text-anchor="middle" font-size="11" font-weight="900" fill="#00e701">VS</text>
      </g>`
  }
};

function gamePosterSVG(gameId) {
  const t = POSTER_THEMES[gameId] || POSTER_THEMES.dice;
  const gBg = `pg_bg_${gameId}`;
  const gGl = `pg_gl_${gameId}`;
  return `<svg class="poster-svg" viewBox="0 0 180 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${gBg}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${t.bg2}"/>
        <stop offset="100%" stop-color="${t.bg1}"/>
      </linearGradient>
      <radialGradient id="${gGl}" cx="50%" cy="38%" r="58%">
        <stop offset="0%" stop-color="${t.glow}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="${t.bg1}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="180" height="230" fill="url(#${gBg})"/>
    <rect width="180" height="230" fill="url(#${gGl})"/>
    ${t.art}
  </svg>`;
}
