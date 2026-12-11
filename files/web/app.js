// The Tenno Collective: the coach's window and the in-game HUD (the same page, opened with ?hud=1).
//
// How this page works
// - The coach itself is the Python app on this PC. It serves this page on 127.0.0.1 and pushes its state over a
//   live connection (see connect() at the end). That state lands in S.st: the player, the world state, the plan.
// - render() redraws the open tab from S. Each tab is a function in VIEW_RENDER that returns HTML; AFTER[tab] runs
//   once the HTML is on the page (focus a box, load what the tab needs).
// - Every button names what it does in data-act="...". One click listener looks it up in ACT and runs it.
// - Changes go back to the coach through api.post (the X-Coach header proves the request comes from this page).
// - Text from the coach, your game log or the web is escaped with esc() before it goes into HTML; only the page's
//   own fixed text and icons go in as they are.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESCAPES[c]);
const HUD = new URLSearchParams(location.search).has('hud');
const APP = new URLSearchParams(location.search).has('app');  // the coach's own window, not a browser tab
const DISCORD = 'https://discord.gg/3Y4n2999bb';  // never expires; the sidebar link in index.html is the same
if (HUD) document.title = 'The Tenno Collective HUD';

// Icons: the inside of a 24x24 SVG, drawn with lines (see .i in app.css)
const ICONS = {
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  check: '<path d="M4 12.5 9.5 18 20 6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/>'
    + '<path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  coin: '<circle cx="12" cy="12" r="8"/>'
    + '<path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5'
    + 'M12 6.5V8M12 16v1.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/>'
    + '<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21'
    + 'a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8'
    + ' 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1'
    + 'a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1'
    + 'a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1'
    + 'a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>',
  hud: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M14 8h4M14 11h3M7 20h10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  min: '<path d="M6 12h12"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  quest: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  goal: '<path d="M12 2 15 9l7 .5-5.5 4.5L18 21l-6-3.5L6 21l1.5-7L2 9.5 9 9z"/>',
  event: '<path d="M12 2 4 14h7l-1 8 8-12h-7z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  snooze: '<path d="M4 4h6l-6 7h6M13 13h7l-7 7h7"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.5 21a1.7 1.7 0 0 0 3 0"/>',
  map: '<path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  star: '<path d="M12 3.5 14.6 9l6 .6-4.5 4 1.3 6-5.4-3.2L6.6 19.6l1.3-6L3.4 9.6l6-.6z"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  dot: '<circle cx="12" cy="12" r="3"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/>'
    + '<path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  build: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  tiers: '<path d="M4 6h16M4 12h11M4 18h6"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/>'
    + '<path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
  relic: '<path d="M12 2 20 7v10l-8 5-8-5V7z"/><path d="M12 7v10M7.5 9.5 16.5 14.5"/>',
};
const icon = (n, cls = '') =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.dot}</svg>`;

// Talking to the coach. A failed call throws with the coach's own message, which callers show as a toast.
const api = {
  async get(path) {
    const r = await fetch(path);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  },
  async post(path, body) {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Coach': '1' },
      body: JSON.stringify(body || {}),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || `Error ${r.status}`);
    return j;
  },
};
const player = op => api.post('/api/player', op).catch(e => toast(e.message, 'error'));
const setSetting = patch => api.post('/api/settings', patch).catch(e => toast(e.message, 'error'));

// The page's own state. S.st is the coach's state as last pushed; the rest is what each tab has open or typed.
const S = {
  st: null, view: 'coach', last: '', onb: 0, hudPanels: {},
  showLocked: false,                                                                           // Today
  guide: null, guideData: null, gfilter: 'All', gonly: false, gq: '',                          // Guides
  find: null, findData: null,                                                                  // Find
  market: null, marketData: null, rank: null,                                                  // Market
  fissure: 'All', relic: null, relicData: null, relicTiers: {}, relicQ: '', showVaulted: false,  // World
  achData: null, achFilter: 'missing', achCat: 'All', achSort: 'easy', achQ: '', achOpen: new Set(),
  tierData: null, tierCat: 'warframes', tierFor: 'All', tierSel: null, tierInfo: null,         // Tier lists
  btab: 'mine', bq: '', bname: null, buildOpen: null, buildData: null, prices: {}, modq: '',    // Builds
  fbName: null, fbData: null, planq: '', imp: null, impText: '', impName: null, impItem: null,
};

// The tabs down the left, with their number keys
const VIEWS = [
  { id: 'coach', label: 'Coach', icon: 'spark', key: '1' },
  { id: 'today', label: 'Today', icon: 'list', key: '2' },
  { id: 'guides', label: 'Guides', icon: 'book', key: '3' },
  { id: 'find', label: 'Find', icon: 'target', key: '4' },
  { id: 'builds', label: 'Builds', icon: 'build', key: '5' },
  { id: 'tiers', label: 'Tier lists', icon: 'tiers', key: '6' },
  { id: 'market', label: 'Market', icon: 'coin', key: '7' },
  { id: 'achievements', label: 'Achievements', icon: 'trophy', key: '8' },
  { id: 'progress', label: 'Progress', icon: 'chart', key: '9' },
  { id: 'world', label: 'World', icon: 'globe', key: '0' },
  { id: 'settings', label: 'Settings', icon: 'gear', key: '' },
];
// [id, name, accent colour, background colour]
const THEMES = [
  ['lotus', 'Lotus', '#4fd1c5', '#2b2140'],
  ['tau', 'Tau', '#a78bfa', '#3d1540'],
  ['orokin', 'Orokin', '#e3b95b', '#3d2f0e'],
  ['corpus', 'Corpus', '#43b8ff', '#0b2f55'],
  ['grineer', 'Grineer', '#f06b47', '#4a1b10'],
  ['infested', 'Infested', '#8be35a', '#351a40'],
  ['hex', '1999', '#ff5fd2', '#0d3b4a'],
  ['daylight', 'Daylight', '#0f8f86', '#e7ddf5'],
];
// The coach's focus (Coach tab): [name, what it puts first]
const FOCUS = {
  balanced: ['Balanced', 'A bit of everything, best value first'],
  progress: ['Story and unlocks', 'Quests, junctions, new systems'],
  power: ['Get stronger', 'Mods, arcanes, shards, Incarnons'],
  mastery: ['Mastery Rank', 'New gear to level, Circuit frames'],
  plat: ['Make Platinum', 'Relics, prime parts and things that sell'],
  endgame: ['Endgame', 'Steel Path, Archon Hunts, Archimedea'],
  chill: ['Chill', 'Short, low-effort tasks only'],
  achievements: ['Achievements', 'Your easiest missing Steam achievements'],
};
// Activities a player can tell the coach to stop suggesting (Settings)
const AVOID = [
  ['icebind', 'The Icebind'], ['descendia', 'The Descendia'],
  ['deep_archimedea', 'Deep Archimedea'], ['temporal_archimedea', 'Temporal Archimedea'],
  ['netracells', 'Netracells'], ['clan_initiative', 'Clan initiative'], ['clem', 'Clem'],
  ['kahl', "Kahl's Garrison"], ['focus', 'Focus cap'], ['standing', 'Syndicate standing'],
  ['fornax_bounties', 'Fornax bounties'], ['cleaving_glaive', 'Perita standing'],
  ['catulast_aya', "Catulast's Aya"], ['arbitration', 'Arbitrations'],
];

// ---------------- time ----------------
// Countdowns are <b data-until="ISO time"> elements: tick() rewrites their text every second.
const secsTo = iso => iso ? (Date.parse(iso) - Date.now()) / 1000 : NaN;
function dur(sec, short) {
  if (!isFinite(sec)) return '';
  if (sec <= 0) return 'now';
  const d = Math.floor(sec / 86400);
  const h = Math.floor(sec % 86400 / 3600);
  const m = Math.floor(sec % 3600 / 60);
  const s = Math.floor(sec % 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return short ? `${m}m` : `${m}m ${String(s).padStart(2, '0')}s`;
}
function clock(iso) {
  if (!iso) return '';
  const h24 = S.st?.settings?.clock24 !== false;
  return new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: !h24 });
}
const timeOf = (secs, withDate) => new Date(secs * 1000).toLocaleString([], {
  ...(withDate ? { month: 'short', day: 'numeric' } : {}),
  hour: '2-digit', minute: '2-digit', hour12: S.st?.settings?.clock24 === false,
});
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const until = (iso, cls = '', short = false) =>
  iso ? `<b class="${cls}" data-until="${esc(iso)}"${short ? ' data-short' : ''}></b>` : '';
const DEFAULT_KEYS = { hud: 'F8', panel: 'F9', route: 'F7', copy: 'F10' };
const key = name => S.st?.settings?.hotkeys?.[name] || DEFAULT_KEYS[name];
function tick() {
  for (const el of $$('[data-until]')) {
    const s = secsTo(el.dataset.until);
    const txt = dur(s, 'short' in el.dataset);
    if (el.textContent !== txt) el.textContent = txt;
    el.closest('.timer')?.classList.toggle('hot', s > 0 && s < 3600);
  }
}

// ---------------- toasts ----------------
const TOAST_ICON = { market: 'coin', error: 'x', good: 'check' };
function toast(text, kind = 'info', ms = 4200) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `${icon(TOAST_ICON[kind] || 'bell')}<span>${esc(text)}</span>`;
  $('#toasts').append(el);
  while ($('#toasts').children.length > 4) $('#toasts').firstElementChild.remove();  // a few at a time: the oldest goes
  const close = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 380);
  };
  el.onclick = close;
  if (ms) setTimeout(close, ms);
}
async function copy(text, what = 'Whisper') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied. In Warframe press Enter, then Ctrl+V.`, 'good');
  } catch {
    toast('Copy failed: select the text and copy it yourself.', 'error');
  }
}

// ---------------- settings on the page ----------------
// The look settings are classes and CSS variables on <body>; app.css does the rest.
function applySettings() {
  const st = S.st?.settings;
  if (!st) return;
  const b = document.body;
  b.dataset.theme = st.theme || 'lotus';
  b.classList.toggle('glass', !!st.glass);
  b.classList.toggle('particles', !!st.particles && st.motion !== 'off');
  b.classList.toggle('images', !!st.images);
  b.classList.toggle('compact', st.density === 'compact');
  b.classList.remove('motion-full', 'motion-reduced', 'motion-off');
  b.classList.add(`motion-${st.motion || 'full'}`);
  document.documentElement.style.setProperty('--scale', st.scale || 1);
  if (st.accent) b.style.setProperty('--accent', st.accent);
  else b.style.removeProperty('--accent');
  b.style.setProperty('--hud-op', st.hud?.opacity ?? .94);
  const frameless = APP && st.frameless !== false;  // no Windows title bar: the page moves, hides and closes it
  b.classList.toggle('frameless', frameless);
  $('#winctl').hidden = $('#grip').hidden = !frameless;
  $('[data-act="win-hide"]').title = `Hide (${key('panel')} brings it back)`;
}

// ---------------- navigation ----------------
function go(view, extra = {}) {
  const swap = () => {
    Object.assign(S, extra);
    S.view = view;
    S.last = '';
    render(true);
    $('#view').scrollTop = 0;
  };
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  const motion = S.st?.settings?.motion;
  if (document.startViewTransition && motion === 'full') document.startViewTransition(swap).ready.catch(() => { });
  else swap();
}
function navLink(v) {
  const title = `${v.label}${v.key ? ` (${v.key})` : ''}`;
  const count = v.id === 'today' || v.id === 'achievements' ? `<span class="count" data-for="${v.id}"></span>` : '';
  return `<button class="navlink" data-act="nav" data-view="${v.id}" title="${title}">`
    + `${icon(v.icon)}<span class="lbl">${v.label}</span>${count}</button>`;
}
function renderNav() {
  const n = $('#navlinks');
  if (!n) return;
  const open = (S.st?.tasks || [])
    .filter(t => !t.done && !t.locked && !t.upcoming && ['daily', 'weekly', 'sortie'].includes(t.period)).length;
  if (!n.dataset.built) {
    n.innerHTML = '<div class="navpill"></div>' + VIEWS.map(navLink).join('');
    n.dataset.built = 1;
  }
  $$('.navlink', n).forEach((b, i) => {
    const on = b.dataset.view === S.view;
    b.classList.toggle('on', on);
    if (on) {  // the highlight slides to the open tab
      const pill = $('.navpill', n);
      pill.style.transform = `translateY(${b.offsetTop}px)`;
      pill.style.height = `${b.offsetHeight}px`;
    }
  });
  const c = $('.count[data-for="today"]', n);
  if (c) {
    c.textContent = open || '';
    c.hidden = !open;
  }
  const hb = $('[data-act="toggle-hud"]');
  if (hb) hb.title = `Show or hide the in-game HUD (${key('hud')})`;
  const a = $('.count[data-for="achievements"]', n);
  const left = (S.st.achievements?.total || 0) - (S.st.achievements?.done || 0);
  if (a) {
    a.textContent = left || '';
    a.hidden = !left;
  }
}
const MR_FROM = { steam: 'from your Steam achievements', log: 'estimated from your game log', manual: 'set by you' };
const LOADING_DATA = 'Loading game data (items, drop tables, relics)… '
  + 'the Find and Market tabs fill in when it’s done.';
// The chips in the top bar: where you are, Mastery Rank, reset and Baro countdowns; and the warning banner.
function renderChips() {
  const st = S.st;
  if (!st) return;
  const w = st.world || {}, log = st.log || {};
  const chips = [];
  if (log.place) {
    const place = esc(log.place);
    chips.push(`<span class="chip live" title="${place} (from your game log)"><span>${place}</span></span>`);
  }
  if (st.view.mr_known) {
    const plus = st.view.mr_source === 'log' ? '+' : '';
    chips.push(`<span class="chip" title="Mastery Rank (${MR_FROM[st.view.mr_source] || ''})">`
      + `MR <b>${esc(st.view.mr)}${plus}</b></span>`);
  }
  const nextDaily = st.tasks.find(t => t.period === 'daily')?.resets;
  if (nextDaily) {
    chips.push(`<span class="chip" title="Daily reset (00:00 UTC)">`
      + `${icon('clock')} Daily ${until(nextDaily, '', true)}</span>`);
  }
  const weekly = st.tasks.find(t => t.period === 'weekly')?.resets;
  if (weekly) {
    chips.push(`<span class="chip" title="Weekly reset (Monday 00:00 UTC)">Weekly ${until(weekly, '', true)}</span>`);
  }
  if (w.baro) {
    const when = w.baro.active ? w.baro.expiry : w.baro.activation;
    const label = w.baro.active ? 'Baro leaves' : 'Baro in';
    chips.push(`<span class="chip" title="Baro Ki'Teer">${label} ${until(when, '', true)}</span>`);
  }
  const html = chips.join('');
  if ($('#chips').dataset.h !== html) {  // redraw only on change, or the countdowns would flicker
    $('#chips').innerHTML = html;
    $('#chips').dataset.h = html;
  }
  const errs = [st.worldError, st.game.error, !st.game.ready && LOADING_DATA].filter(Boolean);
  const banner = $('#banner');
  banner.hidden = !errs.length;
  banner.textContent = errs.join(' ');
}

// ---------------- render ----------------
// Redraws the open tab, but only touches the page when its HTML changed (keeps focus, typing and scrolling).
function keyTitles() {  // the top bar's tooltips name your own hotkeys
  const hud = $('[data-act="toggle-hud"]'), hide = $('[data-act="win-hide"]');
  if (hud) hud.title = `Show or hide the in-game HUD (${key('hud')})`;
  if (hide) hide.title = `Hide (${key('panel')} brings it back)`;
}
function render(nav = false) {
  if (!S.st) return;
  applySettings();
  if (HUD) return renderHud();
  renderNav();
  renderChips();
  keyTitles();
  const v = $('#view');
  const html = (VIEW_RENDER[S.view] || VIEW_RENDER.coach)();
  if (nav || html !== S.last) {
    const active = document.activeElement, id = active?.id, pos = active?.selectionStart, top = v.scrollTop;
    v.innerHTML = html;
    S.last = html;
    if (nav && !S.noAnim) {  // a new tab slides in once
      v.classList.add('animate');
      clearTimeout(S.animT);
      S.animT = setTimeout(() => v.classList.remove('animate'), 1400);
    } else {
      v.scrollTop = top;
    }
    if (id && $('#' + id)) {  // the box you were typing in keeps its focus and cursor
      const el = $('#' + id);
      el.focus();
      if (pos != null && el.setSelectionRange) try { el.setSelectionRange(pos, pos); } catch { }
    }
    AFTER[S.view]?.();
  }
  tick();
  const onb = $('#overlay .onb');
  if (onb && S.onbDraw && document.activeElement?.id !== 'onbmr') S.onbDraw();  // not while you type your rank
  if (!S.st.player.onboarded && !onb && !S.skipOnb) showOnboarding();
  const u = S.st.update;  // a downloaded, signature-checked update waits for your OK
  if (u?.state === 'ready' && S.updAsked !== u.version && $('#overlay').hidden && S.st.player.onboarded) {
    showUpdatePrompt(u);
  }
}

// ---------------- coach cards (Coach tab) ----------------
const tags = (arr) => arr.filter(Boolean).join('');
const CHECKMARK = '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg>';  // in round tick boxes
const CARD_ICONS = {
  quest: 'quest', task: 'check', goal: 'goal', event: 'event', unlock: 'lock', essential: 'star', info: 'clock',
};
function cardIcon(kind) {
  return CARD_ICONS[kind] || 'dot';
}
// The buttons under a suggestion; `big` is the top card, which also gets directions, Later and Not for me.
function cardActions(c, big) {
  const b = [];
  const main = big ? 'primary' : 'small', side = big ? '' : 'small';
  if (c.activity) {
    const t = S.st.tasks.find(t => t.id === c.activity);
    if (t) {
      b.push(`<button class="${main}" data-act="task" data-id="${t.id}" data-key="${esc(t.key)}" data-on="1">`
        + `${icon('check')} Done</button>`);
    }
  }
  if (c.quest) {
    b.push(`<button class="${main}" data-act="quest" data-id="${c.quest}" data-value="1">`
      + `${icon('check')} I finished it</button>`);
  }
  if (c.guide) {
    const cls = big && !b.length ? 'primary' : side;  // the first button of the top card is the main one
    b.push(`<button class="${cls}" data-act="guide" data-id="${c.guide}">${icon('book')} Open guide</button>`);
  }
  if (c.item) {
    b.push(`<button class="${side}" data-act="find" data-name="${esc(c.item)}">`
      + `${icon('target')} Where to get it</button>`);
  }
  if (c.flag) {
    b.push(`<button class="${side}" data-act="flag" data-id="${c.flag}" data-value="1">`
      + `${icon('check')} Already unlocked</button>`);
  }
  if (big) {
    const routeKey = esc(S.st.settings.hotkeys?.route || 'F7');
    b.push(`<button class="ghost" data-act="route" title="Show directions in the HUD (${routeKey} in game)">`
      + `${icon('route')} Where do I go?</button>`);
    b.push(`<button class="ghost" data-act="dismiss" data-id="${esc(c.id)}" data-hours="2" title="Hide for 2 hours">`
      + `${icon('snooze')} Later</button>`);
    b.push(`<button class="ghost" data-act="dismiss" data-id="${esc(c.id)}" title="Never suggest this again">`
      + `${icon('x')} Not for me</button>`);
  }
  return b.join('');
}

const VIEW_RENDER = {};  // tab id -> () => HTML
const AFTER = {};        // tab id -> runs after that tab's HTML is on the page

