// ==================== ВЕКТОРНАЯ SVG-ГРАФИКА T CASINO v4.0 ====================
const SVG_ICONS = {
  // --- Навигация и UI ---
  crown: `<path d="M3 18h18l-1.5-9-4.5 4-3-6-3 6-4.5-4L3 18z" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.2" stroke-linejoin="round"/><rect x="3" y="19.5" width="18" height="2" rx="1" fill="#d48817"/>`,
  games: `<rect x="2.5" y="6" width="19" height="12" rx="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9.5v5M5.5 12h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="15.5" cy="10.5" r="1.2" fill="currentColor"/><circle cx="18" cy="13" r="1.2" fill="currentColor"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 6H4.5a1.5 1.5 0 0 0 0 3H7M17 6h2.5a1.5 1.5 0 0 1 0 3H17M12 14v4M8.5 20h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  wallet: `<rect x="2.5" y="5" width="19" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 12h5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16.5" cy="12" r="1.3" fill="currentColor"/>`,
  profile: `<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  soundOn: `<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  soundOff: `<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  search: `<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  star: `<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  starFill: `<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z" fill="#f5b942" stroke="#fde047" stroke-width="1" stroke-linejoin="round"/>`,
  help: `<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.1 1c0 1.6-2.5 2-2.5 3.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="17" r="1.1" fill="currentColor"/>`,
  shield: `<path d="M12 2.5l8 3.5v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3.5z" fill="url(#gGold)" opacity="0.22" stroke="#f5b942" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="#f5b942" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  users: `<circle cx="9" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3 19a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="16.5" cy="9.5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.5 14a4.8 4.8 0 0 1 4.5 4.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
  fire: `<path d="M12.5 2.5c.5 3.5-2.5 5-2.5 8 0 1.5 1 2.5 2 2.5 1.8 0 2.5-1.8 2.5-3.5 2.5 1.8 4 4.2 4 7a6.5 6.5 0 1 1-13 0c0-3.8 2.8-6.8 7-14z" fill="url(#gFire)"/>`,
  clock: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  bolt: `<path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12z" fill="url(#gGold)"/>`,
  history: `<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 4v4.5h4.5M12 8v4.5l3 1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  cross: `<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
  lock: `<rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/>`,
  unlock: `<rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  sliders: `<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="9" cy="7" r="2.2" fill="#f5b942"/><circle cx="15" cy="12" r="2.2" fill="#60a5fa"/><circle cx="10" cy="17" r="2.2" fill="#34d399"/>`,
  refresh: `<path d="M20 12a8 8 0 1 1-2.3-5.6L20 8.5M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,

  // --- Иконки 21 игры ---
  crash: `<path d="M14.5 3.5c3.2-.5 5.5 0 6 0 .2 2.5-.5 5.8-3 8.3l-4.5 4.5-4.8-4.8 4.5-4.5c.6-.6 1.2-1.1 1.8-1.5z" fill="url(#gBlue)" stroke="#93c5fd" stroke-width="1.2"/><circle cx="15" cy="9" r="2" fill="#fef08a"/><path d="M8.2 11.5L4.5 12l2 3.2M12.5 15.8L12 19.5l-3.2-2" fill="#f59e0b"/><path d="M5.5 18.5c-1.5 1.5-2 2.5-2 2.5s1-.5 2.5-2l2-2-1-1-1.5 2.5z" fill="url(#gFire)"/>`,
  chicken: `<ellipse cx="12" cy="14" rx="6.5" ry="5.5" fill="#fff7ed" stroke="#f59e0b" stroke-width="1.3"/><circle cx="15" cy="8.5" r="3.8" fill="#ffffff" stroke="#f59e0b" stroke-width="1.2"/><path d="M14 4.8c0-1.5 1.2-2 1.8-1.2.4-1.2 1.8-1 1.6.6.8-.4 1.5.5.8 1.5" fill="#ef4444"/><polygon points="18.5,8.2 21.8,9.4 18.4,10.5" fill="#f59e0b"/><circle cx="16.3" cy="8.2" r="0.9" fill="#0f172a"/><path d="M9.5 19.3v2.4M14 19.3v2.4" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round"/>`,
  mines: `<circle cx="11.5" cy="13.5" r="7" fill="url(#gDark)" stroke="#94a3b8" stroke-width="1.4"/><circle cx="9.2" cy="11.2" r="1.8" fill="rgba(255,255,255,0.22)"/><path d="M15.5 8.2l2-2.2" stroke="#f5b942" stroke-width="2" stroke-linecap="round"/><path d="M18.5 3.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#ef4444"/>`,
  plinko: `<polygon points="12,3 21.5,19.5 2.5,19.5" fill="rgba(59,130,246,0.16)" stroke="#60a5fa" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="9" r="1.4" fill="#e2e8f0"/><circle cx="9.2" cy="13.5" r="1.4" fill="#e2e8f0"/><circle cx="14.8" cy="13.5" r="1.4" fill="#e2e8f0"/><circle cx="6.8" cy="17.5" r="1.3" fill="#e2e8f0"/><circle cx="12" cy="17.5" r="1.3" fill="#e2e8f0"/><circle cx="17.2" cy="17.5" r="1.3" fill="#e2e8f0"/><circle cx="12" cy="5.8" r="2.2" fill="url(#gGold)"/>`,
  roulette: `<circle cx="12" cy="12" r="9.5" fill="#0f172a" stroke="url(#gGold)" stroke-width="2"/><path d="M12 2.5A9.5 9.5 0 0 1 20.2 7.2L12 12z" fill="#ef4444"/><path d="M20.2 16.8A9.5 9.5 0 0 1 12 21.5L12 12z" fill="#ef4444"/><path d="M3.8 16.8A9.5 9.5 0 0 1 3.8 7.2L12 12z" fill="#10b981"/><circle cx="12" cy="12" r="4" fill="url(#gGold)" stroke="#0f172a" stroke-width="1.4"/>`,
  slots: `<rect x="3" y="3" width="18" height="18" rx="4.5" fill="url(#gPink)" stroke="#fbcfe8" stroke-width="1.3"/><circle cx="8.5" cy="9" r="2.3" fill="#fef08a"/><circle cx="15.5" cy="9" r="2.3" fill="#38bdf8"/><circle cx="8.5" cy="15.5" r="2.3" fill="#4ade80"/><circle cx="15.5" cy="15.5" r="2.3" fill="#f97316"/>`,
  tower: `<path d="M6 21h12V9l-1.5-1V4h-2.5v2h-4V4H7.5v4L6 9v12z" fill="url(#gPurple)" stroke="#c4b5fd" stroke-width="1.3" stroke-linejoin="round"/><rect x="10" y="14" width="4" height="7" rx="2" fill="#0f172a"/><rect x="9" y="9" width="2" height="2.5" rx="0.5" fill="#fef08a"/><rect x="13" y="9" width="2" height="2.5" rx="0.5" fill="#fef08a"/>`,
  wheel: `<circle cx="12" cy="12.5" r="8.8" fill="#1e293b" stroke="url(#gGold)" stroke-width="2"/><path d="M12 12.5L12 3.7A8.8 8.8 0 0 1 19.6 8.1z" fill="#3b82f6"/><path d="M12 12.5L19.6 16.9A8.8 8.8 0 0 1 12 21.3z" fill="#10b981"/><path d="M12 12.5L4.4 16.9A8.8 8.8 0 0 1 4.4 8.1z" fill="#a855f7"/><circle cx="12" cy="12.5" r="2.6" fill="url(#gGold)"/><polygon points="12,5 10,1.5 14,1.5" fill="#fde047"/>`,
  blackjack: `<rect x="3.5" y="4.5" width="11.5" height="15.5" rx="2.2" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.1"/><rect x="9" y="3.5" width="11.5" height="15.5" rx="2.2" fill="#ffffff" stroke="#f5b942" stroke-width="1.3"/><path d="M14.7 8.5c-1.8 2.2-2.8 3.2-2.8 4.4a1.8 1.8 0 0 0 2.8 1.4 1.8 1.8 0 0 0 2.8-1.4c0-1.2-1-2.2-2.8-4.4z" fill="#0f172a"/>`,
  dice: `<rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="url(#gBlue)" stroke="#93c5fd" stroke-width="1.4"/><circle cx="8.5" cy="8.5" r="1.5" fill="#fff"/><circle cx="15.5" cy="8.5" r="1.5" fill="#fff"/><circle cx="12" cy="12" r="1.5" fill="#fef08a"/><circle cx="8.5" cy="15.5" r="1.5" fill="#fff"/><circle cx="15.5" cy="15.5" r="1.5" fill="#fff"/>`,
  coinflip: `<circle cx="12" cy="12" r="9.2" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.6"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#92400e" stroke-width="1.2" stroke-dasharray="2 1.5"/><path d="M12 7.2l1.4 3.2 3.4.3-2.6 2.2.8 3.3L12 14.4l-3 1.8.8-3.3-2.6-2.2 3.4-.3z" fill="#78350f"/>`,
  hilo: `<rect x="4" y="3" width="16" height="18" rx="2.8" fill="#1e293b" stroke="#60a5fa" stroke-width="1.5"/><path d="M9 10.5L12 7l3 3.5" fill="none" stroke="#34d399" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 13.5L12 17l3-3.5" fill="none" stroke="#f87171" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  limbo: `<path d="M13.5 2.5L5 13.5h6.5L10.5 21.5 19 10.5h-6.5z" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.1" stroke-linejoin="round"/>`,
  keno: `<circle cx="12" cy="12" r="9.2" fill="url(#gPurple)" stroke="#ddd6fe" stroke-width="1.4"/><circle cx="12" cy="12" r="4.8" fill="#ffffff"/><text x="12" y="14.5" text-anchor="middle" font-size="7.5" font-weight="900" fill="#1e1b4b">8</text>`,
  cases: `<rect x="3" y="8" width="18" height="12" rx="2.5" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.3"/><path d="M3 12h18M12 8v12" stroke="#78350f" stroke-width="2"/><path d="M12 8c-1.2-2.6-4.5-2.6-4.5-.6 0 1.4 2.2 1.6 4.5.6zM12 8c1.2-2.6 4.5-2.6 4.5-.6 0 1.4-2.2 1.6-4.5.6z" fill="#ef4444"/>`,
  baccarat: `<polygon points="12,3 20.5,10 12,21 3.5,10" fill="url(#gCyan)" stroke="#bae6fd" stroke-width="1.3" stroke-linejoin="round"/><polyline points="3.5,10 12,12.5 20.5,10" fill="none" stroke="#e0f2fe" stroke-width="1.1"/>`,
  thimbles: `<path d="M7.5 6h9l2 13.5h-13z" fill="url(#gFire)" stroke="#fca5a5" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="12" cy="6" rx="4.5" ry="1.4" fill="#fecaca"/><circle cx="17.5" cy="19" r="2.5" fill="url(#gGold)"/>`,
  rps: `<circle cx="7" cy="15" r="4" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.2"/><rect x="12.5" y="4" width="7.5" height="9.5" rx="1.5" fill="#f8fafc" stroke="#93c5fd" stroke-width="1.2"/><path d="M13 17l7 4M20 17l-7 4" stroke="#f5b942" stroke-width="2" stroke-linecap="round"/>`,
  penalty: `<circle cx="12" cy="12" r="9" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/><polygon points="12,7.5 15.6,10.1 14.2,14.3 9.8,14.3 8.4,10.1" fill="#0f172a"/><path d="M12 3v4.5M20.5 9.2l-4.9.9M17.3 19.2l-3.1-4.9M6.7 19.2l3.1-4.9M3.5 9.2l4.9.9" stroke="#0f172a" stroke-width="1.3"/>`,
  scratch: `<rect x="3" y="5" width="18" height="14" rx="2.5" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.3"/><path d="M7 10.5l2.5 3.5 3-4.5 2.5 4.5 2-2.5" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  dice7: `<rect x="2.5" y="4" width="10.5" height="10.5" rx="2.5" fill="#ef4444" stroke="#fca5a5" stroke-width="1.1"/><circle cx="5.5" cy="7" r="1" fill="#fff"/><circle cx="10" cy="11.5" r="1" fill="#fff"/><rect x="11" y="9.5" width="10.5" height="10.5" rx="2.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.1"/><circle cx="14" cy="12.5" r="1" fill="#0f172a"/><circle cx="16.25" cy="14.75" r="1" fill="#0f172a"/><circle cx="18.5" cy="17" r="1" fill="#0f172a"/>`,

  // --- Игровые элементы ---
  diamond: `<polygon points="12,2.5 20.5,9.5 12,21.5 3.5,9.5" fill="url(#gCyan)" stroke="#e0f2fe" stroke-width="1.3" stroke-linejoin="round"/><polyline points="3.5,9.5 12,12 20.5,9.5" fill="none" stroke="#fff" stroke-width="1" opacity="0.7"/>`,
  bomb: `<circle cx="11" cy="14" r="6.8" fill="#1e293b" stroke="#f87171" stroke-width="1.5"/><path d="M15 8.5l2.2-2.2" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/><circle cx="18.5" cy="5" r="2" fill="#ef4444"/>`,
  boom: `<polygon points="12,2 14.8,7.5 21,6.5 17.2,11.5 21.5,16.5 15.2,16 12,22 8.8,16 2.5,16.5 6.8,11.5 3,6.5 9.2,7.5" fill="url(#gFire)" stroke="#fef08a" stroke-width="1.2"/>`,
  skull: `<circle cx="12" cy="10.5" r="6.5" fill="#f1f5f9" stroke="#ef4444" stroke-width="1.4"/><rect x="9" y="16" width="6" height="4" rx="1.2" fill="#f1f5f9"/><circle cx="9.5" cy="10" r="1.4" fill="#0f172a"/><circle cx="14.5" cy="10" r="1.4" fill="#0f172a"/>`,
  car: `<rect x="3" y="9" width="18" height="8" rx="3" fill="url(#gFire)" stroke="#fecaca" stroke-width="1.2"/><path d="M6.5 9l2-4h7l2 4" fill="#fca5a5" stroke="#fecaca" stroke-width="1.2"/><circle cx="7" cy="17.5" r="2.2" fill="#0f172a" stroke="#94a3b8" stroke-width="1.2"/><circle cx="17" cy="17.5" r="2.2" fill="#0f172a" stroke="#94a3b8" stroke-width="1.2"/><rect x="18" y="11" width="2.5" height="2" rx="0.5" fill="#fef08a"/>`,
  eagle: `<path d="M12 4l2.2 3.5L20 6l-3.2 5.2L19 16l-7-2.2L5 16l2.2-4.8L4 6l5.8 1.5z" fill="#451a03" stroke="#fef08a" stroke-width="1"/>`,
  cup: `<path d="M6 5h12l-2 14.5H8z" fill="url(#gFire)" stroke="#fca5a5" stroke-width="1.3" stroke-linejoin="round"/><ellipse cx="12" cy="5" rx="6" ry="1.6" fill="#fecaca"/>`,
  goldBall: `<circle cx="12" cy="12" r="7.5" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.5"/><circle cx="9.5" cy="9.5" r="2" fill="rgba(255,255,255,0.6)"/>`,
  gloves: `<path d="M7 11V7a1.5 1.5 0 0 1 3 0v3m0-4a1.5 1.5 0 0 1 3 0v4m0-3.5a1.5 1.5 0 0 1 3 0V11m0-2a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3z" fill="url(#gBlue)" stroke="#bfdbfe" stroke-width="1.2"/>`,
  rock: `<polygon points="7,6 16,5 20,11 17,19 8,19 4,13" fill="#64748b" stroke="#cbd5e1" stroke-width="1.4" stroke-linejoin="round"/>`,
  paper: `<rect x="5" y="3.5" width="14" height="17" rx="2" fill="#f8fafc" stroke="#93c5fd" stroke-width="1.4"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h5" stroke="#64748b" stroke-width="1.5" stroke-linecap="round"/>`,
  scissors: `<circle cx="7" cy="17" r="2.8" fill="none" stroke="#f5b942" stroke-width="1.8"/><circle cx="17" cy="17" r="2.8" fill="none" stroke="#f5b942" stroke-width="1.8"/><path d="M8.8 14.8L16.5 4.5M15.2 14.8L7.5 4.5" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round"/>`,
  bell: `<path d="M12 3a6 6 0 0 0-6 6v4.5L4 16v1h16v-1l-2-2.5V9a6 6 0 0 0-6-6z" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.2"/><circle cx="12" cy="19.5" r="2" fill="#d97706"/>`,
  cherry: `<circle cx="8" cy="16" r="4" fill="#ef4444" stroke="#fca5a5" stroke-width="1"/><circle cx="16" cy="17" r="4" fill="#dc2626" stroke="#fca5a5" stroke-width="1"/><path d="M8.5 12C9.5 7 12.5 5 14 4c1 3 1.5 6 2 9" fill="none" stroke="#22c55e" stroke-width="1.8" stroke-linecap="round"/>`,
  lemon: `<ellipse cx="12" cy="12" rx="8" ry="6" transform="rotate(-25 12 12)" fill="#facc15" stroke="#fef08a" stroke-width="1.3"/>`,
  clover: `<circle cx="9" cy="9" r="3.5" fill="#22c55e"/><circle cx="15" cy="9" r="3.5" fill="#22c55e"/><circle cx="9" cy="14.5" r="3.5" fill="#16a34a"/><circle cx="15" cy="14.5" r="3.5" fill="#16a34a"/><path d="M12 15v6" stroke="#15803d" stroke-width="2" stroke-linecap="round"/>`,
  coin: `<circle cx="12" cy="12" r="8.5" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.4"/><text x="12" y="15.5" text-anchor="middle" font-size="10" font-weight="900" fill="#78350f">$</text>`,
  cash: `<rect x="3" y="6.5" width="18" height="11" rx="2" fill="#10b981" stroke="#6ee7b7" stroke-width="1.3"/><circle cx="12" cy="12" r="2.8" fill="#047857"/>`,
  bag: `<path d="M8 8h8l3 10.5A2.5 2.5 0 0 1 16.5 21h-9A2.5 2.5 0 0 1 5 18.5z" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.2"/><path d="M9 8l-1-3h8l-1 3" fill="#d97706"/>`,
  ring: `<circle cx="12" cy="14" r="6" fill="none" stroke="url(#gGold)" stroke-width="2.4"/><polygon points="12,3 15.5,6.5 12,9.5 8.5,6.5" fill="url(#gCyan)"/>`,
  medalGold: `<circle cx="12" cy="14" r="6.5" fill="url(#gGold)" stroke="#fef08a" stroke-width="1.3"/><path d="M9 3l3 5 3-5" fill="none" stroke="#ef4444" stroke-width="2.2"/><text x="12" y="16.8" text-anchor="middle" font-size="8" font-weight="900" fill="#78350f">1</text>`,
  medalSilver: `<circle cx="12" cy="14" r="6.5" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.3"/><path d="M9 3l3 5 3-5" fill="none" stroke="#3b82f6" stroke-width="2.2"/><text x="12" y="16.8" text-anchor="middle" font-size="8" font-weight="900" fill="#1e293b">2</text>`,
  medalBronze: `<circle cx="12" cy="14" r="6.5" fill="#d97706" stroke="#fdba74" stroke-width="1.3"/><path d="M9 3l3 5 3-5" fill="none" stroke="#10b981" stroke-width="2.2"/><text x="12" y="16.8" text-anchor="middle" font-size="8" font-weight="900" fill="#451a03">3</text>`,,
  sweetbonanza: `<circle cx="12" cy="13" r="7" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.5"/><path d="M12 6c1-2 3-3 5-2" stroke="#fde047" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  zeus: `<polygon points="13,2 5,13 11,13 9,22 19,10 13,10" fill="#fde047" stroke="#38bdf8" stroke-width="1.2" stroke-linejoin="round"/>`,
  doghouse: `<path d="M3 11l9-7 9 7v9H3z" fill="#d97706" stroke="#fde68a" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 20v-5a3 3 0 0 1 6 0v5" fill="#1c1917"/>`,
  cryptomines: `<rect x="3" y="3" width="18" height="18" rx="4" fill="#0d9488" stroke="#99f6e4" stroke-width="1.5"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="900" fill="#fde047">₿</text>`,
  cryptomerge: `<circle cx="9" cy="12" r="5" fill="#38bdf8"/><circle cx="15" cy="12" r="5" fill="#a855f7"/><circle cx="12" cy="12" r="3.5" fill="#fde047"/>`,
  race: `<rect x="3" y="10" width="18" height="7" rx="2.5" fill="#ef4444" stroke="#fecaca" stroke-width="1.4"/><circle cx="7" cy="17" r="2" fill="#0f172a"/><circle cx="17" cy="17" r="2" fill="#0f172a"/><rect x="9" y="6" width="6" height="4" rx="1" fill="#3b82f6"/>`,
  minecraft: `<rect x="3" y="3" width="18" height="6" fill="#22c55e"/><rect x="3" y="9" width="18" height="12" fill="#78350f"/><rect x="7" y="13" width="4" height="4" fill="#38bdf8"/><rect x="14" y="15" width="4" height="4" fill="#38bdf8"/>`,
  pvp: `<path d="M5 19L19 5M5 5l14 14" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/><circle cx="12" cy="12" r="3.5" fill="#00e701"/>`
};