// ----- Coach -----
// What to do next: the top suggestion (the hero card), up to six more, your session plan, timers and goals.
function heroCard(c) {
  if (!c) {
    return `<article class="card hero reveal"><span class="eyebrow">All caught up</span>
      <h2>Nothing urgent right now</h2>
      <div class="why">Pick a guide, add a goal, or enjoy the game.</div></article>`;
  }
  const badges = [
    c.minutes ? `<span class="tag">${icon('clock')} ~${c.minutes} min</span>` : '',
    c.expires ? `<span class="tag warn">ends in ${until(c.expires)}</span>` : '',
    c.when ? `<span class="tag accent">live ${clock(c.when)}</span>` : '',
  ].join('');
  const steps = c.steps?.filter(Boolean) || [];
  const stepList = steps.length ? `<ol class="steps">${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '';
  return `
    <article class="card hero reveal" style="--i:1">
      <div class="row between"><span class="eyebrow">${icon(cardIcon(c.kind))} Do this next</span>
        <span class="row">${badges}</span></div>
      <h2>${esc(c.title)}</h2>
      <div class="why">${esc(c.why || '')}</div>
      ${stepList}
      <div class="actions">${cardActions(c, true)}</div>
    </article>`;
}
function miniCard(x, i) {  // one of the "Up next" suggestions; clicking it makes it the hero
  const badge = x.expires ? `<span class="tag warn">${until(x.expires)}</span>`
    : x.minutes ? `<span class="tag">${x.minutes}m</span>` : '';
  return `
    <div class="mini reveal" style="--i:${i + 2}" data-act="promote" data-id="${esc(x.id)}" title="${esc(x.why || '')}">
      <div class="ico ${x.kind}">${icon(cardIcon(x.kind))}</div>
      <div class="txt"><b>${esc(x.title)}</b><span>${esc(x.why || x.steps?.[0] || '')}</span></div>
      ${badge}
    </div>`;
}
function goalRow(g) {
  const st = S.st;
  const gd = st.guides.find(x => x.id === g.guide);
  const label = st.goalLabels?.[g.id] || (gd ? gd.title : g.item);
  const pct = gd ? Math.round(gd.progress / gd.steps * 100) : null;
  const name = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label)}</span>`;
  const share = pct != null ? `<span class="tiny dim">${pct}%</span>` : '';
  const remove = `<button class="icon ghost small" data-act="goal-remove" data-id="${g.id}" title="Remove goal">`
    + `${icon('x')}</button>`;
  return `<div class="row between" style="padding:6px 0">
      <span class="row" style="min-width:0">${icon(g.pinned ? 'star' : 'goal')}${name}</span>
      ${share}${remove}</div>`;
}
VIEW_RENDER.coach = () => {
  const st = S.st, log = st.log || {};
  const order = [...st.next];
  const pi = order.findIndex(x => x.id === S.promoted);  // a suggestion you clicked in "Up next" moves to the top
  if (pi > 0) order.unshift(order.splice(pi, 1)[0]);
  const c = order[0], rest = order.slice(1, 7);
  const name = log.name ? esc(log.name) : 'Tenno';
  const focus = st.settings.focus || 'balanced';
  const up = rest.length ? rest.map(miniCard).join('') : '<div class="empty">Nothing else queued.</div>';
  const free = !!st.settings.session_unlimited;
  const planRow = p => `<li><span>${esc(p.title)}</span><span class="dim">${p.minutes}m</span></li>`;
  const plan = st.plan.items.length ? `<ol>${st.plan.items.map(planRow).join('')}</ol>`
    : '<div class="dim">Add a goal or open a guide to build a plan.</div>';
  const w = st.world || {};
  const baroWhen = w.baro ? (w.baro.active ? w.baro.expiry : w.baro.activation) : null;
  const vallis = w.cycles?.['Orb Vallis'];
  const timers = [
    ['Daily reset', st.tasks.find(t => t.period === 'daily')?.resets],
    ['Weekly reset', st.tasks.find(t => t.period === 'weekly')?.resets],
    ['Sortie', w.sortie?.expiry],
    [w.baro?.active ? 'Baro leaves' : 'Baro arrives', baroWhen],
    [`Cetus: ${w.cycles?.Cetus?.state || ''}`, w.cycles?.Cetus?.expiry],
    [`Vallis: ${vallis?.state || ''}`, vallis?.expiry],
  ].filter(t => t[1])
    .map(([l, iso]) => `<div class="timer"><span class="label">${esc(l)}</span>${until(iso)}</div>`).join('');
  const goals = (st.player.goals || []).map(goalRow).join('')
    || '<div class="dim small">No goals yet. Open a guide or search an item and press “Add goal”.</div>';
  const wn = st.whatsNew.length ? `<div class="card reveal" style="--i:0;margin-bottom:var(--gap)">
      <div class="row between"><h3>${icon('spark')} What’s new in ${esc(st.app)}</h3><span class="row">`
    + `<button class="small ghost" data-act="tour">${icon('play')} Take the tour</button>`
    + `<button class="small" data-act="seen">Got it</button></span></div>
      <ul class="small muted">${st.whatsNew.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  const logState = log.found ? 'Reading your game log'
    : st.settings.read_log === false ? 'Game log reading is off (Settings)'
      : 'Game log not found yet: start Warframe once';
  const hi = log.name ? 'Welcome back' : 'Welcome';
  const focusButton = ([k, v]) => `<button class="${k === focus ? 'on' : ''}" data-act="set" data-key="focus"`
    + ` data-value="${k}" title="${esc(v[1])}">${esc(v[0])}</button>`;
  const focusButtons = Object.entries(FOCUS).map(focusButton).join('');
  const noLimit = `<button class="check ${free ? 'on' : ''}" data-act="session-free" aria-pressed="${free}"`
    + ` aria-label="No time limit" title="No time limit: plan your top steps without a clock">${CHECKMARK}</button>`;
  const lengths = [15, 30, 45, 60, 90, 120, 180]
    .map(m => `<option value="${m}" ${m === st.settings.session_minutes ? 'selected' : ''}>${m} min</option>`).join('');
  const off = free ? 'disabled' : '';
  const filled = Math.min(100, Math.round(st.plan.minutes / st.settings.session_minutes * 100));
  const total = dur(st.plan.minutes * 60, true);
  const planFoot = free
    ? '<div class="tiny dim" style="margin-top:10px">'
      + `No time limit: your top steps in order, about ${total} in all.</div>`
    : `<div class="bar" style="margin-top:12px"><i style="--p:${filled}%"></i></div>`;
  return `${wn}
  <div class="hello reveal" style="--i:0">
    <div><div class="eyebrow">${logState}</div><h1>${hi}, <span>${name}</span></h1></div>
    <div class="row wrap">
      <div class="seg" role="radiogroup" aria-label="Coach focus">${focusButtons}</div>
    </div>
  </div>
  <div class="cols">
    <div class="stack">${heroCard(c)}
      <div class="card reveal" style="--i:2">
        <div class="row between" style="margin-bottom:10px">
          <h3>Up next</h3><span class="dim small">Click one to make it your next step</span>
        </div>
        <div class="upnext">${up}</div>
      </div>
    </div>
    <div class="stack">
      <div class="card reveal" style="--i:3"><div class="row between"><h3>${icon('clock')} Your session</h3>
        <span class="row">${noLimit}<span class="small ${free ? '' : 'dim'}">No limit</span>
        <select id="sessmin" data-act="session" aria-label="Session length" ${off}>${lengths}</select></span></div>
        <div class="plan small" style="margin-top:10px">${plan}</div>
        ${planFoot}
      </div>
      <div class="card reveal" style="--i:4"><h3 style="margin-bottom:12px">Timers</h3>
        <div class="timers">${timers || '<div class="dim">Waiting for world state…</div>'}</div></div>
      <div class="card reveal" style="--i:5">
        <div class="row between"><h3>${icon('goal')} Goals</h3>
          <button class="small ghost" data-act="nav" data-view="guides">Add</button></div>
        <div style="margin-top:8px">${goals}</div>
      </div>
    </div>
  </div>`;
};

// ----- Today -----
// Every daily, weekly and limited-time task with its real reset; ticking one sends it to the coach.
const RING = '<svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.9"/>'
  + '<circle class="fg" cx="18" cy="18" r="15.9" pathLength="100"/></svg>';  // a progress ring: --p sets how full
const ring = (pct, done, total) => `<div class="ring" style="--p:${pct}">${RING}<span>${done}/${total}</span></div>`;
function taskRow(t, i) {
  const det = t.detail?.length
    ? `<ul class="tdetail">${t.detail.slice(0, 6).map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '';
  const right = t.locked
    ? `<span class="tag" title="${esc(t.missing.join(', '))}">${icon('lock')} ${esc(t.missing[0] || 'Locked')}</span>`
    : t.upcoming ? `<span class="tag info">in ${until(t.resets)}</span>`
      : `<span class="tag">${icon('clock')} ${until(t.resets)}</span>`;
  const off = t.locked || t.upcoming ? 'disabled' : '';
  const check = `<button class="check ${t.done ? 'on' : ''}" data-act="task" data-id="${t.id}" data-key="${esc(t.key)}"`
    + ` data-on="${t.done ? 0 : 1}" ${off} aria-label="Mark ${esc(t.name)} done">${CHECKMARK}</button>`;
  const mins = t.minutes ? `<span class="dim small">· ~${t.minutes} min</span>` : '';
  return `<div class="task reveal ${t.done ? 'done' : ''} ${t.locked ? 'locked' : ''}" style="--i:${i}">
    ${check}
    <div><div class="tname">${esc(t.name)} ${mins}</div>
      <div class="tsub">${esc(t.reward || '')}</div><div class="tsub dim">${esc(t.where || '')}</div>${det}</div>
    <div>${right}</div></div>`;
}
VIEW_RENDER.today = () => {
  const st = S.st;
  const groups = [
    ['Daily', t => t.period === 'daily' || t.period === 'sortie' || t.id === 'nightwave'],
    ['Weekly', t => t.period === 'weekly'],
    ['Limited time', t => ['baro', 'varzia', 'arbitration'].includes(t.id)],
  ];
  let i = 0;  // entrance-animation order down the page
  const body = groups.map(([name, f]) => {
    const all = st.tasks.filter(f);
    const shown = all.filter(t => S.showLocked || !t.locked);
    const open = all.filter(t => !t.locked && !t.upcoming);
    const done = open.filter(t => t.done).length;
    const pct = open.length ? Math.round(done / open.length * 100) : 0;
    const head = `<div class="group-head reveal" style="--i:${i++}">`
      + `${ring(pct, done, open.length)}<h2>${name}</h2></div>`;
    const rows = shown.map(t => taskRow(t, i++)).join('')
      || '<div class="empty card flat">Nothing here for you yet.</div>';
    return `${head}
      ${rows}`;
  }).join('');
  const locked = st.tasks.filter(t => t.locked).length;
  const toggle = `<button class="switch ${S.showLocked ? 'on' : ''}" data-act="toggle" data-key="showLocked"`
    + ' aria-label="Show locked tasks"></button>';
  return `<div class="pagehead">
      <div><h1>Today</h1><p>Every daily and weekly task you can do, with its real reset time.
        Ticks clear themselves at reset.</p></div>
      <div class="row"><span class="small muted">Show locked (${locked})</span>${toggle}</div>
    </div>${body}`;
};

// ----- Guides -----
// Step-by-step farms (db/guides.json on the coach's side). A guide's ticks are saved with the player.
function guideCard(g, i) {
  const lock = g.available ? ''
    : `<span class="tag" title="${esc(g.missing.join(', '))}">${icon('lock')} Locked</span>`;
  return `
    <article class="card gcard lift reveal ${g.available ? '' : 'locked'}" style="--i:${i}"
      data-act="guide" data-id="${g.id}" tabindex="0">
      <div class="row between"><span class="label">${esc(g.category)}</span>${lock}</div>
      <h3>${esc(g.title)}</h3><p>${esc(g.summary)}</p>
      <div class="row between"><span class="dim">${icon('clock')} ~${g.minutes} min</span>
        <span class="dim">${g.progress}/${g.steps} steps</span></div>
      <div class="bar"><i style="--p:${Math.round(g.progress / g.steps * 100)}%"></i></div>
    </article>`;
}
VIEW_RENDER.guides = () => {
  if (S.guide) return guideDetail();
  const st = S.st;
  const cats = ['All', ...new Set(st.guides.map(g => g.category))];
  const q = S.gq.toLowerCase();
  const list = st.guides.filter(g => (S.gfilter === 'All' || g.category === S.gfilter) && (!S.gonly || g.available)
    && (!q || (g.title + ' ' + g.summary).toLowerCase().includes(q)));
  const catButton = c => `<button class="${c === S.gfilter ? 'on' : ''}" data-act="gfilter" data-value="${esc(c)}">`
    + `${esc(c)}</button>`;
  const onlyMine = `<button class="switch ${S.gonly ? 'on' : ''}" data-act="toggle" data-key="gonly"`
    + ' aria-label="Only what I can do"></button>';
  return `<div class="pagehead"><div><h1>Guides</h1><p>Step-by-step farms written from the wiki, the drop tables and the
    most-watched guide videos. Tick steps as you go; make one a goal and it becomes your next step.</p></div></div>
  <div class="filters"><div class="seg">${cats.map(catButton).join('')}</div>
    <input id="gq" type="search" placeholder="Filter guides" value="${esc(S.gq)}" data-input="gq"
      style="flex:1;max-width:260px">
    <span class="row small muted">Only what I can do ${onlyMine}</span></div>
  <div class="grid auto">${list.map(guideCard).join('') || '<div class="empty">No guides match.</div>'}</div>`;
};
function nodeChip(n) {  // a star chart node: planet, mission type, faction and enemy levels
  if (!n) return '';
  const lv = n.levels?.[0] ? ` · lv ${n.levels[0]}-${n.levels[1]}` : '';
  const type = n.type ? ` · ${esc(n.type)}` : '';
  const faction = n.faction ? ` · ${esc(n.faction)}` : '';
  return `<span class="nodechip">${icon('map')} <b>${esc(n.name)}</b> (${esc(n.planet || '')})`
    + `${type}${faction}${esc(lv)}</span>`;
}
const placeChip = text => `<span class="nodechip">${icon('map')} ${esc(text)}</span>`;
function stepExtras(s) {  // under a guide step: where to go, a linked guide, items to look up
  const node = s.node_info ? nodeChip(s.node_info) : s.node ? placeChip(s.node.replace('|', ', ')) : '';
  const lookUp = it => `<button class="small ghost" data-act="find" data-name="${esc(it)}">`
    + `${icon('target')} ${esc(it)}</button>`;
  const items = (s.items || []).map(lookUp).join('');
  return [
    node,
    s.where ? placeChip(s.where) : '',
    s.guide ? `<button class="small ghost" data-act="guide" data-id="${s.guide}">${icon('book')} Guide</button>` : '',
    items,
  ].join(' ');
}
const SKELETON = `<div class="card"><div class="skeleton" style="height:28px;width:40%"></div>
  <div class="skeleton" style="height:16px;margin-top:14px"></div>
  <div class="skeleton" style="height:16px;margin-top:8px;width:80%"></div></div>`;
function guideDetail() {
  const g = S.guideData;
  if (!g || g.id !== S.guide) return SKELETON;
  const st = S.st, prog = new Set(st.player.guide_progress?.[g.id] || []);
  const meta = st.guides.find(x => x.id === g.id) || {};
  const isGoal = (st.player.goals || []).some(x => x.guide === g.id);
  const pct = Math.round(prog.size / g.steps.length * 100);
  const steps = g.steps.map((s, i) => {
    const on = prog.has(i);
    return `<div class="gstep reveal ${on ? 'done' : ''}" style="--i:${i + 2}">
      <button class="check ${on ? 'on' : ''}" data-act="step" data-guide="${g.id}" data-index="${i}"
        data-on="${on ? 0 : 1}" aria-label="Step ${i + 1} done">${CHECKMARK}</button>
      <div class="body"><div class="text">${esc(s.text)}</div>
        <div class="row wrap" style="gap:6px">${stepExtras(s)}</div></div></div>`;
  }).join('');
  const lock = meta.available === false
    ? `<span class="tag">${icon('lock')} ${esc(meta.missing?.join(', '))}</span>` : '';
  const goal = `<button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-guide'}"`
    + ` data-id="${g.id}">${icon('goal')} ${isGoal ? 'This is a goal' : 'Make this my goal'}</button>`;
  const reset = prog.size ? `<button class="small ghost" data-act="guide-reset" data-id="${g.id}">Reset</button>` : '';
  const tips = g.tips?.length ? `<div class="card reveal" style="--i:3"><h3>${icon('star')} Tips</h3>`
    + `<ul class="small muted">${g.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : '';
  const credit = s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${icon('ext')} `
    + `<span>${esc(s.title)} <span class="dim">· ${esc(s.by)}</span></span></a>`;
  return `<div class="pagehead reveal" style="--i:0">
      <div><button class="ghost small" data-act="guide-back">${icon('right', '')} All guides</button>
      <h1 style="margin-top:10px">${esc(g.title)}</h1><p>${esc(g.summary)}</p></div>
    <div class="row">${lock}
      ${goal}</div></div>
  <div class="cols">
    <div class="card reveal" style="--i:1">
      <div class="row between"><h3>Steps</h3>
        <div class="row"><span class="dim small">${prog.size}/${g.steps.length}</span>${reset}</div></div>
      <div class="bar" style="margin:10px 0 4px"><i style="--p:${pct}%"></i></div>${steps}</div>
    <div class="stack">
      ${tips}
      <div class="card reveal sources" style="--i:4"><h3>Sources</h3>
        <div class="tiny dim" style="margin:4px 0 6px">Written in our own words; credit to these creators.</div>
        ${(g.sources || []).map(credit).join('')}</div>
    </div></div>`;
}
AFTER.guides = () => {  // fetch the open guide's steps
  if (S.guide && (!S.guideData || S.guideData.id !== S.guide)) {
    api.get(`/api/guide?id=${encodeURIComponent(S.guide)}`)
      .then(g => {
        S.guideData = g;
        S.last = '';
        render();
      })
      .catch(e => toast(e.message, 'error'));
  }
};

// ----- Find -----
// Where to get anything: the coach's best farm spots, drop-table nodes, relics, vendors and parts.
const SOURCE_ICON = {
  mission: 'map', relic: 'relic', vendor: 'coin', bounty: 'quest', enemy: 'target', farm: 'map', planet: 'globe',
  tip: 'star', get: 'quest',
};
const SOURCE_NAME = { farm: 'best spot', planet: 'planets', get: 'how to get' };
function sourceRow(s) {  // one place to get an item: a node, a relic, a vendor, an enemy...
  let what = '', where = '';
  if (s.kind === 'mission') {
    const n = s.node_info || {};
    const rot = s.rotation ? ` · rot ${s.rotation}` : '';
    what = `${esc(s.label)} <span class="dim">· ${esc(s.type || '')}${rot}</span>`;
    where = [n.faction, n.levels?.[0] ? `lv ${n.levels[0]}-${n.levels[1]}` : ''].filter(Boolean).join(' · ');
  } else if (s.kind === 'relic') {
    const state = s.vaulted ? '<span class="tag warn">vaulted</span>' : '<span class="tag good">farmable</span>';
    what = `${esc(s.label)} ${state}`;
    where = (s.farm || []).map(f => `${f.label}${f.rotation ? ' ' + f.rotation : ''}`).join(', ');
  } else {
    what = esc(s.label);
  }
  const kname = SOURCE_NAME[s.kind] || s.kind;
  const chance = s.chance != null && s.kind !== 'vendor' ? `${s.chance}%` : '';  // a vendor always has it
  return `<div class="src"><span class="tag ${s.kind === 'tip' ? 'warn' : 'accent'}">`
    + `${icon(SOURCE_ICON[s.kind] || 'dot')} ${esc(kname)}</span>`
    + `<div><div>${what}</div>${where ? `<div class="tiny dim">${esc(where)}</div>` : ''}</div>`
    + `<span class="pct">${chance}</span></div>`;
}
const NO_DROP = '<div class="dim small" style="margin-top:6px">No drop location in the official tables: '
  + 'it may come from a vendor, quest or the market.</div>';
const NO_PART_DROP = '<div class="dim small">No drop location known: buy it or check the wiki.</div>';
const FROM_PARTS = '<div class="dim small" style="margin-top:6px">Build it from the parts on the right.</div>';
function findResult(d) {  // the item: tags, buttons, where to get it, a relic's rewards, and its parts
  const tagsHtml = tags([
    d.kind && `<span class="tag accent">${esc(d.kind)}</span>`,
    d.mr ? `<span class="tag">MR ${d.mr}</span>` : '',
    d.vaulted ? '<span class="tag warn">Vaulted</span>' : '',
    d.tradable ? '<span class="tag good">Tradable</span>' : '',
    d.ducats ? `<span class="tag">${d.ducats} ducats</span>` : '',
  ]);
  const img = d.image || d.thumb;
  const partCard = p => `<div class="card flat" style="margin-top:10px"><h4>${esc(p.part)}</h4>`
    + (p.sources.map(sourceRow).join('') || NO_PART_DROP)
    + '</div>';
  const parts = (d.partSources || []).map(partCard).join('');
  const isGoal = (S.st.player.goals || []).some(g => g.item === d.name);
  const goal = `<button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-item'}"`
    + ` data-name="${esc(d.name)}">${icon('goal')} ${isGoal ? 'Goal added' : 'Add as goal'}</button>`;
  const price = d.slug
    ? `<button data-act="market-open" data-slug="${esc(d.slug)}">${icon('coin')} Price check</button>` : '';
  const wiki = d.wiki
    ? `<a class="btn" href="${esc(d.wiki)}" target="_blank" rel="noopener">${icon('ext')} Wiki</a>` : '';
  const partsCard = parts ? `<div class="card reveal" style="--i:2"><h3>Parts</h3>${parts}</div>` : '';
  const rarityTag = r => r.rarity === 'Rare' ? 'warn' : r.rarity === 'Uncommon' ? 'info' : '';
  const rewardRow = r => `<div class="src"><span class="tag ${rarityTag(r)}">${esc(r.rarity)}</span>`
    + `<span>${esc(r.item)}</span><span class="pct">${r.chance}%</span></div>`;
  const rewards = d.rewards ? `<hr class="sep"><h3>Rewards</h3>${d.rewards.map(rewardRow).join('')}` : '';
  const advice = d.advice ? `<div class="nodechip warnchip">${icon('lock')} ${esc(d.advice)}</div>` : '';
  return `<div class="cols"><div class="card reveal" style="--i:1">
        <div class="row top">${img ? `<img class="thumb big" src="${esc(img)}" alt="" loading="lazy">` : ''}
          <div style="flex:1"><h2>${esc(d.name)}</h2><div class="row wrap" style="margin-top:8px">${tagsHtml}</div>
          <div class="row wrap" style="margin-top:14px">
            ${goal}
            ${price}
            ${wiki}</div></div></div>
        <hr class="sep"><h3>Where to get it</h3>
        ${advice}
        ${(d.sources || []).map(sourceRow).join('') || (d.partSources?.length ? FROM_PARTS : NO_DROP)}
        ${rewards}
      </div><div class="stack">${partsCard}</div></div>`;
}
const FIND_EXAMPLES = [  // the empty Find tab's examples
  'Rhino', 'Wisp Prime', 'Galvanized Aptitude', 'Arcane Energize', 'Orokin Cell', 'Kuva', 'Axi A17', 'Gauss',
];
VIEW_RENDER.find = () => {
  const d = S.findData;
  const example = (x, i) => `<button class="card lift reveal" style="--i:${i};justify-content:flex-start"`
    + ` data-act="find" data-name="${x}">${icon('target')} ${x}</button>`;
  const body = S.find && !d ? `<div class="card"><div class="skeleton" style="height:90px"></div></div>`
    : d ? findResult(d)
      : `<div class="grid auto">${FIND_EXAMPLES.map(example).join('')}</div>`;
  return `<div class="pagehead"><div><h1>Find anything</h1><p>Type an item, Warframe, weapon, mod, arcane, relic or
    resource. The coach routes you to the best node (with drop chance), relic or vendor.</p></div></div>
  <div class="bigsearch" style="margin-bottom:var(--gap)">${icon('search')}<input id="findq" type="search"
    autocomplete="off" placeholder="e.g. Wisp Prime, Serration, Neural Sensors" value="${esc(S.findq || '')}"
    data-input="findq"><div id="findsug"></div></div>${body}`;
};
AFTER.find = () => {  // an empty Find tab: type straight away
  if (!S.find) $('#findq')?.focus();
};

// ----- Market -----
// Live warframe.market prices for one item, the players selling and buying it in game, price alerts, the relic
// helper and the riven helper. Trading itself happens in game: the coach only copies whispers for chat.
function spark(trend) {  // the price line under the numbers
  const pts = (trend || []).map(t => t[1]).filter(v => v != null);
  if (pts.length < 2) return '';
  const max = Math.max(...pts), min = Math.min(...pts), w = 300, h = 56, span = max - min || 1;
  const xy = pts.map((v, i) => [i / (pts.length - 1) * w, h - 4 - (v - min) / span * (h - 10)]);
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">`
    + '<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)"/>'
    + '<stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>'
    + `<path class="a" d="${d}L${w},${h}L0,${h}Z"/><path class="l" d="${d}"/></svg>`;
}
function orderTable(rows, buying) {  // in-game sellers or buyers; the button copies a whisper to that player
  if (!rows?.length) return '<div class="dim small" style="padding:10px 0">Nobody online right now.</div>';
  const ranked = rows.some(r => r.rank != null);
  const row = r => {
    const player = `<span class="status ${esc(r.status)}"></span>${esc(r.name)}`
      + ` <span class="tiny dim">${r.rep ? `+${r.rep}` : ''}</span>`;
    const whisper = `<button class="small" data-act="copy" data-text="${esc(r.whisper)}" title="${esc(r.whisper)}">`
      + `${icon('copy')} ${buying ? 'Buy' : 'Sell to'}</button>`;
    return `<tr><td title="${esc(r.name)}">${player}</td>
      <td class="price plat">${r.platinum}</td><td>${r.quantity ?? ''}</td>${ranked ? `<td>${r.rank ?? ''}</td>` : ''}
      <td style="text-align:right">${whisper}</td></tr>`;
  };
  return `<table class="orders">
    <thead><tr><th>Player</th><th>Price</th><th>Qty</th>${ranked ? '<th>Rank</th>' : ''}<th></th></tr></thead>
    <tbody>
    ${rows.map(row).join('')}</tbody></table>`;
}
function alertBox(d, watching) {  // set a buy alert for this item, or see the one you have
  const sellers = (d.top?.sell || []).filter(o => o.status === 'ingame');
  const cheapest = sellers.map(o => o.platinum).sort((a, b) => a - b)[0];
  const deal = S.st.deal?.slug === d.slug ? S.st.deal : null;
  const copyKey = esc(key('copy'));
  if (watching?.below) {
    const last = watching.last != null ? `Cheapest seller when last checked: ${watching.last}p. ` : '';
    const found = deal ? '<div class="row wrap" style="margin-top:8px">'
      + `<span class="tag good">${deal.price}p from ${esc(deal.seller)}</span>`
      + `<button class="small primary" data-act="copy" data-what="Whisper" data-text="${esc(deal.whisper)}">`
      + `${icon('copy')} Copy whisper</button></div>` : '';
    const stop = `<button class="small ghost" data-act="watch-remove" data-slug="${esc(d.slug)}">`
      + `${icon('x')} Stop</button>`;
    return `<div class="alertbox">`
      + `<div class="row between wrap"><b>${icon('bell')} Alert on: ${watching.below}p or less</b>${stop}</div>
    <div class="tiny dim">${last}Checked every 5 minutes, even while you play. When someone sells it at your price,
      the HUD tells you and ${copyKey} copies their whisper for chat.</div>
    ${found}</div>`;
  }
  const now = cheapest ? `Cheapest seller in game now: ${cheapest}p. ` : '';
  const suggest = cheapest ? Math.max(1, Math.floor(cheapest * 0.85)) : '';  // a bit under today's cheapest
  return `<div class="alertbox"><b>${icon('bell')} Price alert</b><div class="tiny dim"
    style="margin:4px 0 8px">${now}Set
    the price you'd pay. When someone in game sells it for that or less, the HUD tells you and ${copyKey} copies their
    whisper for chat.</div>
    <div class="row wrap"><span class="row small">Alert me at <input id="wbelow" type="number" min="1"
      value="${suggest}" style="width:90px"> p or less</span>
      <button class="small primary" data-act="watch-add" data-slug="${esc(d.slug)}">
        ${icon('bell')} Alert me</button></div></div>`;
}

// ----- Riven helper (Market tab) -----
// Grades a riven's rolls with the wiki's formula (the coach's /api/riven/report) and prices it from what
// warframe.market lists: rivens with the same stats, the best-selling roll, any riven for that weapon.
const RIV_COL = { kitgun: 'pistol', zaw: 'melee' };  // the disposition column kitgun and zaw rivens use
const aan = s => /^[aeiou]/i.test(s) ? 'an' : 'a';
const rivName = slug => (S.rivAttrs || []).find(a => a.slug === slug)?.name || slug;
const rivAttr = slug => (S.rivAttrs || []).find(a => a.slug === slug) || {};
function rivValue(slug, v) {  // as the riven shows it: +182.6%, -49.6%, x1.46, 2.7m
  const a = rivAttr(slug), n = +v;
  if (a.shown === 'multiply') return `x${n.toFixed(2)}`;
  if (a.shown === 'absolute') return `${n > 0 ? '+' : ''}${n}${a.unit || ''}`;
  return `${n > 0 ? '+' : ''}${n}%`;
}
const rivQ = q => q == null ? '–' : `${Math.round(q * 100)}`;  // roll quality out of 100
const rivCls = q => q == null ? '' : q >= .75 ? 'good' : q >= .5 ? 'info' : q >= .25 ? 'warn' : 'bad';
const sign = (positive, style = '') =>  // a trait's + or − badge
  `<span class="tag ${positive ? 'good' : 'warn'}"${style}>${positive ? '+' : '−'}</span>`;
function rivenForm() {
  const w = S.rivW, col = w ? (RIV_COL[w.type] || w.type) : null;
  const attrs = (S.rivAttrs || []).filter(a => !col || a.columns.includes(col));
  const option = (a, sel) => `<option value="${esc(a.slug)}" ${a.slug === sel ? 'selected' : ''}>`
    + `${esc(a.name)}${a.spliced ? ' (spliced)' : ''}</option>`;
  const opts = (sel, ok) => '<option value="">Pick a stat</option>'
    + attrs.filter(ok).map(a => option(a, sel)).join('');
  const traitRow = (k, positive) => {  // a trait's stat and number; k is 0, 1, 2 (positives) or 'n' (the curse)
    const fits = a => positive ? !a.negativeOnly : !a.positiveOnly;
    const example = positive ? 'e.g. 182.6' : 'e.g. -49.6';
    return '<div class="row" style="gap:8px;margin-top:8px">'
      + `${sign(positive, ' style="min-width:28px;text-align:center"')}
    <select data-act="riv-s${k}" style="flex:1">${opts(S['riv-s' + k], fits)}</select>
    <input type="number" step="0.01" placeholder="${example}" value="${esc(S['rivv' + k] || '')}"
      data-input="rivv${k}" style="width:120px" aria-label="Value"></div>`;
  };
  const pic = w?.thumb ? `<img class="thumb" src="${esc(w.thumb)}" alt=""
    style="position:absolute;left:8px;top:7px;width:26px;height:26px">` : icon('search');
  const rank = String(S['riv-rank'] ?? 8);
  const ranks = [8, 7, 6, 5, 4, 3, 2, 1, 0]
    .map(r => `<option value="${r}" ${rank === String(r) ? 'selected' : ''}>${r}</option>`).join('');
  const kind = w ? `<div class="tiny dim" style="margin-top:6px">${esc(w.name)}: ${aan(w.type)} ${esc(w.type)} riven.
    Faction damage is typed as shown (x1.46); recoil and zoom keep their sign.</div>` : '';
  const grade = `<button class="primary" data-act="riv-grade" ${w && !S.rivBusy ? '' : 'disabled'}>`
    + `${S.rivBusy ? '<span class="spinner"></span> Checking…' : `${icon('check')} Grade and price it`}</button>`;
  const traits = traitRow(0, true) + traitRow(1, true) + traitRow(2, true) + traitRow('n', false);
  return `<div class="card reveal" style="--i:1"><h2>${icon('star')} Riven helper</h2>
    <p class="small muted" style="margin-top:4px">Type your riven's weapon, rank and traits as the game shows them.
      The coach grades each roll with the wiki's formula and prices it from what warframe.market has listed.</p>
    <div class="row wrap" style="gap:10px;margin-top:12px;align-items:flex-end">
      <div class="bigsearch" style="flex:1;min-width:220px">${pic}<input id="rivq" type="search" autocomplete="off"
        placeholder="Weapon, e.g. Torid" value="${esc(S.rivq || '')}" data-input="rivq"><div id="rivsug"></div></div>
      <label class="small">Mod rank <select data-act="riv-rank">${ranks}</select></label>
      <label class="small" title="The number by the circular arrow at the bottom right of the riven">Cycles <input
        type="number" min="0" step="1" placeholder="0" value="${esc(S.rivrolls ?? '')}" data-input="rivrolls"
        style="width:80px"></label></div>
    ${kind}
    <div style="margin-top:6px">${traits}</div>
    <div class="row wrap" style="margin-top:12px">${grade}
      <button class="ghost small" data-act="riv-reset">${icon('x')} Clear</button></div>
    <div class="tiny dim" style="margin-top:8px">The third positive and the negative are optional. Leave a value
      empty to skip that trait.</div></div>`;
}
function rivenTrait(t) {  // one trait: its roll quality and the range it could have rolled
  const val = x => esc(rivValue(t.slug, x));
  const flags = (t.spliced ? ' <span class="tag">spliced</span>' : '')
    + (t.impossible ? ' <span class="tag bad">can’t be</span>' : '');
  const range = `Could roll ${val(t.range[0])} to ${val(t.range[1])}${t.positive ? '' : ' (smaller is better)'}`
    + ` · best: ${val(t.best)}`;
  return `<div class="src" style="align-items:center">${sign(t.positive)}
      <div style="flex:1"><div><b>${esc(rivName(t.slug))}</b> ${val(t.value)}${flags}</div>
        <div class="bar" style="margin:6px 0 4px"><i style="--p:${Math.round((t.quality || 0) * 100)}%"></i></div>
        <div class="tiny dim">${range}</div></div>
      <span class="pct"><span class="tag ${rivCls(t.quality)}">${rivQ(t.quality)}/100</span></span></div>`;
}
const num = x => Number(x).toLocaleString('en-US');
const capital = s => s.replace(/^./, c => c.toUpperCase());
function rivenMarket(d) {  // warframe.market's listings: rivens with your stats, the best-selling roll, any riven
  const m = d.market || {};
  if (m.error) return `<p class="small bad">${esc(m.error)}</p>`;
  if (!m.same) return '';
  const wn = esc(d.weapon.name), b = m.best || {};
  const nameList = xs => xs.map(s => esc(rivName(s))).join(', ');
  const prices = p => p.listings
    ? `${p.listings}${p.listings >= 100 ? '+' : ''} listed from <b class="plat">${p.low}</b>, middle ${p.median}p`
    : 'none listed right now';
  const online = m.same.online ? `, ${m.same.online} seller${m.same.online > 1 ? 's' : ''} online` : '';
  let standing = '';  // how your roll compares with the listed ones
  if (m.rank_among != null) {
    const among = m.graded < m.same.listings
      ? `the ${m.graded} whose numbers fit this riven (the other ${m.same.listings - m.graded} have typos, or numbers
        from before Hotfix 44.1.3 evened out riven stats)`
      : 'them';
    const nb = m.better.listings;
    const better = nb ? ` ${nb} better roll${nb > 1 ? 's' : ''} ask from ${m.better.low}p (middle ${m.better.median}p).`
      : ' No listed riven rolls these stats better.';
    standing = `<div class="tiny dim">Your roll is better than ${Math.round(m.rank_among * 100)}% of ${among}.`
      + `${better}</div>`;
  }
  let best = '';  // the stats on the priciest rivens for this weapon
  if (b.pos?.length) {
    const shares = b.share.map(s => `${esc(rivName(s.slug))} ${Math.round(s.share * 100)}%`).join(' · ');
    const curse = b.curse ? `, usually with a ${esc(rivName(b.curse))} curse` : '';
    best = `<div class="src"><span class="tag warn">sells best</span><div>
        <div>${b.yours ? '<b>You have it:</b> ' : ''}${nameList(b.pos)}${curse}.</div>
        <div class="tiny dim">How often each stat is on the ${b.sample} priciest fixed-price ${wn} rivens:
          ${shares}.</div>
        ${b.yours ? '' : `<div class="tiny dim">That roll: ${prices(b)}.</div>`}</div></div>`;
  }
  const listing = r => {
    const copy = r.whisper ? `<button class="small" data-act="copy" data-what="Whisper" data-text="${esc(r.whisper)}">`
      + `${icon('copy')} Whisper</button>` : '';  // the coach builds it in the site's own wording
    return `<div class="src"><span class="tag ${rivCls(r.quality)}">${rivQ(r.quality)}/100</span>
        <div><div><b class="plat">${r.price}</b> · ${esc(capital(r.name || ''))} · rank ${r.rank}
          · ${r.rolls ?? '?'} rolls</div>
          <div class="tiny dim">${esc(r.seller || '')} · ${esc(r.status || '')}</div></div>
        ${copy}</div>`;
  };
  const cheapest = m.same.cheapest?.length
    ? `<h4 style="margin-top:12px">Cheapest with your stats</h4>${m.same.cheapest.map(listing).join('')}` : '';
  return `<h3 style="margin-top:4px">${icon('coin')} On warframe.market</h3>
      <div class="src"><span class="tag accent">your stats</span><div><div>${prices(m.same)}${online}.</div>
        ${standing}</div></div>
      ${best}
      <div class="src"><span class="tag">any ${wn}</span><div><div>${prices(m.weapon)}.</div>
        <div class="tiny dim">The cheapest end: weak rolls and leftovers.</div></div></div>
      ${cheapest}
      <div class="row wrap" style="margin-top:10px"><a class="btn small" href="${esc(m.url)}" target="_blank"
        rel="noopener">${icon('ext')} See them on warframe.market</a></div>
      <p class="tiny dim" style="margin-top:8px">These are asking prices; trades often settle lower. Quality on listings
        comes from the same formula, using each seller's numbers.</p>`;
}
function rivenResult(d) {  // the grade, each trait, how rare the roll is, the Kuva spent, and the market
  if (!d) return '';
  if (d.error) return `<div class="card"><p class="bad">${esc(d.error)}</p></div>`;
  const g = d.grade, wn = esc(d.weapon.name);
  const mil = x => x >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : num(Math.round(x / 100) * 100);
  const o = d.odds, k = d.kuva, curse = g.traits.find(t => !t.positive);
  const withCurse = curse ? `a ${esc(rivName(curse.slug))} curse` : 'no curse';
  const rare = o ? `<div class="src"><span class="tag accent">how rare</span><div>
      <div>About <b>1 in ${num(o.positives)}</b> cycles rolls these ${g.traits.length - (curse ? 1 : 0)} positives:
        roughly ${mil(o.kuva)} Kuva. With ${withCurse} as well, 1 in ${num(o.exact)}.</div>
      <div class="tiny dim">Lock one of them while cycling and it's 1 in ${num(o.locked)}, at double the cost: about
        ${mil(o.kuva_locked)} Kuva. Counted from the ${o.pool} traits ${aan(d.weapon.name)} ${wn} riven can roll, as if
        each were equally likely: DE hasn't published the real odds.</div></div></div>` : '';
  const spent = k ? `<div class="src"><span class="tag">Kuva</span><div>
      <div>Cycled ${num(k.rolls)} time${k.rolls === 1 ? '' : 's'}: about ${num(k.spent)} Kuva in it so far.</div>
      <div class="tiny dim">The next cycle costs ${num(k.next)} Kuva, or ${num(k.next_locked)} with a trait
        locked.</div></div></div>` : '';
  const pic = d.weapon.thumb ? `<img class="thumb big" src="${esc(d.weapon.thumb)}" alt="">` : '';
  const score = g.quality != null ? `<span class="dim">${rivQ(g.quality)}/100</span>` : '';
  const share = g.better_than != null ? (g.better_than * 100).toFixed(g.better_than > .99 ? 1 : 0) : '';
  const betterThan = g.better_than != null ? `<div class="small muted" style="margin-top:4px">Better than ${share}%
        of the rolls these stats can have (rank ${g.rank}).</div>` : '';
  const problems = g.errors?.length ? '<div class="nodechip warnchip" style="display:block;margin-top:10px">'
    + `${g.errors.map(esc).join('<br>')}</div>` : '';
  return `<div class="card reveal" style="--i:2"><div class="row top">${pic}<div style="flex:1">
      <h2>${wn} riven: <span class="${rivCls(g.quality)}">${esc(g.label || '?')}</span> ${score}</h2>
      ${betterThan}</div></div>
    ${problems}
    <div style="margin-top:10px">${g.traits.map(rivenTrait).join('')}${rare}${spent}</div>
    <hr class="sep">${rivenMarket(d)}</div>`;
}
const rivenView = () => rivenForm() + rivenResult(S.rivData);
async function loadRivenLists() {  // every riven weapon and stat, for the form's search and drop-downs
  if (S.rivLoading || (S.rivWeapons && S.rivAttrs)) return;
  S.rivLoading = true;
  try {
    const [w, a] = await Promise.all([api.get('/api/riven/weapons'), api.get('/api/riven/attributes')]);
    S.rivWeapons = Array.isArray(w) ? w : [];
    S.rivAttrs = a;
    if (w?.error) toast(w.error, 'error');
  } catch (e) {
    toast(e.message, 'error');
  }
  S.rivLoading = false;
  S.last = '';
  render();
}
const rivenSuggest = q => {  // weapon names under the box, names that start with what you typed first
  if (q.length < 2 || !S.rivWeapons) return suggestBox('#rivsug', [], () => { });
  const low = q.toLowerCase();
  const starts = w => w.name.toLowerCase().startsWith(low);
  const hits = S.rivWeapons.filter(w => w.name.toLowerCase().includes(low))
    .sort((a, b) => (starts(b) - starts(a)) || a.name.length - b.name.length).slice(0, 12);
  suggestBox('#rivsug', hits.map(w => ({ ...w, kind: w.type })), w => {
    S.rivW = w;
    S.rivq = w.name;
    S.rivData = null;
    S.last = '';
    render();
  });
};
async function gradeRiven() {
  const traits = [];
  for (const k of [0, 1, 2, 'n']) {
    const slug = S['riv-s' + k], v = S['rivv' + k];
    if (slug && v !== undefined && v !== '' && !isNaN(+v)) traits.push({ slug, value: +v, positive: k !== 'n' });
  }
  if (traits.filter(t => t.positive).length < 2) {
    return toast('A riven has at least 2 positive traits: pick their stats and type their numbers.', 'error');
  }
  S.rivBusy = true;
  S.last = '';
  render();
  const rolls = S.rivrolls === undefined || S.rivrolls === '' ? null : +S.rivrolls;
  const report = { weapon: S.rivW.slug, rank: +(S['riv-rank'] ?? 8), traits, rolls };
  try {
    S.rivData = await api.post('/api/riven/report', report);
  } catch (e) {
    S.rivData = { error: e.message };
  }
  S.rivBusy = false;
  S.last = '';
  render();
}

// The Market tab: the open item (or the riven helper) on the left, the relic helper and price alerts on the right
function itemPanel(d) {
  const it = d.item || {}, s = d.stats || {};
  const ranks = it.maxRank ? '<div class="seg">'
    + `<button class="${!S.rank ? 'on' : ''}" data-act="rank" data-value="">Unranked</button>`
    + `<button class="${S.rank === it.maxRank ? 'on' : ''}" data-act="rank" data-value="${it.maxRank}">`
    + `Max rank (${it.maxRank})</button></div>` : '';
  const watching = (S.st.player.watch || []).find(w => w.slug === d.slug);
  const stat = (label, value, sub) => `<div class="timer"><span class="label">${label}</span>`
    + `<span class="big-num plat">${value}</span><div class="tiny dim">${sub}</div></div>`;
  const listing = `WTS [${d.name}]${S.rank != null ? ` rank ${S.rank}` : ''} ${d.plan?.list ?? ''}p`;  // for trade chat
  const tagsHtml = (it.ducats ? `<span class="tag">${it.ducats} ducats</span>` : '')
    + (it.vaulted ? '<span class="tag warn">Vaulted</span>' : '');
  const pic = it.thumb ? `<img class="thumb big" src="${esc(it.thumb)}" alt="">` : '';
  const instant = d.plan?.instant ? `instant: ${d.plan.instant}p` : '';
  return `<div class="card reveal" style="--i:1"><div class="row top">${pic}
        <div style="flex:1"><h2>${esc(d.name)}</h2><div class="row wrap" style="margin-top:8px">${tagsHtml}${ranks}
          <a class="btn small" href="${esc(d.url)}" target="_blank" rel="noopener">
            ${icon('ext')} warframe.market</a></div></div></div>
      <div class="grid g3" style="margin-top:16px">
        ${stat('Sold for (48 h)', s.median48 ?? '–', `${s.volume48 || 0} trades`)}
        ${stat('90-day median', s.median90 ?? '–', `${s.volume90 || 0} trades`)}
        ${stat('Suggested listing', d.plan?.list ?? '–', instant)}</div>
      ${spark(s.trend)}
      <p class="small muted">${esc(d.plan?.text || '')}</p>
      <div class="row wrap"><button class="small" data-act="copy" data-what="Listing" data-text="${esc(listing)}">
        ${icon('copy')} Copy trade-chat line</button>
</div>
      ${alertBox(d, watching)}
    </div>
    <div class="grid orderpair">
      <div class="card reveal" style="--i:2"><h3>Sellers online</h3>
        <div class="tiny dim" style="margin-bottom:6px">Cheapest players who are in game. “Buy” copies the
          whisper.</div>
        ${orderTable(d.top?.sell, true)}</div>
      <div class="card reveal" style="--i:3"><h3>Buyers online</h3>
        <div class="tiny dim" style="margin-bottom:6px">Highest offers. “Sell to” copies a whisper to that
          buyer.</div>
        ${orderTable(d.top?.buy, false)}</div></div>`;
}
function relicHelper() {  // pick the relic you're opening: the HUD then prices its rewards on the reward screen
  const st = S.st, rd = S.relicData;
  let body = '';
  if (rd?.error) {
    body = `<p class="bad small">${esc(rd.error)}</p>`;
  } else if (rd) {
    const rarity = r => r.rarity === 'Rare' ? 'warn' : r.rarity === 'Uncommon' ? 'info' : '';
    const reward = r => `<div class="src"><span class="tag ${rarity(r)}">${esc(r.rarity)}</span>`
      + `<span>${esc(r.item)}</span>`
      + `<span class="pct">${r.platinum != null ? `<span class="plat">${r.platinum}</span>` : '–'} `
      + `<span class="tiny dim">${r.ducats ? r.ducats + 'd' : ''}</span></span></div>`;
    const ducats = rd.ducats?.Intact
      ? ` · ${Math.round(rd.ducats.Intact)} to ${Math.round(rd.ducats.Radiant)} ducats` : '';
    const average = rd.value ? Object.entries(rd.value).map(([k, v]) => `${k} ${v}p`).join(' · ') : '';
    const value = rd.value ? `<div class="tiny dim" style="margin-top:8px">Average value: ${average}${ducats}</div>
        <div class="tiny" style="margin-top:4px">${refineTip(rd.value)}</div>` : '';
    const used = st.player.relic === rd.relic;
    const state = rd.vaulted ? '<span class="tag warn">Vaulted</span>' : '<span class="tag good">Farmable</span>';
    body = `<div class="row between" style="margin-top:12px"><b>${esc(rd.relic)}</b>${state}</div>
      ${rd.rewards.map(reward).join('')}
      ${value}
      <button class="small ${used ? '' : 'primary'}" style="margin-top:10px" data-act="relic-use"
        data-name="${esc(rd.relic)}">${used ? 'Used on the reward screen' : 'Use on the reward screen'}</button>`;
  }
  return `<div class="card reveal" style="--i:4"><h3>${icon('relic')} Relic helper</h3>
    <div class="tiny dim" style="margin:4px 0 10px">Pick the relic you’re opening: when the reward screen shows,
      the HUD lists its parts by price.</div>
    <div class="bigsearch"><input id="relicq" type="search" placeholder="e.g. Axi A17" value="${esc(S.relicq || '')}"
      data-input="relicq" style="padding-left:14px"><div id="relicsug"></div></div>
    ${body}</div>`;
}
function watchRow(w) {  // one alert: the last price seen (green when your line is met), the item, the line
  const met = w.last != null && ((w.below && w.last <= w.below) || (w.above && w.last >= w.above));
  const line = `${w.below ? `buy at ${w.below}p or less` : ''}${w.above ? `sell at ${w.above}p or more` : ''}`;
  return `<div class="src"><span class="tag ${met ? 'good' : ''}" title="Cheapest seller in game when last checked">`
    + `${w.last != null ? w.last + 'p' : '…'}</span>`
    + `<button class="linkbtn" data-act="market-open" data-slug="${esc(w.slug)}">${esc(w.name)}</button>`
    + `<span class="row"><span class="tiny dim">${line}</span>`
    + `<button class="icon ghost small" data-act="watch-remove" data-slug="${esc(w.slug)}" title="Stop this alert">`
    + `${icon('x')}</button></span></div>`;
}
function alertsCard() {  // every price alert, and the deal that set one off
  const st = S.st, deal = st.deal;
  if (!(st.player.watch || []).length) return '';
  const found = deal ? '<div class="nodechip" style="display:block;margin-top:10px">'
    + `${icon('bell')} <b>${esc(deal.name)}</b>: ${deal.price}p from ${esc(deal.seller)}`
    + '<div class="row wrap" style="margin-top:8px">'
    + `<button class="small primary" data-act="copy" data-what="Whisper" data-text="${esc(deal.whisper)}">`
    + `${icon('copy')} Copy whisper</button>`
    + `<span class="tiny dim">or press ${esc(key('copy'))} in game</span></div></div>` : '';
  return `<div class="card reveal" style="--i:5"><h3>${icon('bell')} Price alerts</h3>
    <div class="tiny dim">Checked every 5 minutes, even while you play.</div>
    ${found}
    ${st.player.watch.map(watchRow).join('')}</div>`;
}
const MARKET_WAIT = '<div class="card"><div class="row"><span class="spinner"></span>'
  + '<span class="muted">Asking warframe.market…</span></div></div>';
const MARKET_EMPTY = `<div class="card empty">${icon('coin')}<div>Search an item to see live prices, who’s selling
  right now, and what to list at.</div></div>`;
VIEW_RENDER.market = () => {
  const d = S.marketData;
  const panel = S.market && !d ? MARKET_WAIT
    : d?.error ? `<div class="card"><span class="bad">${esc(d.error)}</span></div>`
      : d ? itemPanel(d) : MARKET_EMPTY;
  const rivensOn = S.mtab === 'rivens';
  const tabs = '<div class="seg">'
    + `<button class="${rivensOn ? '' : 'on'}" data-act="mtab" data-value="items">Items</button>`
    + `<button class="${rivensOn ? 'on' : ''}" data-act="mtab" data-value="rivens">${icon('star')} Rivens</button>`
    + '</div>';
  const search = rivensOn ? '' : `<div class="bigsearch" style="margin-bottom:var(--gap)">${icon('search')}<input
    id="mq" type="search" autocomplete="off"
    placeholder="Search a tradable item (prime parts, mods, arcanes, relics…)"
    value="${esc(S.mq || '')}" data-input="mq"><div id="msug"></div></div>`;
  return `<div class="pagehead"><div><h1>Market</h1><p>Live warframe.market prices. Buying and selling happens in game:
    the coach copies the whisper, you paste it in chat. No account or password needed.</p></div>${tabs}</div>
  ${search}
  <div class="cols">
    <div class="stack">${rivensOn ? rivenView() : panel}</div>
    <div class="stack">${relicHelper()}${alertsCard()}</div>
  </div>`;
};
AFTER.market = () => {
  if (S.mtab === 'rivens') return loadRivenLists();
  if (S.market && !S.marketData && S.marketLoading !== `${S.market}|${S.rank}`) loadMarket();
  if (!S.market) $('#mq')?.focus();
};
async function loadMarket() {  // the open item's prices and orders (the coach asks warframe.market)
  const slug = S.market, rank = S.rank;
  S.marketLoading = `${slug}|${rank}`;
  try {
    const d = await api.get(`/api/market?slug=${encodeURIComponent(slug)}${rank != null ? `&rank=${rank}` : ''}`);
    if (S.market === slug) {  // still the open item
      S.marketData = d;
      S.last = '';
      render();
    }
  } catch (e) {
    S.marketData = { error: e.message };
    S.last = '';
    render();
  } finally {
    S.marketLoading = null;
  }
}

// ----- Achievements -----
// Warframe's Steam achievements (the coach reads Steam's files on this PC), easiest first, each with how to get it.
function rateClass(r) {  // colour by the share of Steam players who have it
  return r == null ? '' : r >= 20 ? 'good' : r >= 5 ? 'info' : r >= 2 ? 'warn' : 'bad';
}
function achLinks(a, d, goals) {  // the buttons under an opened achievement
  const goal = goals.has(a.api);
  return [
    a.guide ? `<button class="small" data-act="guide" data-id="${a.guide}">${icon('book')} Guide</button>` : '',
    a.quest ? `<button class="small" data-act="nav" data-view="progress">${icon('quest')} Quest on Progress</button>`
      : '',
    a.activity ? `<button class="small" data-act="nav" data-view="today">${icon('list')} On Today</button>` : '',
    a.find ? `<button class="small" data-act="find" data-name="${esc(a.find)}">`
      + `${icon('target')} ${esc(a.find)}</button>` : '',
    a.link ? `<a class="btn small" href="${esc(a.link)}" target="_blank" rel="noopener">${icon('ext')} Map / guide</a>`
      : '',
    !a.done ? `<button class="small ${goal ? '' : 'primary'}" data-act="${goal ? 'noop' : 'goal-ach'}"`
      + ` data-id="${a.api}">${icon('goal')} ${goal ? 'Goal set' : 'Make it a goal'}</button>` : '',
    d.source === 'manual' ? `<button class="small ghost" data-act="ach-tick" data-id="${a.api}"`
      + ` data-value="${a.done ? 0 : 1}">${icon('check')} ${a.done ? 'Not done' : 'I have it'}</button>` : '',
  ].join('');
}
function achRow(a, i, d, goals) {  // click the head to open it: the steps, where to go, and the buttons
  const open = S.achOpen.has(a.api);
  const pic = a.icon ? `<img class="aicon" src="${esc(a.icon)}" alt="" loading="lazy">`
    : `<span class="aicon">${icon('trophy')}</span>`;
  const rate = a.rate != null
    ? `<span class="tag ${rateClass(a.rate)}" title="Share of Steam players who have it">${a.rate}%</span>` : '';
  const done = a.done ? `<span class="tag good">${icon('check')} Done</span>` : '';
  const arrow = icon(open ? 'up' : 'down', 'dim');
  const node = a.node ? placeChip(a.node.replace('|', ', ')) : '';
  const body = open ? `<div class="acbody"><ol class="steps">${a.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`
    + `<div class="row wrap" style="gap:6px;margin-top:10px">${node}${achLinks(a, d, goals)}</div></div>` : '';
  return `<div class="ach reveal ${a.done ? 'done' : ''} ${open ? 'open' : ''}" style="--i:${Math.min(i, 14)}">
      <div class="achead" data-act="ach-toggle" data-id="${a.api}">
        ${pic}
        <div class="atxt"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>
        <div class="ameta"><span class="tag">${esc(a.cat)}</span>${rate}${done}${arrow}</div>
      </div>
      ${body}
    </div>`;
}
const ACH_FILTERS = [['missing', 'Missing'], ['all', 'All'], ['done', 'Unlocked']];
const ACH_SORTS = [['easy', 'Easiest first'], ['rare', 'Rarest first'], ['cat', 'By type']];
const ACH_LOADING = '<div class="pagehead"><div><h1>Achievement Hunter</h1></div></div>'
  + '<div class="card"><div class="row"><span class="spinner"></span>'
  + '<span class="muted">Reading your achievements…</span></div></div>';
VIEW_RENDER.achievements = () => {
  const d = S.achData;
  if (!d) return ACH_LOADING;
  const cats = ['All', ...new Set(d.items.map(a => a.cat))];
  const q = S.achQ.toLowerCase();
  const wanted = a => S.achFilter === 'all' || (S.achFilter === 'missing' ? !a.done : a.done);
  let list = d.items.filter(a => wanted(a) && (S.achCat === 'All' || a.cat === S.achCat)
    && (!q || (a.name + ' ' + a.desc).toLowerCase().includes(q)));
  if (S.achSort === 'rare') list = [...list].sort((a, b) => (a.rate ?? 99) - (b.rate ?? 99));
  else if (S.achSort === 'cat') {
    list = [...list].sort((a, b) => a.cat.localeCompare(b.cat) || (b.rate ?? 0) - (a.rate ?? 0));
  }
  const pct = d.total ? Math.round(d.done / d.total * 100) : 0;
  const goals = new Set((S.st.player.goals || []).map(g => g.achievement).filter(Boolean));
  const rows = list.slice(0, 220).map((a, i) => achRow(a, i, d, goals)).join('');
  const choice = (key, cur) => ([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-act="achset"`
    + ` data-key="${key}" data-value="${esc(k)}">${esc(l)}</button>`;
  const from = d.source === 'steam' ? 'Read from Steam on this PC: it updates by itself when you unlock one.'
    : 'Steam wasn\'t found on this PC, so tick the ones you have.';
  const warning = d.warning
    ? `<div class="nodechip warnchip" style="margin-bottom:14px">${icon('bell')} ${esc(d.warning)}</div>` : '';
  return `<div class="pagehead"><div><h1>Achievement Hunter</h1><p>${from} Easiest first: the percentage is how many
    Steam players have it.</p></div>
    <div class="row"><div class="ring" style="--p:${pct};--size:64px">${RING}<span>${pct}%</span></div>
      <div><div class="big-num">${d.done}<span class="dim" style="font-size:.6em"> / ${d.total}</span></div>
        <div class="small muted">${d.total - d.done} to go</div></div></div></div>
  ${warning}
  <div class="filters"><div class="seg">${ACH_FILTERS.map(choice('achFilter', S.achFilter)).join('')}</div>
    <div class="seg">${ACH_SORTS.map(choice('achSort', S.achSort)).join('')}</div>
    <input id="achq" type="search" placeholder="Search achievements" value="${esc(S.achQ)}" data-input="achQ"
      style="flex:1;max-width:240px"></div>
  <div class="filters"><div class="seg">${cats.map(c => choice('achCat', S.achCat)([c, c])).join('')}</div></div>
  <div class="achlist">${rows || '<div class="empty card flat">Nothing here. Nice work.</div>'}</div>`;
};
AFTER.achievements = () => {  // load them, and again whenever the count of unlocked ones changes
  if (!S.achData || S.achLoaded !== S.st.achievements?.done) loadAch();
};
async function loadAch() {
  S.achLoaded = S.st.achievements?.done;
  try {
    S.achData = await api.get('/api/achievements');
    S.last = '';
    render();
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ----- Progress -----
// Quests (from the game log and Steam), your details, unlocks, and the mods and gear you own. A tick always wins.
function questRow(q) {
  const st = S.st;
  const from = q.from === 'steam' ? 'Steam achievement' : 'from your log';
  const done = q.detected ? `<span class="tag good">Done · ${from}</span>` : '<span class="tag good">Done</span>';
  const state = q.done ? done
    : q.available ? '<span class="tag accent">Available</span>'
      : `<span class="tag" title="${esc(q.missing.join(', '))}">${icon('lock')} Locked</span>`;
  const hidden = q.spoiler && !st.settings.spoilers && !q.done;  // spoilers off: keep what it unlocks quiet
  const unlocks = hidden ? 'Unlocks: hidden (spoilers off)' : esc(q.unlocks);
  const start = q.available && !q.done && q.start && !hidden
    ? `<div class="tiny muted">Start: ${esc(q.start)}</div>` : '';
  return `<div class="src" style="grid-template-columns:auto 1fr auto"><button class="check ${q.done ? 'on' : ''}"
      data-act="quest" data-id="${q.id}" data-value="${q.done ? 0 : 1}"
      aria-label="${esc(q.name)} done">${CHECKMARK}</button>
      <div><div>${esc(q.name)} ${q.main ? '' : '<span class="tiny dim">side</span>'}</div>
        <div class="tiny dim">${unlocks}</div>${start}</div>${state}</div>`;
}
function essentialRow(e, owned) {  // a key mod or piece of gear: tick it if you have it, or find where to get it
  const name = esc(e.name), have = owned[e.name];
  const where = e.kind ? '' : `<button class="small ghost" data-act="find" data-name="${name}"`
    + ` title="Where to get ${name}" aria-label="Where to get ${name}">${icon('target')}</button>`;
  return `<div class="src" style="grid-template-columns:auto 1fr auto">
      <button class="check ${have ? 'on' : ''}" data-act="owned" data-id="${name}" data-value="${have ? 0 : 1}"
        aria-label="I have ${name}">${CHECKMARK}</button>
      <div><div>${name} <span class="tiny dim">MR ${e.mr}+</span></div>
        <div class="tiny dim">${esc(e.why)} · ${esc(e.from)}</div></div>
      ${where}</div>`;
}
const toggleRow = (act, id, label, on) => `<div class="setting"><div>${esc(label)}</div>`
  + `<button class="switch ${on ? 'on' : ''}" data-act="${act}" data-id="${esc(id)}" data-value="${on ? 0 : 1}"`
  + ` aria-label="${esc(label)}"></button></div>`;
const UNLOCKS = [
  ['steel_path', 'Steel Path unlocked'], ['arbitrations', 'Arbitrations unlocked'], ['clan', 'In a clan'],
];
const STANDING = ['Cavia rank 5', 'The Hex rank 5', 'Elite Archimedea unlocked'];
VIEW_RENDER.progress = () => {
  const st = S.st, v = st.view, log = st.log || {};
  const arcs = [...new Set(st.progress.map(q => q.arc))];
  const quests = arcs.map(a => `<div class="card flat" style="margin-top:10px">
    <h4 class="label" style="margin-bottom:8px">${esc(a)}</h4>
    ${st.progress.filter(q => q.arc === a).map(questRow).join('')}</div>`).join('');
  const owned = st.player.owned || {};
  const ess = st.essentials.map(g => `<div class="card flat" style="margin-top:10px">
    <h4 class="label" style="margin-bottom:6px">${esc(g.name)}</h4>
    ${g.items.map(e => essentialRow(e, owned)).join('')}</div>`)
    .join('');
  const band = v.mr_band ? `${v.mr_band[0]}-${v.mr_band[1]} (log)` : '?';
  const found = log.found ? '<span class="good">found</span>' : '<span class="warn">not found</span>';
  const unlocks = UNLOCKS.map(([k, l]) => toggleRow('flag', k, l, v.flags[k])).join('');
  const standing = STANDING.map(k => toggleRow('standing', k, k, v.standing[k])).join('');
  return `<div class="pagehead"><div><h1>Your progress</h1><p>The coach fills in what your game log shows. Tick anything
    else so its advice fits you. Ticks you make always win over the log.</p></div></div>
  <div class="cols"><div class="stack">
    <div class="card reveal" style="--i:1"><h3>Quests</h3>${quests}</div>
  </div><div class="stack">
    <div class="card reveal" style="--i:2"><h3>${icon('user')} You</h3><dl class="kv" style="margin-top:10px">
      <dt>Name</dt><dd>${esc(log.name || 'not seen in the log yet')}</dd>
      <dt>Mastery Rank</dt><dd><input id="mrin" type="number" min="0" max="40" value="${st.player.mr ?? ''}"
        placeholder="${band}" style="width:110px" data-act="mr"></dd>
      <dt>Star chart XP</dt><dd>${log.star_xp ? log.star_xp.toLocaleString() : '–'}</dd>
      <dt>Mods owned</dt><dd>${log.upgrades ?? '–'}</dd>
      <dt>Maxed arcanes</dt><dd>${log.maxed_arcanes ?? '–'}</dd>
      <dt>Game log</dt><dd class="small">${found} <span class="dim">${esc(log.path || '')}</span></dd></dl></div>
    <div class="card reveal" style="--i:3"><h3>Unlocks</h3>${unlocks}
      ${standing}</div>
    <div class="card reveal" style="--i:4"><h3>Mods and gear</h3>
      <div class="tiny dim">Tick what you own: the coach suggests the next missing piece for your
        rank.</div>${ess}</div>
  </div></div>`;
};

// ----- World -----
// DE's world state as the coach last fetched it (every minute): Baro, Sortie, Archon Hunt, the Circuit, Nightwave,
// Varzia, events, invasions, Archimedea, open-world cycles, Void Fissures (and which relics drop where) and news.
function worldTile(title, ic, body, i, extra = '') {
  return `<div class="card tile reveal" style="--i:${i}"><h3>${icon(ic)} ${title} ${extra}</h3>${body}</div>`;
}
const bullets = arr => arr?.length ? `<ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul>`
  : '<div class="dim small" style="margin-top:8px">Nothing right now.</div>';
const endsIn = iso => `<span class="tag">${until(iso)}</span>`;
function nightwaveRow(c) {
  const kind = c.elite ? '<span class="tag warn">elite</span> '
    : c.daily ? '<span class="tag">daily</span> ' : '<span class="tag info">weekly</span> ';
  const placeholder = !c.desc || c.desc.startsWith('[PH]');  // [PH]: DE hasn't written the text yet
  const desc = placeholder ? '' : ` <span class="dim">· ${esc(c.desc)}</span>`;
  return `${kind}<b>${esc(c.title)}</b>${desc}`;
}
function worldTiles(w) {
  const tiles = [];
  if (w.baro && !w.baro.active) {  // while he's here, his own card sits above the tiles
    const when = '<div class="muted small" style="margin-top:6px">'
      + `Arrives at ${esc(w.baro.location)} in ${until(w.baro.activation)}</div>`;
    tiles.push(worldTile("Baro Ki'Teer", 'star', when, 0));
  }
  if (w.sortie) {
    const missions = w.sortie.missions
      .map(m => `<b>${esc(m.type)}</b> · ${esc(m.node)} <span class="dim">· ${esc(m.modifier)}</span>`);
    tiles.push(worldTile('Sortie', 'event', bullets(missions), 1, endsIn(w.sortie.expiry)));
  }
  if (w.archonHunt) {
    const missions = w.archonHunt.missions.map(m => `${esc(m.type)} · ${esc(m.node)}`);
    tiles.push(worldTile('Archon Hunt', 'target', bullets(missions), 2, endsIn(w.archonHunt.expiry)));
  }
  if (w.teshin) {
    const offer = `<p class="small"><b>${esc(w.teshin.item)}</b> for ${w.teshin.cost} Steel Essence</p>`;
    tiles.push(worldTile("Teshin's weekly item", 'coin', offer, 3, endsIn(w.teshin.expiry)));
  }
  const c = w.circuit;
  if (c && (c.normal || c.hard)) {
    const lines = [
      c.normal && `Warframes: ${c.normal.map(esc).join(', ')}`,
      c.hard && `Steel Path Incarnons: ${c.hard.map(esc).join(', ')}`,
      c.next && `Next week: ${c.next.map(esc).join(', ')}`,
    ];
    tiles.push(worldTile('The Circuit this week', 'refresh', bullets(lines.filter(Boolean)), 4));
  }
  if (w.nightwave) {
    const challenges = w.nightwave.challenges.map(nightwaveRow);
    tiles.push(worldTile(`Nightwave (season ${esc(w.nightwave.season)})`, 'bell', bullets(challenges), 5));
  }
  if (w.varzia) {
    const items = `<p class="small muted">${w.varzia.items.slice(0, 18).map(esc).join(', ')}</p>`;
    tiles.push(worldTile('Prime Resurgence (Varzia)', 'relic', items, 6, endsIn(w.varzia.expiry)));
  }
  if (w.events?.length) {
    const event = e => `<b>${esc(e.name)}</b> `
      + (e.rewards.length ? `<span class="dim">· ${e.rewards.map(esc).join(', ')}</span>` : '')
      + ` · ${until(e.expiry)}`;
    tiles.push(worldTile('Events', 'event', bullets(w.events.map(event)), 7));
  }
  if (w.invasions?.length) {
    const rewards = v => esc([v.attacker.reward, v.defender.reward].filter(Boolean).join(' / '));
    const invasions = w.invasions.slice(0, 8).map(v => `${esc(v.node)} <span class="dim">· ${rewards(v)}</span>`);
    tiles.push(worldTile('Invasions', 'globe', bullets(invasions), 8));
  }
  if (w.archimedea?.length) {
    const run = a => `<b>${esc(a.name || a.type)}</b>: ${a.missions.map(m => esc(m.type)).join(', ')}`;
    const runs = w.archimedea.map(run);
    tiles.push(worldTile('Archimedea', 'chart', bullets(runs), 9));
  }
  if (w.cycles) {
    const cycles = Object.entries(w.cycles)
      .map(([k, cy]) => `${esc(k)}: <b>${esc(cy.state)}</b> · ${until(cy.expiry)}`);
    tiles.push(worldTile('Open world cycles', 'clock', bullets(cycles), 10));
  }
  return tiles.join('');
}
const FISSURE_TIERS = ['All', 'Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];
function fissureRow(f, rd) {
  const rs = rd?.nodes?.[f.node] || [];  // relics this fissure's own mission rewards can give you
  const relic = r => `${esc(r.relic)}${r.rotation ? ` (${esc(r.rotation)})` : ''}`;
  const here = rs.length ? `<div class="tiny dim">Drops here: ${rs.slice(0, 5).map(relic).join(', ')}</div>` : '';
  const faction = f.faction ? `<span class="dim">· ${esc(f.faction)}</span> ` : '';
  const flags = (f.hard ? '<span class="tag warn">Steel Path</span>' : '')
    + (f.storm ? '<span class="tag info">Void Storm</span>' : '');
  return `<div class="fiss"><span class="tag accent">${esc(f.tier)}</span>`
    + `<span>${esc(f.type)} · ${esc(f.node)} ${faction}${flags}${here}</span>${until(f.expiry)}</div>`;
}
function fissureCard(w) {  // Void Fissures by relic tier, with the relic panel for the picked tier
  const shown = (w.fissures || []).filter(f => S.fissure === 'All' || f.tier === S.fissure)
    .sort((a, b) => (a.tierNum - b.tierNum) || (+!!a.hard - +!!b.hard));
  const rd = S.relicTiers[S.fissure];
  const tierButton = t => `<button class="${t === S.fissure ? 'on' : ''}" data-act="fissure" data-value="${t}">`
    + `${t}</button>`;
  const hint = S.fissure === 'Omnia' ? 'Omnia fissures take a relic of any tier.'
    : 'Pick a tier to see which of its relics are dropping right now.';
  const relics = RELIC_TIERS.includes(S.fissure) ? relicPanel(S.fissure)
    : `<div class="tiny dim" style="margin-top:10px">${hint}</div>`;
  return `<div class="card reveal" style="--i:11"><div class="row between"><h3>${icon('relic')} Void Fissures</h3>
      <div class="seg">${FISSURE_TIERS.map(tierButton).join('')}</div></div>
    ${shown.map(f => fissureRow(f, rd)).join('') || '<div class="dim small">None.</div>'}
    ${relics}</div>`;
}
VIEW_RENDER.world = () => {
  const w = S.st.world || {};
  const newsLink = n => `<a class="row small" style="padding:6px 0" href="${esc(n.link)}"`
    + ' target="_blank" rel="noopener">'
    + `${icon('ext')} ${esc(n.message)}</a>`;
  const news = w.news?.length
    ? `<div class="card reveal" style="--i:12"><h3>News</h3>${w.news.map(newsLink).join('')}</div>` : '';
  const last = S.st.worldFetched ? ` · last ${timeOf(S.st.worldFetched)}` : '';
  return `<div class="pagehead"><div><h1>World</h1><p>Live from DE's world state (via warframestat.us), refreshed every
    minute${last}.</p></div>
    <button class="small" data-act="refresh" data-what="world">${icon('refresh')} Refresh</button></div>
  ${w.baro?.active ? baroCard(w.baro) : ''}<div class="masonry">${worldTiles(w)}</div>
  <div class="cols">${fissureCard(w)}${news}</div>`;
};

// Baro while he's here: every item's rarity (how often he brings it, from the wiki), price, and the builds that need it
const RARITY_TAG = { New: 'accent', Rare: 'warn', Uncommon: 'info', Common: '', Always: 'good' };
const monthYear = s => new Date(s).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
function baroRarity(h) {
  if (!h) return '';
  const ago = h.last ? `; last time ${monthYear(h.last)}, ${plural(h.gap, 'visit')} ago` : '';
  const why = h.label === 'New' ? 'He has never brought it before'
    : h.label === 'Always' ? 'He has it every visit' : `Brought ${plural(h.times, 'time')} since 2023${ago}`;
  return `<span class="tag ${RARITY_TAG[h.label]}" title="${esc(why)}">${h.label}</span>`;
}
function baroNeed(x) {  // a saved build that needs this item, or whose mod it upgrades (Primed Flow over Flow)
  const what = x.kind === 'upgrade' ? `Upgrades ${esc(x.replaces)} in` : 'Needed by';
  const build = x.id ? `<button class="linkbtn" data-act="build-open" data-id="${esc(x.id)}">${esc(x.build)}</button>`
    : esc(x.build);
  return `<div class="tiny accent" style="margin-top:3px">${what} ${build}`
    + `${x.kind === 'upgrade' ? '' : " (you don't have it yet)"}</div>`;
}
function baroRow(i) {
  const h = i.history;
  const kind = i.kind ? `<span class="tag">${esc(kindLabel(i.kind))}</span>` : '';
  const line = text => `<div class="tiny dim" style="margin-top:2px">${text}</div>`;
  const ago = h?.last ? `Last time ${monthYear(h.last)} (${plural(h.gap, 'visit')} ago)` : '';
  const note = h?.last ? line(`${ago} · ${plural(h.times, 'time')} since 2023`)
    : h?.label === 'New' ? line('First time he brings it')
      : h?.label === 'Always' ? line('In his stock every visit') : '';
  const price = i.platinum != null
    ? `<span class="price plat" title="Cheapest in-game seller on warframe.market">${i.platinum}</span>` : '';
  const market = i.slug ? `<button class="small" data-act="market-open" data-slug="${esc(i.slug)}"`
    + ` title="Prices and sellers in the Market tab">${icon('coin')} Market</button>` : '';
  const head = `<div><b>${esc(i.item)}</b> ${kind} ${baroRarity(h)}</div>`;
  const cost = `${i.ducats} ducats · ${(i.credits || 0).toLocaleString()} cr`;
  return `<div class="baro-row ${i.builds.length ? 'hl' : ''}"><div>${head}
      ${i.builds.map(baroNeed).join('')}
      ${note}</div>
      <div class="needside"><span class="tiny dim">${cost}</span>${price}
        ${market}</div></div>`;
}
function baroStock(d) {  // what your builds need first, then mods and weapons, then (folded) cosmetics and the rest
  const mine = d.items.filter(i => i.builds.length);
  const gear = d.items.filter(i => !i.builds.length && i.kind);
  const rest = d.items.filter(i => !i.builds.length && !i.kind);
  const rare = d.items.filter(i => ['New', 'Rare'].includes(i.history?.label)).length;
  const counts = `<span class="tag">${plural(d.items.length, 'item')}</span>`
    + (mine.length ? `<span class="tag accent">${mine.length} for your builds</span>` : '')
    + (rare ? `<span class="tag warn">${rare} rare</span>` : '');
  const more = rest.length ? '<button class="small ghost" data-act="toggle" data-key="baroAll" style="margin-top:10px">'
    + `${S.baroAll ? 'Hide' : 'Show'} cosmetics and the rest (${rest.length})</button>`
    + (S.baroAll ? rest.map(baroRow).join('') : '') : '';
  return `<div class="row wrap" style="margin-top:8px">${counts}</div>
      ${mine.length ? `<h4 style="margin-top:14px">For your builds</h4>${mine.map(baroRow).join('')}` : ''}
      ${gear.length ? `<h4 style="margin-top:14px">Mods and weapons</h4>${gear.map(baroRow).join('')}` : ''}
      ${more}
      <div class="tiny dim" style="margin-top:10px">Rarity counts his PC visits since 2023, when the wiki's record is
        complete: Rare is once at most, Common five times or more. Prices are the cheapest in-game seller on
        warframe.market.</div>`;
}
function baroCard(b) {
  const d = S.baroData;
  const body = !d ? '<div class="skeleton" style="height:160px;margin-top:12px"></div>'
    : d.error ? `<p class="bad small">${esc(d.error)}</p>` : baroStock(d);
  return `<div class="card reveal" style="--i:0;margin-bottom:var(--gap)">
    <div class="row between top"><div><h2>${icon('star')} Baro Ki'Teer is here</h2>
    <div class="small muted" style="margin-top:4px">At ${esc(b.location)} · leaves in ${until(b.expiry)}.
      Bring Ducats and Credits.</div></div></div>${body}</div>`;
}

// The relic panel under the fissures: a tier's relics dropping now, those Varzia's Primes bring back, and the vaulted
const RELIC_TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
function relicChip(r) {  // green drops now, blue holds one of Varzia's Primes, grey is vaulted; hover for the rewards
  const where = r.best ? `Best: ${r.best.label}${r.best.type ? ' ' + r.best.type : ''}`
    + `${r.best.rotation ? ', rotation ' + r.best.rotation : ''} (${r.best.chance}%)`
    : r.resurgence ? 'Vaulted, but it holds a Prime that Varzia has in Prime Resurgence now: check her relics'
      : 'Vaulted: not dropping';
  const state = r.best ? 'drop' : r.resurgence ? 'back' : 'vault';
  return `<button class="rchip ${state}" data-act="find" data-name="${esc(r.name)}"`
    + ` title="${esc(where + '\n' + r.rewards.join(', '))}">${esc(r.code)}</button>`;
}
function relicAnswer(d, tier, q) {  // typed a code ("A21"): say straight away whether it drops
  const hit = d.dropping.find(r => r.code.toLowerCase() === q) || d.vaulted.find(r => r.code.toLowerCase() === q);
  if (!hit) {
    return `<div class="nodechip warnchip">${icon('lock')} There's no ${esc(tier)} ${esc(q.toUpperCase())} relic`
      + ' in the game data.</div>';
  }
  if (hit.best) {
    const b = hit.best;
    const where = esc(b.label) + (b.type ? ' ' + esc(b.type) : '')
      + (b.rotation ? `, rotation ${esc(b.rotation)}` : '');
    const more = hit.places > 1 ? `, and ${hit.places - 1} more places` : '';
    return `<div class="nodechip">${icon('check')} <b>${esc(hit.name)}</b> is dropping.`
      + ` Best: ${where} (${b.chance}%)${more}.</div>`;
  }
  const back = hit.resurgence ? ", but Varzia's Prime Resurgence has its Prime: check her relics" : '';
  return `<div class="nodechip warnchip">${icon('lock')} <b>${esc(hit.name)}</b> is vaulted:`
    + ` it doesn't drop right now${back}.</div>`;
}
function relicPanel(tier) {
  const d = S.relicTiers[tier];
  if (d?.error) return `<div class="dim small" style="margin-top:12px">${esc(d.error)}</div>`;
  if (!d?.dropping) return '<div class="skeleton" style="height:70px;margin-top:12px"></div>';
  const raw = (S.relicQ || '').trim().toLowerCase();
  const q = raw.replace(tier.toLowerCase(), '').replace('relic', '').trim();  // "axi a21 relic" -> "a21"
  const match = r => !q || r.code.toLowerCase().includes(q) || r.rewards.some(x => x.toLowerCase().includes(q));
  const answer = /^[a-z]\d+$/.test(q) ? relicAnswer(d, tier, q) : '';
  const drop = d.dropping.filter(match), vault = d.vaulted.filter(match), back = vault.filter(r => r.resurgence);
  const none = '<span class="dim small">None match.</span>';
  const ends = d.resurgenceUntil ? ` · ${until(d.resurgenceUntil)}` : '';
  const varzia = back.length ? `<h4 style="margin-top:12px">With Varzia's Primes `
    + `<span class="tag info">${back.length}</span>`
    + ` <span class="tiny dim">vaulted, but her Prime Resurgence has their Primes${ends}</span></h4>`
    + `<div class="rchips">${back.map(relicChip).join('')}</div>` : '';
  const vaulted = d.vaulted.length - d.vaulted.filter(r => r.resurgence).length;
  const vaultChips = S.showVaulted
    ? `<div class="rchips">${vault.filter(r => !r.resurgence).map(relicChip).join('') || none}</div>` : '';
  return `<div class="relicpanel"><div class="row between wrap">
      <h4>${esc(tier)} relics dropping now <span class="tag good">${d.dropping.length}</span></h4>
      <input id="relicQ" type="search" autocomplete="off"
        placeholder="Is ${esc(tier)} A21 dropping? Type a code or an item"
        value="${esc(S.relicQ || '')}" data-input="relicQ" style="max-width:300px"></div>
    ${answer}<div class="rchips">${drop.map(relicChip).join('') || none}</div>
    ${varzia}
    <button class="small ghost" data-act="toggle" data-key="showVaulted" style="margin-top:10px">
      ${S.showVaulted ? 'Hide' : 'Show'} vaulted (${vaulted})</button>
    ${vaultChips}
    <div class="tiny dim" style="margin-top:8px">Green ones drop in missions now. Click any relic for its rewards and
      the best places to farm it.</div></div>`;
}
AFTER.world = () => {  // Baro's stock and the picked tier's relics: fetched when shown, again after 10 minutes
  const tenMinutes = 600000;
  if (S.st.world?.baro?.active && !S.baroLoading && (!S.baroData || Date.now() - S.baroData.at > tenMinutes)) {
    S.baroLoading = true;
    api.get('/api/baro')
      .then(x => { S.baroData = { ...x, at: Date.now() }; })
      .catch(e => { S.baroData = { error: e.message, at: Date.now() }; })
      .finally(() => {
        S.baroLoading = false;
        S.last = '';
        render();
      });
  }
  const t = S.fissure, d = S.relicTiers[t];
  if (!RELIC_TIERS.includes(t) || d?.loading || (d && Date.now() - d.at < tenMinutes)) return;
  S.relicTiers[t] = { ...(d || {}), loading: true };
  api.get(`/api/fissure_relics?tier=${t}`)
    .then(x => { S.relicTiers[t] = { ...x, at: Date.now() }; })
    .catch(e => { S.relicTiers[t] = { error: e.message, at: Date.now() }; })
    .finally(() => {
      S.last = '';
      render();
    });
};

// ----- Tier lists -----
// Community tier lists (db/tierlists.json names its sources), with your loadout marked "yours". The picked entry shows
// why it's there, how to farm it, a cheaper option and where to buy it.
const TIER_CATS = [
  ['warframes', 'Warframes'], ['primary', 'Primary'], ['secondary', 'Secondary'], ['melee', 'Melee'], ['mods', 'Mods'],
];
const MOD_FOR = ['All', 'Warframe', 'Aura', 'Primary', 'Secondary', 'Melee'];
const TIER_HINT = {
  S: 'The best right now', A: 'Strong in most content', B: 'Good at some jobs', C: 'Average', D: 'Weak or starter gear',
};
const BUILDABLE = [
  'Warframe', 'Primary', 'Secondary', 'Melee', 'Pet', 'Sentinel', 'Arch-Gun', 'Arch-Melee', 'Archwing',
];
const KIND_LABEL = {
  Pet: 'Companion', SentinelWeapons: 'Sentinel weapon', 'Arch-Gun': 'Arch-gun', 'Arch-Melee': 'Arch-melee',
};
const kindLabel = k => KIND_LABEL[k] || k;
const fittedNames = () => new Set((S.st.loadout?.items || []).flatMap(i => [i.name, ...i.mods, ...i.arcanes]));
function tierChip(r, mine) {
  const pic = r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy">` : '';
  const yours = mine.has(r.name) ? '<span class="tag good">yours</span>' : '';
  return `<button class="tchip ${r.name === S.tierSel ? 'on' : ''}" data-act="tier-sel" data-name="${esc(r.name)}"`
    + ` title="${esc(r.why || r.effect || r.name)}">${pic}<span>${esc(r.name)}</span>${yours}</button>`;
}
function tierSources(d, rows) {  // only the lists this category's entries cite
  const cited = Object.entries(d.about.sources).filter(([k]) => rows.some(r => k in (r.votes || {})));
  return cited.map(([k, v]) => {
    const [, url, note] = v.match(/^(https?:\/\/\S+)\s*\(?(.*?)\)?$/) || [];  // "https://... (what it is)"
    return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${icon('ext')} `
      + `<span>${esc(k)}${note ? ` <span class="dim">· ${esc(note)}</span>` : ''}</span></a>`
      : `<div class="tiny dim" style="margin-top:4px">${esc(k)}: ${esc(v)}</div>`;
  }).join('');
}
const TIERS_LOADING = '<div class="pagehead"><div><h1>Tier lists</h1><p>Loading…</p></div></div>'
  + '<div class="card"><div class="skeleton" style="height:160px"></div></div>';
VIEW_RENDER.tiers = () => {
  const d = S.tierData;
  if (!d) return TIERS_LOADING;
  const rows = (d.lists[S.tierCat] || [])
    .filter(r => S.tierCat !== 'mods' || S.tierFor === 'All' || r.for === S.tierFor);
  const mine = fittedNames(), sel = rows.find(r => r.name === S.tierSel);
  const groups = ['S', 'A', 'B', 'C', 'D'].map(t => [t, rows.filter(r => r.tier === t)]).filter(([, rs]) => rs.length);
  const method = d.about.method[S.tierCat === 'warframes' || S.tierCat === 'mods' ? S.tierCat : 'weapons'];
  const catButton = ([k, l]) => `<button class="${k === S.tierCat ? 'on' : ''}" data-act="tier-cat"`
    + ` data-value="${k}">${l}</button>`;
  const forButton = f => `<button class="${f === S.tierFor ? 'on' : ''}" data-act="tier-for"`
    + ` data-value="${f}">${f}</button>`;
  const modFilter = S.tierCat === 'mods'
    ? `<div class="seg" style="margin-bottom:var(--gap)">${MOD_FOR.map(forButton).join('')}</div>` : '';
  const tierRow = ([t, rs], i) => `<div class="card tierrow reveal" style="--i:${i}">
      <div class="tierletter t${t}">${t}</div>
      <div><div class="tiny dim" style="margin-bottom:8px">${TIER_HINT[t]} · ${rs.length}</div>
        <div class="row wrap">${rs.map(r => tierChip(r, mine)).join('')}</div></div></div>`;
  const pickOne = `<div class="card reveal" style="--i:1"><h3>${icon('tiers')} Pick one</h3>
    <p class="small muted">Click any entry to see why it's there, how to farm it, a cheaper option and where to
    buy it. Entries marked "yours" are in your current loadout.</p></div>`;
  const modsNote = S.tierCat === 'mods' ? '<div class="tiny dim" style="margin-top:4px">Mods most builds use, '
    + 'picked by the coach and checked against the wiki. Effects come from the game data.</div>' : '';
  return `<div class="pagehead"><div><h1>Tier lists</h1><p>${esc(method)} Checked ${esc(d.about.checked)}.
    Tier lists are opinions: anything in A or B does fine with a good build.</p></div>
    <div class="seg">${TIER_CATS.map(catButton).join('')}</div></div>
  ${modFilter}
  <div class="cols"><div class="stack">${groups.map(tierRow).join('')}</div>
  <div class="stack">${sel ? tierDetail(sel) : pickOne}
    <div class="card flat reveal sources" style="--i:2"><h4 class="label">Sources</h4>
      ${modsNote}${tierSources(d, rows)}</div>
  </div></div>`;
};
const TIER_NO_DROP = '<div class="dim small">No drop location in the official tables: it may come from a vendor, quest '
  + 'or the market.</div>';
function partRow(p) {  // a part's best source, for gear built from parts
  const s = p.sources[0];
  const from = s ? esc(s.label) + (s.vaulted ? ' (vaulted)' : '') : 'no known drop';
  return `<div class="src"><span class="tag accent">${icon('relic')} part</span>`
    + `<div><div>${esc(p.part)}</div><div class="tiny dim">${from}</div></div>`
    + `<span class="pct">${s?.chance != null ? s.chance + '%' : ''}</span></div>`;
}
function tierDetail(r) {
  const info = S.tierInfo?.name?.toLowerCase() === r.name.toLowerCase() ? S.tierInfo : null;  // its Find data, once in
  const isGoal = (S.st.player.goals || []).some(g => g.item === r.name);
  let where;
  if (info) {
    const advice = info.advice ? `<div class="nodechip warnchip">${icon('lock')} ${esc(info.advice)}</div>` : '';
    where = advice + ((info.sources || []).slice(0, 4).map(sourceRow).join('')
      || (info.partSources || []).slice(0, 5).map(partRow).join('') || TIER_NO_DROP);
  } else {
    where = r.known ? '<div class="skeleton" style="height:60px"></div>'
      : `<div class="dim small">${esc(r.note || 'Not in the game data yet.')}</div>`;
  }
  const pic = r.image ? `<img class="thumb big" src="${esc(r.image)}" alt="" loading="lazy">` : '';
  const votes = Object.entries(r.votes || {})
    .map(([k, v]) => `<span class="tag" title="${esc(k)}'s tier">${esc(k)}: ${esc(v)}</span>`).join('');
  const why = r.why ? `<p style="margin-top:12px">${esc(r.why)}</p>` : '';
  const effect = r.effect ? `<p class="small muted" style="margin-top:6px">At max rank: ${esc(r.effect)}</p>` : '';
  const note = r.note && r.known ? `<div class="nodechip">${icon('star')} ${esc(r.note)}</div>` : '';
  const goal = r.known ? `<button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-item'}"`
    + ` data-name="${esc(r.name)}">${icon('goal')} ${isGoal ? 'Goal added' : 'Make it a goal'}</button>` : '';
  const farm = r.known
    ? `<button data-act="find" data-name="${esc(r.name)}">${icon('target')} How to farm it</button>` : '';
  const builds = (r.known || r.builds) && BUILDABLE.includes(r.kind)
    ? `<button data-act="fb-find" data-name="${esc(r.name)}">${icon('build')} Find builds</button>` : '';
  const buy = r.slug
    ? `<button data-act="market-open" data-slug="${esc(r.slug)}">`
      + `${icon('coin')} Buy ${esc(r.buyName || r.name)}</button>` : '';
  const alt = r.alt ? `<div class="nodechip" style="margin-top:12px">${icon('coin')} Cheaper option: `
    + `<button class="linkbtn" data-act="tier-sel-any" data-name="${esc(r.alt)}">${esc(r.alt)}</button></div>` : '';
  return `<div class="card reveal" style="--i:1">
    <div class="row top">${pic}<div style="flex:1"><h2>${esc(r.name)}</h2>
      <div class="row wrap" style="margin-top:8px"><span class="tag accent">Tier ${r.tier}</span>`
    + `${r.for ? `<span class="tag">${esc(r.for)} mod</span>` : ''}${votes}</div></div></div>
    ${why}${effect}
    ${note}
    <div class="row wrap" style="margin-top:14px">
      ${goal}
      ${farm}
      ${builds}
      ${buy}</div>
    ${alt}
    <hr class="sep"><h3>Where to get it</h3>${where}</div>`;
}
function selectTier(name) {  // show the entry now, then fill in where to get it
  S.tierSel = name;
  S.tierInfo = null;
  S.last = '';
  render();
  const r = Object.values(S.tierData?.lists || {}).flat().find(x => x.name === name);
  if (!r?.known) return;
  api.get(`/api/info?name=${encodeURIComponent(name)}`)
    .then(d => {
      if (S.tierSel !== name) return;  // you picked another meanwhile
      S.tierInfo = d;
      S.last = '';
      render();
    })
    .catch(() => { });
}
AFTER.tiers = () => {
  // fetch again once the game data is in: the list marks what Find knows about
  if ((S.tierData && (S.tierData.ready || !S.st.game.ready)) || S.tierLoading) return;
  S.tierLoading = true;
  api.get('/api/tierlist')
    .then(d => { S.tierData = d; })
    .catch(e => toast(e.message, 'error'))
    .finally(() => {
      S.tierLoading = false;
      S.last = '';
      render();
    });
};

function refineTip(v) {  // what refining does to a relic's average platinum (Radiant needs 100 Void Traces)
  const gain = v.Radiant - v.Intact;
  if (gain >= Math.max(1, v.Intact * 0.15)) {
    return `Radiant raises its average by ${gain.toFixed(1)}p: its best parts are the rarer ones.`;
  }
  if (gain <= -0.5) {
    return `Refining lowers its average by ${(-gain).toFixed(1)}p: its best part is a common one, so open it Intact.`;
  }
  return 'Refining barely changes its average: open it Intact unless you want a rarer part.';
}
// ----- Builds -----
// Three parts: My builds (every saved build, grouped by item), Find a build (guides, starter builds, an empty one) and
// Import (an Overframe page pasted with Ctrl+A, Ctrl+C). A build saves as you change it; Save also renames it.
const SOURCE_LABEL = {  // where a build came from: [its tag, the tag's colour]
  import: ['Overframe', 'accent'], guide: ['Guide', ''], starter: ['Starter', ''], loadout: ['Your loadout', 'good'],
  mine: ['Yours', ''],
};
function buildSource(b) {  // builds saved before "source" existed are told apart by their link, name and credit
  if (SOURCE_LABEL[b.source]) return b.source;
  if (b.url && /overframe\.gg/.test(b.url)) return 'import';
  if (/ \(my loadout\)$/.test(b.name)) return 'loadout';
  if (b.from === 'a coach starter build') return 'starter';
  return b.from ? 'guide' : 'mine';
}
const shortDate = s => s ? new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
function loadoutItem(it, builds) {  // a piece of your last loadout: Saved if it's already a build, else Save as a build
  const sameMods = b => `${b.mods}|${b.arcanes}` === `${it.mods}|${it.arcanes}`;
  const saved = builds.find(b => b.name === `${it.name} (my loadout)` && sameMods(b));
  const button = saved
    ? `<button class="small" data-act="build-open" data-id="${saved.id}" title="Open the saved build">`
      + `${icon('check')} Saved</button>`
    : `<button class="small" data-act="build-track" data-name="${esc(it.name)}">`
      + `${icon('build')} Save as a build</button>`;
  const pic = it.image ? `<img class="thumb" src="${esc(it.image)}" alt="" loading="lazy">` : '';
  const mods = it.mods.length ? it.mods.map(esc).join(' · ') : 'No mods seen';
  const arcanes = it.arcanes.length ? ` · <b>${it.arcanes.map(esc).join(' · ')}</b>` : '';
  return `<div class="loitem row top">${pic}<div style="flex:1">
        <div><b>${esc(it.name)}</b> <span class="tag">${esc(kindLabel(it.kind))}</span></div>
        <div class="tiny dim" style="margin-top:4px">${mods}${arcanes}</div></div>
        ${button}</div>`;
}
function loadoutCard(lo, builds) {
  const head = `<div class="card reveal" style="--i:2"><h3>${icon('user')} Your current loadout</h3>`;
  if (!lo?.items?.length) {
    return `${head}<p class="small muted">Play one mission and the coach reads your Warframe, weapons, companion, mods
      and arcanes from the game's log, ready to save as builds.</p></div>`;
  }
  return `${head}<div class="tiny dim">What you took into your last mission, read from the game's log. Save any of it as
      a build.</div>
      ${lo.items.map(it => loadoutItem(it, builds)).join('')}</div>`;
}
const BUILD_TABS = [['mine', 'My builds', 'build'], ['new', 'Find a build', 'search'], ['import', 'Import', 'copy']];
VIEW_RENDER.builds = () => {
  const st = S.st, builds = st.player.builds || [];
  const open = builds.find(b => b.id === S.buildOpen);
  const tab = open ? null : S.fbName ? 'new' : S.btab || 'mine';
  const tabButton = ([k, l, ic]) => {
    const n = k === 'mine' ? builds.length : 0;  // My builds shows how many you have
    return `<button class="${tab === k ? 'on' : ''}" data-act="btab" data-value="${k}">`
      + `${icon(ic)} ${l}${n ? ` <span class="tag">${n}</span>` : ''}</button>`;
  };
  const main = open ? buildCard(open)
    : tab === 'new' ? (S.fbName ? finderCard() : findCard())
      : tab === 'import' ? importCard() : libraryCard(builds);
  return `<div class="pagehead"><div><h1>Builds</h1><p>Your own library of builds: save the ones you use or want, see
    what each needs, where to farm every piece and what it costs.</p></div>
    <div class="seg">${BUILD_TABS.map(tabButton).join('')}</div></div>
  <div class="cols"><div class="stack">${main}</div><div class="stack">${loadoutCard(st.loadout, builds)}</div></div>`;
};
AFTER.builds = () => {  // a build left open survives the coach restarting (the page reloads)
  if (S.buildOpen && S.buildData?.build?.id !== S.buildOpen && S.buildLoading !== S.buildOpen
    && (S.st.player.builds || []).some(b => b.id === S.buildOpen)) loadBuild(S.buildOpen);
};
const EMPTY_LIBRARY = `<p class="small muted" style="margin-top:8px">No builds yet. Find one for any Warframe or weapon,
    import one from Overframe, or save what you used in your last mission.</p>
      <div class="row wrap" style="margin-top:12px">
        <button class="primary" data-act="btab" data-value="new">${icon('search')} Find a build</button>
        <button data-act="btab" data-value="import">${icon('copy')} Import from Overframe</button></div>`;
function libraryCard(builds) {  // every saved build, grouped by item, the newest change first
  const q = (S.bq || '').trim().toLowerCase(), when = b => b.edited || b.added || '';
  const goals = new Set((S.st.player.goals || []).map(g => g.build).filter(Boolean));
  const shown = builds.filter(b => !q || b.name.toLowerCase().includes(q) || b.item.toLowerCase().includes(q))
    .sort((a, c) => when(c).localeCompare(when(a)));
  const groups = {};
  for (const b of shown) (groups[b.item] ||= []).push(b);
  const row = b => {
    const [label, cls] = SOURCE_LABEL[buildSource(b)];
    const facts = plural(b.mods.length, 'mod')
      + (b.arcanes.length ? ` · ${plural(b.arcanes.length, 'arcane')}` : '')
      + (b.forma ? ` · ${b.forma} Forma` : '')
      + (when(b) ? ` · ${b.edited ? 'changed' : 'saved'} ${esc(shortDate(when(b)))}` : '');
    const goal = goals.has(b.id) ? '<span class="tag good">goal</span>' : '';
    return `<button class="buildrow" data-act="build-open" data-id="${b.id}"><span><b>${esc(b.name)}</b>
      <span class="tiny dim" style="display:block;margin-top:2px">${facts}</span></span>
      <span class="row" style="gap:6px;flex-shrink:0">${goal}<span class="tag ${cls}">${label}</span></span></button>`;
  };
  const filter = builds.length > 5 ? `<div class="bigsearch" style="margin-top:12px">${icon('search')}<input id="bq"
    type="search" autocomplete="off" placeholder="Filter by build or item name" value="${esc(S.bq || '')}"
    data-input="bq"></div>` : '';
  const group = ([item, bs]) => {
    const head = `<h4 class="label" style="margin-top:16px">${esc(item)} · ${plural(bs.length, 'build')}</h4>`;
    return head + bs.map(row).join('');
  };
  const list = Object.entries(groups).map(group).join('')
    || '<p class="small muted" style="margin-top:10px">No build matches that.</p>';
  const body = !builds.length ? EMPTY_LIBRARY : `${filter}
      ${list}`;
  return `<div class="card reveal" style="--i:1"><h2>My builds</h2><div class="tiny dim" style="margin-top:4px">Every
    build you save, import or start stays here, and changes save as you make them. Open one to see what it
    needs.</div>${body}</div>`;
}
const findCard = () => `<div class="card reveal" style="--i:1"><h2>Find a build</h2><p class="small muted">Pick any
    Warframe or weapon: the coach shows builds for it from guides, its own starter builds and a link to Overframe's.
    Save the one you like, or start an empty build and add mods yourself.</p>
    <div class="bigsearch" style="margin-top:10px">${icon('search')}<input id="planq" type="search" autocomplete="off"
      placeholder="e.g. Saryn Prime, Torid, Kronen Prime" value="${esc(S.planq || '')}" data-input="planq">
      <div id="plansug"></div></div></div>`;
function importChips(d, names, cls) {  // the mods or arcanes read from the paste; names the game data lacks are marked
  return names.map(n => {
    const unknown = d.unknown.includes(n);
    const title = unknown ? 'title="Not in the game data yet: new items take a few days to appear"' : '';
    return `<span class="mchip ${cls} ${unknown ? 'new' : ''}" ${title}>${esc(n)}</span>`;
  }).join('');
}
const LINK_ONLY = '<div class="nodechip warnchip" style="display:block;margin-top:10px">A link alone doesn\'t '
  + 'carry the mods: Overframe doesn\'t let apps read its pages. Open the link, press Ctrl+A then Ctrl+C on the '
  + 'page and paste that here, or save it as a link for now.</div>';
function importPreview(d) {  // what the coach read: name it, say what it's for, and save it
  if (!d) return '';
  if (d.error) return `<p class="bad small" style="margin-top:10px">${esc(d.error)}</p>`;
  const credit = d.by ? `By ${esc(d.by)} on Overframe` : esc(d.from);
  const link = d.url ? ` · <a href="${esc(d.url)}" target="_blank" rel="noopener">${icon('ext')} open it</a>` : '';
  const chips = d.mods.length || d.arcanes.length
    ? `<div class="rchips">${importChips(d, d.mods, '')}${importChips(d, d.arcanes, 'arc')}</div>` : '';
  const n = d.unknown.length;
  const unknown = n ? `<div class="tiny warn" style="margin-top:6px">${n === 1 ? '1 name isn\'t' : `${n} names aren't`}
    in the game data yet (new items take a few days to appear), so ${n === 1 ? 'it is' : 'they are'} kept as
    written.</div>` : '';
  return `<hr class="sep"><div class="row wrap" style="gap:10px;align-items:flex-end">
        <label class="small" style="flex:2;min-width:200px">Build name<input type="text" maxlength="60"
          value="${esc(S.impName ?? d.name)}" data-input="impName" style="width:100%;margin-top:4px"></label>
        <label class="small" style="flex:1;min-width:160px">For<input type="text" maxlength="80"
          value="${esc(S.impItem ?? d.item ?? '')}" data-input="impItem" placeholder="Warframe or weapon"
          style="width:100%;margin-top:4px"></label></div>
      <div class="tiny dim" style="margin-top:6px">${credit}${link} · ${plural(d.mods.length, 'mod')},
        ${plural(d.arcanes.length, 'arcane')}</div>
      ${chips}
      ${d.linkOnly ? LINK_ONLY : ''}
      ${unknown}
      <div class="row wrap" style="margin-top:12px">
        <button class="primary" data-act="imp-save">${icon('check')} Save to My builds</button>
        <button class="ghost small" data-act="imp-clear">${icon('x')} Clear</button></div>`;
}
function importCard() {
  const busy = S.impBusy
    ? '<div class="tiny dim" style="margin-top:6px"><span class="spinner"></span> Reading…</div>' : '';
  return `<div class="card reveal" style="--i:1"><h2>Import a build</h2>
    <ol class="steps small">
      <li>On Overframe, open the build you want.</li>
      <li>Press <b>Ctrl+A</b>, then <b>Ctrl+C</b>: that copies the whole page.</li>
      <li>Click in the box below and press <b>Ctrl+V</b>. Paste the page's link too if you want a button back
        to it.</li>
    </ol>
    <textarea id="imptext" rows="5"
      placeholder="Paste the Overframe page here. A list of mod names, one per line, works too."
      data-input="impText">${esc(S.impText || '')}</textarea>
    ${busy}${importPreview(S.imp)}</div>`;
}
let importTimer;  // (debounce is defined further down: a const used up here would stop the whole page loading)
function importRead(text) {  // read the paste once you stop typing
  clearTimeout(importTimer);
  importTimer = setTimeout(() => readImport(text), 350);
}
async function readImport(text) {
  if (!text.trim()) {
    S.imp = null;
    S.last = '';
    return render();
  }
  S.impBusy = true;
  S.last = '';
  render();
  try {
    S.imp = await api.post('/api/build/import', { text });
  } catch (e) {
    S.imp = { error: e.message };
  }
  S.impName = null;
  S.impItem = null;
  S.impBusy = false;
  S.last = '';
  render();
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
function incarnonBlock(inc) {  // how to get a weapon's Incarnon form, and where each evolution is quickest
  if (!inc) return '';
  const week = inc.week ? `<div class="nodechip" style="margin-top:8px">${icon('clock')} ${esc(inc.week)}</div>` : '';
  const step = (s, i) => `<li><b>Evolution ${ROMAN[i]}:</b> ${esc(s.text)}`
    + `<div class="tiny dim">${esc(s.where)}</div></li>`;
  return `<div class="incarnon" style="margin-top:14px"><h4>${icon('spark')} Incarnon: ${esc(inc.name)}</h4>
    <p class="small muted" style="margin-top:4px">${esc(inc.get)}</p>${week}
    <ol class="steps small">${inc.steps.map(step).join('')}</ol></div>`;
}
function finderBuild(b, i, guide, mine) {  // a ready-made build for the item; mods you have equipped are marked
  const credit = guide ? `by ${esc(b.by)} · ${esc(b.source)} · ${esc(b.date)}` : esc(b.by);
  const mod = m => `<span class="mchip ${mine.has(m) ? 'have' : ''}" ${mine.has(m) ? 'title="In your loadout"' : ''}>`
    + `${esc(m)}</span>`;
  const arcanes = (b.arcanes || []).map(a => `<span class="mchip arc">${esc(a)}</span>`).join('');
  const note = b.note ? `<div class="tiny muted" style="margin-top:6px">${esc(b.note)}</div>` : '';
  const read = guide && b.url
    ? `<a class="tiny" href="${esc(b.url)}" target="_blank" rel="noopener">${icon('ext')} Read the guide</a>` : '';
  return `<div class="fbuild"><div class="row between top">
      <div><b>${esc(b.name)}</b> <span class="tiny dim">${credit}</span></div>
      <button class="small primary" data-act="fb-track" data-i="${i}" data-guide="${guide ? 1 : 0}">
        ${icon('check')} Save to My builds</button></div>
    <div class="rchips">${b.mods.map(mod).join('')}${arcanes}</div>
    ${note}${read}</div>`;
}
function finderList(d, name, mine) {  // guide builds, starter builds, the Incarnon, and more ways to a build
  const guides = d.guide.length ? '<h4 style="margin-top:12px">From guides</h4>'
    + d.guide.map((b, i) => finderBuild(b, i, true, mine)).join('') : '';
  const starters = d.starter.length ? `<h4 style="margin-top:12px">Starter builds</h4><div class="tiny dim">Made by the
    coach from ${esc(d.item.name)}'s own numbers, using the usual community setups. Save one, then swap mods to
    taste.</div>${d.starter.map((b, i) => finderBuild(b, i, false, mine)).join('')}` : '';
  const none = !d.guide.length && !d.starter.length
    ? '<p class="small muted">No ready-made builds for this one yet.</p>' : '';
  return `${guides}
      ${starters}
      ${none}
      ${incarnonBlock(d.incarnon)}<div class="row wrap" style="margin-top:12px">
        <a class="btn small" href="${esc(d.more)}" target="_blank" rel="noopener">
          ${icon('ext')} More community builds (Overframe)</a>
        <button class="small" data-act="btab" data-value="import">${icon('copy')} Import one from Overframe</button>
        <button class="small" data-act="build-new" data-name="${esc(name)}">
          ${icon('build')} Start an empty build</button></div>`;
}
function finderCard() {  // Find a build, once you picked a Warframe or weapon
  const d = S.fbData, name = S.fbName, mine = fittedNames();
  const body = !d ? '<div class="skeleton" style="height:140px;margin-top:12px"></div>'
    : d.error ? `<p class="bad small">${esc(d.error)}</p>` : finderList(d, name, mine);
  const kind = d?.item?.kind ? `<span class="tag">${esc(kindLabel(d.item.kind))}</span>` : '';
  return `<div class="card reveal" style="--i:1"><div class="row between top">
      <div><h2>Builds for ${esc(name)}</h2>${kind}</div>
      <button class="small ghost" data-act="fb-close">${icon('x')} Close</button></div>${body}</div>`;
}
function findBuilds(name) {
  S.fbName = name;
  S.fbData = null;
  S.buildOpen = null;
  S.buildData = null;
  S.planq = '';
  S.btab = 'new';
  if (S.view !== 'builds') {
    go('builds');
  } else {
    S.last = '';
    render();
  }
  api.get(`/api/builds_for?name=${encodeURIComponent(name)}`)
    .then(d => {
      if (S.fbName !== name) return;  // you looked for another meanwhile
      S.fbData = d;
      S.last = '';
      render();
    })
    .catch(e => toast(e.message, 'error'));
}
function buildPrice(slug) {  // the cheapest in-game seller's price, once loaded
  return slug && S.prices[slug] != null ? `<span class="price plat">${S.prices[slug]}p</span>` : '';
}
function needRow(r, b) {  // one piece of a build: tick it when you have it; else where to get it and what it costs
  const fitted = r.fitted ? 'disabled title="Equipped in your loadout, so you have it"' : '';
  const check = `<button class="check ${r.have ? 'on' : ''}" data-act="build-have" data-id="${b.id}"`
    + ` data-part="${esc(r.key || r.name)}" data-value="${r.have ? 0 : 1}" ${fitted}`
    + ` aria-label="I have ${esc(r.name)}">`
    + `${CHECKMARK}</button>`;
  const pic = r.image ? `<img class="thumb tiny" src="${esc(r.image)}" alt="" loading="lazy">` : '';
  const kind = esc(r.kind === 'Item' ? 'Gear' : kindLabel(r.kind));
  const flags = (r.fitted ? ' <span class="tag good">equipped</span>' : '')
    + (r.known === false ? ' <span class="tag warn">not in the game data</span>' : '');
  const need = !r.have;
  const effect = r.effect ? `<div class="tiny muted">${esc(r.effect)}</div>` : '';
  const where = need && r.where?.length ? `<div class="tiny dim">${r.where.map(esc).join('<br>')}</div>` : '';
  const advice = need && r.advice ? `<div class="tiny warn">${esc(r.advice)}</div>` : '';
  const altPrice = need && r.alt && buildPrice(r.alt.slug) ? ` (${buildPrice(r.alt.slug)})` : '';
  const alt = need && r.alt ? '<div class="tiny">Cheaper: '
    + `<button class="linkbtn" data-act="find" data-name="${esc(r.alt.name)}">${esc(r.alt.name)}</button>`
    + `${altPrice}</div>` : '';
  const endo = need && r.endo ? `<div class="tiny dim">${r.endo.toLocaleString()} Endo to max</div>` : '';
  const copies = need && r.copies ? `<div class="tiny dim">${r.copies} copies for max rank</div>` : '';
  const buy = r.slug ? `<button class="small" data-act="market-open" data-slug="${esc(r.slug)}"`
    + ` title="Prices, sellers and a price alert in the Market tab">${icon('coin')} Buy</button>` : '';
  const drop = r.kind === 'Mod' || r.kind === 'Arcane' ? `<button class="icon ghost small" data-act="build-drop"`
    + ` data-id="${b.id}" data-part="${esc(r.key)}" title="Take it out of this build">${icon('x')}</button>` : '';
  return `<div class="need ${r.have ? 'got' : ''}">
      ${check}
      <div><div>${pic}<b>${esc(r.name)}</b> <span class="tag">${kind}</span>${flags}</div>
        ${effect}
        ${where}
        ${advice}
        ${alt}
        ${endo}${copies}</div>
      <div class="needside">${buildPrice(r.slug)}${buy}
        ${drop}</div></div>`;
}
function buildCard(b) {  // an open build: rename, save, copy; every piece with what you have and what it costs
  const rep = S.buildData?.build?.id === b.id ? S.buildData : null;  // the coach's report on it, once loaded
  const isGoal = (S.st.player.goals || []).some(g => g.build === b.id);
  const [label, cls] = SOURCE_LABEL[buildSource(b)];
  const date = b.edited ? ` · changed ${esc(shortDate(b.edited))}`
    : b.added ? ` · saved ${esc(shortDate(b.added))}` : '';
  const from = b.from ? ` · from ${esc(b.from)}` : '';
  const site = b.url && /overframe\.gg/.test(b.url) ? 'open on Overframe' : 'open the source';
  const link = b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener">${icon('ext')} ${site}</a>` : '';
  const endo = rep?.endo ? ` · ${rep.endo.toLocaleString()} Endo still to spend` : '';
  const ready = rep ? `<b>${rep.ready} of ${rep.total}</b> ready${endo}` : 'Checking what you need…';
  const goal = `<button class="small ${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'build-goal'}"`
    + ` data-id="${b.id}">${icon('goal')} ${isGoal ? 'On your goals' : 'Make it a goal'}</button>`;
  const done = rep ? Math.round(rep.ready / Math.max(rep.total, 1) * 100) : 0;
  const parts = rep ? `<div class="bar" style="margin:12px 0 4px"><i style="--p:${done}%"></i></div>`
    + rep.rows.map(r => needRow(r, b)).join('') : '<div class="skeleton" style="height:140px;margin-top:12px"></div>';
  const incarnon = rep?.incarnon ? `<hr class="sep">${incarnonBlock(rep.incarnon)}` : '';
  return `<div class="card reveal" style="--i:1">
    <div class="row between top" style="gap:12px">
      <button class="linkbtn tiny" data-act="build-close">‹ My builds</button>
      <span class="tag ${cls}">${label}</span></div>
    <div class="row wrap" style="gap:8px;margin-top:8px"><input class="bname" type="text" maxlength="60"
      value="${esc(S.bname ?? b.name)}" data-input="bname" aria-label="Build name" title="Rename it, then press Save">
      <button class="primary" data-act="build-save" data-id="${b.id}">${icon('check')} Save</button>
      <button data-act="build-copy" data-id="${b.id}" title="Keep this one and change a copy">
        ${icon('copy')} Save a copy</button></div>
    <div class="tiny dim" style="margin-top:8px"><span class="good">${icon('check')} In My builds</span>
      · ${esc(b.item)}${date}${from}${link}</div>
    <div class="row between wrap" style="margin-top:10px;gap:10px"><div class="small">${ready}</div>
      <div class="row wrap">${goal}
        <button class="small" data-act="fb-find" data-name="${esc(b.item)}">
          ${icon('search')} Other builds for ${esc(b.item)}</button></div></div>
    ${parts}
    ${incarnon}
    <hr class="sep"><div class="row wrap">
      <div class="bigsearch" style="flex:1;min-width:220px">${icon('search')}<input id="modq"
        type="search" autocomplete="off"
        placeholder="Add a mod or arcane" value="${esc(S.modq || '')}" data-input="modq"><div id="modsug"></div></div>
      <label class="row small">Forma <input type="number" min="0" max="20" value="${b.forma || 0}"
        data-act="build-forma"
        data-id="${b.id}" style="width:64px"></label>
      <span class="row small"><button class="switch ${b.reactor ? 'on' : ''}" data-act="build-reactor" data-id="${b.id}"
        aria-label="Needs an Orokin Reactor or Catalyst"></button> Reactor or Catalyst</span></div>
    <div class="row between" style="margin-top:12px"><span class="tiny dim">Changes save as you make them.
      Prices are the
      cheapest in-game seller on warframe.market (unranked for mods).</span>
      <button class="small ghost" data-act="build-remove" data-id="${b.id}">
        ${icon('trash')} Delete build</button></div></div>`;
}
function openBuild(id) {
  S.buildOpen = id;
  S.buildData = null;
  S.modq = '';
  S.bname = null;
  loadBuild(id);  // before the redraw, whose AFTER.builds would otherwise start a second load
  if (S.view !== 'builds') {
    go('builds');
  } else {
    S.last = '';
    render();
  }
}
const PRICING = new Set();  // prices already asked of the coach and still on their way
function loadBuild(id) {  // the coach's report on a build, then the prices of what it needs
  S.buildLoading = id;
  api.get(`/api/build?id=${encodeURIComponent(id)}`).then(d => {
    S.buildLoading = null;
    if (S.buildOpen !== id) return;
    S.buildData = d;
    S.last = '';
    render();
    const want = [...new Set(d.rows.flatMap(r => [r.slug, r.alt?.slug]))]
      .filter(s => s && !(s in S.prices) && !PRICING.has(s));  // not known yet, and not asked for already
    if (!want.length) return;
    want.forEach(s => PRICING.add(s));
    api.get(`/api/prices?slugs=${want.map(encodeURIComponent).join(',')}`)
      .then(p => {
        Object.assign(S.prices, p);
        S.last = '';
        render();
      })
      .catch(() => { })
      .finally(() => want.forEach(s => PRICING.delete(s)));
  }).catch(e => {
    S.buildLoading = null;
    toast(e.message, 'error');
  });
}
function editBuild(id, change) {  // change a copy of the saved build, save it, and reload its report
  const b = (S.st.player.builds || []).find(x => x.id === id);
  if (!b) return;
  const nb = JSON.parse(JSON.stringify(b));
  change(nb);
  return player({ op: 'build_save', build: nb }).then(() => loadBuild(id));
}
function savedBuild(r, name) {
  if (!r?.id) return;
  toast(`Saved to My builds: ${name}`, 'good');
  openBuild(r.id);
}
function newBuild(name) {  // an empty build for this item
  const title = `${name}: my build`;
  player({ op: 'build_save', build: { item: name, name: title, source: 'mine' } }).then(r => {
    S.planq = '';
    savedBuild(r, title);
  });
}
function trackLoadout(name) {  // save a piece of your last loadout as a build, "Wisp (my loadout)"
  const it = (S.st.loadout?.items || []).find(i => i.name === name);
  if (!it) return;
  const title = `${it.name} (my loadout)`;
  const have = [it.name, ...it.mods, ...it.arcanes];  // you have what you just used
  const build = { item: it.name, name: title, mods: it.mods, arcanes: it.arcanes, have, source: 'loadout' };
  player({ op: 'build_save', build }).then(r => savedBuild(r, title));
}
// ----- Settings -----
// Every setting saves the moment it changes (data-act="set" posts it to the coach), and the page follows at once.
function settingRow(label, desc, control) {  // a label, an optional line under it, and its control on the right
  const note = desc ? `<div class="d">${desc}</div>` : '';
  return `<div class="setting"><div><div>${label}</div>${note}</div>${control}</div>`;
}
function sw(key, on, label, desc, sub) {  // an on/off switch; sub names a key inside the setting (hud.enabled)
  const subKey = sub ? `data-sub="${sub}"` : '';
  const button = `<button class="switch ${on ? 'on' : ''}" data-act="set" data-key="${key}" ${subKey}`
    + ` data-value="${on ? 'false' : 'true'}" aria-label="${esc(label)}"></button>`;
  return settingRow(label, desc, button);
}
function segSet(key, cur, opts, sub) {  // a row of choices with the current one lit
  const choice = ([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="set" data-key="${key}"`
    + ` ${sub ? `data-sub="${sub}"` : ''} data-value="${v}">${l}</button>`;
  return `<div class="seg">${opts.map(choice).join('')}</div>`;
}
const MOTIONS = [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']];
const DENSITIES = [['comfortable', 'Comfortable'], ['compact', 'Compact']];
const NEXT_COUNTS = [[5, '5'], [10, '10'], [15, '15'], [20, '20']];
const START_VIEWS = [
  ['coach', 'Coach'], ['today', 'Today'], ['guides', 'Guides'],
  ['find', 'Find'], ['progress', 'Progress'], ['world', 'World'],
];
const PLATFORMS = [['pc', 'PC'], ['ps4', 'PlayStation'], ['xbox', 'Xbox'], ['switch', 'Switch'], ['mobile', 'Mobile']];
const HUD_SIZES = [[0.85, 'Small'], [1, 'Normal'], [1.2, 'Large'], [1.4, 'Huge']];
const FADES = [['fast', 'Fast'], ['normal', 'Normal'], ['slow', 'Slow']];
const FKEYS = ['F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11'].map(k => [k, k]);
function lookCard(s) {
  const themeAccent = (THEMES.find(t => t[0] === s.theme) || THEMES[0])[2];
  const swatch = ([id, label, a, b]) => `<button class="swatch ${s.theme === id ? 'on' : ''}"`
    + ` style="background:linear-gradient(135deg,${b},${a})" data-act="set" data-key="theme" data-value="${id}"`
    + ` title="${label}"><span>${label}</span></button>`;
  const reset = s.accent
    ? '<button class="small ghost" data-act="set" data-key="accent" data-value="null">Reset</button>' : '';
  const accent = `<span class="row"><input type="color" id="accent" value="${esc(s.accent || themeAccent)}"`
    + ' data-act="accent"'
    + ` aria-label="Accent color">${reset}</span>`;
  const size = `<input type="range" min="0.8" max="1.4" step="0.05" value="${s.scale}" data-act="scale"`
    + ' aria-label="Text size"'
    + ' style="width:180px">';
  return `<div class="card reveal" style="--i:1"><h3>Look</h3>
      <div class="setting" style="grid-template-columns:1fr">
        <div class="swatches">${THEMES.map(swatch).join('')}</div></div>
      ${settingRow('Accent color', 'Override the theme\'s main color.', accent)}
      ${settingRow('Motion', 'Full animations, gentle fades only, or none.', segSet('motion', s.motion, MOTIONS))}
      ${settingRow('Density', '', segSet('density', s.density, DENSITIES))}
      ${settingRow('Text size', `${Math.round(s.scale * 100)}%`, size)}
      ${sw('glass', s.glass, 'Glass panels', 'Frosted, see-through cards.')}
      ${sw('particles', s.particles, 'Floating particles', 'Drifting motes in the background.')}
      ${sw('images', s.images, 'Item pictures', 'Loads item art from cdn.warframestat.us and warframe.market.')}
      ${sw('clock24', s.clock24, '24-hour clock')}
    </div>`;
}
function coachCard(s) {
  const avoid = new Set(s.avoid || []);
  const focus = ([k, v]) => `<button class="choice ${s.focus === k ? 'on' : ''}" data-act="set" data-key="focus"`
    + ` data-value="${k}"><b>${v[0]}</b><span>${v[1]}</span></button>`;
  const avoidButton = ([k, l]) => `<button class="small ${avoid.has(k) ? 'primary' : ''}" data-act="avoid"`
    + ` data-value="${k}">${esc(l)}</button>`;
  const minutes = `<input type="number" min="10" max="600" step="5" value="${s.session_minutes}" data-act="session"`
    + ` aria-label="Session length in minutes" style="width:90px" ${s.session_unlimited ? 'disabled' : ''}>`;
  const noLimit = 'Plan your top steps without a clock, and long quests aren\'t marked down. Same as "No limit" on the '
    + 'Coach page.';
  return `<div class="card reveal" style="--i:2"><h3>Coach</h3>
      <div class="setting" style="grid-template-columns:1fr">
        <div><div>Focus</div><div class="d">What the coach ranks first.</div></div>
        <div class="grid g2" style="margin-top:10px">${Object.entries(FOCUS).map(focus).join('')}</div></div>
      ${settingRow('Session length', 'The plan on the Coach page fills this much time.', minutes)}
      ${sw('session_unlimited', !!s.session_unlimited, 'No session time limit', noLimit)}
      <div class="setting" style="grid-template-columns:1fr">
        <div><div>Never suggest</div><div class="d">Activities you don't want to hear about.</div></div>
        <div class="row wrap" style="margin-top:8px">${AVOID.map(avoidButton).join('')}</div></div>
      ${sw('spoilers', s.spoilers, 'Show story spoilers', 'Show what late quests unlock before you play them.')}
      ${settingRow('Up next', 'How many steps the Coach page lists.',
    segSet('next_count', s.next_count || 10, NEXT_COUNTS))}
      ${settingRow('Open on', 'The page the coach window starts on.',
    segSet('start_view', s.start_view || 'coach', START_VIEWS))}
    </div>`;
}
function dataCard(s) {
  const updated = S.st.game.updated ? `Updated ${timeOf(S.st.game.updated, true)}` : 'Loading…';
  const refresh = `<button class="small" data-act="refresh" data-what="game">${icon('refresh')} Refresh now</button>`;
  const tour = `<button class="small" data-act="tour">${icon('play')} Take the tour</button>`;
  const resetWhat = 'Clears ticks, goals, guide steps, your Mastery Rank and unlock switches. Settings, builds and '
    + 'your price watchlist stay.';
  return `<div class="card reveal" style="--i:4"><h3>Market and data</h3>
      ${settingRow('Platform', '', segSet('platform', s.platform, PLATFORMS))}
      ${sw('crossplay', s.crossplay, 'Include cross-play traders')}
      ${sw('read_log', s.read_log, 'Read the game log (EE.log)',
    'Your name, quests, location and the relic reward screen come from it.')}
      ${sw('notify', s.notify?.watch, 'Price alerts', '', 'watch')}
      ${settingRow('Game data', updated, refresh)}
      ${settingRow('Hidden suggestions', 'Bring back everything you snoozed or hid.',
    '<button class="small" data-act="undismiss">Show again</button>')}
      ${settingRow('Run setup again', '', '<button class="small" data-act="onboarding">Open setup</button>')}
      ${settingRow('Quick tour', 'One minute around every page, the HUD and the hotkeys.', tour)}
      ${settingRow('Reset my progress', resetWhat, '<button class="small" data-act="reset">Reset…</button>')}
    </div>`;
}
function hudCard(s) {
  const h = s.hud || {};
  const background = `<input type="range" min="0.3" max="1" step="0.02" value="${h.opacity ?? .94}" data-act="hudop"`
    + ' aria-label="HUD background" style="width:180px">';
  const keyRow = (label, name, title = '') => `<div class="setting"><div></div><span class="row small"${title}>`
    + `${label} ${segSet('hotkeys', key(name), FKEYS, name)}</span></div>`;
  const taken = (S.st.hotkeysTaken || []).filter(k => Object.values(s.hotkeys || {}).includes(k))
    .map(k => `<div class="nodechip warnchip">${icon('bell')} ${esc(k)} is also used by another program (an overlay or
      recorder?), so pressing it may do two things. Pick another key above.</div>`).join('');
  return `<div class="card reveal" style="--i:3"><h3>In-game HUD</h3>
      <div class="dim small">A small see-through overlay with your next step, timers, relic prices on the reward
        screen and star chart node info. It shows only while Warframe or the coach is in front, never takes clicks,
        and fades when your mouse is over it. Warframe must run in Borderless Fullscreen.</div>
      <div class="row wrap" style="margin:10px 0 4px">
        <button class="small" data-act="hud-move">${icon('map')} Move the HUD</button>
        <button class="small ghost" data-act="hud-window">
          ${icon('ext')} Open it as a window (second screen)</button></div>
      ${sw('hud', h.enabled, 'Show the HUD', '', 'enabled')}
      ${sw('hud', h.top, 'Always on top', '', 'top')}
      ${settingRow('Background', `${Math.round((h.opacity ?? .94) * 100)}% solid`, background)}
      ${sw('hud', h.next, 'Next step', '', 'next')}
      ${sw('hud', h.timers, 'Timers', '', 'timers')}
      ${sw('hud', h.checklist, 'Daily checklist count', '', 'checklist')}
      ${sw('hud', h.tips !== false, 'Why it matters (tip line)', '', 'tips')}
      ${sw('hud', h.location, 'Where you are', '', 'location')}
      ${sw('hud', h.rewards, 'Relic prices on the reward screen', '', 'rewards')}
      ${sw('hud', h.hover, 'Node info when you hover the star chart', '', 'hover')}
      ${sw('hud', h.keys !== false, 'Hotkey reminder', 'A line at the bottom of the HUD with your keys.', 'keys')}
      ${settingRow('HUD size', 'Bigger for 4K or across the room, smaller to keep it out of the way.',
    segSet('hud', h.size ?? 1, HUD_SIZES, 'size'))}
      ${settingRow('Fade speed', 'How quickly the HUD fades in and out.',
    segSet('hud', h.fade || 'normal', FADES, 'fade'))}
      ${sw('hud', h.peek !== false, 'See-through under the mouse',
    'It fades almost clear while your mouse is over it.', 'peek')}
      ${settingRow('Hotkeys', 'Work only while Warframe or the coach is in front. Picking a key another action '
    + 'uses swaps the two.', `<span class="row small">HUD ${segSet('hotkeys', key('hud'), FKEYS, 'hud')}</span>`)}
      ${keyRow('Coach', 'panel')}
      ${keyRow('Where to go', 'route')}
      ${keyRow('Copy deal', 'copy', ' title="When a price alert hits, this copies the seller\'s whisper"')}
      ${taken}
    </div>`;
}
function travelCard(s) {  // the user's own copy only: published builds have no travel macro (S.st.travel.available)
  const t = S.st.travel;
  if (!t?.available) return '';
  const ran = t.last?.result === 'ok' ? 'landed on the right node' : esc(t.last?.result);
  const result = t.last?.result ? ` · ${ran}` : '';
  const last = t.last ? `<div class="tiny dim">Last run: ${esc(t.last.name)} (${esc(t.last.planet)}) ready in
      ${t.last.seconds}s (not counting your click)${result}</div>` : '';
  const go = 'From your Orbiter: opens Navigation (or POM-2 PC and Tau for Höllvania and the Dark Refractory), '
    + 'switches to the Railjack or Duviri chart when needed and waits on the right planet or region. You click it; '
    + 'it puts you on the node. Move away to stop it.';
  const start = 'After your planet click, it clicks a star chart node too; the game gives you a few seconds to cancel. '
    + 'Railjack, Duviri and Höllvania spots are only pointed at.';
  const mapped = `${esc((t.planets || []).join(', ') || 'none yet')}. The Tau system's chart opens after the Tau quest:
      until it's mapped, the HUD gives directions.`;
  const tryIt = '<button class="small" data-act="travel-test"'
    + ' title="Opens Navigation now and goes to your next step\'s node">'
    + `${icon('play')} Try it</button>`;
  return `<div class="card reveal" style="--i:4"><h3>${icon('route')} Travel macro</h3>
      <div class="nodechip warnchip">${icon('bell')} This one presses keys and moves the mouse in the game for you. DE's
        rules forbid automation that interacts with the game "in any way", so it's off unless you turn it on, and any
        risk to your account is yours.</div>
      ${sw('travel', s.travel?.enabled, `Take me there with ${esc(key('route'))}`, go, 'enabled')}
      ${sw('travel', s.travel?.start, 'Also start the mission', start, 'start')}
      ${settingRow('Star chart mapped', mapped, tryIt)}
      ${last}
    </div>`;
}
function appCard(s) {
  const st = S.st, u = st.update;
  const shortcuts = `<button class="small" data-act="shortcuts">${icon('pin')} Add shortcuts</button>`;
  const startup = `<button class="switch ${st.startup ? 'on' : ''}" data-act="startup"`
    + ` data-value="${st.startup ? 0 : 1}"`
    + ' aria-label="Start with Windows"></button>';
  const restart = u?.state === 'ready'
    ? `<button class="small primary" data-act="update-restart">${icon('refresh')} Restart to update</button>` : '';
  const check = u?.off ? '' : `<button class="small" data-act="update-check">${icon('refresh')} Check now</button>`;
  const notify = st.settings.notify || {};
  return `<div class="card reveal" style="--i:5"><h3>App and updates</h3>
      ${settingRow('Desktop and Start menu', 'Start the coach like any app: no console window.', shortcuts)}
      ${settingRow('Start with Windows',
    `Waits quietly in the tray; ${key('panel')} or the tray icon opens it.`, startup)}
      <div class="setting"><div><div>Updates</div><div class="d">${esc(updateText(u))}</div></div>
        <span class="row">${restart}${check}</span></div>
      ${sw('frameless', s.frameless !== false, 'Borderless window',
    'No Windows title bar or border. Drag the top bar to move it and the bottom-right corner to resize it.')}
      ${sw('notify', notify.baro !== false, "Tell me when Baro Ki'Teer arrives", '', 'baro')}
      ${sw('notify', notify.quests !== false, 'Tell me when a quest is done', 'Read from your game log: your next step '
    + 'moves on by itself. "I finished it" still works.', 'quests')}
      ${sw('notify', notify.resets !== false, 'Daily and weekly reset reminders',
    'A note in the coach and the HUD when the dailies (00:00 UTC) or weeklies (Monday) reset.', 'resets')}
      <p class="small dim">Version ${esc(st.app)}. Updates are signed by the publisher and checked file by file before
        they're used.</p>
    </div>`;
}
function aboutCard() {  // what the coach reads, and what it never does
  const keys = S.st.travel?.available ? 'It presses keys for you only if you turn on the travel macro.'
    : 'It never presses keys or clicks for you.';
  return `<div class="card reveal" style="--i:6"><h3>About and safety</h3><p class="small muted">The Tenno Collective
      ${esc(S.st.app)}. It only reads the EE.log text file the game writes, plus public data: DE's world state (via
      warframestat.us), community item and drop-table data (WFCD) and warframe.market's public prices. It never reads
      game memory or network traffic and never changes game files. ${keys} DE's rule: third-party tools are used at your
      own risk.</p>
      <p class="small dim">This product isn't affiliated with or endorsed by Digital Extremes. Warframe is a
        trademark of Digital Extremes Ltd.</p>
      <p class="small muted">Questions, bugs or ideas? The Tenno Collective's Discord has help, bug reports,
        suggestions, LFG and update news.</p>
      <span class="row wrap"><a class="btn small" href="${DISCORD}" target="_blank" rel="noopener">
        ${icon('chat')} Join the Discord</a>`
    + `<button class="small" data-act="restart">${icon('refresh')} Restart the coach</button>`
    + `<button class="small" data-act="quit">${icon('x')} Quit the coach</button></span></div>`;
}
VIEW_RENDER.settings = () => {
  const s = S.st.settings;
  return `<div class="pagehead"><div><h1>Settings</h1><p>Make it yours. Changes apply instantly.</p></div></div>
  <div class="cols even"><div class="stack">
    ${lookCard(s)}
    ${coachCard(s)}
    ${dataCard(s)}
  </div><div class="stack">
    ${hudCard(s)}
    ${travelCard(s)}
    ${appCard(s)}
    ${aboutCard()}
  </div></div>`;
};

function updateText(u) {  // the update line in Settings
  if (!u) return '';
  if (u.off) return u.off;
  const text = {
    idle: 'Checks automatically every few hours.',
    checking: 'Checking…',
    downloading: `Downloading ${u.version}…`,
    ready: `Version ${u.version} is ready: restart to use it.`,
    'up-to-date': 'You have the latest version.',
    error: `Last check failed: ${u.error || ''}`,
  };
  return text[u.state] || '';
}

// ---------------- HUD ----------------
// The same page opened with ?hud=1 draws only this small box: your next step, today's count, timers and hotkeys.
// The coach's Tk window shows it over the game; relic prices and alerts come in as short-lived panels (hudPanel).
const LOGO = '<svg viewBox="0 0 64 64" class="logo"><path d="M32 4 58 20v24L32 60 6 44V20z"/>'
  + '<path class="core" d="M32 16 46 24v16l-14 8-14-8V24z"/></svg>';
function renderHud() {
  const st = S.st, h = st.settings.hud || {}, c = st.next.find(x => x.kind !== 'info') || st.next[0];
  document.title = 'The Tenno Collective HUD';
  const daily = st.tasks.filter(t => (t.period === 'daily' || t.period === 'sortie') && !t.locked);
  const done = daily.filter(t => t.done).length;
  const w = st.world || {};
  const timers = [
    ['Daily', st.tasks.find(t => t.period === 'daily')?.resets],
    ['Weekly', st.tasks.find(t => t.period === 'weekly')?.resets],
    ['Sortie', w.sortie?.expiry],
    [w.baro?.active ? 'Baro leaves' : null, w.baro?.expiry],
  ].filter(t => t[0] && t[1]);
  const panels = Object.values(S.hudPanels).filter(p => p.until > Date.now()).map(p => p.html).join('');
  const next = h.next !== false && c
    ? `<div class="hudnext"><b>${esc(c.title)}</b>`
      + `<span>${esc(c.steps?.find(Boolean) || c.why || '')}</span></div>` : '';
  const pct = daily.length ? Math.round(done / daily.length * 100) : 0;
  const checklist = h.checklist !== false ? '<div class="row small"><span class="dim">Today</span>'
    + `<div class="bar" style="flex:1"><i style="--p:${pct}%"></i></div>`
    + `<span class="dim">${done}/${daily.length}</span></div>` : '';
  const chip = ([l, iso]) => `<span class="chip">${l} ${until(iso)}</span>`;
  const chips = h.timers !== false ? `<div class="hudtimers">${timers.map(chip).join('')}</div>` : '';
  const keys = h.keys !== false ? `<div class="hudkeys">${esc(key('route'))} where to go · ${esc(key('hud'))} hide HUD`
    + ` · ${esc(key('panel'))} coach</div>` : '';
  const html = `<div class="hudbox">
    <div class="hudbar" id="hudgrip">${LOGO}
      <span class="t">${h.location && st.log?.place ? esc(st.log.place) : 'The Tenno Collective'}</span>
      <button data-act="hud-open" title="Open the coach (${esc(key('panel'))})">${icon('ext')}</button></div>
    ${panels}
    ${next}
    ${checklist}
    ${chips}
    ${keys}
  </div>`;
  const box = $('#hud');
  box.hidden = false;
  if (box.dataset.h !== html) {  // redraw only on change: the countdowns tick by themselves
    box.innerHTML = html;
    box.dataset.h = html;
    tick();
  }
}
function hudPanel(key, html, seconds) {  // show a panel in the HUD for a few seconds (a relic's prices, a price alert)
  S.hudPanels[key] = { html, until: Date.now() + seconds * 1000 };
  render();
  setTimeout(render, seconds * 1000 + 50);
}
// ---------------- search palette (Ctrl+K) ----------------
function closeOverlay() {
  const o = $('#overlay');
  o.hidden = true;
  o.innerHTML = '';
}
function paletteActions() {  // what the palette lists before you type: pages, guides, actions, builds, themes, focuses
  const st = S.st;
  const newest = (a, c) => (c.edited || c.added || '').localeCompare(a.edited || a.added || '');
  const builds = [...(st.player.builds || [])].sort(newest);
  const buildsTab = btab => () => go('builds', { btab, buildOpen: null, fbName: null });
  return [
    ...VIEWS.map(v => ({ label: `Go to ${v.label}`, k: v.key, run: () => go(v.id), ic: v.icon })),
    ...st.guides.map(g => ({
      label: `Guide: ${g.title}`, run: () => go('guides', { guide: g.id, guideData: null }), ic: 'book',
    })),
    { label: 'Show or hide the HUD', k: key('hud'), run: () => api.post('/api/window', { action: 'hud' }), ic: 'hud' },
    { label: 'Where do I go? (directions on the HUD)', k: key('route'), run: () => ACT.route(), ic: 'route' },
    { label: 'Refresh world state', run: () => api.post('/api/refresh', { what: 'world' }), ic: 'refresh' },
    { label: 'Take the quick tour', run: () => startTour(), ic: 'play' },
    ...builds.map(b => ({ label: `Build: ${b.name}`, kind: b.item, run: () => openBuild(b.id), ic: 'build' })),
    { label: 'Find a build for any Warframe or weapon', run: buildsTab('new'), ic: 'search' },
    { label: 'Import a build from Overframe', run: buildsTab('import'), ic: 'copy' },
    { label: 'Riven helper: grade and price a riven', run: () => go('market', { mtab: 'rivens' }), ic: 'star' },
    { label: 'Relic helper: price a relic\'s rewards', run: () => go('market', { mtab: 'items' }), ic: 'coin' },
    ...THEMES.map(t => ({ label: `Theme: ${t[1]}`, run: () => setSetting({ theme: t[0] }), ic: 'spark' })),
    ...Object.entries(FOCUS).map(([k, v]) => ({
      label: `Focus: ${v[0]}`, run: () => setSetting({ focus: k }), ic: 'target',
    })),
  ];
}
// the first two Warframes or weapons in the answer also offer their builds
const searchHits = hits => hits.slice(0, 10).flatMap((h, i) => {
  const hit = { label: h.name, kind: h.kind, ic: 'target', run: () => openFind(h.name) };
  if (i >= 2 || !BUILDABLE.includes(h.kind)) return [hit];
  return [hit, { label: `Builds for ${h.name}`, kind: 'Builds', ic: 'build', run: () => findBuilds(h.name) }];
});
function paletteRow(it, i, sel) {  // a result: icon and name, then its hotkey or what kind of thing it is
  const side = it.k ? `<kbd class="k">${esc(it.k)}</kbd>` : it.kind ? `<span class="k tag">${esc(it.kind)}</span>` : '';
  const name = `${icon(it.ic || 'dot')} ${esc(it.label)}${side}`;
  return `<button class="res ${i === sel ? 'sel' : ''}" data-i="${i}">${name}</button>`;
}
function openPalette() {
  const o = $('#overlay');
  o.hidden = false;
  o.innerHTML = '<div class="dialog palette" role="dialog" aria-label="Search">'
    + '<input id="palq" placeholder="Search items, guides, pages and actions…" autocomplete="off">'
    + '<div class="results" id="palres"></div></div>';
  const input = $('#palq');
  input.focus();
  let sel = 0, items = [], timer;
  const draw = () => {
    $('#palres').innerHTML = items.length ? items.map((it, i) => paletteRow(it, i, sel)).join('')
      : '<div class="empty small">No matches.</div>';
    $('.res.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const q = input.value.trim().toLowerCase();
    items = paletteActions().filter(x => !q || x.label.toLowerCase().includes(q)).slice(0, q ? 8 : 12);
    sel = 0;
    draw();
    clearTimeout(timer);
    if (q.length < 2) return;
    timer = setTimeout(async () => {  // after a short pause, add matching items from the game data
      const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
      if (!input.isConnected || input.value.trim().toLowerCase() !== q) return;  // closed, or you typed on meanwhile
      items = [...items, ...searchHits(hits)];
      draw();
    }, 160);
  };
  const pick = i => {
    closeOverlay();
    items[i].run();
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[sel]) pick(sel);
  });
  $('#palres').addEventListener('click', e => {
    const b = e.target.closest('.res');
    if (b) pick(+b.dataset.i);
  });
  update();
}

// ---------------- first-run setup ----------------
// Four short pages the first time the coach opens. S.onb is the page you're on; render() redraws it when your
// choices come back from the coach.
const ONB_FLAGS = [
  ['steel_path', 'I unlocked the Steel Path'],
  ['arbitrations', 'I unlocked Arbitrations'],
  ['clan', "I'm in a clan"],
];
function onbWelcome(st) {  // what the coach reads and what it never does
  const never = st.travel?.available
    ? 'Read game memory or network traffic, change game files, or play for you. It only presses keys if you switch on '
      + 'the travel macro in Settings.'
    : 'Read game memory or network traffic, change game files, press keys or click for you, or play for you.';
  return `<h2>Welcome to The Tenno Collective</h2><p class="muted">It always tells you what to do next, based on your
      progress, your goals and today's world state.</p>
      <div class="card flat small" style="margin-top:14px"><b>What it reads</b><ul class="muted">
        <li>Your game log (EE.log): name, quests the game checks, Mastery band, where you are, your loadout, the relic
          reward screen.</li>
        <li>Steam's achievement file for Warframe, on your PC: your Mastery Rank and achievements.</li>
        <li>Public data: world state, item data, drop tables, warframe.market prices.</li></ul>
      <b>What it never does</b><ul class="muted"><li>${never}</li></ul>
      <span class="dim">DE's rule: third-party tools are used at your own risk.</span></div>`;
}
function onbProgress(st) {  // what the log and Steam say about you, and the unlocks only you know
  const v = st.view, log = st.log || {};
  const name = log.name ? ` for <b>${esc(log.name)}</b>` : '';
  const found = log.found ? `Found your log${name}.`
    : 'No game log yet: start Warframe once and the coach fills this in.';
  const mr = v.mr_source === 'steam' ? ` Your Steam achievements say Mastery Rank ${v.mr}.`
    : v.mr_band ? ` Your Mastery icon says rank ${v.mr_band[0]}-${v.mr_band[1]}.` : '';
  const mrInput = `<input id="onbmr" type="number" min="0" max="40" value="${st.player.mr ?? (v.mr_known ? v.mr : '')}"`
    + ' style="width:90px" data-act="mr">';
  const flag = ([k, l]) => `<div class="setting"><div>${l}</div><button class="switch ${v.flags[k] ? 'on' : ''}"`
    + ` data-act="flag" data-id="${k}" data-value="${v.flags[k] ? 0 : 1}" aria-label="${esc(l)}"></button></div>`;
  return `<h2>Your progress</h2><p class="muted">${found}
      ${mr}</p>
      <div class="setting"><div>Mastery Rank</div>${mrInput}</div>
      ${ONB_FLAGS.map(flag).join('')}
      <p class="small dim">Quests your log shows are already ticked. Fix anything on the Progress page later.</p>`;
}
function onbFocus(st) {
  const choice = ([k, f]) => `<button class="choice ${st.settings.focus === k ? 'on' : ''}" data-act="set"`
    + ` data-key="focus" data-value="${k}"><b>${f[0]}</b><span>${f[1]}</span></button>`;
  return `<h2>What do you want?</h2><p class="muted">Pick a focus. You can change it any time from the Coach page.</p>
      <div class="grid g2" style="margin-top:12px">${Object.entries(FOCUS).map(choice).join('')}</div>`;
}
function onbLook(st) {  // theme, motion, shortcuts, start with Windows, and the hotkeys
  const swatch = ([id, label, a, b]) => `<button class="swatch ${st.settings.theme === id ? 'on' : ''}"`
    + ` style="background:linear-gradient(135deg,${b},${a})" data-act="set" data-key="theme" data-value="${id}">`
    + `<span>${label}</span></button>`;
  const startup = `<button class="switch ${st.startup ? 'on' : ''}" data-act="startup"`
    + ` data-value="${st.startup ? 0 : 1}" aria-label="Start with Windows"></button>`;
  return `<h2>Make it yours</h2><div class="swatches" style="margin:14px 0">${THEMES.map(swatch).join('')}</div>
      <div class="setting"><div>Motion</div>${segSet('motion', st.settings.motion, MOTIONS)}</div>
      <div class="setting"><div><div>Desktop and Start menu</div>
        <div class="d">Start the coach like any other app.</div></div>
        <button class="small" data-act="shortcuts">${icon('pin')} Add shortcuts</button></div>
      <div class="setting"><div><div>Start with Windows</div>
        <div class="d">Waits quietly in the tray until you play.</div></div>${startup}</div>
      <p class="small dim">In game: <kbd>${key('hud')}</kbd> shows or hides the HUD, <kbd>${key('route')}</kbd> puts
        directions to your next step on it and <kbd>${key('panel')}</kbd> brings up this window. <kbd>Ctrl K</kbd>
        searches everything.</p>`;
}
const ONB_STEPS = [onbWelcome, onbProgress, onbFocus, onbLook];
function showOnboarding() {
  const o = $('#overlay');
  const draw = () => {
    if (!$('.onb', o)) {
      o.hidden = false;
      o.innerHTML = '<div class="dialog wide"><div class="onb"></div></div>';
    }
    const dots = ONB_STEPS.map((_, i) => `<i class="${i <= S.onb ? 'on' : ''}"></i>`).join('');
    const last = S.onb === ONB_STEPS.length - 1;
    const html = `<div class="dots">${dots}</div>${ONB_STEPS[S.onb](S.st)}
      <div class="foot"><button class="ghost" data-act="onb-prev" ${S.onb ? '' : 'disabled'}>Back</button>`
      + `<button class="primary" data-act="onb-next">${last ? 'Start coaching' : 'Next'}</button></div>`;
    const box = $('.onb', o);
    if (box.dataset.h === html) return;  // redraw only on change
    const fields = () => [...box.querySelectorAll('button, input')];
    const at = box.dataset.page === String(S.onb) ? fields().indexOf(document.activeElement) : -1;
    box.innerHTML = html;
    box.dataset.h = html;
    box.dataset.page = S.onb;
    if (at >= 0) fields()[at]?.focus();  // a switch you pressed on this page keeps the keyboard focus
  };
  S.onbDraw = draw;
  S.onbSteps = ONB_STEPS.length;
  draw();
}

// ---------------- update prompt ----------------
function showUpdatePrompt(u) {  // a downloaded, signature-checked update asks once per version
  S.updAsked = u.version;
  const o = $('#overlay');
  o.hidden = false;
  const notes = (u.notes || []).length
    ? `<ul class="small muted">${u.notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
  o.innerHTML = `<div class="dialog" role="dialog" aria-label="Update ready"><div class="upd">
    <h2>${icon('refresh')} Update ${esc(u.version)} is ready</h2>
    <p class="muted">Downloaded and checked against the publisher's signature, so it's the real thing. Updating restarts
      the coach in a few seconds.</p>
    ${notes}
    <div class="foot"><button class="ghost" data-act="upd-later">Later</button>`
    + `<button class="primary" data-act="update-restart">${icon('refresh')} Update now</button></div>
  </div></div>`;
}

// ---------------- quick tour ----------------
// Each stop opens a page, rings one part of it (sel) and explains it. text may be a function for lines that depend on
// your settings.
const TOUR = [
  {
    view: 'coach', title: 'A one-minute tour',
    text: 'Every page, the in-game HUD and the hotkeys. Arrow keys or the buttons move through it; Esc ends it.',
  },
  {
    view: 'coach', sel: '.hero', title: 'Do this next',
    text: 'Your next step, why it matters and how to do it. “Where do I go?” puts directions on the in-game HUD, '
      + '“Later” hides it for 2 hours.',
  },
  {
    view: 'coach', sel: '.upnext', title: 'Up next',
    text: 'Click any of these to make it your next step. The HUD and the “where to go” key follow your pick.',
  },
  {
    view: 'coach', sel: '.hello .seg', title: 'Your focus',
    text: 'Tell the coach what you’re after (story, power, mastery, platinum, endgame…) and it re-ranks everything.',
  },
  {
    view: 'today', sel: '#view', title: 'Today',
    text: 'Every daily and weekly task you can do, with real reset times. Tick them off; the ticks clear themselves '
      + 'at reset.',
  },
  {
    view: 'guides', sel: '#view', title: 'Guides',
    text: 'Step-by-step farms. “Make this my goal” puts a guide at the top of your next steps and on the HUD.',
  },
  {
    view: 'find', sel: '.bigsearch', title: 'Find',
    text: 'Type any item, mod, Warframe or resource: where it drops, the best node, which relics, which vendor.',
  },
  {
    view: 'builds', sel: '#view', title: 'Builds',
    text: 'Your own library of builds: save what you used in your last mission, find builds for any Warframe or '
      + 'weapon, or import one from Overframe. Each build lists every mod and part you still need, where to farm it, '
      + 'its warframe.market price and a cheaper swap.',
  },
  {
    view: 'tiers', sel: '#view', title: 'Tier lists',
    text: 'Warframes, weapons and mods ranked from current tier lists. Make anything a goal, see how to farm it, or '
      + 'open it on warframe.market.',
  },
  {
    view: 'market', sel: '#view', title: 'Market',
    text: 'Live warframe.market prices: copy a whisper or a trade-chat line. The Rivens tab grades and prices a riven; '
      + 'the Relic helper prices a relic’s rewards on the HUD when you open it.',
  },
  {
    view: 'achievements', sel: '#view', title: 'Achievements',
    text: 'Your Steam achievements, easiest first, with how to get each one. Make any of them a goal.',
  },
  {
    view: 'progress', sel: '#view', title: 'Progress',
    text: 'Quests, unlocks and key gear. The coach fills in what your game log shows; your own ticks always win.',
  },
  {
    view: 'world', sel: '#view', title: 'World',
    text: 'Live sortie, Archon Hunt, Baro, fissures, Nightwave and open-world cycles. Pick a fissure tier to see which '
      + 'of its relics drop right now.',
  },
  {
    view: 'settings', sel: '#view', title: 'Settings',
    text: () => {
      const macro = S.st.travel?.available ? ', the travel macro' : '';
      return `Themes, HUD options, hotkeys${macro} and updates all live here.`;
    },
  },
  {
    view: 'coach', sel: '#top', title: 'Search and the window',
    text: 'Ctrl+K searches everything. Drag this bar to move the window and its bottom-right corner to resize it; – '
      + 'hides it, × closes it (the coach keeps running in the tray).',
  },
  {
    view: 'coach', title: 'In game',
    text: () => {
      const route = S.st.travel?.available
        ? ' (or takes you there if you turn on the travel macro in Settings)' : ' on the HUD';
      return `${key('panel')} opens or hides the coach, ${key('hud')} shows or hides the HUD, and `
        + `${key('route')} shows where to go${route}. The HUD also prices relic rewards and describes star chart `
        + 'nodes as you hover them.';
    },
  },
];
function startTour(i = 0) {
  closeOverlay();
  S.tour = i;
  S.noAnim = true;
  drawTour();
}
function endTour() {
  S.tour = null;
  S.noAnim = false;
  $("#tour")?.remove();
}
const TOUR_BOX = `<div class="spot none"></div><div class="bubble" role="dialog" style="left:calc(50% - 180px);top:40%">
      <div class="eyebrow"></div><h3></h3><p></p>
      <div class="foot"><button class="ghost small" data-act="tour-end">Skip</button><span class="row">`
  + '<button class="small" data-act="tour-prev">Back</button>'
  + '<button class="small primary" data-act="tour-next">Next</button>'
  + '</span></div></div>';
// One spotlight and one bubble for the whole tour: each step only changes their text and position, so they glide
// (CSS transitions) instead of being rebuilt, and pages switch instantly without their entrance animations.
function drawTour() {
  const t = TOUR[S.tour];
  if (!t) return endTour();
  if (S.view !== t.view) {
    if (t.view === 'guides') S.guide = null;
    S.view = t.view;
    S.last = '';
    if (location.hash !== `#${t.view}`) history.replaceState(null, '', `#${t.view}`);
    render(true);
    $('#view').scrollTop = 0;
  }
  let box = $('#tour');
  if (!box) {
    box = document.createElement('div');
    box.id = 'tour';
    box.innerHTML = TOUR_BOX;
    document.body.append(box);
  }
  const b = $('.bubble', box), spot = $('.spot', box);
  b.setAttribute('aria-label', t.title);
  $('.eyebrow', b).textContent = `${S.tour + 1} / ${TOUR.length}`;
  $('h3', b).textContent = t.title;
  $('p', b).textContent = typeof t.text === 'function' ? t.text() : t.text;
  $('[data-act="tour-prev"]', b).disabled = !S.tour;
  $('[data-act="tour-next"]', b).textContent = S.tour === TOUR.length - 1 ? 'Done' : 'Next';
  // ring the part this step is about, with 6px to spare
  const target = t.sel && $(t.sel);
  if (target && target.offsetHeight < innerHeight * .8) target.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = target?.getBoundingClientRect();  // reading it lays the new page out now
  if (r) {
    Object.assign(spot.style, {
      left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px`,
    });
  } else spot.removeAttribute('style');
  spot.classList.toggle('none', !r);
  // the bubble goes under the ring (above it if there's no room), inside a whole-page ring, or mid-screen
  const w = b.offsetWidth, h = b.offsetHeight;
  let x = innerWidth / 2 - w / 2, y = innerHeight / 2 - h / 2;
  if (r && r.height > innerHeight * .55) {
    x = r.right - w - 24;
    y = r.top + 24;
  } else if (r) {
    x = r.left;
    y = r.bottom + 16 + h < innerHeight ? r.bottom + 16 : r.top - 16 - h;
  }
  b.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, x))}px`;
  b.style.top = `${Math.max(12, Math.min(innerHeight - h - 12, y))}px`;
}
addEventListener('resize', () => { if (S.tour != null) drawTour(); });

// ---------------- search boxes (Find, Market, relics, builds) ----------------
// Each box asks the coach after a short pause in your typing, and drops the answer if you typed on meanwhile.
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
function suggestBox(target, items, onPick) {  // the list under a search box; onPick gets the item you click
  const box = $(target);
  if (!box) return;
  const status = it => it.kind || (it.vaulted ? 'vaulted' : it.vaulted === false ? 'farmable' : '');
  const row = (it, i) => `<button data-i="${i}">${esc(it.name)}<span class="tag">${esc(status(it))}</span></button>`;
  box.innerHTML = items.length ? `<div class="suggest">${items.map(row).join('')}</div>` : '';
  box.onclick = e => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    box.innerHTML = '';
    onPick(items[+b.dataset.i]);
  };
}
const NOTHING = () => { };
const findSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#findsug', [], NOTHING);
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view === 'find' && $('#findq')?.value === q) suggestBox('#findsug', hits, h => openFind(h.name));
}, 140);
const marketSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#msug', [], NOTHING);
  const hits = await api.get(`/api/market/search?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view !== 'market' || $('#mq')?.value !== q) return;
  const items = hits.map(h => ({  // an item renamed in the game shows its new name too
    ...h, name: h.aka ? `${h.name} (now ${h.aka})` : h.name, kind: h.ducats ? `${h.ducats}d` : '',
  }));
  suggestBox('#msug', items, h => openMarket(h.slug, h.name));
}, 160);
const planSuggest = debounce(async q => {  // Builds › New: only Warframes and weapons
  if (q.length < 2) return suggestBox('#plansug', [], NOTHING);
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}&kinds=${BUILDABLE.join(',')}`).catch(() => []);
  if (S.view !== 'builds' || $('#planq')?.value !== q) return;
  suggestBox('#plansug', hits.map(h => ({ ...h, kind: kindLabel(h.kind) })), h => findBuilds(h.name));
}, 140);
const modSuggest = debounce(async q => {  // adds a mod or arcane to the open build
  if (q.length < 2) return suggestBox('#modsug', [], NOTHING);
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}&kinds=Mod,Arcane`).catch(() => []);
  if (S.view !== 'builds' || $('#modq')?.value !== q) return;
  suggestBox('#modsug', hits, h => {
    S.modq = '';
    editBuild(S.buildOpen, b => {
      const list = h.kind === 'Arcane' ? 'arcanes' : 'mods';
      if (!b[list].includes(h.name)) b[list].push(h.name);
    });
  });
}, 140);
const relicSuggest = debounce(async q => {  // any length: an empty box lists every relic
  const hits = await api.get(`/api/relics?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view === 'market' && $('#relicq')?.value === q) suggestBox('#relicsug', hits, h => openRelic(h.name));
}, 160);
function openFind(name) {  // Find: where an item drops; the answer may come after you moved on
  S.findq = name;
  S.find = name;
  S.findData = null;
  go('find');
  api.get(`/api/info?name=${encodeURIComponent(name)}`).then(d => {
    if (S.find !== name) return;
    S.findData = d;
    S.last = '';
    render();
  }).catch(e => toast(e.message, 'error'));
}
function openMarket(slug, name) {
  S.market = slug;
  S.mq = name || S.mq;
  S.marketData = null;
  S.rank = null;
  go('market');
}
async function openRelic(name) {  // Market › Relic helper
  S.relicq = name;
  S.relicData = { relic: name, rewards: [], loading: true };
  S.relicData = await api.get(`/api/relic?name=${encodeURIComponent(name)}`).catch(e => ({ error: e.message }));
  S.last = '';
  render();
}

// Text boxes keep what you type in S (data-input names the key), so a redraw puts it back.
const SUGGEST = {
  findq: findSuggest,
  mq: marketSuggest,
  relicq: relicSuggest,
  planq: planSuggest,
  modq: modSuggest,
  rivq: rivenSuggest,
};
const FILTERS = ['gq', 'achQ', 'relicQ', 'bq'];  // boxes that filter the page as you type
document.addEventListener('input', e => {
  const k = e.target.dataset.input;
  if (!k) return;
  S[k] = e.target.value;
  if (SUGGEST[k]) SUGGEST[k](e.target.value.trim());
  else if (FILTERS.includes(k)) { S.last = ''; render(); }
  else if (k === 'impText') importRead(e.target.value);
});
document.addEventListener('keydown', e => {  // Enter in Find searches; Enter in a build's name box saves it
  if (e.target.id === 'findq' && e.key === 'Enter' && e.target.value.trim()) {
    $('#findsug').innerHTML = '';
    openFind(e.target.value.trim());
  }
  if (e.target.dataset.input === 'bname' && e.key === 'Enter' && S.buildOpen) {
    ACT['build-save']({ dataset: { id: S.buildOpen } });
  }
});

// ---------------- actions ----------------
// A button says what it does with data-act="name" (and its details in other data- attributes); the click handler
// at the end runs ACT[name](button, event). Most actions send a change to the coach (player() for your progress,
// setSetting() for settings) and the coach sends the new state back, which redraws the page. A few flip the button at
// once so the click feels instant.
const dataValue = s => (s === 'true' ? true : s === 'false' ? false : s === 'null' ? null  // data-value text to a value
  : /^\d+(\.\d+)?$/.test(s) ? +s : s);