function icon(name, size = 20, cls = "") {
  const body = SVG_ICONS[name] || SVG_ICONS.star;
  return `<svg class="ico-svg ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

const SUGAR_CANDIES = [
  { name: "Мишка Оранж", color: "#fb923c", svg: `<circle cx="7.5" cy="7.5" r="2.8" fill="#fb923c"/><circle cx="16.5" cy="7.5" r="2.8" fill="#fb923c"/><circle cx="12" cy="13" r="6.8" fill="url(#gFire)" stroke="#fed7aa" stroke-width="1.2"/><circle cx="9.8" cy="11.8" r="1" fill="#431407"/><circle cx="14.2" cy="11.8" r="1" fill="#431407"/><ellipse cx="12" cy="14.5" rx="2.2" ry="1.5" fill="#ffedd5"/>` },
  { name: "Мишка Фиол.", color: "#c084fc", svg: `<circle cx="7.5" cy="7.5" r="2.8" fill="#a855f7"/><circle cx="16.5" cy="7.5" r="2.8" fill="#a855f7"/><circle cx="12" cy="13" r="6.8" fill="url(#gPurple)" stroke="#e9d5ff" stroke-width="1.2"/><circle cx="9.8" cy="11.8" r="1" fill="#2e1065"/><circle cx="14.2" cy="11.8" r="1" fill="#2e1065"/><ellipse cx="12" cy="14.5" rx="2.2" ry="1.5" fill="#f3e8ff"/>` },
  { name: "Мишка Красн.", color: "#f87171", svg: `<circle cx="7.5" cy="7.5" r="2.8" fill="#ef4444"/><circle cx="16.5" cy="7.5" r="2.8" fill="#ef4444"/><circle cx="12" cy="13" r="6.8" fill="#dc2626" stroke="#fecaca" stroke-width="1.2"/><circle cx="9.8" cy="11.8" r="1" fill="#450a0a"/><circle cx="14.2" cy="11.8" r="1" fill="#450a0a"/><ellipse cx="12" cy="14.5" rx="2.2" ry="1.5" fill="#fee2e2"/>` },
  { name: "Звезда Лайм", color: "#4ade80", svg: `<path d="M12 2.5l2.8 5.7 6.3.9-4.5 4.4 1.1 6.3L12 16.8l-5.7 3 1.1-6.3-4.5-4.4 6.3-.9z" fill="#22c55e" stroke="#bbf7d0" stroke-width="1.3" stroke-linejoin="round"/><circle cx="10.2" cy="9.5" r="1.4" fill="rgba(255,255,255,0.45)"/>` },
  { name: "Драже Розов.", color: "#f472b6", svg: `<ellipse cx="12" cy="12" rx="8.5" ry="6.2" transform="rotate(-18 12 12)" fill="url(#gPink)" stroke="#fbcfe8" stroke-width="1.3"/><ellipse cx="9.5" cy="9.5" rx="3" ry="1.3" transform="rotate(-18 9.5 9.5)" fill="rgba(255,255,255,0.5)"/>` },
  { name: "Сердце Блю", color: "#38bdf8", svg: `<path d="M12 20.5s-7.8-4.7-7.8-10.3A4.5 4.5 0 0 1 12 7.4a4.5 4.5 0 0 1 7.8 2.8c0 5.6-7.8 10.3-7.8 10.3z" fill="url(#gCyan)" stroke="#e0f2fe" stroke-width="1.3"/><circle cx="8.8" cy="9.5" r="1.4" fill="rgba(255,255,255,0.5)"/>` },
  { name: "Леденец Голд", color: "#fde047", svg: `<path d="M12 15v6.5" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="9.5" r="6.8" fill="url(#gGold)" stroke="#fef9c3" stroke-width="1.4"/><path d="M12 9.5a2 2 0 1 1 2-2 3.6 3.6 0 1 1-3.6 3.6" fill="none" stroke="#92400e" stroke-width="1.5" stroke-linecap="round"/>` },
];

function candySVG(symIdx, size = 30) {
  const c = SUGAR_CANDIES[symIdx] || SUGAR_CANDIES[0];
  return `<svg class="ico-svg candy-svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${c.svg}</svg>`;
}

function dieSVG(val, size = 44) {
  const pips = {
    1: [[12,12]],
    2: [[7.5,7.5],[16.5,16.5]],
    3: [[7.5,7.5],[12,12],[16.5,16.5]],
    4: [[7.5,7.5],[16.5,7.5],[7.5,16.5],[16.5,16.5]],
    5: [[7.5,7.5],[16.5,7.5],[12,12],[7.5,16.5],[16.5,16.5]],
    6: [[7.5,7],[16.5,7],[7.5,12],[16.5,12],[7.5,17],[16.5,17]],
  }[val] || [[12,12]];
  const dots = pips.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#0f172a"/>`).join("");
  return `<svg class="ico-svg" width="${size}" height="${size}" viewBox="0 0 24 24"><rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>${dots}</svg>`;
}