const ACT = {
  // pages
  nav: el => go(el.dataset.view, el.dataset.view === 'guides' ? { guide: null } : {}),
  palette: () => openPalette(),
  noop: () => { },

  // Coach and Today: your next step, tasks, suggestions
  promote: el => {  // make a card your next step
    S.promoted = el.dataset.id;
    S.last = '';
    render();
    $('#view').scrollTo({ top: 0, behavior: 'smooth' });
    player({ op: 'next', id: el.dataset.id })
      .then(() => toast(`Your next step now. The HUD and ${key('route')} follow it too.`, 'good', 2600));
  },
  task: el => {  // tick a daily or weekly task
    const on = el.dataset.on === '1';
    el.classList.toggle('on', on);
    el.classList.add('pop');
    el.closest('.task')?.classList.toggle('done', on);
    player({ op: 'task', id: el.dataset.id, key: el.dataset.key, value: on });
    if (on) toast('Nice. Ticked off.', 'good', 1800);
  },
  dismiss: el => {  // "Later" hides a suggestion for data-hours; without it, for good
    player({ op: 'dismiss', id: el.dataset.id, hours: el.dataset.hours ? +el.dataset.hours : null });
    toast(el.dataset.hours ? 'Hidden for 2 hours.' : 'Won’t suggest that again. Undo in Settings.', 'info', 2600);
  },
  undismiss: () => player({ op: 'undismiss_all' }).then(() => toast('Everything is back.', 'good')),
  'session-free': () => setSetting({ session_unlimited: !S.st.settings.session_unlimited }),
  route: () => api.post('/api/route')
    .then(() => toast(`Directions are on the HUD (${key('route')} shows them in game).`, 'good', 3000)),

  // Progress: quests, unlocks, syndicate standing, owned gear
  quest: el => player({ op: 'quest', id: el.dataset.id, value: el.dataset.value === '1' }),
  flag: el => player({ op: 'flag', id: el.dataset.id, value: el.dataset.value === '1' }),
  standing: el => player({ op: 'standing', id: el.dataset.id, value: el.dataset.value === '1' }),
  owned: el => {
    el.classList.toggle('on');
    el.classList.add('pop');
    player({ op: 'owned', id: el.dataset.id, value: el.dataset.value === '1' ? 'owned' : null });
  },

  // Guides and goals
  guide: el => go('guides', { guide: el.dataset.id, guideData: null }),
  'guide-back': () => go('guides', { guide: null, guideData: null }),
  'guide-reset': el => player({ op: 'guide_reset', guide: el.dataset.id }),
  gfilter: el => { S.gfilter = el.dataset.value; S.last = ''; render(); },
  step: el => {  // tick a guide step
    el.classList.toggle('on', el.dataset.on === '1');
    el.classList.add('pop');
    player({ op: 'step', guide: el.dataset.guide, index: +el.dataset.index, value: el.dataset.on === '1' });
  },
  'goal-guide': el => player({ op: 'goal_add', guide: el.dataset.id })
    .then(() => toast('Goal added: it now shows on your Coach page and HUD.', 'good')),
  'goal-item': el => player({ op: 'goal_add', item: el.dataset.name }).then(() => toast('Goal added.', 'good')),
  'goal-ach': el => player({ op: 'goal_add', achievement: el.dataset.id })
    .then(() => toast('Achievement goal set: it shows on your Coach page and HUD.', 'good')),
  'goal-remove': el => player({ op: 'goal_remove', id: el.dataset.id }),

  // Achievements
  'ach-toggle': el => {  // open or close an achievement's tip
    const id = el.dataset.id;
    if (S.achOpen.has(id)) S.achOpen.delete(id);
    else S.achOpen.add(id);
    S.last = '';
    render();
  },
  'ach-tick': el => player({ op: 'ach', id: el.dataset.id, value: el.dataset.value === '1' })
    .then(() => { S.achData = null; }),
  achset: el => { S[el.dataset.key] = el.dataset.value; S.last = ''; render(); },

  // Find and Market
  find: el => openFind(el.dataset.name),
  'market-open': (el, e) => {
    e.preventDefault();
    openMarket(el.dataset.slug);
  },
  rank: el => {  // the mod rank prices are for ('' = any)
    S.rank = el.dataset.value === '' ? null : +el.dataset.value;
    S.marketData = null;
    S.last = '';
    render();
  },
  copy: el => copy(el.dataset.text, el.dataset.what),
  mtab: el => { S.mtab = el.dataset.value; S.last = ''; render(); },
  'watch-add': el => {  // a price alert: the coach checks now, then every 5 minutes
    const watch = { op: 'watch_add', slug: el.dataset.slug, below: $('#wbelow')?.value || null, rank: S.rank };
    const done = 'Alert set. The coach checks now and every 5 minutes; in game the HUD tells you.';
    player(watch).then(r => r && toast(done, 'good'));
  },
  'watch-remove': el => player({ op: 'watch_remove', slug: el.dataset.slug }),
  'relic-use': el => player({ op: 'relic', value: el.dataset.name })
    .then(() => toast('The HUD will show these prices on the reward screen.', 'good')),
  'riv-grade': () => gradeRiven(),
  'riv-reset': () => {  // empty the riven form
    for (const k of [0, 1, 2, 'n']) {
      delete S['riv-s' + k];
      delete S['rivv' + k];
    }
    delete S.rivrolls;
    S.rivData = null;
    S.last = '';
    render();
  },

  // World and tier lists
  toggle: el => { S[el.dataset.key] = !S[el.dataset.key]; S.last = ''; render(); },
  fissure: el => { S.fissure = el.dataset.value; S.relicQ = ''; S.last = ''; render(); },
  'tier-cat': el => { S.tierCat = el.dataset.value; S.tierSel = null; S.last = ''; render(); },
  'tier-for': el => { S.tierFor = el.dataset.value; S.last = ''; render(); },
  'tier-sel': el => selectTier(el.dataset.name),
  'tier-sel-any': el => {  // a cheaper option may sit in another list
    const lists = Object.entries(S.tierData?.lists || {});
    const cat = lists.find(([, rs]) => rs.some(r => r.name === el.dataset.name))?.[0];
    if (!cat) return openFind(el.dataset.name);
    S.tierCat = cat;
    S.tierFor = 'All';
    selectTier(el.dataset.name);
  },

  // Builds
  btab: el => {
    Object.assign(S, { btab: el.dataset.value, buildOpen: null, buildData: null });
    Object.assign(S, { fbName: null, fbData: null, bname: null });
    S.last = '';
    render();
  },
  'build-track': el => trackLoadout(el.dataset.name),
  'build-new': el => {
    S.fbName = null;
    S.fbData = null;
    newBuild(el.dataset.name);
  },
  'build-open': el => openBuild(el.dataset.id),
  'build-close': () => {
    Object.assign(S, { buildOpen: null, buildData: null, bname: null, btab: 'mine' });
    S.last = '';
    render();
  },
  'build-save': el => {  // what's in the name box names the build
    const name = (S.bname ?? '').trim().slice(0, 60);
    editBuild(el.dataset.id, b => { if (name) b.name = name; })?.then(() => {
      S.bname = null;
      toast('Saved to My builds.', 'good');
    });
  },
  'build-copy': el => {  // a new name typed first names the copy
    const b = (S.st.player.builds || []).find(x => x.id === el.dataset.id);
    if (!b) return;
    const typed = (S.bname ?? '').trim(), { id, added, edited, ...rest } = b;  // the copy gets its own id and dates
    const name = typed && typed !== b.name ? typed.slice(0, 60) : `${b.name.slice(0, 53)} (copy)`;
    player({ op: 'build_save', build: { ...rest, name } }).then(r => savedBuild(r, name));
  },
  'build-have': el => player({ op: 'build_have', id: el.dataset.id, part: el.dataset.part, value: !!+el.dataset.value })
    .then(() => loadBuild(el.dataset.id)),
  'build-goal': el => player({ op: 'goal_add', build: el.dataset.id })
    .then(r => r && toast('Added to your goals: it shows on the Coach page and the HUD.', 'good')),
  'build-drop': el => editBuild(el.dataset.id, b => {  // take a mod or arcane out
    b.mods = b.mods.filter(m => m !== el.dataset.part);
    b.arcanes = b.arcanes.filter(a => a !== el.dataset.part);
  }),
  'build-reactor': el => editBuild(el.dataset.id, b => { b.reactor = !b.reactor; }),
  'build-remove': el => {
    if (!confirm('Delete this build? Its goal goes too.')) return;
    player({ op: 'build_remove', id: el.dataset.id }).then(() => {
      Object.assign(S, { buildOpen: null, buildData: null, btab: 'mine' });
      S.last = '';
      render();
      toast('Build deleted.');
    });
  },
  'fb-find': el => findBuilds(el.dataset.name),
  'fb-close': () => { S.fbName = null; S.fbData = null; S.last = ''; render(); },
  'fb-track': el => {  // save a found build (a guide's, or a coach starter) to My builds
    const d = S.fbData, guide = !!+el.dataset.guide, b = (guide ? d?.guide : d?.starter)?.[+el.dataset.i];
    if (!b) return;
    const name = `${d.item.name}: ${b.name}`;
    const build = {
      item: d.item.name, name, mods: b.mods, arcanes: b.arcanes || [], url: guide ? b.url : null,
      source: guide ? 'guide' : 'starter', from: guide ? `${b.by} (${b.source}, ${b.date})` : 'a coach starter build',
    };
    player({ op: 'build_save', build }).then(r => {
      if (!r?.id) return;
      S.fbName = null;
      S.fbData = null;
      savedBuild(r, name);
    });
  },
  'imp-save': () => {  // save an imported Overframe build
    const d = S.imp;
    if (!d || d.error) return;
    const item = (S.impItem ?? d.item ?? '').trim();
    const name = ((S.impName ?? d.name ?? '').trim() || `${item} (imported)`).slice(0, 60);
    if (!item) return toast('Type which Warframe or weapon this build is for.', 'error');
    const build = {
      item, name, mods: d.mods, arcanes: d.arcanes, from: d.from, url: d.url, source: 'import', reactor: true,
    };
    player({ op: 'build_save', build }).then(r => {
      if (!r?.id) return;
      Object.assign(S, { imp: null, impText: '', impName: null, impItem: null });
      savedBuild(r, name);
    });
  },
  'imp-clear': () => {
    Object.assign(S, { imp: null, impText: '', impName: null, impItem: null });
    S.last = '';
    render();
  },

  // Settings
  set: el => {  // settings[data-key] (or its data-sub part) = data-value; a switch flips at once
    const v = dataValue(el.dataset.value);
    const patch = el.dataset.sub ? { [el.dataset.key]: { [el.dataset.sub]: v } } : { [el.dataset.key]: v };
    if (el.classList.contains('switch')) el.classList.toggle('on');
    if (el.dataset.key === 'theme') { document.body.dataset.theme = v; }
    setSetting(patch);
  },
  avoid: el => {  // Never suggest: add or remove an activity
    const a = new Set(S.st.settings.avoid || []);
    if (a.has(el.dataset.value)) a.delete(el.dataset.value);
    else a.add(el.dataset.value);
    setSetting({ avoid: [...a] });
  },
  refresh: el => api.post('/api/refresh', { what: el.dataset.what })
    .then(() => toast(el.dataset.what === 'game' ? 'Downloading fresh game data…' : 'Refreshing…')),
  shortcuts: () => api.post('/api/window', { action: 'shortcuts' }).then(r => {
    const added = r.paths?.length;
    const text = added ? 'Added The Tenno Collective to your Desktop and Start menu.' : (r.error || 'Done.');
    toast(text, added ? 'good' : 'info');
  }).catch(e => toast(e.message, 'error')),
  startup: el => {
    el.classList.toggle('on');
    api.post('/api/window', { action: 'startup', value: el.dataset.value === '1' })
      .catch(e => toast(e.message, 'error'));
  },
  'update-check': () => api.post('/api/update', { action: 'check' })
    .then(() => toast('Checking for updates…', 'info', 2000)),
  'update-restart': () => api.post('/api/update', { action: 'restart' }),
  'upd-later': () => {
    closeOverlay();
    toast('It installs by itself the next time the coach starts.', 'info', 3500);
  },
  seen: () => player({ op: 'seen_version' }),
  reset: () => {
    const ask = 'Clear your ticks, goals, guide steps, Mastery Rank and unlock switches? Settings, builds and your '
      + 'price watchlist stay.';
    if (!confirm(ask)) return;
    player({ op: 'reset_all' })
      .then(() => toast('Progress cleared. The coach starts fresh from your game log.', 'good'));
  },
  quit: () => {
    if (confirm('Quit The Tenno Collective? The HUD closes too.')) api.post('/api/window', { action: 'quit' });
  },
  restart: () => {  // the same safe restart as "Restart to update": this copy quits, then a fresh one opens
    toast('Restarting: the coach will be right back.', 'info');
    api.post('/api/update', { action: 'restart' })
      .then(r => { if (r && r.ok === false) toast(r.error || 'Could not restart.', 'error'); }).catch(() => {});
  },

  // The window and the HUD (the coach moves its own windows)
  'toggle-hud': () => api.post('/api/window', { action: 'hud' })
    .catch(() => toast('The HUD needs the coach window (Edge).', 'error')),
  'win-hide': () => api.post('/api/window', { action: 'hide' }),
  'win-close': () => api.post('/api/window', { action: 'close' }),
  'hud-open': () => api.post('/api/window', { action: 'show' }),
  'hud-move': () => api.post('/api/window', { action: 'hud-move' })
    .then(() => toast('Drag the HUD where you want it, then right-click it to finish.', 'info', 6000)),
  'hud-window': () => api.post('/api/window', { action: 'hud-window' }),
  'pin-window': el => {  // keep the coach window on top
    S.pinned = !S.pinned;
    el.classList.toggle('primary', S.pinned);
    api.post('/api/window', { action: 'top', value: S.pinned });
  },
  'travel-test': () => {  // Settings › Travel macro › Try it (drawn only when the coach has the macro)
    toast('Switch to Warframe in your Orbiter: going in 3 seconds…', 'info', 3000);
    setTimeout(() => api.post('/api/travel', {}).then(r => toast(r.text, r.ok ? 'good' : 'info')), 3000);
  },

  // First-run setup and the tour
  onboarding: () => {
    S.onb = 0;
    S.skipOnb = false;
    showOnboarding();
  },
  'onb-prev': () => {
    S.onb = Math.max(0, S.onb - 1);
    S.onbDraw();
  },
  'onb-next': () => {
    if (S.onb < S.onbSteps - 1) {
      S.onb++;
      S.onbDraw();
      return;
    }
    closeOverlay();  // that was the last page: setup is done, and the tour starts
    S.skipOnb = true;
    player({ op: 'onboarded' });
    player({ op: 'seen_version' });
    startTour();
  },
  tour: () => startTour(),
  'tour-next': () => {
    if (S.tour < TOUR.length - 1) {
      S.tour++;
      drawTour();
      return;
    }
    endTour();
    toast('That’s everything. Your next step is on the Coach page.', 'good');
  },
  'tour-prev': () => {
    S.tour = Math.max(0, S.tour - 1);
    drawTour();
  },
  'tour-end': () => endTour(),
};
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="http"]');
  if (link) {  // web links open in your own browser (signed in, your extensions), not in a bare app window
    e.preventDefault();
    api.post('/api/window', { action: 'open', url: link.href })
      .catch(() => window.open(link.href, '_blank', 'noopener'));  // no coach: a new window it is
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;  // those act when they change (below)
  ACT[el.dataset.act]?.(el, e);
});
// ---------------- window, form fields and keys ----------------
// Borderless window: press the top bar (or the logo) to move it, the bottom-right corner to resize it. The coach
// moves the window itself (a page can't), so the press only tells it which.
document.addEventListener('mousedown', e => {
  if (e.button !== 0 || !document.body.classList.contains('frameless')) return;
  const grip = e.target.closest('#grip');
  const bar = e.target.closest('#top, #nav .brand') && !e.target.closest('button, a, input, select');
  if (!grip && !bar) return;
  e.preventDefault();
  api.post('/api/window', { action: 'drag', mode: grip ? 'resize' : 'move' }).catch(() => { });
});
// Number boxes, sliders, the colour picker and the riven helper's lists act when they change, not on click.
document.addEventListener('change', e => {
  const el = e.target, act = el.dataset.act;
  if (act === 'mr') player({ op: 'set_mr', value: el.value === '' ? null : +el.value });
  else if (act === 'session') setSetting({ session_minutes: +el.value });
  else if (act === 'scale') setSetting({ scale: +el.value });
  else if (act === 'hudop') setSetting({ hud: { opacity: +el.value } });
  else if (act === 'accent') setSetting({ accent: el.value });
  else if (act === 'build-forma') {
    editBuild(el.dataset.id, b => { b.forma = Math.max(0, Math.min(20, +el.value || 0)); });
  } else if (act?.startsWith('riv-')) S[act] = el.value;  // the riven helper's stat and rank pickers
});
document.addEventListener('keydown', e => {
  if (S.tour != null) {  // the tour: arrows step through it, Esc ends it
    if (e.key === 'Escape') endTour();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') ACT['tour-next']();
    else if (e.key === 'ArrowLeft') ACT['tour-prev']();
    e.preventDefault();
    return;
  }
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {  // the search palette
    e.preventDefault();
    openPalette();
    return;
  }
  if (e.key === 'Escape') {  // closes a dialog (first-run setup only once it's done), or leaves a guide
    const setup = $('#overlay .onb') && !S.st?.player?.onboarded;
    if (!$('#overlay').hidden && !setup) closeOverlay();
    else if (S.guide) go('guides', { guide: null });
    return;
  }
  if (typing || e.ctrlKey || e.altKey || !$('#overlay').hidden) return;
  const v = VIEWS.find(v => v.key === e.key);  // 1 to 9 and 0 open the pages
  if (v) go(v.id, v.id === 'guides' ? { guide: null } : {});
});

// ---------------- particles ----------------
// Motes drifting up behind the page in the accent colour (Settings › Look › Floating particles).
function motes() {
  const c = $('#motes'), ctx = c.getContext('2d');
  let w, h, dots = [];
  const mote = () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: (Math.random() * 1.6 + .4) * devicePixelRatio,  // size
    v: (Math.random() * .25 + .08) * devicePixelRatio,  // speed
    p: Math.random() * 6.28,  // where it is in its sway
  });
  const size = () => {
    w = c.width = innerWidth * devicePixelRatio;
    h = c.height = innerHeight * devicePixelRatio;
    dots = Array.from({ length: 46 }, mote);
  };
  size();
  addEventListener('resize', size);
  const frame = () => {
    requestAnimationFrame(frame);
    if (document.hidden || !document.body.classList.contains('particles')) return;
    const col = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#4fd1c5';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = col;
    for (const d of dots) {
      d.y -= d.v;
      d.p += .015;
      d.x += Math.sin(d.p) * .2;
      if (d.y < -5) {  // gone off the top: back in at the bottom
        d.y = h + 5;
        d.x = Math.random() * w;
      }
      ctx.globalAlpha = .25 + Math.sin(d.p * 1.7) * .2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, 6.28);
      ctx.fill();
    }
  };
  frame();
}

// ---------------- live connection ----------------
// The coach sends its whole state whenever something changes (your log, the world, a setting) as a server-sent
// event; the page keeps the newest copy in S.st and redraws. Toasts, directions, relic prices and star chart node
// info come the same way; the HUD shows them as panels for a few seconds.
const hudBox = (title, body) => `<div class="hudpanel"><h4>${title}</h4>${body}</div>`;
function connect() {
  const es = new EventSource('/api/events');
  es.addEventListener('state', e => {
    const first = !S.st, next = JSON.parse(e.data);
    if (S.st && next.app !== S.st.app) { location.reload(); return; }  // the coach updated: load the new page too
    S.st = next;
    S.promoted = null;  // the coach's own order now includes your pick
    if (first) {
      document.body.classList.remove('booting');
      if (!S.fromHash && VIEWS.some(v => v.id === next.settings.start_view)) S.view = next.settings.start_view;
    }
    render(first);
  });
  es.addEventListener('toast', e => {
    const t = JSON.parse(e.data);
    if (!HUD) return toast(t.text, t.kind, t.sticky ? 0 : 5000);
    const text = esc(t.hud || t.text);  // the HUD's own short line, if any
    hudPanel('alert', hudBox(`${icon('bell')} Coach`, text), t.sticky ? 25 : 12);
  });
  es.addEventListener('route', e => {  // directions to your next step
    const r = JSON.parse(e.data);
    if (!HUD) return;
    const lines = (r.lines || []).map(l => `<div class="r"><span>${esc(l)}</span></div>`).join('');
    hudPanel('route', hudBox(`${icon('route')} Where to go: ${esc(r.title)}`, lines), 30);
  });
  es.addEventListener('rewards', e => {  // the relic reward screen is up: the best picks by price
    const r = JSON.parse(e.data);
    if (!HUD) return;
    const pick = x => `<div class="r"><span>${esc(x.item)}</span><b>${x.platinum != null ? x.platinum + 'p' : '–'}`
      + `${x.ducats ? ` · ${x.ducats}d` : ''}</b></div>`;
    const html = r.rewards?.length
      ? hudBox(`${icon('relic')} ${esc(r.relic)}: best picks`, r.rewards.slice(0, 6).map(pick).join(''))
      : hudBox(`${icon('relic')} Relic rewards`,
        '<span class="dim">Pick your relic in Market › Relic helper to see prices here.</span>');
    hudPanel('rewards', html, 30);
  });
  es.addEventListener('hover', e => {  // the star chart node under your mouse: mission, faction, levels, best drops
    const n = JSON.parse(e.data);
    if (!HUD || !n?.name) return;
    const levels = n.levels?.[0] ? `lv ${n.levels[0]}-${n.levels[1]}` : '';
    const about = `<div class="dim">${esc([n.type, n.faction, levels].filter(Boolean).join(' · '))}</div>`;
    const top = (n.rewards || []).filter(r => !/credits|endo/i.test(r.item)).slice(0, 4);
    const drops = top.map(r => `<div class="r"><span>${esc(r.item)}</span>`
      + `<b>${r.rotation ? r.rotation + ' ' : ''}${r.chance}%</b></div>`).join('');
    const title = `${icon('map')} ${esc(n.name)} ${n.planet ? `(${esc(n.planet)})` : ''}`;
    hudPanel('hover', hudBox(title, about + drops), 9);
  });
  es.onerror = () => {  // the browser keeps retrying by itself
    const b = $('#banner');
    if (!b) return;
    b.hidden = false;
    b.textContent = 'Lost the connection to the coach. Is it still running? Retrying…';
  };
  es.onopen = () => {
    const b = $('#banner');
    if (b && b.textContent.startsWith('Lost')) b.hidden = true;
  };
}

// ---------------- start ----------------
// The same page is the coach window and, opened with ?hud=1, the in-game HUD.
if (HUD) document.body.classList.add('hud');
else {
  const h = location.hash.slice(1);
  if (VIEWS.some(v => v.id === h)) {  // a page named in the address wins over "Open on"
    S.view = h;
    S.fromHash = true;
  }
  // back where you were in Builds after the window closes (a coach restart closes it) or the page reloads;
  // with storage off it just starts fresh
  try { Object.assign(S, JSON.parse(localStorage.getItem('wfc-ui')) || {}); } catch { }
  addEventListener('pagehide', () => {
    try { localStorage.setItem('wfc-ui', JSON.stringify({ buildOpen: S.buildOpen, btab: S.btab })); } catch { }
  });
  document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  motes();
}
document.addEventListener('error', e => {  // no broken pictures
  if (e.target.tagName === 'IMG') e.target.remove();
}, true);
setInterval(tick, 1000);  // the countdowns
connect();
