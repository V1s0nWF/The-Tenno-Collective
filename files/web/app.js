// The Tenno Collective - the window and the in-game HUD (same page, ?hud=1).
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HUD = new URLSearchParams(location.search).has('hud');
const APP = new URLSearchParams(location.search).has('app');  // the coach's own window, not a browser tab
if (HUD) document.title = 'The Tenno Collective HUD';

const ICONS = {
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  check: '<path d="M4 12.5 9.5 18 20 6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  coin: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>',
  hud: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M14 8h4M14 11h3M7 20h10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', min: '<path d="M6 12h12"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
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
  up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  dot: '<circle cx="12" cy="12" r="3"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  build: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  tiers: '<path d="M4 6h16M4 12h11M4 18h6"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>', relic: '<path d="M12 2 20 7v10l-8 5-8-5V7z"/><path d="M12 7v10M7.5 9.5 16.5 14.5"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.dot}</svg>`;

const api = {
  async get(path) {
    const r = await fetch(path);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
    return j;
  },
  async post(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Coach': '1' }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(j.error || `Error ${r.status}`);
    return j;
  },
};
const player = op => api.post('/api/player', op).catch(e => toast(e.message, 'error'));
const setSetting = patch => api.post('/api/settings', patch).catch(e => toast(e.message, 'error'));

const S = {
  st: null, view: 'coach', guide: null, guideData: null, find: null, findData: null, market: null, marketData: null,
  rank: null, relic: null, relicData: null, gfilter: 'All', gonly: false, gq: '', fissure: 'All', showLocked: false,
  last: '', onb: 0, hudPanels: {},
  achData: null, achFilter: 'missing', achCat: 'All', achSort: 'easy', achQ: '', achOpen: new Set(),
  fbName: null, fbData: null, tierData: null, tierCat: 'warframes', tierFor: 'All', tierSel: null, tierInfo: null,
  buildOpen: null, buildData: null, prices: {}, planq: '', modq: '', relicTiers: {}, relicQ: '', showVaulted: false,
  btab: 'mine', bq: '', bname: null, imp: null, impText: '', impName: null, impItem: null,
};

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
const THEMES = [
  ['lotus', 'Lotus', '#4fd1c5', '#2b2140'], ['tau', 'Tau', '#a78bfa', '#3d1540'], ['orokin', 'Orokin', '#e3b95b', '#3d2f0e'],
  ['corpus', 'Corpus', '#43b8ff', '#0b2f55'], ['grineer', 'Grineer', '#f06b47', '#4a1b10'], ['infested', 'Infested', '#8be35a', '#351a40'],
  ['hex', '1999', '#ff5fd2', '#0d3b4a'], ['daylight', 'Daylight', '#0f8f86', '#e7ddf5'],
];
const FOCUS = {
  balanced: ['Balanced', 'A bit of everything, best value first'], progress: ['Story and unlocks', 'Quests, junctions, new systems'],
  power: ['Get stronger', 'Mods, arcanes, shards, Incarnons'], mastery: ['Mastery Rank', 'New gear to level, Circuit frames'],
  plat: ['Make Platinum', 'Relics, prime parts and things that sell'], endgame: ['Endgame', 'Steel Path, Archon Hunts, Archimedea'],
  chill: ['Chill', 'Short, low-effort tasks only'], achievements: ['Achievements', 'Your easiest missing Steam achievements'],
};
const AVOID = [['icebind', 'The Icebind'], ['descendia', 'The Descendia'], ['deep_archimedea', 'Deep Archimedea'], ['temporal_archimedea', 'Temporal Archimedea'],
  ['netracells', 'Netracells'], ['clan_initiative', 'Clan initiative'], ['clem', 'Clem'], ['kahl', "Kahl's Garrison"], ['focus', 'Focus cap'], ['standing', 'Syndicate standing'],
  ['fornax_bounties', 'Fornax bounties'], ['cleaving_glaive', 'Perita standing'], ['catulast_aya', "Catulast's Aya"], ['arbitration', 'Arbitrations']];

// ---------------- time ----------------
const secsTo = iso => iso ? (Date.parse(iso) - Date.now()) / 1000 : NaN;
function dur(sec, short) {
  if (!isFinite(sec)) return '';
  if (sec <= 0) return 'now';
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = Math.floor(sec % 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return short ? `${m}m` : `${m}m ${String(s).padStart(2, '0')}s`;
}
function clock(iso) {
  if (!iso) return '';
  const h24 = S.st?.settings?.clock24 !== false;
  return new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: !h24 });
}
const timeOf = (secs, withDate) => new Date(secs * 1000).toLocaleString([], { ...(withDate ? { month: 'short', day: 'numeric' } : {}), hour: '2-digit', minute: '2-digit', hour12: S.st?.settings?.clock24 === false });
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const until = (iso, cls = '', short = false) => iso ? `<b class="${cls}" data-until="${esc(iso)}"${short ? ' data-short' : ''}></b>` : '';
const key = name => S.st?.settings?.hotkeys?.[name] || { hud: 'F8', panel: 'F9', route: 'F7', copy: 'F10' }[name];
function tick() {
  for (const el of $$('[data-until]')) {
    const s = secsTo(el.dataset.until);
    const txt = dur(s, 'short' in el.dataset);
    if (el.textContent !== txt) el.textContent = txt;
    el.closest('.timer')?.classList.toggle('hot', s > 0 && s < 3600);
  }
}

// ---------------- toasts ----------------
function toast(text, kind = 'info', ms = 4200) {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `${icon(kind === 'market' ? 'coin' : kind === 'error' ? 'x' : kind === 'good' ? 'check' : 'bell')}<span>${esc(text)}</span>`;
  $('#toasts').append(el);
  while ($('#toasts').children.length > 4) $('#toasts').firstElementChild.remove();  // a few at a time: the oldest goes
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 380); };
  el.onclick = close;
  if (ms) setTimeout(close, ms);
}
async function copy(text, what = 'Whisper') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied. In Warframe press Enter, then Ctrl+V.`, 'good');
  } catch { toast('Copy failed: select the text and copy it yourself.', 'error'); }
}

// ---------------- settings on the page ----------------
function applySettings() {
  const st = S.st?.settings; if (!st) return;
  const b = document.body;
  b.dataset.theme = st.theme || 'lotus';
  b.classList.toggle('glass', !!st.glass);
  b.classList.toggle('particles', !!st.particles && st.motion !== 'off');
  b.classList.toggle('images', !!st.images);
  b.classList.toggle('compact', st.density === 'compact');
  b.classList.remove('motion-full', 'motion-reduced', 'motion-off');
  b.classList.add(`motion-${st.motion || 'full'}`);
  document.documentElement.style.setProperty('--scale', st.scale || 1);
  if (st.accent) b.style.setProperty('--accent', st.accent); else b.style.removeProperty('--accent');
  b.style.setProperty('--hud-op', st.hud?.opacity ?? .94);
  const frameless = APP && st.frameless !== false;  // no Windows title bar: the page moves, hides and closes it
  b.classList.toggle('frameless', frameless);
  $('#winctl').hidden = $('#grip').hidden = !frameless;
  $('[data-act="win-hide"]').title = `Hide (${key('panel')} brings it back)`;
}

// ---------------- navigation ----------------
function go(view, extra = {}) {
  const swap = () => { Object.assign(S, extra); S.view = view; S.last = ''; render(true); $('#view').scrollTop = 0; };
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  const motion = S.st?.settings?.motion;
  if (document.startViewTransition && motion === 'full') document.startViewTransition(swap).ready.catch(() => { }); else swap();
}
function renderNav() {
  const n = $('#navlinks'); if (!n) return;
  const open = (S.st?.tasks || []).filter(t => !t.done && !t.locked && !t.upcoming && ['daily', 'weekly', 'sortie'].includes(t.period)).length;
  if (!n.dataset.built) {
    n.innerHTML = '<div class="navpill"></div>' + VIEWS.map(v => `<button class="navlink" data-act="nav" data-view="${v.id}" title="${v.label}${v.key ? ` (${v.key})` : ''}">${icon(v.icon)}<span class="lbl">${v.label}</span>${v.id === 'today' || v.id === 'achievements' ? `<span class="count" data-for="${v.id}"></span>` : ''}</button>`).join('');
    n.dataset.built = 1;
  }
  $$('.navlink', n).forEach((b, i) => {
    const on = b.dataset.view === S.view;
    b.classList.toggle('on', on);
    if (on) { const pill = $('.navpill', n); pill.style.transform = `translateY(${b.offsetTop}px)`; pill.style.height = `${b.offsetHeight}px`; }
  });
  const c = $('.count[data-for="today"]', n); if (c) { c.textContent = open || ''; c.hidden = !open; }
  const hb = $('[data-act="toggle-hud"]'); if (hb) hb.title = `Show or hide the in-game HUD (${key('hud')})`;
  const a = $('.count[data-for="achievements"]', n), left = (S.st.achievements?.total || 0) - (S.st.achievements?.done || 0);
  if (a) { a.textContent = left || ''; a.hidden = !left; }
}
function renderChips() {
  const st = S.st; if (!st) return;
  const w = st.world || {}, log = st.log || {};
  const chips = [];
  if (log.place) chips.push(`<span class="chip live" title="${esc(log.place)} (from your game log)"><span>${esc(log.place)}</span></span>`);
  if (st.view.mr_known) chips.push(`<span class="chip" title="Mastery Rank (${{ steam: 'from your Steam achievements', log: 'estimated from your game log', manual: 'set by you' }[st.view.mr_source] || ''})">MR <b>${esc(st.view.mr)}${st.view.mr_source === 'log' ? '+' : ''}</b></span>`);
  const nextDaily = st.tasks.find(t => t.period === 'daily')?.resets;
  if (nextDaily) chips.push(`<span class="chip" title="Daily reset (00:00 UTC)">${icon('clock')} Daily ${until(nextDaily, '', true)}</span>`);
  const weekly = st.tasks.find(t => t.period === 'weekly')?.resets;
  if (weekly) chips.push(`<span class="chip" title="Weekly reset (Monday 00:00 UTC)">Weekly ${until(weekly, '', true)}</span>`);
  if (w.baro) chips.push(`<span class="chip" title="Baro Ki'Teer">${w.baro.active ? 'Baro leaves' : 'Baro in'} ${until(w.baro.active ? w.baro.expiry : w.baro.activation, '', true)}</span>`);
  const html = chips.join('');
  if ($('#chips').dataset.h !== html) { $('#chips').innerHTML = html; $('#chips').dataset.h = html; }
  const errs = [st.worldError, st.game.error, !st.game.ready && 'Loading game data (items, drop tables, relics)… the Find and Market tabs fill in when it’s done.'].filter(Boolean);
  const banner = $('#banner');
  banner.hidden = !errs.length; banner.textContent = errs.join(' ');
}

// ---------------- render ----------------
function render(nav = false) {
  if (!S.st) return;
  applySettings();
  if (HUD) return renderHud();
  renderNav();
  renderChips();
  const v = $('#view');
  const html = (VIEW_RENDER[S.view] || VIEW_RENDER.coach)();
  if (nav || html !== S.last) {
    const active = document.activeElement, id = active?.id, pos = active?.selectionStart, top = v.scrollTop;
    v.innerHTML = html;
    S.last = html;
    if (nav && !S.noAnim) { v.classList.add('animate'); clearTimeout(S.animT); S.animT = setTimeout(() => v.classList.remove('animate'), 1400); }
    else v.scrollTop = top;
    if (id && $('#' + id)) { const el = $('#' + id); el.focus(); if (pos != null && el.setSelectionRange) try { el.setSelectionRange(pos, pos); } catch { } }
    AFTER[S.view]?.();
  }
  tick();
  const onb = $('#overlay .onb');
  if (onb && S.onbDraw && !onb.contains(document.activeElement)) S.onbDraw();
  if (!S.st.player.onboarded && !onb && !S.skipOnb) showOnboarding();
  const u = S.st.update;  // a downloaded, signature-checked update waits for your OK
  if (u?.state === 'ready' && S.updAsked !== u.version && $('#overlay').hidden && S.st.player.onboarded) showUpdatePrompt(u);
}

const tags = (arr) => arr.filter(Boolean).join('');
function cardIcon(kind) { return { quest: 'quest', task: 'check', goal: 'goal', event: 'event', unlock: 'lock', essential: 'star', info: 'clock' }[kind] || 'dot'; }
function cardActions(c, big) {
  const b = [];
  if (c.activity) {
    const t = S.st.tasks.find(t => t.id === c.activity);
    if (t) b.push(`<button class="${big ? 'primary' : 'small'}" data-act="task" data-id="${t.id}" data-key="${esc(t.key)}" data-on="1">${icon('check')} Done</button>`);
  }
  if (c.quest) b.push(`<button class="${big ? 'primary' : 'small'}" data-act="quest" data-id="${c.quest}" data-value="1">${icon('check')} I finished it</button>`);
  if (c.guide) b.push(`<button class="${big && !b.length ? 'primary' : big ? '' : 'small'}" data-act="guide" data-id="${c.guide}">${icon('book')} Open guide</button>`);
  if (c.item) b.push(`<button class="${big ? '' : 'small'}" data-act="find" data-name="${esc(c.item)}">${icon('target')} Where to get it</button>`);
  if (c.flag) b.push(`<button class="${big ? '' : 'small'}" data-act="flag" data-id="${c.flag}" data-value="1">${icon('check')} Already unlocked</button>`);
  if (big) {
    b.push(`<button class="ghost" data-act="route" title="Show directions in the HUD (${esc(S.st.settings.hotkeys?.route || 'F7')} in game)">${icon('route')} Where do I go?</button>`);
    b.push(`<button class="ghost" data-act="dismiss" data-id="${esc(c.id)}" data-hours="2" title="Hide for 2 hours">${icon('snooze')} Later</button>`);
    b.push(`<button class="ghost" data-act="dismiss" data-id="${esc(c.id)}" title="Never suggest this again">${icon('x')} Not for me</button>`);
  }
  return b.join('');
}

const VIEW_RENDER = {};
const AFTER = {};

// ----- Coach -----
VIEW_RENDER.coach = () => {
  const st = S.st, log = st.log || {};
  const order = [...st.next];
  const pi = order.findIndex(x => x.id === S.promoted);
  if (pi > 0) order.unshift(order.splice(pi, 1)[0]);
  const c = order[0], rest = order.slice(1, 7);
  const name = log.name ? esc(log.name) : 'Tenno';
  const focus = st.settings.focus || 'balanced';
  const hero = c ? `
    <article class="card hero reveal" style="--i:1">
      <div class="row between"><span class="eyebrow">${icon(cardIcon(c.kind))} Do this next</span>
        <span class="row">${c.minutes ? `<span class="tag">${icon('clock')} ~${c.minutes} min</span>` : ''}${c.expires ? `<span class="tag warn">ends in ${until(c.expires)}</span>` : ''}${c.when ? `<span class="tag accent">live ${clock(c.when)}</span>` : ''}</span></div>
      <h2>${esc(c.title)}</h2>
      <div class="why">${esc(c.why || '')}</div>
      ${c.steps?.filter(Boolean).length ? `<ol class="steps">${c.steps.filter(Boolean).map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      <div class="actions">${cardActions(c, true)}</div>
    </article>` : `<article class="card hero reveal"><span class="eyebrow">All caught up</span><h2>Nothing urgent right now</h2><div class="why">Pick a guide, add a goal, or enjoy the game.</div></article>`;
  const up = rest.length ? rest.map((x, i) => `
    <div class="mini reveal" style="--i:${i + 2}" data-act="promote" data-id="${esc(x.id)}" title="${esc(x.why || '')}">
      <div class="ico ${x.kind}">${icon(cardIcon(x.kind))}</div>
      <div class="txt"><b>${esc(x.title)}</b><span>${esc(x.why || x.steps?.[0] || '')}</span></div>
      ${x.expires ? `<span class="tag warn">${until(x.expires)}</span>` : x.minutes ? `<span class="tag">${x.minutes}m</span>` : ''}
    </div>`).join('') : '<div class="empty">Nothing else queued.</div>';
  const free = !!st.settings.session_unlimited;
  const plan = st.plan.items.length ? `<ol>${st.plan.items.map(p => `<li><span>${esc(p.title)}</span><span class="dim">${p.minutes}m</span></li>`).join('')}</ol>` : '<div class="dim">Add a goal or open a guide to build a plan.</div>';
  const w = st.world || {};
  const timers = [
    ['Daily reset', st.tasks.find(t => t.period === 'daily')?.resets],
    ['Weekly reset', st.tasks.find(t => t.period === 'weekly')?.resets],
    ['Sortie', w.sortie?.expiry], [w.baro?.active ? "Baro leaves" : "Baro arrives", w.baro ? (w.baro.active ? w.baro.expiry : w.baro.activation) : null],
    [`Cetus: ${w.cycles?.Cetus?.state || ''}`, w.cycles?.Cetus?.expiry], [`Vallis: ${w.cycles?.['Orb Vallis']?.state || ''}`, w.cycles?.['Orb Vallis']?.expiry],
  ].filter(t => t[1]).map(([l, iso]) => `<div class="timer"><span class="label">${esc(l)}</span>${until(iso)}</div>`).join('');
  const goals = (st.player.goals || []).map(g => {
    const gd = st.guides.find(x => x.id === g.guide);
    const label = st.goalLabels?.[g.id] || (gd ? gd.title : g.item);
    const pct = gd ? Math.round(gd.progress / gd.steps * 100) : null;
    return `<div class="row between" style="padding:6px 0"><span class="row" style="min-width:0">${icon(g.pinned ? 'star' : 'goal')}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label)}</span></span>
      ${pct != null ? `<span class="tiny dim">${pct}%</span>` : ''}<button class="icon ghost small" data-act="goal-remove" data-id="${g.id}" title="Remove goal">${icon('x')}</button></div>`;
  }).join('') || '<div class="dim small">No goals yet. Open a guide or search an item and press “Add goal”.</div>';
  const wn = st.whatsNew.length ? `<div class="card reveal" style="--i:0;margin-bottom:var(--gap)"><div class="row between"><h3>${icon('spark')} What’s new in ${esc(st.app)}</h3><span class="row"><button class="small ghost" data-act="tour">${icon('play')} Take the tour</button><button class="small" data-act="seen">Got it</button></span></div><ul class="small muted">${st.whatsNew.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `${wn}
  <div class="hello reveal" style="--i:0">
    <div><div class="eyebrow">${log.found ? 'Reading your game log' : st.settings.read_log === false ? 'Game log reading is off (Settings)' : 'Game log not found yet: start Warframe once'}</div><h1>${log.name ? 'Welcome back' : 'Welcome'}, <span>${name}</span></h1></div>
    <div class="row wrap">
      <div class="seg" role="radiogroup" aria-label="Coach focus">${Object.entries(FOCUS).map(([k, v]) => `<button class="${k === focus ? 'on' : ''}" data-act="set" data-key="focus" data-value="${k}" title="${esc(v[1])}">${esc(v[0])}</button>`).join('')}</div>
    </div>
  </div>
  <div class="cols">
    <div class="stack">${hero}
      <div class="card reveal" style="--i:2"><div class="row between" style="margin-bottom:10px"><h3>Up next</h3><span class="dim small">Click one to make it your next step</span></div><div class="upnext">${up}</div></div>
    </div>
    <div class="stack">
      <div class="card reveal" style="--i:3"><div class="row between"><h3>${icon('clock')} Your session</h3>
        <span class="row"><button class="check ${free ? 'on' : ''}" data-act="session-free" aria-pressed="${free}" aria-label="No time limit" title="No time limit: plan your top steps without a clock"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button><span class="small ${free ? '' : 'dim'}">No limit</span>
        <select id="sessmin" data-act="session" aria-label="Session length" ${free ? 'disabled' : ''}>${[15, 30, 45, 60, 90, 120, 180].map(m => `<option value="${m}" ${m === st.settings.session_minutes ? 'selected' : ''}>${m} min</option>`).join('')}</select></span></div>
        <div class="plan small" style="margin-top:10px">${plan}</div>
        ${free ? `<div class="tiny dim" style="margin-top:10px">No time limit: your top steps in order, about ${dur(st.plan.minutes * 60, true)} in all.</div>` : `<div class="bar" style="margin-top:12px"><i style="--p:${Math.min(100, Math.round(st.plan.minutes / st.settings.session_minutes * 100))}%"></i></div>`}
      </div>
      <div class="card reveal" style="--i:4"><h3 style="margin-bottom:12px">Timers</h3><div class="timers">${timers || '<div class="dim">Waiting for world state…</div>'}</div></div>
      <div class="card reveal" style="--i:5"><div class="row between"><h3>${icon('goal')} Goals</h3><button class="small ghost" data-act="nav" data-view="guides">Add</button></div><div style="margin-top:8px">${goals}</div></div>
    </div>
  </div>`;
};

// ----- Today -----
function taskRow(t, i) {
  const det = t.detail?.length ? `<ul class="tdetail">${t.detail.slice(0, 6).map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : '';
  const right = t.locked ? `<span class="tag" title="${esc(t.missing.join(', '))}">${icon('lock')} ${esc(t.missing[0] || 'Locked')}</span>`
    : t.upcoming ? `<span class="tag info">in ${until(t.resets)}</span>`
      : `<span class="tag">${icon('clock')} ${until(t.resets)}</span>`;
  return `<div class="task reveal ${t.done ? 'done' : ''} ${t.locked ? 'locked' : ''}" style="--i:${i}">
    <button class="check ${t.done ? 'on' : ''}" data-act="task" data-id="${t.id}" data-key="${esc(t.key)}" data-on="${t.done ? 0 : 1}" ${t.locked || t.upcoming ? 'disabled' : ''} aria-label="Mark ${esc(t.name)} done"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button>
    <div><div class="tname">${esc(t.name)} ${t.minutes ? `<span class="dim small">· ~${t.minutes} min</span>` : ''}</div>
      <div class="tsub">${esc(t.reward || '')}</div><div class="tsub dim">${esc(t.where || '')}</div>${det}</div>
    <div>${right}</div></div>`;
}
VIEW_RENDER.today = () => {
  const st = S.st;
  const groups = [['Daily', t => t.period === 'daily' || t.period === 'sortie' || t.id === 'nightwave'], ['Weekly', t => t.period === 'weekly'],
    ['Limited time', t => ['baro', 'varzia', 'arbitration'].includes(t.id)]];
  let i = 0;
  const body = groups.map(([name, f]) => {
    const all = st.tasks.filter(f);
    const shown = all.filter(t => S.showLocked || !t.locked);
    const open = all.filter(t => !t.locked && !t.upcoming);
    const done = open.filter(t => t.done).length;
    const pct = open.length ? Math.round(done / open.length * 100) : 0;
    return `<div class="group-head reveal" style="--i:${i++}"><div class="ring" style="--p:${pct}"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.9"/><circle class="fg" cx="18" cy="18" r="15.9" pathLength="100"/></svg><span>${done}/${open.length}</span></div><h2>${name}</h2></div>
      ${shown.map(t => taskRow(t, i++)).join('') || '<div class="empty card flat">Nothing here for you yet.</div>'}`;
  }).join('');
  const locked = st.tasks.filter(t => t.locked).length;
  return `<div class="pagehead"><div><h1>Today</h1><p>Every daily and weekly task you can do, with its real reset time. Ticks clear themselves at reset.</p></div>
    <div class="row"><span class="small muted">Show locked (${locked})</span><button class="switch ${S.showLocked ? 'on' : ''}" data-act="toggle" data-key="showLocked" aria-label="Show locked tasks"></button></div></div>${body}`;
};

// ----- Guides -----
VIEW_RENDER.guides = () => {
  if (S.guide) return guideDetail();
  const st = S.st;
  const cats = ['All', ...new Set(st.guides.map(g => g.category))];
  const q = S.gq.toLowerCase();
  const list = st.guides.filter(g => (S.gfilter === 'All' || g.category === S.gfilter) && (!S.gonly || g.available) && (!q || (g.title + ' ' + g.summary).toLowerCase().includes(q)));
  return `<div class="pagehead"><div><h1>Guides</h1><p>Step-by-step farms written from the wiki, the drop tables and the most-watched guide videos. Tick steps as you go; make one a goal and it becomes your next step.</p></div></div>
  <div class="filters"><div class="seg">${cats.map(c => `<button class="${c === S.gfilter ? 'on' : ''}" data-act="gfilter" data-value="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <input id="gq" type="search" placeholder="Filter guides" value="${esc(S.gq)}" data-input="gq" style="flex:1;max-width:260px">
    <span class="row small muted">Only what I can do <button class="switch ${S.gonly ? 'on' : ''}" data-act="toggle" data-key="gonly" aria-label="Only what I can do"></button></span></div>
  <div class="grid auto">${list.map((g, i) => `
    <article class="card gcard lift reveal ${g.available ? '' : 'locked'}" style="--i:${i}" data-act="guide" data-id="${g.id}" tabindex="0">
      <div class="row between"><span class="label">${esc(g.category)}</span>${g.available ? '' : `<span class="tag" title="${esc(g.missing.join(', '))}">${icon('lock')} Locked</span>`}</div>
      <h3>${esc(g.title)}</h3><p>${esc(g.summary)}</p>
      <div class="row between"><span class="dim">${icon('clock')} ~${g.minutes} min</span><span class="dim">${g.progress}/${g.steps} steps</span></div>
      <div class="bar"><i style="--p:${Math.round(g.progress / g.steps * 100)}%"></i></div>
    </article>`).join('') || '<div class="empty">No guides match.</div>'}</div>`;
};
function nodeChip(n) {
  if (!n) return '';
  const lv = n.levels?.[0] ? ` · lv ${n.levels[0]}-${n.levels[1]}` : '';
  return `<span class="nodechip">${icon('map')} <b>${esc(n.name)}</b> (${esc(n.planet || '')})${n.type ? ` · ${esc(n.type)}` : ''}${n.faction ? ` · ${esc(n.faction)}` : ''}${esc(lv)}</span>`;
}
function guideDetail() {
  const g = S.guideData;
  if (!g || g.id !== S.guide) return `<div class="card"><div class="skeleton" style="height:28px;width:40%"></div><div class="skeleton" style="height:16px;margin-top:14px"></div><div class="skeleton" style="height:16px;margin-top:8px;width:80%"></div></div>`;
  const st = S.st, prog = new Set(st.player.guide_progress?.[g.id] || []);
  const meta = st.guides.find(x => x.id === g.id) || {};
  const isGoal = (st.player.goals || []).some(x => x.guide === g.id);
  const pct = Math.round(prog.size / g.steps.length * 100);
  const steps = g.steps.map((s, i) => {
    const on = prog.has(i);
    const extra = [s.node_info ? nodeChip(s.node_info) : s.node ? `<span class="nodechip">${icon('map')} ${esc(s.node.replace('|', ', '))}</span>` : '',
      s.where ? `<span class="nodechip">${icon('map')} ${esc(s.where)}</span>` : '',
      s.guide ? `<button class="small ghost" data-act="guide" data-id="${s.guide}">${icon('book')} Guide</button>` : '',
      (s.items || []).map(it => `<button class="small ghost" data-act="find" data-name="${esc(it)}">${icon('target')} ${esc(it)}</button>`).join('')].join(' ');
    return `<div class="gstep reveal ${on ? 'done' : ''}" style="--i:${i + 2}">
      <button class="check ${on ? 'on' : ''}" data-act="step" data-guide="${g.id}" data-index="${i}" data-on="${on ? 0 : 1}" aria-label="Step ${i + 1} done"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button>
      <div class="body"><div class="text">${esc(s.text)}</div><div class="row wrap" style="gap:6px">${extra}</div></div></div>`;
  }).join('');
  return `<div class="pagehead reveal" style="--i:0"><div><button class="ghost small" data-act="guide-back">${icon('right', '')} All guides</button>
      <h1 style="margin-top:10px">${esc(g.title)}</h1><p>${esc(g.summary)}</p></div>
    <div class="row">${meta.available === false ? `<span class="tag">${icon('lock')} ${esc(meta.missing?.join(', '))}</span>` : ''}
      <button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-guide'}" data-id="${g.id}">${icon('goal')} ${isGoal ? 'This is a goal' : 'Make this my goal'}</button></div></div>
  <div class="cols"><div class="card reveal" style="--i:1"><div class="row between"><h3>Steps</h3><div class="row"><span class="dim small">${prog.size}/${g.steps.length}</span>${prog.size ? `<button class="small ghost" data-act="guide-reset" data-id="${g.id}">Reset</button>` : ''}</div></div>
      <div class="bar" style="margin:10px 0 4px"><i style="--p:${pct}%"></i></div>${steps}</div>
    <div class="stack">
      ${g.tips?.length ? `<div class="card reveal" style="--i:3"><h3>${icon('star')} Tips</h3><ul class="small muted">${g.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      <div class="card reveal sources" style="--i:4"><h3>Sources</h3><div class="tiny dim" style="margin:4px 0 6px">Written in our own words; credit to these creators.</div>${(g.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${icon('ext')} <span>${esc(s.title)} <span class="dim">· ${esc(s.by)}</span></span></a>`).join('')}</div>
    </div></div>`;
}
AFTER.guides = () => {
  if (S.guide && (!S.guideData || S.guideData.id !== S.guide)) api.get(`/api/guide?id=${encodeURIComponent(S.guide)}`).then(g => { S.guideData = g; S.last = ''; render(); }).catch(e => toast(e.message, 'error'));
};

// ----- Find -----
function sourceRow(s) {
  let what = '', where = '';
  if (s.kind === 'mission') {
    const n = s.node_info || {};
    what = `${s.label} <span class="dim">· ${esc(s.type || '')}${s.rotation ? ` · rot ${s.rotation}` : ''}</span>`;
    where = [n.faction, n.levels?.[0] ? `lv ${n.levels[0]}-${n.levels[1]}` : ''].filter(Boolean).join(' · ');
  } else if (s.kind === 'relic') {
    what = `${esc(s.label)} ${s.vaulted ? '<span class="tag warn">vaulted</span>' : '<span class="tag good">farmable</span>'}`;
    where = (s.farm || []).map(f => `${f.label}${f.rotation ? ' ' + f.rotation : ''}`).join(', ');
  } else { what = esc(s.label); }
  const ic = { mission: 'map', relic: 'relic', vendor: 'coin', bounty: 'quest', enemy: 'target', farm: 'map', planet: 'globe', tip: 'star' }[s.kind] || 'dot';
  const kname = { farm: 'best spot', planet: 'planets' }[s.kind] || s.kind;
  return `<div class="src"><span class="tag ${s.kind === 'tip' ? 'warn' : 'accent'}">${icon(ic)} ${esc(kname)}</span><div><div>${what}</div>${where ? `<div class="tiny dim">${esc(where)}</div>` : ''}</div><span class="pct">${s.chance != null && s.kind !== 'vendor' ? `${s.chance}%` : ''}</span></div>`;
}
VIEW_RENDER.find = () => {
  const d = S.findData;
  let body = '';
  if (S.find && !d) body = `<div class="card"><div class="skeleton" style="height:90px"></div></div>`;
  else if (d) {
    const tagsHtml = tags([d.kind && `<span class="tag accent">${esc(d.kind)}</span>`, d.mr ? `<span class="tag">MR ${d.mr}</span>` : '',
      d.vaulted ? '<span class="tag warn">Vaulted</span>' : '', d.tradable ? '<span class="tag good">Tradable</span>' : '', d.ducats ? `<span class="tag">${d.ducats} ducats</span>` : '']);
    const img = d.image || d.thumb;
    const parts = (d.partSources || []).map(p => `<div class="card flat" style="margin-top:10px"><h4>${esc(p.part)}</h4>${p.sources.map(sourceRow).join('') || '<div class="dim small">No drop location known: buy it or check the wiki.</div>'}</div>`).join('');
    const isGoal = (S.st.player.goals || []).some(g => g.item === d.name);
    body = `<div class="cols"><div class="card reveal" style="--i:1">
        <div class="row top">${img ? `<img class="thumb big" src="${esc(img)}" alt="" loading="lazy">` : ''}
          <div style="flex:1"><h2>${esc(d.name)}</h2><div class="row wrap" style="margin-top:8px">${tagsHtml}</div>
          <div class="row wrap" style="margin-top:14px">
            <button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-item'}" data-name="${esc(d.name)}">${icon('goal')} ${isGoal ? 'Goal added' : 'Add as goal'}</button>
            ${d.slug ? `<button data-act="market-open" data-slug="${esc(d.slug)}">${icon('coin')} Price check</button>` : ''}
            ${d.wiki ? `<a class="btn" href="${esc(d.wiki)}" target="_blank" rel="noopener">${icon('ext')} Wiki</a>` : ''}</div></div></div>
        <hr class="sep"><h3>Where to get it</h3>
        ${d.advice ? `<div class="nodechip warnchip">${icon('lock')} ${esc(d.advice)}</div>` : ''}
        ${(d.sources || []).map(sourceRow).join('') || (d.partSources?.length ? '<div class="dim small" style="margin-top:6px">Build it from the parts on the right.</div>' : '<div class="dim small" style="margin-top:6px">No drop location in the official tables: it may come from a vendor, quest or the market.</div>')}
        ${d.rewards ? `<hr class="sep"><h3>Rewards</h3>${d.rewards.map(r => `<div class="src"><span class="tag ${r.rarity === 'Rare' ? 'warn' : r.rarity === 'Uncommon' ? 'info' : ''}">${esc(r.rarity)}</span><span>${esc(r.item)}</span><span class="pct">${r.chance}%</span></div>`).join('')}` : ''}
      </div><div class="stack">${parts ? `<div class="card reveal" style="--i:2"><h3>Parts</h3>${parts}</div>` : ''}</div></div>`;
  } else body = `<div class="grid auto">${['Rhino', 'Wisp Prime', 'Galvanized Aptitude', 'Arcane Energize', 'Orokin Cell', 'Kuva', 'Axi A17', 'Gauss'].map((x, i) => `<button class="card lift reveal" style="--i:${i};justify-content:flex-start" data-act="find" data-name="${x}">${icon('target')} ${x}</button>`).join('')}</div>`;
  return `<div class="pagehead"><div><h1>Find anything</h1><p>Type an item, Warframe, weapon, mod, arcane, relic or resource. The coach routes you to the best node (with drop chance), relic or vendor.</p></div></div>
  <div class="bigsearch" style="margin-bottom:var(--gap)">${icon('search')}<input id="findq" type="search" autocomplete="off" placeholder="e.g. Wisp Prime, Serration, Neural Sensors" value="${esc(S.findq || '')}" data-input="findq"><div id="findsug"></div></div>${body}`;
};
AFTER.find = () => { if (!S.find) $('#findq')?.focus(); };

// ----- Market -----
function spark(trend) {
  const pts = (trend || []).map(t => t[1]).filter(v => v != null);
  if (pts.length < 2) return '';
  const max = Math.max(...pts), min = Math.min(...pts), w = 300, h = 56, span = max - min || 1;
  const xy = pts.map((v, i) => [i / (pts.length - 1) * w, h - 4 - (v - min) / span * (h - 10)]);
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs><path class="a" d="${d}L${w},${h}L0,${h}Z"/><path class="l" d="${d}"/></svg>`;
}
function orderTable(rows, buying) {
  if (!rows?.length) return '<div class="dim small" style="padding:10px 0">Nobody online right now.</div>';
  return `<table class="orders"><thead><tr><th>Player</th><th>Price</th><th>Qty</th>${rows.some(r => r.rank != null) ? '<th>Rank</th>' : ''}<th></th></tr></thead><tbody>
    ${rows.map(r => `<tr><td><span class="status ${esc(r.status)}"></span>${esc(r.name)} <span class="tiny dim">${r.rep ? `+${r.rep}` : ''}</span></td><td class="price plat">${r.platinum}</td><td>${r.quantity ?? ''}</td>${rows.some(x => x.rank != null) ? `<td>${r.rank ?? ''}</td>` : ''}
      <td style="text-align:right"><button class="small" data-act="copy" data-text="${esc(r.whisper)}" title="${esc(r.whisper)}">${icon('copy')} ${buying ? 'Buy' : 'Sell to'}</button></td></tr>`).join('')}</tbody></table>`;
}
function alertBox(d, watching) {
  const cheapest = (d.top?.sell || []).filter(o => o.status === 'ingame').map(o => o.platinum).sort((a, b) => a - b)[0];
  const deal = S.st.deal?.slug === d.slug ? S.st.deal : null;
  if (watching?.below) return `<div class="alertbox"><div class="row between wrap"><b>${icon('bell')} Alert on: ${watching.below}p or less</b><button class="small ghost" data-act="watch-remove" data-slug="${esc(d.slug)}">${icon('x')} Stop</button></div>
    <div class="tiny dim">${watching.last != null ? `Cheapest seller when last checked: ${watching.last}p. ` : ''}Checked every 5 minutes, even while you play. When someone sells it at your price, the HUD tells you and ${esc(key('copy'))} copies their whisper for chat.</div>
    ${deal ? `<div class="row wrap" style="margin-top:8px"><span class="tag good">${deal.price}p from ${esc(deal.seller)}</span><button class="small primary" data-act="copy" data-what="Whisper" data-text="${esc(deal.whisper)}">${icon('copy')} Copy whisper</button></div>` : ''}</div>`;
  return `<div class="alertbox"><b>${icon('bell')} Price alert</b><div class="tiny dim" style="margin:4px 0 8px">${cheapest ? `Cheapest seller in game now: ${cheapest}p. ` : ''}Set the price you'd pay. When someone in game sells it for that or less, the HUD tells you and ${esc(key('copy'))} copies their whisper for chat.</div>
    <div class="row wrap"><span class="row small">Alert me at <input id="wbelow" type="number" min="1" value="${cheapest ? Math.max(1, Math.floor(cheapest * 0.85)) : ''}" style="width:90px"> p or less</span><button class="small primary" data-act="watch-add" data-slug="${esc(d.slug)}">${icon('bell')} Alert me</button></div></div>`;
}
// ----- Riven helper (Market tab) -----
const RIV_COL = { kitgun: 'pistol', zaw: 'melee' };
const aan = s => /^[aeiou]/i.test(s) ? 'an' : 'a';
const rivName = slug => (S.rivAttrs || []).find(a => a.slug === slug)?.name || slug;
const rivAttr = slug => (S.rivAttrs || []).find(a => a.slug === slug) || {};
function rivValue(slug, v) {  // as the riven shows it: +182.6%, -49.6%, x1.46, 2.7m
  const a = rivAttr(slug), n = +v;
  if (a.shown === 'multiply') return `x${n.toFixed(2)}`;
  if (a.shown === 'absolute') return `${n > 0 ? '+' : ''}${n}${a.unit || ''}`;
  return `${n > 0 ? '+' : ''}${n}%`;
}
const rivQ = q => q == null ? '–' : `${Math.round(q * 100)}`;
const rivCls = q => q == null ? '' : q >= .75 ? 'good' : q >= .5 ? 'info' : q >= .25 ? 'warn' : 'bad';
function rivenForm() {
  const w = S.rivW, col = w ? (RIV_COL[w.type] || w.type) : null;
  const attrs = (S.rivAttrs || []).filter(a => !col || a.columns.includes(col));
  const opts = (sel, ok) => `<option value="">Pick a stat</option>${attrs.filter(ok).map(a => `<option value="${esc(a.slug)}" ${a.slug === sel ? 'selected' : ''}>${esc(a.name)}${a.spliced ? ' (spliced)' : ''}</option>`).join('')}`;
  const row = (k, positive) => `<div class="row" style="gap:8px;margin-top:8px"><span class="tag ${positive ? 'good' : 'warn'}" style="min-width:28px;text-align:center">${positive ? '+' : '−'}</span>
    <select data-act="riv-s${k}" style="flex:1">${opts(S['riv-s' + k], a => positive ? !a.negativeOnly : !a.positiveOnly)}</select>
    <input type="number" step="0.01" placeholder="${positive ? 'e.g. 182.6' : 'e.g. -49.6'}" value="${esc(S['rivv' + k] || '')}" data-input="rivv${k}" style="width:120px" aria-label="Value"></div>`;
  return `<div class="card reveal" style="--i:1"><h2>${icon('star')} Riven helper</h2>
    <p class="small muted" style="margin-top:4px">Type your riven's weapon, rank and traits as the game shows them. The coach grades each roll with the wiki's formula and prices it from what warframe.market has listed.</p>
    <div class="row wrap" style="gap:10px;margin-top:12px;align-items:flex-end">
      <div class="bigsearch" style="flex:1;min-width:220px">${w?.thumb ? `<img class="thumb" src="${esc(w.thumb)}" alt="" style="position:absolute;left:8px;top:7px;width:26px;height:26px">` : icon('search')}<input id="rivq" type="search" autocomplete="off" placeholder="Weapon, e.g. Torid" value="${esc(S.rivq || '')}" data-input="rivq"><div id="rivsug"></div></div>
      <label class="small">Mod rank <select data-act="riv-rank">${[8, 7, 6, 5, 4, 3, 2, 1, 0].map(r => `<option value="${r}" ${String(S['riv-rank'] ?? 8) === String(r) ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="small" title="The number by the circular arrow at the bottom right of the riven">Cycles <input type="number" min="0" step="1" placeholder="0" value="${esc(S.rivrolls ?? '')}" data-input="rivrolls" style="width:80px"></label></div>
    ${w ? `<div class="tiny dim" style="margin-top:6px">${esc(w.name)}: ${aan(w.type)} ${esc(w.type)} riven. Faction damage is typed as shown (x1.46); recoil and zoom keep their sign.</div>` : ''}
    <div style="margin-top:6px">${row(0, true)}${row(1, true)}${row(2, true)}${row('n', false)}</div>
    <div class="row wrap" style="margin-top:12px"><button class="primary" data-act="riv-grade" ${w && !S.rivBusy ? '' : 'disabled'}>${S.rivBusy ? '<span class="spinner"></span> Checking…' : `${icon('check')} Grade and price it`}</button>
      <button class="ghost small" data-act="riv-reset">${icon('x')} Clear</button></div>
    <div class="tiny dim" style="margin-top:8px">The third positive and the negative are optional. Leave a value empty to skip that trait.</div></div>`;
}
function rivenResult(d) {
  if (!d) return '';
  if (d.error) return `<div class="card"><p class="bad">${esc(d.error)}</p></div>`;
  const g = d.grade, m = d.market || {}, wn = esc(d.weapon.name);
  const traits = g.traits.map(t => `<div class="src" style="align-items:center"><span class="tag ${t.positive ? 'good' : 'warn'}">${t.positive ? '+' : '−'}</span>
      <div style="flex:1"><div><b>${esc(rivName(t.slug))}</b> ${esc(rivValue(t.slug, t.value))}${t.spliced ? ' <span class="tag">spliced</span>' : ''}${t.impossible ? ' <span class="tag bad">can’t be</span>' : ''}</div>
        <div class="bar" style="margin:6px 0 4px"><i style="--p:${Math.round((t.quality || 0) * 100)}%"></i></div>
        <div class="tiny dim">Could roll ${esc(rivValue(t.slug, t.range[0]))} to ${esc(rivValue(t.slug, t.range[1]))}${t.positive ? '' : ' (smaller is better)'} · best: ${esc(rivValue(t.slug, t.best))}</div></div>
      <span class="pct"><span class="tag ${rivCls(t.quality)}">${rivQ(t.quality)}/100</span></span></div>`).join('');
  const nameList = xs => xs.map(s => esc(rivName(s))).join(', ');
  const num = x => Number(x).toLocaleString('en-US');
  const mil = x => x >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : num(Math.round(x / 100) * 100);
  const o = d.odds, k = d.kuva, curse = g.traits.find(t => !t.positive);
  const rare = o ? `<div class="src"><span class="tag accent">how rare</span><div>
      <div>About <b>1 in ${num(o.positives)}</b> cycles rolls these ${g.traits.length - (curse ? 1 : 0)} positives: roughly ${mil(o.kuva)} Kuva. With ${curse ? `a ${esc(rivName(curse.slug))} curse` : 'no curse'} as well, 1 in ${num(o.exact)}.</div>
      <div class="tiny dim">Lock one of them while cycling and it's 1 in ${num(o.locked)}, at double the cost: about ${mil(o.kuva_locked)} Kuva. Counted from the ${o.pool} traits ${aan(d.weapon.name)} ${wn} riven can roll, as if each were equally likely: DE hasn't published the real odds.</div></div></div>` : '';
  const spent = k ? `<div class="src"><span class="tag">Kuva</span><div><div>Cycled ${num(k.rolls)} time${k.rolls === 1 ? '' : 's'}: about ${num(k.spent)} Kuva in it so far.</div>
      <div class="tiny dim">The next cycle costs ${num(k.next)} Kuva, or ${num(k.next_locked)} with a trait locked.</div></div></div>` : '';
  const prices = p => p.listings ? `${p.listings}${p.listings >= 100 ? '+' : ''} listed from <b class="plat">${p.low}</b>, middle ${p.median}p` : 'none listed right now';
  let market = '';
  if (m.error) market = `<p class="small bad">${esc(m.error)}</p>`;
  else if (m.same) {
    const b = m.best || {};
    const whisper = r => `/w ${r.seller} Hi! I want to buy your ${d.weapon.name} ${r.name ? r.name.replace(/^./, c => c.toUpperCase()) : ''} riven for ${r.price} platinum. (warframe.market)`;
    market = `<h3 style="margin-top:4px">${icon('coin')} On warframe.market</h3>
      <div class="src"><span class="tag accent">your stats</span><div><div>${prices(m.same)}${m.same.online ? `, ${m.same.online} seller${m.same.online > 1 ? 's' : ''} online` : ''}.</div>
        ${m.rank_among != null ? `<div class="tiny dim">Your roll is better than ${Math.round(m.rank_among * 100)}% of ${m.graded < m.same.listings ? `the ${m.graded} whose numbers fit this riven (the other ${m.same.listings - m.graded} have typos, or numbers from before Hotfix 44.1.3 evened out riven stats)` : 'them'}.${m.better.listings ? ` ${m.better.listings} better roll${m.better.listings > 1 ? 's' : ''} ask from ${m.better.low}p (middle ${m.better.median}p).` : ' No listed riven rolls these stats better.'}</div>` : ''}</div></div>
      ${b.pos?.length ? `<div class="src"><span class="tag warn">sells best</span><div><div>${b.yours ? '<b>You have it:</b> ' : ''}${nameList(b.pos)}${b.curse ? `, usually with a ${esc(rivName(b.curse))} curse` : ''}.</div>
        <div class="tiny dim">How often each stat is on the ${b.sample} priciest fixed-price ${wn} rivens: ${b.share.map(s => `${esc(rivName(s.slug))} ${Math.round(s.share * 100)}%`).join(' · ')}.</div>
        ${b.yours ? '' : `<div class="tiny dim">That roll: ${prices(b)}.</div>`}</div></div>` : ''}
      <div class="src"><span class="tag">any ${wn}</span><div><div>${prices(m.weapon)}.</div><div class="tiny dim">The cheapest end: weak rolls and leftovers.</div></div></div>
      ${m.same.cheapest?.length ? `<h4 style="margin-top:12px">Cheapest with your stats</h4>${m.same.cheapest.map(r => `<div class="src"><span class="tag ${rivCls(r.quality)}">${rivQ(r.quality)}/100</span>
        <div><div><b class="plat">${r.price}</b> · ${esc((r.name || '').replace(/^./, c => c.toUpperCase()))} · rank ${r.rank} · ${r.rolls ?? '?'} rolls</div><div class="tiny dim">${esc(r.seller || '')} · ${esc(r.status || '')}</div></div>
        ${r.seller ? `<button class="small" data-act="copy" data-what="Whisper" data-text="${esc(whisper(r))}">${icon('copy')} Whisper</button>` : ''}</div>`).join('')}` : ''}
      <div class="row wrap" style="margin-top:10px"><a class="btn small" href="${esc(m.url)}" target="_blank" rel="noopener">${icon('ext')} See them on warframe.market</a></div>
      <p class="tiny dim" style="margin-top:8px">These are asking prices; trades often settle lower. Quality on listings comes from the same formula, using each seller's numbers.</p>`;
  }
  return `<div class="card reveal" style="--i:2"><div class="row top">${d.weapon.thumb ? `<img class="thumb big" src="${esc(d.weapon.thumb)}" alt="">` : ''}<div style="flex:1">
      <h2>${wn} riven: <span class="${rivCls(g.quality)}">${esc(g.label || '?')}</span> ${g.quality != null ? `<span class="dim">${rivQ(g.quality)}/100</span>` : ''}</h2>
      ${g.better_than != null ? `<div class="small muted" style="margin-top:4px">Better than ${(g.better_than * 100).toFixed(g.better_than > .99 ? 1 : 0)}% of the rolls these stats can have (rank ${g.rank}).</div>` : ''}</div></div>
    ${g.errors?.length ? `<div class="nodechip warnchip" style="display:block;margin-top:10px">${g.errors.map(esc).join('<br>')}</div>` : ''}
    <div style="margin-top:10px">${traits}${rare}${spent}</div>
    <hr class="sep">${market}</div>`;
}
const rivenView = () => rivenForm() + rivenResult(S.rivData);
async function loadRivenLists() {
  if (S.rivLoading || (S.rivWeapons && S.rivAttrs)) return;
  S.rivLoading = true;
  try {
    const [w, a] = await Promise.all([api.get('/api/riven/weapons'), api.get('/api/riven/attributes')]);
    S.rivWeapons = Array.isArray(w) ? w : []; S.rivAttrs = a;
    if (w?.error) toast(w.error, 'error');
  } catch (e) { toast(e.message, 'error'); }
  S.rivLoading = false; S.last = ''; render();
}
const rivenSuggest = q => {
  if (q.length < 2 || !S.rivWeapons) return suggestBox('#rivsug', [], () => { });
  const low = q.toLowerCase();
  const hits = S.rivWeapons.filter(w => w.name.toLowerCase().includes(low))
    .sort((a, b) => (b.name.toLowerCase().startsWith(low) - a.name.toLowerCase().startsWith(low)) || a.name.length - b.name.length).slice(0, 12);
  suggestBox('#rivsug', hits.map(w => ({ ...w, kind: w.type })), w => { S.rivW = w; S.rivq = w.name; S.rivData = null; S.last = ''; render(); });
};
async function gradeRiven() {
  const traits = [];
  for (const k of [0, 1, 2, 'n']) {
    const slug = S['riv-s' + k], v = S['rivv' + k];
    if (slug && v !== undefined && v !== '' && !isNaN(+v)) traits.push({ slug, value: +v, positive: k !== 'n' });
  }
  if (traits.filter(t => t.positive).length < 2) return toast('A riven has at least 2 positive traits: pick their stats and type their numbers.', 'error');
  S.rivBusy = true; S.last = ''; render();
  const rolls = S.rivrolls === undefined || S.rivrolls === '' ? null : +S.rivrolls;
  try { S.rivData = await api.post('/api/riven/report', { weapon: S.rivW.slug, rank: +(S['riv-rank'] ?? 8), traits, rolls }); }
  catch (e) { S.rivData = { error: e.message }; }
  S.rivBusy = false; S.last = ''; render();
}
VIEW_RENDER.market = () => {
  const st = S.st, d = S.marketData;
  let panel = '';
  if (S.market && !d) panel = `<div class="card"><div class="row"><span class="spinner"></span><span class="muted">Asking warframe.market…</span></div></div>`;
  else if (d?.error) panel = `<div class="card"><span class="bad">${esc(d.error)}</span></div>`;
  else if (d) {
    const it = d.item || {}, s = d.stats || {};
    const ranks = it.maxRank ? `<div class="seg"><button class="${!S.rank ? 'on' : ''}" data-act="rank" data-value="">Unranked</button><button class="${S.rank === it.maxRank ? 'on' : ''}" data-act="rank" data-value="${it.maxRank}">Max rank (${it.maxRank})</button></div>` : '';
    const watching = (st.player.watch || []).find(w => w.slug === d.slug);
    panel = `<div class="card reveal" style="--i:1"><div class="row top">${it.thumb ? `<img class="thumb big" src="${esc(it.thumb)}" alt="">` : ''}
        <div style="flex:1"><h2>${esc(d.name)}</h2><div class="row wrap" style="margin-top:8px">${it.ducats ? `<span class="tag">${it.ducats} ducats</span>` : ''}${it.vaulted ? '<span class="tag warn">Vaulted</span>' : ''}${ranks}
          <a class="btn small" href="${esc(d.url)}" target="_blank" rel="noopener">${icon('ext')} warframe.market</a></div></div></div>
      <div class="grid g3" style="margin-top:16px"><div class="timer"><span class="label">Sold for (48 h)</span><span class="big-num plat">${s.median48 ?? '–'}</span><div class="tiny dim">${s.volume48 || 0} trades</div></div>
        <div class="timer"><span class="label">90-day median</span><span class="big-num plat">${s.median90 ?? '–'}</span><div class="tiny dim">${s.volume90 || 0} trades</div></div>
        <div class="timer"><span class="label">Suggested listing</span><span class="big-num plat">${d.plan?.list ?? '–'}</span><div class="tiny dim">${d.plan?.instant ? `instant: ${d.plan.instant}p` : ''}</div></div></div>
      ${spark(s.trend)}
      <p class="small muted">${esc(d.plan?.text || '')}</p>
      <div class="row wrap"><button class="small" data-act="copy" data-what="Listing" data-text="${esc(`WTS [${d.name}]${S.rank != null ? ` rank ${S.rank}` : ''} ${d.plan?.list ?? ''}p`)}">${icon('copy')} Copy trade-chat line</button>
</div>
      ${alertBox(d, watching)}
    </div>
    <div class="grid g2"><div class="card reveal" style="--i:2"><h3>Sellers online</h3><div class="tiny dim" style="margin-bottom:6px">Cheapest players who are in game. “Buy” copies the whisper.</div>${orderTable(d.top?.sell, true)}</div>
      <div class="card reveal" style="--i:3"><h3>Buyers online</h3><div class="tiny dim" style="margin-bottom:6px">Highest offers. “Sell to” copies a whisper to that buyer.</div>${orderTable(d.top?.buy, false)}</div></div>`;
  } else panel = `<div class="card empty">${icon('coin')}<div>Search an item to see live prices, who’s selling right now, and what to list at.</div></div>`;
  const rd = S.relicData;
  const relic = `<div class="card reveal" style="--i:4"><h3>${icon('relic')} Relic helper</h3><div class="tiny dim" style="margin:4px 0 10px">Pick the relic you’re opening: when the reward screen shows, the HUD lists its parts by price.</div>
    <div class="bigsearch"><input id="relicq" type="search" placeholder="e.g. Axi A17" value="${esc(S.relicq || '')}" data-input="relicq" style="padding-left:14px"><div id="relicsug"></div></div>
    ${rd ? (rd.error ? `<p class="bad small">${esc(rd.error)}</p>` : `<div class="row between" style="margin-top:12px"><b>${esc(rd.relic)}</b>${rd.vaulted ? '<span class="tag warn">Vaulted</span>' : '<span class="tag good">Farmable</span>'}</div>
      ${rd.rewards.map(r => `<div class="src"><span class="tag ${r.rarity === 'Rare' ? 'warn' : r.rarity === 'Uncommon' ? 'info' : ''}">${esc(r.rarity)}</span><span>${esc(r.item)}</span><span class="pct">${r.platinum != null ? `<span class="plat">${r.platinum}</span>` : '–'} <span class="tiny dim">${r.ducats ? r.ducats + 'd' : ''}</span></span></div>`).join('')}
      ${rd.value ? `<div class="tiny dim" style="margin-top:8px">Average value: ${Object.entries(rd.value).map(([k, v]) => `${k} ${v}p`).join(' · ')}${rd.ducats?.Intact ? ` · ${Math.round(rd.ducats.Intact)} to ${Math.round(rd.ducats.Radiant)} ducats` : ''}</div>
        <div class="tiny" style="margin-top:4px">${refineTip(rd.value)}</div>` : ''}
      <button class="small ${st.player.relic === rd.relic ? '' : 'primary'}" style="margin-top:10px" data-act="relic-use" data-name="${esc(rd.relic)}">${st.player.relic === rd.relic ? 'Used on the reward screen' : 'Use on the reward screen'}</button>`) : ''}</div>`;
  const deal = st.deal;
  const watch = (st.player.watch || []).length ? `<div class="card reveal" style="--i:5"><h3>${icon('bell')} Price alerts</h3><div class="tiny dim">Checked every 5 minutes, even while you play.</div>
    ${deal ? `<div class="nodechip" style="display:block;margin-top:10px">${icon('bell')} <b>${esc(deal.name)}</b>: ${deal.price}p from ${esc(deal.seller)}<div class="row wrap" style="margin-top:8px"><button class="small primary" data-act="copy" data-what="Whisper" data-text="${esc(deal.whisper)}">${icon('copy')} Copy whisper</button><span class="tiny dim">or press ${esc(key('copy'))} in game</span></div></div>` : ''}
    ${st.player.watch.map(w => `<div class="src"><span class="tag ${w.last != null && ((w.below && w.last <= w.below) || (w.above && w.last >= w.above)) ? 'good' : ''}" title="Cheapest seller in game when last checked">${w.last != null ? w.last + 'p' : '…'}</span><button class="linkbtn" data-act="market-open" data-slug="${esc(w.slug)}">${esc(w.name)}</button><span class="row"><span class="tiny dim">${w.below ? `buy at ${w.below}p or less` : ''}${w.above ? `sell at ${w.above}p or more` : ''}</span><button class="icon ghost small" data-act="watch-remove" data-slug="${esc(w.slug)}" title="Stop this alert">${icon('x')}</button></span></div>`).join('')}</div>` : '';
  const rivensOn = S.mtab === 'rivens';
  const tabs = `<div class="seg"><button class="${rivensOn ? '' : 'on'}" data-act="mtab" data-value="items">Items</button><button class="${rivensOn ? 'on' : ''}" data-act="mtab" data-value="rivens">${icon('star')} Rivens</button></div>`;
  return `<div class="pagehead"><div><h1>Market</h1><p>Live warframe.market prices. Buying and selling happens in game: the coach copies the whisper, you paste it in chat. No account or password needed.</p></div>${tabs}</div>
  ${rivensOn ? '' : `<div class="bigsearch" style="margin-bottom:var(--gap)">${icon('search')}<input id="mq" type="search" autocomplete="off" placeholder="Search a tradable item (prime parts, mods, arcanes, relics…)" value="${esc(S.mq || '')}" data-input="mq"><div id="msug"></div></div>`}
  <div class="cols"><div class="stack">${rivensOn ? rivenView() : panel}</div><div class="stack">${relic}${watch}</div></div>`;
};
AFTER.market = () => {
  if (S.mtab === 'rivens') return loadRivenLists();
  if (S.market && !S.marketData && S.marketLoading !== `${S.market}|${S.rank}`) loadMarket();
  if (!S.market) $('#mq')?.focus();
};
async function loadMarket() {
  const slug = S.market, rank = S.rank;
  S.marketLoading = `${slug}|${rank}`;
  try {
    const d = await api.get(`/api/market?slug=${encodeURIComponent(slug)}${rank != null ? `&rank=${rank}` : ''}`);
    if (S.market === slug) { S.marketData = d; S.last = ''; render(); }
  } catch (e) { S.marketData = { error: e.message }; S.last = ''; render(); }
  finally { S.marketLoading = null; }
}

// ----- Achievements -----
function rateClass(r) { return r == null ? '' : r >= 20 ? 'good' : r >= 5 ? 'info' : r >= 2 ? 'warn' : 'bad'; }
VIEW_RENDER.achievements = () => {
  const d = S.achData, sum = S.st.achievements || {};
  if (!d) return `<div class="pagehead"><div><h1>Achievement Hunter</h1></div></div><div class="card"><div class="row"><span class="spinner"></span><span class="muted">Reading your achievements…</span></div></div>`;
  const cats = ['All', ...new Set(d.items.map(a => a.cat))];
  const q = S.achQ.toLowerCase();
  let list = d.items.filter(a => (S.achFilter === 'all' || (S.achFilter === 'missing' ? !a.done : a.done)) && (S.achCat === 'All' || a.cat === S.achCat)
    && (!q || (a.name + ' ' + a.desc).toLowerCase().includes(q)));
  if (S.achSort === 'rare') list = [...list].sort((a, b) => (a.rate ?? 99) - (b.rate ?? 99));
  else if (S.achSort === 'cat') list = [...list].sort((a, b) => a.cat.localeCompare(b.cat) || (b.rate ?? 0) - (a.rate ?? 0));
  const pct = d.total ? Math.round(d.done / d.total * 100) : 0;
  const goals = new Set((S.st.player.goals || []).map(g => g.achievement).filter(Boolean));
  const rows = list.slice(0, 220).map((a, i) => {
    const open = S.achOpen.has(a.api);
    const links = [a.guide ? `<button class="small" data-act="guide" data-id="${a.guide}">${icon('book')} Guide</button>` : '',
      a.quest ? `<button class="small" data-act="nav" data-view="progress">${icon('quest')} Quest on Progress</button>` : '',
      a.activity ? `<button class="small" data-act="nav" data-view="today">${icon('list')} On Today</button>` : '',
      a.find ? `<button class="small" data-act="find" data-name="${esc(a.find)}">${icon('target')} ${esc(a.find)}</button>` : '',
      a.link ? `<a class="btn small" href="${esc(a.link)}" target="_blank" rel="noopener">${icon('ext')} Map / guide</a>` : '',
      !a.done ? `<button class="small ${goals.has(a.api) ? '' : 'primary'}" data-act="${goals.has(a.api) ? 'noop' : 'goal-ach'}" data-id="${a.api}">${icon('goal')} ${goals.has(a.api) ? 'Goal set' : 'Make it a goal'}</button>` : '',
      d.source === 'manual' ? `<button class="small ghost" data-act="ach-tick" data-id="${a.api}" data-value="${a.done ? 0 : 1}">${icon('check')} ${a.done ? 'Not done' : 'I have it'}</button>` : ''].join('');
    const node = a.node ? `<span class="nodechip">${icon('map')} ${esc(a.node.replace('|', ', '))}</span>` : '';
    return `<div class="ach reveal ${a.done ? 'done' : ''} ${open ? 'open' : ''}" style="--i:${Math.min(i, 14)}">
      <div class="achead" data-act="ach-toggle" data-id="${a.api}">
        ${a.icon ? `<img class="aicon" src="${esc(a.icon)}" alt="" loading="lazy">` : `<span class="aicon">${icon('trophy')}</span>`}
        <div class="atxt"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div>
        <div class="ameta"><span class="tag">${esc(a.cat)}</span>${a.rate != null ? `<span class="tag ${rateClass(a.rate)}" title="Share of Steam players who have it">${a.rate}%</span>` : ''}${a.done ? `<span class="tag good">${icon('check')} Done</span>` : ''}${icon(open ? 'up' : 'down', 'dim')}</div>
      </div>
      ${open ? `<div class="acbody"><ol class="steps">${a.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="row wrap" style="gap:6px;margin-top:10px">${node}${links}</div></div>` : ''}
    </div>`;
  }).join('');
  return `<div class="pagehead"><div><h1>Achievement Hunter</h1><p>${d.source === 'steam' ? 'Read from Steam on this PC: it updates by itself when you unlock one.' : 'Steam wasn\'t found on this PC, so tick the ones you have.'} Easiest first: the percentage is how many Steam players have it.</p></div>
    <div class="row"><div class="ring" style="--p:${pct};--size:64px"><svg viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="15.9"/><circle class="fg" cx="18" cy="18" r="15.9" pathLength="100"/></svg><span>${pct}%</span></div>
      <div><div class="big-num">${d.done}<span class="dim" style="font-size:.6em"> / ${d.total}</span></div><div class="small muted">${d.total - d.done} to go</div></div></div></div>
  ${d.warning ? `<div class="nodechip warnchip" style="margin-bottom:14px">${icon('bell')} ${esc(d.warning)}</div>` : ''}
  <div class="filters"><div class="seg">${[['missing', 'Missing'], ['all', 'All'], ['done', 'Unlocked']].map(([k, l]) => `<button class="${S.achFilter === k ? 'on' : ''}" data-act="achset" data-key="achFilter" data-value="${k}">${l}</button>`).join('')}</div>
    <div class="seg">${[['easy', 'Easiest first'], ['rare', 'Rarest first'], ['cat', 'By type']].map(([k, l]) => `<button class="${S.achSort === k ? 'on' : ''}" data-act="achset" data-key="achSort" data-value="${k}">${l}</button>`).join('')}</div>
    <input id="achq" type="search" placeholder="Search achievements" value="${esc(S.achQ)}" data-input="achQ" style="flex:1;max-width:240px"></div>
  <div class="filters"><div class="seg">${cats.map(c => `<button class="${S.achCat === c ? 'on' : ''}" data-act="achset" data-key="achCat" data-value="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
  <div class="achlist">${rows || '<div class="empty card flat">Nothing here. Nice work.</div>'}</div>`;
};
AFTER.achievements = () => { if (!S.achData || S.achLoaded !== S.st.achievements?.done) loadAch(); };
async function loadAch() {
  S.achLoaded = S.st.achievements?.done;
  try { S.achData = await api.get('/api/achievements'); S.last = ''; render(); } catch (e) { toast(e.message, 'error'); }
}

// ----- Progress -----
VIEW_RENDER.progress = () => {
  const st = S.st, v = st.view, log = st.log || {};
  const arcs = [...new Set(st.progress.map(q => q.arc))];
  const quests = arcs.map(a => `<div class="card flat" style="margin-top:10px"><h4 class="label" style="margin-bottom:8px">${esc(a)}</h4>
    ${st.progress.filter(q => q.arc === a).map(q => {
    const state = q.done ? (q.detected ? `<span class="tag good">Done · ${q.from === 'steam' ? 'Steam achievement' : 'from your log'}</span>` : '<span class="tag good">Done</span>') : q.available ? '<span class="tag accent">Available</span>' : `<span class="tag" title="${esc(q.missing.join(', '))}">${icon('lock')} Locked</span>`;
    const hidden = q.spoiler && !st.settings.spoilers && !q.done;
    return `<div class="src" style="grid-template-columns:auto 1fr auto"><button class="check ${q.done ? 'on' : ''}" data-act="quest" data-id="${q.id}" data-value="${q.done ? 0 : 1}" aria-label="${esc(q.name)} done"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button>
      <div><div>${esc(q.name)} ${q.main ? '' : '<span class="tiny dim">side</span>'}</div><div class="tiny dim">${hidden ? 'Unlocks: hidden (spoilers off)' : esc(q.unlocks)}</div>${q.available && !q.done && q.start && !hidden ? `<div class="tiny muted">Start: ${esc(q.start)}</div>` : ''}</div>${state}</div>`;
  }).join('')}</div>`).join('');
  const flags = [['steel_path', 'Steel Path unlocked'], ['arbitrations', 'Arbitrations unlocked'], ['clan', 'In a clan']];
  const stand = ['Cavia rank 5', 'The Hex rank 5', 'Elite Archimedea unlocked'];
  const owned = st.player.owned || {};
  const ess = st.essentials.map(g => `<div class="card flat" style="margin-top:10px"><h4 class="label" style="margin-bottom:6px">${esc(g.name)}</h4>${g.items.map(e => `<div class="src" style="grid-template-columns:auto 1fr auto">
      <button class="check ${owned[e.name] ? 'on' : ''}" data-act="owned" data-id="${esc(e.name)}" data-value="${owned[e.name] ? 0 : 1}" aria-label="I have ${esc(e.name)}"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button>
      <div><div>${esc(e.name)} <span class="tiny dim">MR ${e.mr}+</span></div><div class="tiny dim">${esc(e.why)} · ${esc(e.from)}</div></div>
      ${e.kind ? '' : `<button class="small ghost" data-act="find" data-name="${esc(e.name)}" title="Where to get ${esc(e.name)}" aria-label="Where to get ${esc(e.name)}">${icon('target')}</button>`}</div>`).join('')}</div>`).join('');
  return `<div class="pagehead"><div><h1>Your progress</h1><p>The coach fills in what your game log shows. Tick anything else so its advice fits you. Ticks you make always win over the log.</p></div></div>
  <div class="cols"><div class="stack">
    <div class="card reveal" style="--i:1"><h3>Quests</h3>${quests}</div>
  </div><div class="stack">
    <div class="card reveal" style="--i:2"><h3>${icon('user')} You</h3><dl class="kv" style="margin-top:10px">
      <dt>Name</dt><dd>${esc(log.name || 'not seen in the log yet')}</dd>
      <dt>Mastery Rank</dt><dd><input id="mrin" type="number" min="0" max="40" value="${st.player.mr ?? ''}" placeholder="${v.mr_band ? `${v.mr_band[0]}-${v.mr_band[1]} (log)` : '?'}" style="width:110px" data-act="mr"></dd>
      <dt>Star chart XP</dt><dd>${log.star_xp ? log.star_xp.toLocaleString() : '–'}</dd>
      <dt>Mods owned</dt><dd>${log.upgrades ?? '–'}</dd><dt>Maxed arcanes</dt><dd>${log.maxed_arcanes ?? '–'}</dd>
      <dt>Game log</dt><dd class="small">${log.found ? '<span class="good">found</span>' : '<span class="warn">not found</span>'} <span class="dim">${esc(log.path || '')}</span></dd></dl></div>
    <div class="card reveal" style="--i:3"><h3>Unlocks</h3>${flags.map(([k, l]) => `<div class="setting"><div>${l}</div><button class="switch ${v.flags[k] ? 'on' : ''}" data-act="flag" data-id="${k}" data-value="${v.flags[k] ? 0 : 1}" aria-label="${esc(l)}"></button></div>`).join('')}
      ${stand.map(k => `<div class="setting"><div>${k}</div><button class="switch ${v.standing[k] ? 'on' : ''}" data-act="standing" data-id="${esc(k)}" data-value="${v.standing[k] ? 0 : 1}" aria-label="${esc(k)}"></button></div>`).join('')}</div>
    <div class="card reveal" style="--i:4"><h3>Mods and gear</h3><div class="tiny dim">Tick what you own: the coach suggests the next missing piece for your rank.</div>${ess}</div>
  </div></div>`;
};

// ----- World -----
VIEW_RENDER.world = () => {
  const w = S.st.world || {};
  const tile = (title, ic, body, i, extra = '') => `<div class="card tile reveal" style="--i:${i}"><h3>${icon(ic)} ${title} ${extra}</h3>${body}</div>`;
  const ul = arr => arr?.length ? `<ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul>` : '<div class="dim small" style="margin-top:8px">Nothing right now.</div>';
  const tiles = [];
  if (w.baro && !w.baro.active) tiles.push(tile("Baro Ki'Teer", 'star', `<div class="muted small" style="margin-top:6px">${w.baro.active ? `At ${esc(w.baro.location)} · leaves in ${until(w.baro.expiry)}` : `Arrives at ${esc(w.baro.location)} in ${until(w.baro.activation)}`}</div>${w.baro.active ? ul(w.baro.inventory.slice(0, 30).map(i => `${esc(i.item)} <span class="dim">${i.ducats ?? ''}d</span>`)) : ''}`, 0));
  if (w.sortie) tiles.push(tile('Sortie', 'event', ul(w.sortie.missions.map(m => `<b>${esc(m.type)}</b> · ${esc(m.node)} <span class="dim">· ${esc(m.modifier)}</span>`)), 1, `<span class="tag">${until(w.sortie.expiry)}</span>`));
  if (w.archonHunt) tiles.push(tile('Archon Hunt', 'target', ul(w.archonHunt.missions.map(m => `${esc(m.type)} · ${esc(m.node)}`)), 2, `<span class="tag">${until(w.archonHunt.expiry)}</span>`));
  if (w.teshin) tiles.push(tile("Teshin's weekly item", 'coin', `<p class="small"><b>${esc(w.teshin.item)}</b> for ${w.teshin.cost} Steel Essence</p>`, 3, `<span class="tag">${until(w.teshin.expiry)}</span>`));
  if (w.circuit && (w.circuit.normal || w.circuit.hard)) tiles.push(tile('The Circuit this week', 'refresh', ul([w.circuit.normal && `Warframes: ${w.circuit.normal.map(esc).join(', ')}`, w.circuit.hard && `Steel Path Incarnons: ${w.circuit.hard.map(esc).join(', ')}`, w.circuit.next && `Next week: ${w.circuit.next.map(esc).join(', ')}`].filter(Boolean)), 4));
  if (w.nightwave) tiles.push(tile(`Nightwave (season ${esc(w.nightwave.season)})`, 'bell', ul(w.nightwave.challenges.map(c => `${c.elite ? '<span class="tag warn">elite</span> ' : c.daily ? '<span class="tag">daily</span> ' : '<span class="tag info">weekly</span> '}<b>${esc(c.title)}</b>${c.desc && !c.desc.startsWith('[PH]') ? ` <span class="dim">· ${esc(c.desc)}</span>` : ''}`)), 5));
  if (w.varzia) tiles.push(tile('Prime Resurgence (Varzia)', 'relic', `<p class="small muted">${w.varzia.items.slice(0, 18).map(esc).join(', ')}</p>`, 6, `<span class="tag">${until(w.varzia.expiry)}</span>`));
  if (w.events?.length) tiles.push(tile('Events', 'event', ul(w.events.map(e => `<b>${esc(e.name)}</b> ${e.rewards.length ? `<span class="dim">· ${e.rewards.map(esc).join(', ')}</span>` : ''} · ${until(e.expiry)}`)), 7));
  if (w.invasions?.length) tiles.push(tile('Invasions', 'globe', ul(w.invasions.slice(0, 8).map(v => `${esc(v.node)} <span class="dim">· ${esc([v.attacker.reward, v.defender.reward].filter(Boolean).join(' / '))}</span>`)), 8));
  if (w.archimedea?.length) tiles.push(tile('Archimedea', 'chart', ul(w.archimedea.map(a => `<b>${esc(a.name || a.type)}</b>: ${a.missions.map(m => esc(m.type)).join(', ')}`)), 9));
  if (w.cycles) tiles.push(tile('Open world cycles', 'clock', ul(Object.entries(w.cycles).map(([k, c]) => `${esc(k)}: <b>${esc(c.state)}</b> · ${until(c.expiry)}`)), 10));
  const tiers = ['All', 'Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];
  const fs = (w.fissures || []).filter(f => S.fissure === 'All' || f.tier === S.fissure).sort((a, b) => (a.tierNum - b.tierNum) || (+!!a.hard - +!!b.hard));
  const rd = S.relicTiers[S.fissure];
  const here = f => {  // relics this fissure's own mission rewards can give you
    const rs = rd?.nodes?.[f.node] || [];
    return rs.length ? `<div class="tiny dim">Drops here: ${rs.slice(0, 5).map(r => `${esc(r.relic)}${r.rotation ? ` (${esc(r.rotation)})` : ''}`).join(', ')}</div>` : '';
  };
  const fiss = `<div class="card reveal" style="--i:11"><div class="row between"><h3>${icon('relic')} Void Fissures</h3><div class="seg">${tiers.map(t => `<button class="${t === S.fissure ? 'on' : ''}" data-act="fissure" data-value="${t}">${t}</button>`).join('')}</div></div>
    ${fs.map(f => `<div class="fiss"><span class="tag accent">${esc(f.tier)}</span><span>${esc(f.type)} · ${esc(f.node)} ${f.faction ? `<span class="dim">· ${esc(f.faction)}</span> ` : ''}${f.hard ? '<span class="tag warn">Steel Path</span>' : ''}${f.storm ? '<span class="tag info">Void Storm</span>' : ''}${here(f)}</span>${until(f.expiry)}</div>`).join('') || '<div class="dim small">None.</div>'}
    ${RELIC_TIERS.includes(S.fissure) ? relicPanel(S.fissure) : `<div class="tiny dim" style="margin-top:10px">${S.fissure === 'Omnia' ? 'Omnia fissures take a relic of any tier.' : 'Pick a tier to see which of its relics are dropping right now.'}</div>`}</div>`;
  const news = w.news?.length ? `<div class="card reveal" style="--i:12"><h3>News</h3>${w.news.map(n => `<a class="row small" style="padding:6px 0" href="${esc(n.link)}" target="_blank" rel="noopener">${icon('ext')} ${esc(n.message)}</a>`).join('')}</div>` : '';
  return `<div class="pagehead"><div><h1>World</h1><p>Live from DE's world state (via warframestat.us), refreshed every minute${S.st.worldFetched ? ` · last ${timeOf(S.st.worldFetched)}` : ''}.</p></div><button class="small" data-act="refresh" data-what="world">${icon('refresh')} Refresh</button></div>
  ${w.baro?.active ? baroCard(w.baro) : ''}<div class="masonry">${tiles.join('')}</div><div class="cols">${fiss}${news}</div>`;
};
// Baro while he's here: every item's rarity (how often he brings it, from the wiki), price, and the builds that need it
const RARITY_TAG = { New: 'accent', Rare: 'warn', Uncommon: 'info', Common: '' };
function baroCard(b) {
  const d = S.baroData;
  const monthYear = s => new Date(s).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  const rarity = h => h ? `<span class="tag ${RARITY_TAG[h.label]}" title="${esc(h.label === 'New' ? 'He has never brought it before'
    : `Brought ${plural(h.times, 'time')} since 2023${h.last ? `; last time ${monthYear(h.last)}, ${plural(h.gap, 'visit')} ago` : ''}`)}">${h.label}</span>` : '';
  const row = i => `<div class="baro-row ${i.builds.length ? 'hl' : ''}"><div><div><b>${esc(i.item)}</b> ${i.kind ? `<span class="tag">${esc(kindLabel(i.kind))}</span>` : ''} ${rarity(i.history)}</div>
      ${i.builds.map(x => `<div class="tiny accent" style="margin-top:3px">${x.kind === 'upgrade' ? `Upgrades ${esc(x.replaces)} in` : 'Needed by'} ${x.id ? `<button class="linkbtn" data-act="build-open" data-id="${esc(x.id)}">${esc(x.build)}</button>` : esc(x.build)}${x.kind === 'upgrade' ? '' : " (you don't have it yet)"}</div>`).join('')}
      ${i.history?.last ? `<div class="tiny dim" style="margin-top:2px">Last time ${monthYear(i.history.last)} (${plural(i.history.gap, 'visit')} ago) · ${plural(i.history.times, 'time')} since 2023</div>` : i.history?.label === 'New' ? '<div class="tiny dim" style="margin-top:2px">First time he brings it</div>' : ''}</div>
      <div class="needside"><span class="tiny dim">${i.ducats} ducats · ${(i.credits || 0).toLocaleString()} cr</span>${i.platinum != null ? `<span class="price plat" title="Cheapest in-game seller on warframe.market">${i.platinum}</span>` : ''}
        ${i.slug ? `<button class="small" data-act="market-open" data-slug="${esc(i.slug)}" title="Prices and sellers in the Market tab">${icon('coin')} Market</button>` : ''}</div></div>`;
  const body = !d ? '<div class="skeleton" style="height:160px;margin-top:12px"></div>' : d.error ? `<p class="bad small">${esc(d.error)}</p>` : (() => {
    const mine = d.items.filter(i => i.builds.length), gear = d.items.filter(i => !i.builds.length && i.kind), rest = d.items.filter(i => !i.builds.length && !i.kind);
    const rare = d.items.filter(i => ['New', 'Rare'].includes(i.history?.label)).length;
    return `<div class="row wrap" style="margin-top:8px"><span class="tag">${plural(d.items.length, 'item')}</span>${mine.length ? `<span class="tag accent">${mine.length} for your builds</span>` : ''}${rare ? `<span class="tag warn">${rare} rare</span>` : ''}</div>
      ${mine.length ? `<h4 style="margin-top:14px">For your builds</h4>${mine.map(row).join('')}` : ''}
      ${gear.length ? `<h4 style="margin-top:14px">Mods and weapons</h4>${gear.map(row).join('')}` : ''}
      ${rest.length ? `<button class="small ghost" data-act="toggle" data-key="baroAll" style="margin-top:10px">${S.baroAll ? 'Hide' : 'Show'} cosmetics and the rest (${rest.length})</button>${S.baroAll ? rest.map(row).join('') : ''}` : ''}
      <div class="tiny dim" style="margin-top:10px">Rarity counts his PC visits since 2023, when the wiki's record is complete: Rare is once at most, Common five times or more. Prices are the cheapest in-game seller on warframe.market.</div>`;
  })();
  return `<div class="card reveal" style="--i:0;margin-bottom:var(--gap)"><div class="row between top"><div><h2>${icon('star')} Baro Ki'Teer is here</h2>
    <div class="small muted" style="margin-top:4px">At ${esc(b.location)} · leaves in ${until(b.expiry)}. Bring Ducats and Credits.</div></div></div>${body}</div>`;
}
const RELIC_TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
function relicPanel(tier) {
  const d = S.relicTiers[tier];
  if (d?.error) return `<div class="dim small" style="margin-top:12px">${esc(d.error)}</div>`;
  if (!d?.dropping) return '<div class="skeleton" style="height:70px;margin-top:12px"></div>';
  const raw = (S.relicQ || '').trim().toLowerCase(), q = raw.replace(tier.toLowerCase(), '').replace('relic', '').trim();
  const match = r => !q || r.code.toLowerCase().includes(q) || r.rewards.some(x => x.toLowerCase().includes(q));
  const chip = r => `<button class="rchip ${r.best ? 'drop' : r.resurgence ? 'back' : 'vault'}" data-act="find" data-name="${esc(r.name)}" title="${esc((r.best ? `Best: ${r.best.label}${r.best.type ? ' ' + r.best.type : ''}${r.best.rotation ? ', rotation ' + r.best.rotation : ''} (${r.best.chance}%)` : r.resurgence ? 'Vaulted, but it holds a Prime that Varzia has in Prime Resurgence now: check her relics' : 'Vaulted: not dropping') + '\n' + r.rewards.join(', '))}">${esc(r.code)}</button>`;
  let answer = '';
  if (/^[a-z]\d+$/.test(q)) {  // "A21": answer it straight away
    const hit = d.dropping.find(r => r.code.toLowerCase() === q) || d.vaulted.find(r => r.code.toLowerCase() === q);
    answer = !hit ? `<div class="nodechip warnchip">${icon('lock')} There's no ${esc(tier)} ${esc(q.toUpperCase())} relic in the game data.</div>`
      : hit.best ? `<div class="nodechip">${icon('check')} <b>${esc(hit.name)}</b> is dropping. Best: ${esc(hit.best.label)}${hit.best.type ? ' ' + esc(hit.best.type) : ''}${hit.best.rotation ? `, rotation ${esc(hit.best.rotation)}` : ''} (${hit.best.chance}%)${hit.places > 1 ? `, and ${hit.places - 1} more places` : ''}.</div>`
      : `<div class="nodechip warnchip">${icon('lock')} <b>${esc(hit.name)}</b> is vaulted: it doesn't drop right now${hit.resurgence ? ", but Varzia's Prime Resurgence has its Prime: check her relics" : ''}.</div>`;
  }
  const drop = d.dropping.filter(match), vault = d.vaulted.filter(match), back = vault.filter(r => r.resurgence);
  return `<div class="relicpanel"><div class="row between wrap"><h4>${esc(tier)} relics dropping now <span class="tag good">${d.dropping.length}</span></h4>
      <input id="relicQ" type="search" autocomplete="off" placeholder="Is ${esc(tier)} A21 dropping? Type a code or an item" value="${esc(S.relicQ || '')}" data-input="relicQ" style="max-width:300px"></div>
    ${answer}<div class="rchips">${drop.map(chip).join('') || '<span class="dim small">None match.</span>'}</div>
    ${back.length ? `<h4 style="margin-top:12px">With Varzia's Primes <span class="tag info">${back.length}</span> <span class="tiny dim">vaulted, but her Prime Resurgence has their Primes${d.resurgenceUntil ? ` · ${until(d.resurgenceUntil)}` : ''}</span></h4><div class="rchips">${back.map(chip).join('')}</div>` : ''}
    <button class="small ghost" data-act="toggle" data-key="showVaulted" style="margin-top:10px">${S.showVaulted ? 'Hide' : 'Show'} vaulted (${d.vaulted.length - d.vaulted.filter(r => r.resurgence).length})</button>
    ${S.showVaulted ? `<div class="rchips">${vault.filter(r => !r.resurgence).map(chip).join('') || '<span class="dim small">None match.</span>'}</div>` : ''}
    <div class="tiny dim" style="margin-top:8px">Green ones drop in missions now. Click any relic for its rewards and the best places to farm it.</div></div>`;
}
AFTER.world = () => {
  if (S.st.world?.baro?.active && !S.baroLoading && (!S.baroData || Date.now() - S.baroData.at > 600000)) {  // every 10 minutes
    S.baroLoading = true;
    api.get('/api/baro').then(x => { S.baroData = { ...x, at: Date.now() }; }).catch(e => { S.baroData = { error: e.message, at: Date.now() }; })
      .finally(() => { S.baroLoading = false; S.last = ''; render(); });
  }
  const t = S.fissure, d = S.relicTiers[t];
  if (!RELIC_TIERS.includes(t) || d?.loading || (d && Date.now() - d.at < 600000)) return;  // refresh every 10 minutes
  S.relicTiers[t] = { ...(d || {}), loading: true };
  api.get(`/api/fissure_relics?tier=${t}`).then(x => { S.relicTiers[t] = { ...x, at: Date.now() }; })
    .catch(e => { S.relicTiers[t] = { error: e.message, at: Date.now() }; }).finally(() => { S.last = ''; render(); });
};

// ----- Tier lists -----
const TIER_CATS = [['warframes', 'Warframes'], ['primary', 'Primary'], ['secondary', 'Secondary'], ['melee', 'Melee'], ['mods', 'Mods']];
const MOD_FOR = ['All', 'Warframe', 'Aura', 'Primary', 'Secondary', 'Melee'];
const TIER_HINT = { S: 'The best right now', A: 'Strong in most content', B: 'Good at some jobs', C: 'Average', D: 'Weak or starter gear' };
const BUILDABLE = ['Warframe', 'Primary', 'Secondary', 'Melee', 'Pet', 'Sentinel', 'Arch-Gun', 'Arch-Melee', 'Archwing'];
const KIND_LABEL = { Pet: 'Companion', SentinelWeapons: 'Sentinel weapon', 'Arch-Gun': 'Arch-gun', 'Arch-Melee': 'Arch-melee' };
const kindLabel = k => KIND_LABEL[k] || k;
const fittedNames = () => new Set((S.st.loadout?.items || []).flatMap(i => [i.name, ...i.mods, ...i.arcanes]));
VIEW_RENDER.tiers = () => {
  const d = S.tierData;
  if (!d) return `<div class="pagehead"><div><h1>Tier lists</h1><p>Loading…</p></div></div><div class="card"><div class="skeleton" style="height:160px"></div></div>`;
  const rows = (d.lists[S.tierCat] || []).filter(r => S.tierCat !== 'mods' || S.tierFor === 'All' || r.for === S.tierFor);
  const mine = fittedNames(), sel = rows.find(r => r.name === S.tierSel);
  const chip = r => `<button class="tchip ${r.name === S.tierSel ? 'on' : ''}" data-act="tier-sel" data-name="${esc(r.name)}" title="${esc(r.why || r.effect || r.name)}">${r.image ? `<img src="${esc(r.image)}" alt="" loading="lazy">` : ''}<span>${esc(r.name)}</span>${mine.has(r.name) ? '<span class="tag good">yours</span>' : ''}</button>`;
  const groups = ['S', 'A', 'B', 'C', 'D'].map(t => [t, rows.filter(r => r.tier === t)]).filter(([, rs]) => rs.length);
  const method = d.about.method[S.tierCat === 'warframes' || S.tierCat === 'mods' ? S.tierCat : 'weapons'];
  return `<div class="pagehead"><div><h1>Tier lists</h1><p>${esc(method)} Checked ${esc(d.about.checked)}. Tier lists are opinions: anything in A or B does fine with a good build.</p></div>
    <div class="seg">${TIER_CATS.map(([k, l]) => `<button class="${k === S.tierCat ? 'on' : ''}" data-act="tier-cat" data-value="${k}">${l}</button>`).join('')}</div></div>
  ${S.tierCat === 'mods' ? `<div class="seg" style="margin-bottom:var(--gap)">${MOD_FOR.map(f => `<button class="${f === S.tierFor ? 'on' : ''}" data-act="tier-for" data-value="${f}">${f}</button>`).join('')}</div>` : ''}
  <div class="cols"><div class="stack">${groups.map(([t, rs], i) => `<div class="card tierrow reveal" style="--i:${i}"><div class="tierletter t${t}">${t}</div><div><div class="tiny dim" style="margin-bottom:8px">${TIER_HINT[t]} · ${rs.length}</div><div class="row wrap">${rs.map(chip).join('')}</div></div></div>`).join('')}</div>
  <div class="stack">${sel ? tierDetail(sel) : `<div class="card reveal" style="--i:1"><h3>${icon('tiers')} Pick one</h3><p class="small muted">Click any entry to see why it's there, how to farm it, a cheaper option and where to buy it. Entries marked "yours" are in your current loadout.</p></div>`}
    <div class="card flat reveal sources" style="--i:2"><h4 class="label">Sources</h4>${S.tierCat === 'mods' ? '<div class="tiny dim" style="margin-top:4px">Mods most builds use, picked by the coach and checked against the wiki. Effects come from the game data.</div>' : ''}${Object.entries(d.about.sources).filter(([k]) => rows.some(r => k in (r.votes || {}))).map(([k, v]) => {
      const [, url, note] = v.match(/^(https?:\/\/\S+)\s*\(?(.*?)\)?$/) || [];
      return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${icon('ext')} <span>${esc(k)}${note ? ` <span class="dim">· ${esc(note)}</span>` : ''}</span></a>`
        : `<div class="tiny dim" style="margin-top:4px">${esc(k)}: ${esc(v)}</div>`;
    }).join('')}</div></div></div>`;
};
function tierDetail(r) {
  const info = S.tierInfo?.name?.toLowerCase() === r.name.toLowerCase() ? S.tierInfo : null;
  const isGoal = (S.st.player.goals || []).some(g => g.item === r.name);
  const where = info ? (info.advice ? `<div class="nodechip warnchip">${icon('lock')} ${esc(info.advice)}</div>` : '')
      + ((info.sources || []).slice(0, 4).map(sourceRow).join('')
        || (info.partSources || []).slice(0, 5).map(p => `<div class="src"><span class="tag accent">${icon('relic')} part</span><div><div>${esc(p.part)}</div><div class="tiny dim">${p.sources[0] ? esc(p.sources[0].label) + (p.sources[0].vaulted ? ' (vaulted)' : '') : 'no known drop'}</div></div><span class="pct">${p.sources[0]?.chance != null ? p.sources[0].chance + '%' : ''}</span></div>`).join('')
        || '<div class="dim small">No drop location in the official tables: it may come from a vendor, quest or the market.</div>')
    : r.known ? '<div class="skeleton" style="height:60px"></div>' : `<div class="dim small">${esc(r.note || 'Not in the game data yet.')}</div>`;
  return `<div class="card reveal" style="--i:1">
    <div class="row top">${r.image ? `<img class="thumb big" src="${esc(r.image)}" alt="" loading="lazy">` : ''}<div style="flex:1"><h2>${esc(r.name)}</h2>
      <div class="row wrap" style="margin-top:8px"><span class="tag accent">Tier ${r.tier}</span>${r.for ? `<span class="tag">${esc(r.for)} mod</span>` : ''}${Object.entries(r.votes || {}).map(([k, v]) => `<span class="tag" title="${esc(k)}'s tier">${esc(k)}: ${esc(v)}</span>`).join('')}</div></div></div>
    ${r.why ? `<p style="margin-top:12px">${esc(r.why)}</p>` : ''}${r.effect ? `<p class="small muted" style="margin-top:6px">At max rank: ${esc(r.effect)}</p>` : ''}
    ${r.note && r.known ? `<div class="nodechip">${icon('star')} ${esc(r.note)}</div>` : ''}
    <div class="row wrap" style="margin-top:14px">
      ${r.known ? `<button class="${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'goal-item'}" data-name="${esc(r.name)}">${icon('goal')} ${isGoal ? 'Goal added' : 'Make it a goal'}</button>` : ''}
      ${r.known ? `<button data-act="find" data-name="${esc(r.name)}">${icon('target')} How to farm it</button>` : ''}
      ${(r.known || r.builds) && BUILDABLE.includes(r.kind) ? `<button data-act="fb-find" data-name="${esc(r.name)}">${icon('build')} Find builds</button>` : ''}
      ${r.slug ? `<button data-act="market-open" data-slug="${esc(r.slug)}">${icon('coin')} Buy ${esc(r.buyName || r.name)}</button>` : ''}</div>
    ${r.alt ? `<div class="nodechip" style="margin-top:12px">${icon('coin')} Cheaper option: <button class="linkbtn" data-act="tier-sel-any" data-name="${esc(r.alt)}">${esc(r.alt)}</button></div>` : ''}
    <hr class="sep"><h3>Where to get it</h3>${where}</div>`;
}
function selectTier(name) {
  S.tierSel = name; S.tierInfo = null; S.last = ''; render();
  const r = Object.values(S.tierData?.lists || {}).flat().find(x => x.name === name);
  if (r?.known) api.get(`/api/info?name=${encodeURIComponent(name)}`).then(d => { if (S.tierSel === name) { S.tierInfo = d; S.last = ''; render(); } }).catch(() => { });
}
AFTER.tiers = () => {
  if ((S.tierData && (S.tierData.ready || !S.st.game.ready)) || S.tierLoading) return;  // fetch again once game data is in
  S.tierLoading = true;
  api.get('/api/tierlist').then(d => { S.tierData = d; }).catch(e => toast(e.message, 'error')).finally(() => { S.tierLoading = false; S.last = ''; render(); });
};

function refineTip(v) {  // what refining does to a relic's average platinum (Radiant needs 100 Void Traces)
  const gain = v.Radiant - v.Intact;
  if (gain >= Math.max(1, v.Intact * 0.15)) return `Radiant raises its average by ${gain.toFixed(1)}p: its best parts are the rarer ones.`;
  if (gain <= -0.5) return `Refining lowers its average by ${(-gain).toFixed(1)}p: its best part is a common one, so open it Intact.`;
  return 'Refining barely changes its average: open it Intact unless you want a rarer part.';
}
// ----- Builds -----
// Three parts: My builds (every saved build, grouped by item), Find a build (guides, starter builds, an empty one) and
// Import (an Overframe page pasted with Ctrl+A, Ctrl+C). A build saves as you change it; Save also renames it.
const SOURCE_LABEL = { import: ['Overframe', 'accent'], guide: ['Guide', ''], starter: ['Starter', ''], loadout: ['Your loadout', 'good'], mine: ['Yours', ''] };
const buildSource = b => SOURCE_LABEL[b.source] ? b.source : b.url && /overframe\.gg/.test(b.url) ? 'import'
  : / \(my loadout\)$/.test(b.name) ? 'loadout' : b.from === 'a coach starter build' ? 'starter' : b.from ? 'guide' : 'mine';
const shortDate = s => s ? new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
VIEW_RENDER.builds = () => {
  const st = S.st, lo = st.loadout, builds = st.player.builds || [];
  const open = builds.find(b => b.id === S.buildOpen);
  const tab = open ? null : S.fbName ? 'new' : S.btab || 'mine';
  const tabs = `<div class="seg">${[['mine', 'My builds', 'build', builds.length], ['new', 'Find a build', 'search'], ['import', 'Import', 'copy']]
    .map(([k, l, ic, n]) => `<button class="${tab === k ? 'on' : ''}" data-act="btab" data-value="${k}">${icon(ic)} ${l}${n ? ` <span class="tag">${n}</span>` : ''}</button>`).join('')}</div>`;
  const loCard = lo?.items?.length ? `<div class="card reveal" style="--i:2"><h3>${icon('user')} Your current loadout</h3><div class="tiny dim">What you took into your last mission, read from the game's log. Save any of it as a build.</div>
      ${lo.items.map(it => `<div class="loitem row top">${it.image ? `<img class="thumb" src="${esc(it.image)}" alt="" loading="lazy">` : ''}<div style="flex:1"><div><b>${esc(it.name)}</b> <span class="tag">${esc(kindLabel(it.kind))}</span></div>
        <div class="tiny dim" style="margin-top:4px">${it.mods.length ? it.mods.map(esc).join(' · ') : 'No mods seen'}${it.arcanes.length ? ` · <b>${it.arcanes.map(esc).join(' · ')}</b>` : ''}</div></div>
        ${(t => t ? `<button class="small" data-act="build-open" data-id="${t.id}" title="Open the saved build">${icon('check')} Saved</button>`
          : `<button class="small" data-act="build-track" data-name="${esc(it.name)}">${icon('build')} Save as a build</button>`)(builds.find(b => b.name === `${it.name} (my loadout)` && `${b.mods}|${b.arcanes}` === `${it.mods}|${it.arcanes}`))}</div>`).join('')}</div>`
    : `<div class="card reveal" style="--i:2"><h3>${icon('user')} Your current loadout</h3><p class="small muted">Play one mission and the coach reads your Warframe, weapons, companion, mods and arcanes from the game's log, ready to save as builds.</p></div>`;
  const main = open ? buildCard(open) : tab === 'new' ? (S.fbName ? finderCard() : findCard()) : tab === 'import' ? importCard() : libraryCard(builds);
  return `<div class="pagehead"><div><h1>Builds</h1><p>Your own library of builds: save the ones you use or want, see what each needs, where to farm every piece and what it costs.</p></div>${tabs}</div>
  <div class="cols"><div class="stack">${main}</div><div class="stack">${loCard}</div></div>`;
};
AFTER.builds = () => {  // a build left open survives the coach restarting (the page reloads)
  if (S.buildOpen && S.buildData?.build?.id !== S.buildOpen && S.buildLoading !== S.buildOpen
    && (S.st.player.builds || []).some(b => b.id === S.buildOpen)) loadBuild(S.buildOpen);
};
function libraryCard(builds) {
  const q = (S.bq || '').trim().toLowerCase(), when = b => b.edited || b.added || '';
  const goals = new Set((S.st.player.goals || []).map(g => g.build).filter(Boolean));
  const groups = {};
  for (const b of builds.filter(b => !q || b.name.toLowerCase().includes(q) || b.item.toLowerCase().includes(q)).sort((a, c) => when(c).localeCompare(when(a))))
    (groups[b.item] ||= []).push(b);
  const row = b => {
    const [label, cls] = SOURCE_LABEL[buildSource(b)];
    return `<button class="buildrow" data-act="build-open" data-id="${b.id}"><span><b>${esc(b.name)}</b>
      <span class="tiny dim" style="display:block;margin-top:2px">${plural(b.mods.length, 'mod')}${b.arcanes.length ? ` · ${plural(b.arcanes.length, 'arcane')}` : ''}${b.forma ? ` · ${b.forma} Forma` : ''}${when(b) ? ` · ${b.edited ? 'changed' : 'saved'} ${esc(shortDate(when(b)))}` : ''}</span></span>
      <span class="row" style="gap:6px;flex-shrink:0">${goals.has(b.id) ? `<span class="tag good">goal</span>` : ''}<span class="tag ${cls}">${label}</span></span></button>`;
  };
  const body = !builds.length
    ? `<p class="small muted" style="margin-top:8px">No builds yet. Find one for any Warframe or weapon, import one from Overframe, or save what you used in your last mission.</p>
      <div class="row wrap" style="margin-top:12px"><button class="primary" data-act="btab" data-value="new">${icon('search')} Find a build</button><button data-act="btab" data-value="import">${icon('copy')} Import from Overframe</button></div>`
    : `${builds.length > 5 ? `<div class="bigsearch" style="margin-top:12px">${icon('search')}<input id="bq" type="search" autocomplete="off" placeholder="Filter by build or item name" value="${esc(S.bq || '')}" data-input="bq"></div>` : ''}
      ${Object.entries(groups).map(([item, bs]) => `<h4 class="label" style="margin-top:16px">${esc(item)} · ${plural(bs.length, 'build')}</h4>${bs.map(row).join('')}`).join('') || '<p class="small muted" style="margin-top:10px">No build matches that.</p>'}`;
  return `<div class="card reveal" style="--i:1"><h2>My builds</h2><div class="tiny dim" style="margin-top:4px">Every build you save, import or start stays here, and changes save as you make them. Open one to see what it needs.</div>${body}</div>`;
}
const findCard = () => `<div class="card reveal" style="--i:1"><h2>Find a build</h2><p class="small muted">Pick any Warframe or weapon: the coach shows builds for it from guides, its own starter builds and a link to Overframe's. Save the one you like, or start an empty build and add mods yourself.</p>
    <div class="bigsearch" style="margin-top:10px">${icon('search')}<input id="planq" type="search" autocomplete="off" placeholder="e.g. Saryn Prime, Torid, Kronen Prime" value="${esc(S.planq || '')}" data-input="planq"><div id="plansug"></div></div></div>`;
function importCard() {
  const d = S.imp;
  const chips = (xs, cls) => xs.map(n => `<span class="mchip ${cls} ${d.unknown.includes(n) ? 'new' : ''}" ${d.unknown.includes(n) ? 'title="Not in the game data yet: new items take a few days to appear"' : ''}>${esc(n)}</span>`).join('');
  const preview = !d ? '' : d.error ? `<p class="bad small" style="margin-top:10px">${esc(d.error)}</p>`
    : `<hr class="sep"><div class="row wrap" style="gap:10px;align-items:flex-end">
        <label class="small" style="flex:2;min-width:200px">Build name<input type="text" maxlength="60" value="${esc(S.impName ?? d.name)}" data-input="impName" style="width:100%;margin-top:4px"></label>
        <label class="small" style="flex:1;min-width:160px">For<input type="text" maxlength="80" value="${esc(S.impItem ?? d.item ?? '')}" data-input="impItem" placeholder="Warframe or weapon" style="width:100%;margin-top:4px"></label></div>
      <div class="tiny dim" style="margin-top:6px">${d.by ? `By ${esc(d.by)} on Overframe` : esc(d.from)}${d.url ? ` · <a href="${esc(d.url)}" target="_blank" rel="noopener">${icon('ext')} open it</a>` : ''} · ${plural(d.mods.length, 'mod')}, ${plural(d.arcanes.length, 'arcane')}</div>
      ${d.mods.length || d.arcanes.length ? `<div class="rchips">${chips(d.mods, '')}${chips(d.arcanes, 'arc')}</div>` : ''}
      ${d.linkOnly ? `<div class="nodechip warnchip" style="display:block;margin-top:10px">A link alone doesn't carry the mods: Overframe doesn't let apps read its pages. Open the link, press Ctrl+A then Ctrl+C on the page and paste that here, or save it as a link for now.</div>` : ''}
      ${d.unknown.length ? `<div class="tiny warn" style="margin-top:6px">${d.unknown.length === 1 ? '1 name isn\'t' : `${d.unknown.length} names aren't`} in the game data yet (new items take a few days to appear), so ${d.unknown.length === 1 ? 'it is' : 'they are'} kept as written.</div>` : ''}
      <div class="row wrap" style="margin-top:12px"><button class="primary" data-act="imp-save">${icon('check')} Save to My builds</button><button class="ghost small" data-act="imp-clear">${icon('x')} Clear</button></div>`;
  return `<div class="card reveal" style="--i:1"><h2>Import a build</h2>
    <ol class="steps small"><li>On Overframe, open the build you want.</li><li>Press <b>Ctrl+A</b>, then <b>Ctrl+C</b>: that copies the whole page.</li><li>Click in the box below and press <b>Ctrl+V</b>. Paste the page's link too if you want a button back to it.</li></ol>
    <textarea id="imptext" rows="5" placeholder="Paste the Overframe page here. A list of mod names, one per line, works too." data-input="impText">${esc(S.impText || '')}</textarea>
    ${S.impBusy ? '<div class="tiny dim" style="margin-top:6px"><span class="spinner"></span> Reading…</div>' : ''}${preview}</div>`;
}
let importTimer;  // (debounce is defined further down: a const used up here would stop the whole page loading)
function importRead(text) { clearTimeout(importTimer); importTimer = setTimeout(() => readImport(text), 350); }
async function readImport(text) {
  if (!text.trim()) { S.imp = null; S.last = ''; return render(); }
  S.impBusy = true; S.last = ''; render();
  try { S.imp = await api.post('/api/build/import', { text }); } catch (e) { S.imp = { error: e.message }; }
  S.impName = null; S.impItem = null; S.impBusy = false; S.last = ''; render();
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
function incarnonBlock(inc) {  // how to get a weapon's Incarnon form, and where each evolution is quickest
  if (!inc) return '';
  return `<div class="incarnon" style="margin-top:14px"><h4>${icon('spark')} Incarnon: ${esc(inc.name)}</h4>
    <p class="small muted" style="margin-top:4px">${esc(inc.get)}</p>${inc.week ? `<div class="nodechip" style="margin-top:8px">${icon('clock')} ${esc(inc.week)}</div>` : ''}
    <ol class="steps small">${inc.steps.map((s, i) => `<li><b>Evolution ${ROMAN[i]}:</b> ${esc(s.text)}<div class="tiny dim">${esc(s.where)}</div></li>`).join('')}</ol></div>`;
}
function finderCard() {
  const d = S.fbData, name = S.fbName, mine = fittedNames();
  const card = (b, i, guide) => `<div class="fbuild"><div class="row between top"><div><b>${esc(b.name)}</b> <span class="tiny dim">${guide ? `by ${esc(b.by)} · ${esc(b.source)} · ${esc(b.date)}` : esc(b.by)}</span></div>
      <button class="small primary" data-act="fb-track" data-i="${i}" data-guide="${guide ? 1 : 0}">${icon('check')} Save to My builds</button></div>
    <div class="rchips">${b.mods.map(m => `<span class="mchip ${mine.has(m) ? 'have' : ''}" ${mine.has(m) ? 'title="In your loadout"' : ''}>${esc(m)}</span>`).join('')}${(b.arcanes || []).map(a => `<span class="mchip arc">${esc(a)}</span>`).join('')}</div>
    ${b.note ? `<div class="tiny muted" style="margin-top:6px">${esc(b.note)}</div>` : ''}${guide && b.url ? `<a class="tiny" href="${esc(b.url)}" target="_blank" rel="noopener">${icon('ext')} Read the guide</a>` : ''}</div>`;
  const body = !d ? '<div class="skeleton" style="height:140px;margin-top:12px"></div>' : d.error ? `<p class="bad small">${esc(d.error)}</p>`
    : `${d.guide.length ? `<h4 style="margin-top:12px">From guides</h4>${d.guide.map((b, i) => card(b, i, true)).join('')}` : ''}
      ${d.starter.length ? `<h4 style="margin-top:12px">Starter builds</h4><div class="tiny dim">Made by the coach from ${esc(d.item.name)}'s own numbers, using the usual community setups. Save one, then swap mods to taste.</div>${d.starter.map((b, i) => card(b, i, false)).join('')}` : ''}
      ${!d.guide.length && !d.starter.length ? '<p class="small muted">No ready-made builds for this one yet.</p>' : ''}
      ${incarnonBlock(d.incarnon)}<div class="row wrap" style="margin-top:12px"><a class="btn small" href="${esc(d.more)}" target="_blank" rel="noopener">${icon('ext')} More community builds (Overframe)</a><button class="small" data-act="btab" data-value="import">${icon('copy')} Import one from Overframe</button><button class="small" data-act="build-new" data-name="${esc(name)}">${icon('build')} Start an empty build</button></div>`;
  return `<div class="card reveal" style="--i:1"><div class="row between top"><div><h2>Builds for ${esc(name)}</h2>${d?.item?.kind ? `<span class="tag">${esc(kindLabel(d.item.kind))}</span>` : ''}</div><button class="small ghost" data-act="fb-close">${icon('x')} Close</button></div>${body}</div>`;
}
function findBuilds(name) {
  S.fbName = name; S.fbData = null; S.buildOpen = null; S.buildData = null; S.planq = ''; S.btab = 'new';
  if (S.view !== 'builds') go('builds'); else { S.last = ''; render(); }
  api.get(`/api/builds_for?name=${encodeURIComponent(name)}`).then(d => { if (S.fbName === name) { S.fbData = d; S.last = ''; render(); } }).catch(e => toast(e.message, 'error'));
}
function buildCard(b) {
  const rep = S.buildData?.build?.id === b.id ? S.buildData : null;
  const isGoal = (S.st.player.goals || []).some(g => g.build === b.id);
  const [label, cls] = SOURCE_LABEL[buildSource(b)];
  const price = slug => slug && S.prices[slug] != null ? `<span class="price plat">${S.prices[slug]}p</span>` : '';
  const row = r => `<div class="need ${r.have ? 'got' : ''}">
      <button class="check ${r.have ? 'on' : ''}" data-act="build-have" data-id="${b.id}" data-part="${esc(r.key || r.name)}" data-value="${r.have ? 0 : 1}" ${r.fitted ? 'disabled title="Equipped in your loadout, so you have it"' : ''} aria-label="I have ${esc(r.name)}"><svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7"/></svg></button>
      <div><div>${r.image ? `<img class="thumb tiny" src="${esc(r.image)}" alt="" loading="lazy">` : ''}<b>${esc(r.name)}</b> <span class="tag">${esc(r.kind === 'Item' ? 'Gear' : kindLabel(r.kind))}</span>${r.fitted ? ' <span class="tag good">equipped</span>' : ''}${r.known === false ? ' <span class="tag warn">not in the game data</span>' : ''}</div>
        ${r.effect ? `<div class="tiny muted">${esc(r.effect)}</div>` : ''}
        ${!r.have && r.where?.length ? `<div class="tiny dim">${r.where.map(esc).join('<br>')}</div>` : ''}
        ${!r.have && r.advice ? `<div class="tiny warn">${esc(r.advice)}</div>` : ''}
        ${!r.have && r.alt ? `<div class="tiny">Cheaper: <button class="linkbtn" data-act="find" data-name="${esc(r.alt.name)}">${esc(r.alt.name)}</button>${price(r.alt.slug) ? ` (${price(r.alt.slug)})` : ''}</div>` : ''}
        ${!r.have && r.endo ? `<div class="tiny dim">${r.endo.toLocaleString()} Endo to max</div>` : ''}${!r.have && r.copies ? `<div class="tiny dim">${r.copies} copies for max rank</div>` : ''}</div>
      <div class="needside">${price(r.slug)}${r.slug ? `<button class="small" data-act="market-open" data-slug="${esc(r.slug)}" title="Prices, sellers and a price alert in the Market tab">${icon('coin')} Buy</button>` : ''}
        ${r.kind === 'Mod' || r.kind === 'Arcane' ? `<button class="icon ghost small" data-act="build-drop" data-id="${b.id}" data-part="${esc(r.key)}" title="Take it out of this build">${icon('x')}</button>` : ''}</div></div>`;
  return `<div class="card reveal" style="--i:1">
    <div class="row between top" style="gap:12px"><button class="linkbtn tiny" data-act="build-close">‹ My builds</button><span class="tag ${cls}">${label}</span></div>
    <div class="row wrap" style="gap:8px;margin-top:8px"><input class="bname" type="text" maxlength="60" value="${esc(S.bname ?? b.name)}" data-input="bname" aria-label="Build name" title="Rename it, then press Save">
      <button class="primary" data-act="build-save" data-id="${b.id}">${icon('check')} Save</button>
      <button data-act="build-copy" data-id="${b.id}" title="Keep this one and change a copy">${icon('copy')} Save a copy</button></div>
    <div class="tiny dim" style="margin-top:8px"><span class="good">${icon('check')} In My builds</span> · ${esc(b.item)}${b.edited ? ` · changed ${esc(shortDate(b.edited))}` : b.added ? ` · saved ${esc(shortDate(b.added))}` : ''}${b.from ? ` · from ${esc(b.from)}` : ''}${b.url ? ` · <a href="${esc(b.url)}" target="_blank" rel="noopener">${icon('ext')} ${/overframe\.gg/.test(b.url) ? 'open on Overframe' : 'open the source'}</a>` : ''}</div>
    <div class="row between wrap" style="margin-top:10px;gap:10px"><div class="small">${rep ? `<b>${rep.ready} of ${rep.total}</b> ready${rep.endo ? ` · ${rep.endo.toLocaleString()} Endo still to spend` : ''}` : 'Checking what you need…'}</div>
      <div class="row wrap"><button class="small ${isGoal ? '' : 'primary'}" data-act="${isGoal ? 'noop' : 'build-goal'}" data-id="${b.id}">${icon('goal')} ${isGoal ? 'On your goals' : 'Make it a goal'}</button>
        <button class="small" data-act="fb-find" data-name="${esc(b.item)}">${icon('search')} Other builds for ${esc(b.item)}</button></div></div>
    ${rep ? `<div class="bar" style="margin:12px 0 4px"><i style="--p:${Math.round(rep.ready / Math.max(rep.total, 1) * 100)}%"></i></div>${rep.rows.map(row).join('')}` : '<div class="skeleton" style="height:140px;margin-top:12px"></div>'}
    ${rep?.incarnon ? `<hr class="sep">${incarnonBlock(rep.incarnon)}` : ''}
    <hr class="sep"><div class="row wrap">
      <div class="bigsearch" style="flex:1;min-width:220px">${icon('search')}<input id="modq" type="search" autocomplete="off" placeholder="Add a mod or arcane" value="${esc(S.modq || '')}" data-input="modq"><div id="modsug"></div></div>
      <label class="row small">Forma <input type="number" min="0" max="20" value="${b.forma || 0}" data-act="build-forma" data-id="${b.id}" style="width:64px"></label>
      <span class="row small"><button class="switch ${b.reactor ? 'on' : ''}" data-act="build-reactor" data-id="${b.id}" aria-label="Needs an Orokin Reactor or Catalyst"></button> Reactor or Catalyst</span></div>
    <div class="row between" style="margin-top:12px"><span class="tiny dim">Changes save as you make them. Prices are the cheapest in-game seller on warframe.market (unranked for mods).</span><button class="small ghost" data-act="build-remove" data-id="${b.id}">${icon('trash')} Delete build</button></div></div>`;
}
function openBuild(id) { S.buildOpen = id; S.buildData = null; S.modq = ''; S.bname = null; if (S.view !== 'builds') go('builds'); else { S.last = ''; render(); } loadBuild(id); }
function loadBuild(id) {
  S.buildLoading = id;
  api.get(`/api/build?id=${encodeURIComponent(id)}`).then(d => {
    S.buildLoading = null;
    if (S.buildOpen !== id) return;
    S.buildData = d; S.last = ''; render();
    const want = [...new Set(d.rows.flatMap(r => [r.slug, r.alt?.slug]).filter(s => s && !(s in S.prices)))];
    if (want.length) api.get(`/api/prices?slugs=${want.map(encodeURIComponent).join(',')}`).then(p => { Object.assign(S.prices, p); S.last = ''; render(); }).catch(() => { });
  }).catch(e => { S.buildLoading = null; toast(e.message, 'error'); });
}
function editBuild(id, change) {
  const b = (S.st.player.builds || []).find(x => x.id === id);
  if (!b) return;
  const nb = JSON.parse(JSON.stringify(b));
  change(nb);
  return player({ op: 'build_save', build: nb }).then(() => loadBuild(id));
}
function savedBuild(r, name) { if (r?.id) { toast(`Saved to My builds: ${name}`, 'good'); openBuild(r.id); } }
function newBuild(name) { player({ op: 'build_save', build: { item: name, name: `${name}: my build`, source: 'mine' } }).then(r => { S.planq = ''; savedBuild(r, `${name}: my build`); }); }
function trackLoadout(name) {
  const it = (S.st.loadout?.items || []).find(i => i.name === name);
  if (it) player({ op: 'build_save', build: { item: it.name, name: `${it.name} (my loadout)`, mods: it.mods, arcanes: it.arcanes, have: [it.name, ...it.mods, ...it.arcanes], source: 'loadout' } }).then(r => savedBuild(r, `${it.name} (my loadout)`));
}
// ----- Settings -----
function sw(key, on, label, desc, sub) {
  return `<div class="setting"><div><div>${label}</div>${desc ? `<div class="d">${desc}</div>` : ''}</div><button class="switch ${on ? 'on' : ''}" data-act="set" data-key="${key}" ${sub ? `data-sub="${sub}"` : ''} data-value="${on ? 'false' : 'true'}" aria-label="${esc(label)}"></button></div>`;
}
function segSet(key, cur, opts, sub) {
  return `<div class="seg">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="set" data-key="${key}" ${sub ? `data-sub="${sub}"` : ''} data-value="${v}">${l}</button>`).join('')}</div>`;
}
VIEW_RENDER.settings = () => {
  const s = S.st.settings, h = s.hud || {};
  const avoid = new Set(s.avoid || []);
  const fkeys = ['F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11'].map(k => [k, k]);
  const themeAccent = (THEMES.find(t => t[0] === s.theme) || THEMES[0])[2];
  return `<div class="pagehead"><div><h1>Settings</h1><p>Make it yours. Changes apply instantly.</p></div></div>
  <div class="cols even"><div class="stack">
    <div class="card reveal" style="--i:1"><h3>Look</h3>
      <div class="setting" style="grid-template-columns:1fr"><div class="swatches">${THEMES.map(([id, label, a, b]) => `<button class="swatch ${s.theme === id ? 'on' : ''}" style="background:linear-gradient(135deg,${b},${a})" data-act="set" data-key="theme" data-value="${id}" title="${label}"><span>${label}</span></button>`).join('')}</div></div>
      <div class="setting"><div><div>Accent color</div><div class="d">Override the theme's main color.</div></div><span class="row"><input type="color" id="accent" value="${esc(s.accent || themeAccent)}" data-act="accent" aria-label="Accent color">${s.accent ? `<button class="small ghost" data-act="set" data-key="accent" data-value="null">Reset</button>` : ''}</span></div>
      <div class="setting"><div><div>Motion</div><div class="d">Full animations, gentle fades only, or none.</div></div>${segSet('motion', s.motion, [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']])}</div>
      <div class="setting"><div><div>Density</div></div>${segSet('density', s.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']])}</div>
      <div class="setting"><div><div>Text size</div><div class="d">${Math.round(s.scale * 100)}%</div></div><input type="range" min="0.8" max="1.4" step="0.05" value="${s.scale}" data-act="scale" aria-label="Text size" style="width:180px"></div>
      ${sw('glass', s.glass, 'Glass panels', 'Frosted, see-through cards.')}
      ${sw('particles', s.particles, 'Floating particles', 'Drifting motes in the background.')}
      ${sw('images', s.images, 'Item pictures', 'Loads item art from cdn.warframestat.us and warframe.market.')}
      ${sw('clock24', s.clock24, '24-hour clock')}
    </div>
    <div class="card reveal" style="--i:2"><h3>Coach</h3>
      <div class="setting" style="grid-template-columns:1fr"><div><div>Focus</div><div class="d">What the coach ranks first.</div></div>
        <div class="grid g2" style="margin-top:10px">${Object.entries(FOCUS).map(([k, v]) => `<button class="choice ${s.focus === k ? 'on' : ''}" data-act="set" data-key="focus" data-value="${k}"><b>${v[0]}</b><span>${v[1]}</span></button>`).join('')}</div></div>
      <div class="setting"><div><div>Session length</div><div class="d">The plan on the Coach page fills this much time.</div></div><input type="number" min="10" max="600" step="5" value="${s.session_minutes}" data-act="session" aria-label="Session length in minutes" style="width:90px" ${s.session_unlimited ? 'disabled' : ''}></div>
      ${sw('session_unlimited', !!s.session_unlimited, 'No session time limit', 'Plan your top steps without a clock, and long quests aren\'t marked down. Same as "No limit" on the Coach page.')}
      <div class="setting" style="grid-template-columns:1fr"><div><div>Never suggest</div><div class="d">Activities you don't want to hear about.</div></div>
        <div class="row wrap" style="margin-top:8px">${AVOID.map(([k, l]) => `<button class="small ${avoid.has(k) ? 'primary' : ''}" data-act="avoid" data-value="${k}">${esc(l)}</button>`).join('')}</div></div>
      ${sw('spoilers', s.spoilers, 'Show story spoilers', 'Show what late quests unlock before you play them.')}
      <div class="setting"><div><div>Up next</div><div class="d">How many steps the Coach page lists.</div></div>${segSet('next_count', s.next_count || 10, [[5, '5'], [10, '10'], [15, '15'], [20, '20']])}</div>
      <div class="setting"><div><div>Open on</div><div class="d">The page the coach window starts on.</div></div>${segSet('start_view', s.start_view || 'coach', [['coach', 'Coach'], ['today', 'Today'], ['guides', 'Guides'], ['find', 'Find'], ['progress', 'Progress'], ['world', 'World']])}</div>
    </div>
    <div class="card reveal" style="--i:4"><h3>Market and data</h3>
      <div class="setting"><div><div>Platform</div></div>${segSet('platform', s.platform, [['pc', 'PC'], ['ps4', 'PlayStation'], ['xbox', 'Xbox'], ['switch', 'Switch'], ['mobile', 'Mobile']])}</div>
      ${sw('crossplay', s.crossplay, 'Include cross-play traders')}
      ${sw('read_log', s.read_log, 'Read the game log (EE.log)', 'Your name, quests, location and the relic reward screen come from it.')}
      ${sw('notify', s.notify?.watch, 'Price alerts', '', 'watch')}
      <div class="setting"><div><div>Game data</div><div class="d">${S.st.game.updated ? `Updated ${timeOf(S.st.game.updated, true)}` : 'Loading…'}</div></div><button class="small" data-act="refresh" data-what="game">${icon('refresh')} Refresh now</button></div>
      <div class="setting"><div><div>Hidden suggestions</div><div class="d">Bring back everything you snoozed or hid.</div></div><button class="small" data-act="undismiss">Show again</button></div>
      <div class="setting"><div><div>Run setup again</div></div><button class="small" data-act="onboarding">Open setup</button></div>
      <div class="setting"><div><div>Quick tour</div><div class="d">One minute around every page, the HUD and the hotkeys.</div></div><button class="small" data-act="tour">${icon('play')} Take the tour</button></div>
      <div class="setting"><div><div>Reset my progress</div><div class="d">Clears ticks, goals, guide steps, your Mastery Rank and unlock switches. Settings, builds and your price watchlist stay.</div></div><button class="small" data-act="reset">Reset…</button></div>
    </div>
  </div><div class="stack">
    <div class="card reveal" style="--i:3"><h3>In-game HUD</h3>
      <div class="dim small">A small see-through overlay with your next step, timers, relic prices on the reward screen and star chart node info. It shows only while Warframe or the coach is in front, never takes clicks, and fades when your mouse is over it. Warframe must run in Borderless Fullscreen.</div>
      <div class="row wrap" style="margin:10px 0 4px"><button class="small" data-act="hud-move">${icon('map')} Move the HUD</button><button class="small ghost" data-act="hud-window">${icon('ext')} Open it as a window (second screen)</button></div>
      ${sw('hud', h.enabled, 'Show the HUD', '', 'enabled')}${sw('hud', h.top, 'Always on top', '', 'top')}
      <div class="setting"><div><div>Background</div><div class="d">${Math.round((h.opacity ?? .94) * 100)}% solid</div></div><input type="range" min="0.3" max="1" step="0.02" value="${h.opacity ?? .94}" data-act="hudop" aria-label="HUD background" style="width:180px"></div>
      ${sw('hud', h.next, 'Next step', '', 'next')}${sw('hud', h.timers, 'Timers', '', 'timers')}${sw('hud', h.checklist, 'Daily checklist count', '', 'checklist')}
      ${sw('hud', h.tips !== false, 'Why it matters (tip line)', '', 'tips')}${sw('hud', h.location, 'Where you are', '', 'location')}${sw('hud', h.rewards, 'Relic prices on the reward screen', '', 'rewards')}${sw('hud', h.hover, 'Node info when you hover the star chart', '', 'hover')}
      ${sw('hud', h.keys !== false, 'Hotkey reminder', 'A line at the bottom of the HUD with your keys.', 'keys')}
      <div class="setting"><div><div>HUD size</div><div class="d">Bigger for 4K or across the room, smaller to keep it out of the way.</div></div>${segSet('hud', h.size ?? 1, [[0.85, 'Small'], [1, 'Normal'], [1.2, 'Large'], [1.4, 'Huge']], 'size')}</div>
      <div class="setting"><div><div>Fade speed</div><div class="d">How quickly the HUD fades in and out.</div></div>${segSet('hud', h.fade || 'normal', [['fast', 'Fast'], ['normal', 'Normal'], ['slow', 'Slow']], 'fade')}</div>
      ${sw('hud', h.peek !== false, 'See-through under the mouse', 'It fades almost clear while your mouse is over it.', 'peek')}
      <div class="setting"><div><div>Hotkeys</div><div class="d">Work only while Warframe or the coach is in front. Picking a key another action uses swaps the two.</div></div><span class="row small">HUD ${segSet('hotkeys', key('hud'), fkeys, 'hud')}</span></div>
      <div class="setting"><div></div><span class="row small">Coach ${segSet('hotkeys', key('panel'), fkeys, 'panel')}</span></div>
      <div class="setting"><div></div><span class="row small">Where to go ${segSet('hotkeys', key('route'), fkeys, 'route')}</span></div>
      <div class="setting"><div></div><span class="row small" title="When a price alert hits, this copies the seller's whisper">Copy deal ${segSet('hotkeys', key('copy'), fkeys, 'copy')}</span></div>
      ${(S.st.hotkeysTaken || []).filter(k => Object.values(s.hotkeys || {}).includes(k)).map(k => `<div class="nodechip warnchip">${icon('bell')} ${esc(k)} is also used by another program (an overlay or recorder?), so pressing it may do two things. Pick another key above.</div>`).join('')}
    </div>
    ${S.st.travel?.available ? `    <div class="card reveal" style="--i:4"><h3>${icon('route')} Travel macro</h3>
      <div class="nodechip warnchip">${icon('bell')} This one presses keys and moves the mouse in the game for you. DE's rules forbid automation that interacts with the game "in any way", so it's off unless you turn it on, and any risk to your account is yours.</div>
      ${sw('travel', s.travel?.enabled, `Take me there with ${esc(key('route'))}`, 'From your Orbiter: opens Navigation (or POM-2 PC and Tau for Höllvania and the Dark Refractory), switches to the Railjack or Duviri chart when needed and waits on the right planet or region. You click it; it puts you on the node. Move away to stop it.', 'enabled')}
      ${sw('travel', s.travel?.start, 'Also start the mission', 'After your planet click, it clicks a star chart node too; the game gives you a few seconds to cancel. Railjack, Duviri and Höllvania spots are only pointed at.', 'start')}
      <div class="setting"><div><div>Star chart mapped</div><div class="d">${esc((S.st.travel?.planets || []).join(', ') || 'none yet')}. The Tau system's chart opens after the Tau quest: until it's mapped, the HUD gives directions.</div></div><button class="small" data-act="travel-test" title="Opens Navigation now and goes to your next step's node">${icon('play')} Try it</button></div>
      ${S.st.travel?.last ? `<div class="tiny dim">Last run: ${esc(S.st.travel.last.name)} (${esc(S.st.travel.last.planet)}) ready in ${S.st.travel.last.seconds}s (not counting your click)${S.st.travel.last.result ? ` · ${S.st.travel.last.result === 'ok' ? 'landed on the right node' : esc(S.st.travel.last.result)}` : ''}</div>` : ''}
    </div>` : ''}
    <div class="card reveal" style="--i:5"><h3>App and updates</h3>
      <div class="setting"><div><div>Desktop and Start menu</div><div class="d">Start the coach like any app: no console window.</div></div><button class="small" data-act="shortcuts">${icon('pin')} Add shortcuts</button></div>
      <div class="setting"><div><div>Start with Windows</div><div class="d">Waits quietly in the tray; ${key('panel')} or the tray icon opens it.</div></div><button class="switch ${S.st.startup ? 'on' : ''}" data-act="startup" data-value="${S.st.startup ? 0 : 1}" aria-label="Start with Windows"></button></div>
      <div class="setting"><div><div>Updates</div><div class="d">${esc(updateText(S.st.update))}</div></div>
        <span class="row">${S.st.update?.state === 'ready' ? `<button class="small primary" data-act="update-restart">${icon('refresh')} Restart to update</button>` : ''}${S.st.update?.off ? '' : `<button class="small" data-act="update-check">${icon('refresh')} Check now</button>`}</span></div>
      ${sw('frameless', s.frameless !== false, 'Borderless window', 'No Windows title bar or border. Drag the top bar to move it and the bottom-right corner to resize it.')}
      ${sw('notify', S.st.settings.notify?.baro !== false, "Tell me when Baro Ki'Teer arrives", '', 'baro')}
      ${sw('notify', S.st.settings.notify?.quests !== false, 'Tell me when a quest is done', 'Read from your game log: your next step moves on by itself. "I finished it" still works.', 'quests')}
      ${sw('notify', S.st.settings.notify?.resets !== false, 'Daily and weekly reset reminders', 'A note in the coach and the HUD when the dailies (00:00 UTC) or weeklies (Monday) reset.', 'resets')}
      <p class="small dim">Version ${esc(S.st.app)}. Updates are signed by the publisher and checked file by file before they're used.</p>
    </div>
    <div class="card reveal" style="--i:6"><h3>About and safety</h3><p class="small muted">The Tenno Collective ${esc(S.st.app)}. It only reads the EE.log text file the game writes, plus public data: DE's world state (via warframestat.us), community item and drop-table data (WFCD) and warframe.market's public prices. It never reads game memory or network traffic and never changes game files. ${S.st.travel?.available ? 'It presses keys for you only if you turn on the travel macro.' : 'It never presses keys or clicks for you.'} DE's rule: third-party tools are used at your own risk.</p>
      <p class="small dim">This product isn't affiliated with or endorsed by Digital Extremes. Warframe is a trademark of Digital Extremes Ltd.</p>
      <span class="row"><button class="small" data-act="restart">${icon('refresh')} Restart the coach</button><button class="small" data-act="quit">${icon('x')} Quit the coach</button></span></div>
  </div></div>`;
};

function updateText(u) {
  if (!u) return '';
  if (u.off) return u.off;
  return { idle: 'Checks automatically every few hours.', checking: 'Checking…', downloading: `Downloading ${u.version}…`,
    ready: `Version ${u.version} is ready: restart to use it.`, 'up-to-date': 'You have the latest version.', error: `Last check failed: ${u.error || ''}` }[u.state] || '';
}

// ---------------- HUD ----------------
function renderHud() {
  const st = S.st, h = st.settings.hud || {}, c = st.next.find(x => x.kind !== 'info') || st.next[0];
  document.title = 'The Tenno Collective HUD';
  const daily = st.tasks.filter(t => (t.period === 'daily' || t.period === 'sortie') && !t.locked);
  const w = st.world || {};
  const timers = [['Daily', st.tasks.find(t => t.period === 'daily')?.resets], ['Weekly', st.tasks.find(t => t.period === 'weekly')?.resets], ['Sortie', w.sortie?.expiry],
    [w.baro?.active ? 'Baro leaves' : null, w.baro?.expiry]].filter(t => t[0] && t[1]);
  const panels = Object.values(S.hudPanels).filter(p => p.until > Date.now()).map(p => p.html).join('');
  const html = `<div class="hudbox">
    <div class="hudbar" id="hudgrip"><svg viewBox="0 0 64 64" class="logo"><path d="M32 4 58 20v24L32 60 6 44V20z"/><path class="core" d="M32 16 46 24v16l-14 8-14-8V24z"/></svg>
      <span class="t">${h.location && st.log?.place ? esc(st.log.place) : 'The Tenno Collective'}</span>
      <button data-act="hud-open" title="Open the coach (${esc(key('panel'))})">${icon('ext')}</button></div>
    ${panels}
    ${h.next !== false && c ? `<div class="hudnext"><b>${esc(c.title)}</b><span>${esc(c.steps?.find(Boolean) || c.why || '')}</span></div>` : ''}
    ${h.checklist !== false ? `<div class="row small"><span class="dim">Today</span><div class="bar" style="flex:1"><i style="--p:${daily.length ? Math.round(daily.filter(t => t.done).length / daily.length * 100) : 0}%"></i></div><span class="dim">${daily.filter(t => t.done).length}/${daily.length}</span></div>` : ''}
    ${h.timers !== false ? `<div class="hudtimers">${timers.map(([l, iso]) => `<span class="chip">${l} ${until(iso)}</span>`).join('')}</div>` : ''}
    ${h.keys !== false ? `<div class="hudkeys">${esc(key('route'))} where to go · ${esc(key('hud'))} hide HUD · ${esc(key('panel'))} coach</div>` : ''}
  </div>`;
  const box = $('#hud');
  box.hidden = false;
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; tick(); }
}
function hudPanel(key, html, seconds) {
  S.hudPanels[key] = { html, until: Date.now() + seconds * 1000 };
  render();
  setTimeout(render, seconds * 1000 + 50);
}
// ---------------- palette ----------------
function closeOverlay() { const o = $('#overlay'); o.hidden = true; o.innerHTML = ''; }
function openPalette() {
  const o = $('#overlay');
  o.hidden = false;
  o.innerHTML = `<div class="dialog palette" role="dialog" aria-label="Search"><input id="palq" placeholder="Search items, guides, pages and actions…" autocomplete="off"><div class="results" id="palres"></div></div>`;
  const input = $('#palq'); input.focus();
  let sel = 0, items = [], timer;
  const base = () => [
    ...VIEWS.map(v => ({ label: `Go to ${v.label}`, k: v.key, run: () => go(v.id), ic: v.icon })),
    ...S.st.guides.map(g => ({ label: `Guide: ${g.title}`, run: () => go('guides', { guide: g.id, guideData: null }), ic: 'book' })),
    { label: 'Show or hide the HUD', k: key('hud'), run: () => api.post('/api/window', { action: 'hud' }), ic: 'hud' },
    { label: 'Where do I go? (directions on the HUD)', k: key('route'), run: () => ACT.route(), ic: 'route' },
    { label: 'Refresh world state', run: () => api.post('/api/refresh', { what: 'world' }), ic: 'refresh' },
    { label: 'Take the quick tour', run: () => startTour(), ic: 'play' },
    ...[...(S.st.player.builds || [])].sort((a, c) => (c.edited || c.added || '').localeCompare(a.edited || a.added || ''))  // newest first
      .map(b => ({ label: `Build: ${b.name}`, kind: b.item, run: () => openBuild(b.id), ic: 'build' })),
    { label: 'Find a build for any Warframe or weapon', run: () => go('builds', { btab: 'new', buildOpen: null, fbName: null }), ic: 'search' },
    { label: 'Import a build from Overframe', run: () => go('builds', { btab: 'import', buildOpen: null, fbName: null }), ic: 'copy' },
    { label: 'Riven helper: grade and price a riven', run: () => go('market', { mtab: 'rivens' }), ic: 'star' },
    { label: 'Relic helper: price a relic\'s rewards', run: () => go('market', { mtab: 'items' }), ic: 'coin' },
    ...THEMES.map(t => ({ label: `Theme: ${t[1]}`, run: () => setSetting({ theme: t[0] }), ic: 'spark' })),
    ...Object.entries(FOCUS).map(([k, v]) => ({ label: `Focus: ${v[0]}`, run: () => setSetting({ focus: k }), ic: 'target' })),
  ];
  const draw = () => {
    $('#palres').innerHTML = items.length ? items.map((it, i) => `<button class="res ${i === sel ? 'sel' : ''}" data-i="${i}">${icon(it.ic || 'dot')} ${esc(it.label)}${it.k ? `<kbd class="k">${esc(it.k)}</kbd>` : it.kind ? `<span class="k tag">${esc(it.kind)}</span>` : ''}</button>`).join('') : '<div class="empty small">No matches.</div>';
    $('.res.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const q = input.value.trim().toLowerCase();
    items = base().filter(x => !q || x.label.toLowerCase().includes(q)).slice(0, q ? 8 : 12);
    sel = 0; draw();
    clearTimeout(timer);
    if (q.length >= 2) timer = setTimeout(async () => {
      const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
      if (input.value.trim().toLowerCase() !== q) return;
      items = [...items, ...hits.slice(0, 10).flatMap((h, i) => [{ label: h.name, kind: h.kind, ic: 'target', run: () => openFind(h.name) },
        ...(i < 2 && BUILDABLE.includes(h.kind) ? [{ label: `Builds for ${h.name}`, kind: 'Builds', ic: 'build', run: () => findBuilds(h.name) }] : [])])];
      draw();
    }, 160);
  };
  input.addEventListener('input', update);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[sel]) { closeOverlay(); items[sel].run(); }
  });
  $('#palres').addEventListener('click', e => { const b = e.target.closest('.res'); if (b) { closeOverlay(); items[+b.dataset.i].run(); } });
  update();
}

// ---------------- first-run setup ----------------
function showOnboarding() {
  const o = $('#overlay');
  const st = S.st, v = st.view, log = st.log || {};
  const steps = [
    () => `<h2>Welcome to The Tenno Collective</h2><p class="muted">It always tells you what to do next, based on your progress, your goals and today's world state.</p>
      <div class="card flat small" style="margin-top:14px"><b>What it reads</b><ul class="muted"><li>Your game log (EE.log): name, quests the game checks, Mastery band, where you are, your loadout, the relic reward screen.</li><li>Steam's achievement file for Warframe, on your PC: your Mastery Rank and achievements.</li><li>Public data: world state, item data, drop tables, warframe.market prices.</li></ul>
      <b>What it never does</b><ul class="muted"><li>${st.travel?.available ? 'Read game memory or network traffic, change game files, or play for you. It only presses keys if you switch on the travel macro in Settings.' : 'Read game memory or network traffic, change game files, press keys or click for you, or play for you.'}</li></ul><span class="dim">DE's rule: third-party tools are used at your own risk.</span></div>`,
    () => `<h2>Your progress</h2><p class="muted">${log.found ? `Found your log${log.name ? ` for <b>${esc(log.name)}</b>` : ''}.` : 'No game log yet: start Warframe once and the coach fills this in.'}
      ${v.mr_source === 'steam' ? ` Your Steam achievements say Mastery Rank ${v.mr}.` : v.mr_band ? ` Your Mastery icon says rank ${v.mr_band[0]}-${v.mr_band[1]}.` : ''}</p>
      <div class="setting"><div>Mastery Rank</div><input id="onbmr" type="number" min="0" max="40" value="${st.player.mr ?? (v.mr_known ? v.mr : '')}" style="width:90px" data-act="mr"></div>
      ${[['steel_path', 'I unlocked the Steel Path'], ['arbitrations', 'I unlocked Arbitrations'], ['clan', "I'm in a clan"]].map(([k, l]) => `<div class="setting"><div>${l}</div><button class="switch ${v.flags[k] ? 'on' : ''}" data-act="flag" data-id="${k}" data-value="${v.flags[k] ? 0 : 1}" aria-label="${esc(l)}"></button></div>`).join('')}
      <p class="small dim">Quests your log shows are already ticked. Fix anything on the Progress page later.</p>`,
    () => `<h2>What do you want?</h2><p class="muted">Pick a focus. You can change it any time from the Coach page.</p>
      <div class="grid g2" style="margin-top:12px">${Object.entries(FOCUS).map(([k, f]) => `<button class="choice ${st.settings.focus === k ? 'on' : ''}" data-act="set" data-key="focus" data-value="${k}"><b>${f[0]}</b><span>${f[1]}</span></button>`).join('')}</div>`,
    () => `<h2>Make it yours</h2><div class="swatches" style="margin:14px 0">${THEMES.map(([id, label, a, b]) => `<button class="swatch ${st.settings.theme === id ? 'on' : ''}" style="background:linear-gradient(135deg,${b},${a})" data-act="set" data-key="theme" data-value="${id}"><span>${label}</span></button>`).join('')}</div>
      <div class="setting"><div>Motion</div>${segSet('motion', st.settings.motion, [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']])}</div>
      <div class="setting"><div><div>Desktop and Start menu</div><div class="d">Start the coach like any other app.</div></div><button class="small" data-act="shortcuts">${icon('pin')} Add shortcuts</button></div>
      <div class="setting"><div><div>Start with Windows</div><div class="d">Waits quietly in the tray until you play.</div></div><button class="switch ${st.startup ? 'on' : ''}" data-act="startup" data-value="${st.startup ? 0 : 1}" aria-label="Start with Windows"></button></div>
      <p class="small dim">In game: <kbd>${key('hud')}</kbd> shows or hides the HUD, <kbd>${key('route')}</kbd> puts directions to your next step on it and <kbd>${key('panel')}</kbd> brings up this window. <kbd>Ctrl K</kbd> searches everything.</p>`,
  ];
  const draw = () => {
    if (!$('.onb', o)) { o.hidden = false; o.innerHTML = '<div class="dialog wide"><div class="onb"></div></div>'; }
    const html = `<div class="dots">${steps.map((_, i) => `<i class="${i <= S.onb ? 'on' : ''}"></i>`).join('')}</div>${steps[S.onb]()}
      <div class="foot"><button class="ghost" data-act="onb-prev" ${S.onb ? '' : 'disabled'}>Back</button><button class="primary" data-act="onb-next">${S.onb === steps.length - 1 ? 'Start coaching' : 'Next'}</button></div>`;
    const box = $('.onb', o);
    if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  };
  S.onbDraw = draw; S.onbSteps = steps.length;
  draw();
}

// ---------------- update prompt ----------------
function showUpdatePrompt(u) {
  S.updAsked = u.version;
  const o = $('#overlay');
  o.hidden = false;
  o.innerHTML = `<div class="dialog" role="dialog" aria-label="Update ready"><div class="upd">
    <h2>${icon('refresh')} Update ${esc(u.version)} is ready</h2>
    <p class="muted">Downloaded and checked against the publisher's signature, so it's the real thing. Updating restarts the coach in a few seconds.</p>
    ${(u.notes || []).length ? `<ul class="small muted">${u.notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="foot"><button class="ghost" data-act="upd-later">Later</button><button class="primary" data-act="update-restart">${icon('refresh')} Update now</button></div>
  </div></div>`;
}

// ---------------- quick tour ----------------
const TOUR = [
  { view: 'coach', title: 'A one-minute tour', text: 'Every page, the in-game HUD and the hotkeys. Arrow keys or the buttons move through it; Esc ends it.' },
  { view: 'coach', sel: '.hero', title: 'Do this next', text: 'Your next step, why it matters and how to do it. “Where do I go?” puts directions on the in-game HUD, “Later” hides it for 2 hours.' },
  { view: 'coach', sel: '.upnext', title: 'Up next', text: 'Click any of these to make it your next step. The HUD and the “where to go” key follow your pick.' },
  { view: 'coach', sel: '.hello .seg', title: 'Your focus', text: 'Tell the coach what you’re after (story, power, mastery, platinum, endgame…) and it re-ranks everything.' },
  { view: 'today', sel: '#view', title: 'Today', text: 'Every daily and weekly task you can do, with real reset times. Tick them off; the ticks clear themselves at reset.' },
  { view: 'guides', sel: '#view', title: 'Guides', text: 'Step-by-step farms. “Make this my goal” puts a guide at the top of your next steps and on the HUD.' },
  { view: 'find', sel: '.bigsearch', title: 'Find', text: 'Type any item, mod, Warframe or resource: where it drops, the best node, which relics, which vendor.' },
  { view: 'builds', sel: '#view', title: 'Builds', text: 'Your own library of builds: save what you used in your last mission, find builds for any Warframe or weapon, or import one from Overframe. Each build lists every mod and part you still need, where to farm it, its warframe.market price and a cheaper swap.' },
  { view: 'tiers', sel: '#view', title: 'Tier lists', text: 'Warframes, weapons and mods ranked from current tier lists. Make anything a goal, see how to farm it, or open it on warframe.market.' },
  { view: 'market', sel: '#view', title: 'Market', text: 'Live warframe.market prices: copy a whisper or a trade-chat line. The Rivens tab grades and prices a riven; the Relic helper prices a relic’s rewards on the HUD when you open it.' },
  { view: 'achievements', sel: '#view', title: 'Achievements', text: 'Your Steam achievements, easiest first, with how to get each one. Make any of them a goal.' },
  { view: 'progress', sel: '#view', title: 'Progress', text: 'Quests, unlocks and key gear. The coach fills in what your game log shows; your own ticks always win.' },
  { view: 'world', sel: '#view', title: 'World', text: 'Live sortie, Archon Hunt, Baro, fissures, Nightwave and open-world cycles. Pick a fissure tier to see which of its relics drop right now.' },
  { view: 'settings', sel: '#view', title: 'Settings', text: () => `Themes, HUD options, hotkeys${S.st.travel?.available ? ', the travel macro' : ''} and updates all live here.` },
  { view: 'coach', sel: '#top', title: 'Search and the window', text: 'Ctrl+K searches everything. Drag this bar to move the window and its bottom-right corner to resize it; – hides it, × closes it (the coach keeps running in the tray).' },
  { view: 'coach', title: 'In game', text: () => `${key('panel')} opens or hides the coach, ${key('hud')} shows or hides the HUD, and ${key('route')} shows where to go${S.st.travel?.available ? ' (or takes you there if you turn on the travel macro in Settings)' : ' on the HUD'}. The HUD also prices relic rewards and describes star chart nodes as you hover them.` },
];
function startTour(i = 0) { closeOverlay(); S.tour = i; S.noAnim = true; drawTour(); }
function endTour() { S.tour = null; S.noAnim = false; $("#tour")?.remove(); }
// One spotlight and one bubble for the whole tour: each step only changes their text and position, so they glide
// (CSS transitions) instead of being rebuilt, and pages switch instantly without their entrance animations.
function drawTour() {
  const t = TOUR[S.tour];
  if (!t) return endTour();
  if (S.view !== t.view) {
    if (t.view === 'guides') S.guide = null;
    S.view = t.view; S.last = '';
    if (location.hash !== `#${t.view}`) history.replaceState(null, '', `#${t.view}`);
    render(true); $('#view').scrollTop = 0;
  }
  let box = $('#tour');
  if (!box) {
    box = document.createElement('div'); box.id = 'tour';
    box.innerHTML = `<div class="spot none"></div><div class="bubble" role="dialog" style="left:calc(50% - 180px);top:40%"><div class="eyebrow"></div><h3></h3><p></p>
      <div class="foot"><button class="ghost small" data-act="tour-end">Skip</button><span class="row"><button class="small" data-act="tour-prev">Back</button><button class="small primary" data-act="tour-next">Next</button></span></div></div>`;
    document.body.append(box);
  }
  const b = $('.bubble', box), spot = $('.spot', box);
  b.setAttribute('aria-label', t.title);
  $('.eyebrow', b).textContent = `${S.tour + 1} / ${TOUR.length}`;
  $('h3', b).textContent = t.title;
  $('p', b).textContent = typeof t.text === 'function' ? t.text() : t.text;
  $('[data-act="tour-prev"]', b).disabled = !S.tour;
  $('[data-act="tour-next"]', b).textContent = S.tour === TOUR.length - 1 ? 'Done' : 'Next';
  const target = t.sel && $(t.sel);
  if (target && target.offsetHeight < innerHeight * .8) target.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = target?.getBoundingClientRect();  // reading it lays the new page out now
  if (r) Object.assign(spot.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
  else spot.removeAttribute('style');
  spot.classList.toggle('none', !r);
  const w = b.offsetWidth, h = b.offsetHeight;
  let x = innerWidth / 2 - w / 2, y = innerHeight / 2 - h / 2;
  if (r && r.height > innerHeight * .55) { x = r.right - w - 24; y = r.top + 24; }  // a whole page: sit inside it
  else if (r) { x = r.left; y = r.bottom + 16 + h < innerHeight ? r.bottom + 16 : r.top - 16 - h; }
  b.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, x))}px`;
  b.style.top = `${Math.max(12, Math.min(innerHeight - h - 12, y))}px`;
}
addEventListener('resize', () => { if (S.tour != null) drawTour(); });

// ---------------- search boxes (find, market, relic) ----------------
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function suggestBox(target, items, onPick) {
  const box = $(target); if (!box) return;
  box.innerHTML = items.length ? `<div class="suggest">${items.map((it, i) => `<button data-i="${i}">${esc(it.name)}<span class="tag">${esc(it.kind || (it.vaulted ? 'vaulted' : it.vaulted === false ? 'farmable' : ''))}</span></button>`).join('')}</div>` : '';
  box.onclick = e => { const b = e.target.closest('button[data-i]'); if (b) { box.innerHTML = ''; onPick(items[+b.dataset.i]); } };
}
const findSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#findsug', [], () => { });
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view === 'find' && $('#findq')?.value === q) suggestBox('#findsug', hits, h => openFind(h.name));
}, 140);
const marketSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#msug', [], () => { });
  const hits = await api.get(`/api/market/search?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view === 'market' && $('#mq')?.value === q) suggestBox('#msug', hits.map(h => ({ ...h, name: h.aka ? `${h.name} (now ${h.aka})` : h.name, kind: h.ducats ? `${h.ducats}d` : '' })), h => openMarket(h.slug, h.name));
}, 160);
const planSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#plansug', [], () => { });
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}&kinds=${BUILDABLE.join(',')}`).catch(() => []);
  if (S.view === 'builds' && $('#planq')?.value === q) suggestBox('#plansug', hits.map(h => ({ ...h, kind: kindLabel(h.kind) })), h => findBuilds(h.name));
}, 140);
const modSuggest = debounce(async q => {
  if (q.length < 2) return suggestBox('#modsug', [], () => { });
  const hits = await api.get(`/api/search?q=${encodeURIComponent(q)}&kinds=Mod,Arcane`).catch(() => []);
  if (S.view === 'builds' && $('#modq')?.value === q) suggestBox('#modsug', hits, h => { S.modq = ''; editBuild(S.buildOpen, b => { const k = h.kind === 'Arcane' ? 'arcanes' : 'mods'; if (!b[k].includes(h.name)) b[k].push(h.name); }); });
}, 140);

const relicSuggest = debounce(async q => {
  const hits = await api.get(`/api/relics?q=${encodeURIComponent(q)}`).catch(() => []);
  if (S.view === 'market' && $('#relicq')?.value === q) suggestBox('#relicsug', hits, h => openRelic(h.name));
}, 160);
function openFind(name) { S.findq = name; S.find = name; S.findData = null; go('find'); api.get(`/api/info?name=${encodeURIComponent(name)}`).then(d => { if (S.find === name) { S.findData = d; S.last = ''; render(); } }).catch(e => toast(e.message, 'error')); }
function openMarket(slug, name) { S.market = slug; S.mq = name || S.mq; S.marketData = null; S.rank = null; go('market'); }
async function openRelic(name) { S.relicq = name; S.relicData = { relic: name, rewards: [], loading: true }; S.relicData = await api.get(`/api/relic?name=${encodeURIComponent(name)}`).catch(e => ({ error: e.message })); S.last = ''; render(); }

document.addEventListener('input', e => {
  const k = e.target.dataset.input; if (!k) return;
  S[k] = e.target.value;
  if (k === 'findq') findSuggest(e.target.value.trim());
  else if (k === 'mq') marketSuggest(e.target.value.trim());
  else if (k === 'relicq') relicSuggest(e.target.value.trim());
  else if (k === 'planq') planSuggest(e.target.value.trim());
  else if (k === 'modq') modSuggest(e.target.value.trim());
  else if (k === 'rivq') rivenSuggest(e.target.value.trim());
  else if (k === 'gq' || k === 'achQ' || k === 'relicQ' || k === 'bq') { S.last = ''; render(); }
  else if (k === 'impText') importRead(e.target.value);
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'findq' && e.key === 'Enter' && e.target.value.trim()) { $('#findsug').innerHTML = ''; openFind(e.target.value.trim()); }
  if (e.target.dataset.input === 'bname' && e.key === 'Enter' && S.buildOpen) ACT['build-save']({ dataset: { id: S.buildOpen } });
});

// ---------------- actions ----------------
const ACT = {
  nav: el => go(el.dataset.view, el.dataset.view === 'guides' ? { guide: null } : {}),
  palette: () => openPalette(),
  promote: el => {
    S.promoted = el.dataset.id; S.last = ''; render(); $('#view').scrollTo({ top: 0, behavior: 'smooth' });
    player({ op: 'next', id: el.dataset.id }).then(() => toast('Your next step now. The HUD and F7 follow it too.', 'good', 2600));
  },
  task: el => { el.classList.toggle('on', el.dataset.on === '1'); el.classList.add('pop'); el.closest('.task')?.classList.toggle('done', el.dataset.on === '1'); player({ op: 'task', id: el.dataset.id, key: el.dataset.key, value: el.dataset.on === '1' }); if (el.dataset.on === '1') toast('Nice. Ticked off.', 'good', 1800); },
  quest: el => player({ op: 'quest', id: el.dataset.id, value: el.dataset.value === '1' }),
  flag: el => player({ op: 'flag', id: el.dataset.id, value: el.dataset.value === '1' }),
  standing: el => player({ op: 'standing', id: el.dataset.id, value: el.dataset.value === '1' }),
  owned: el => { el.classList.toggle('on'); el.classList.add('pop'); player({ op: 'owned', id: el.dataset.id, value: el.dataset.value === '1' ? 'owned' : null }); },
  dismiss: el => { player({ op: 'dismiss', id: el.dataset.id, hours: el.dataset.hours ? +el.dataset.hours : null }); toast(el.dataset.hours ? 'Hidden for 2 hours.' : 'Won’t suggest that again. Undo in Settings.', 'info', 2600); },
  undismiss: () => player({ op: 'undismiss_all' }).then(() => toast('Everything is back.', 'good')),
  guide: el => go('guides', { guide: el.dataset.id, guideData: null }),
  'guide-back': () => go('guides', { guide: null, guideData: null }),
  'guide-reset': el => player({ op: 'guide_reset', guide: el.dataset.id }),
  step: el => { el.classList.toggle('on', el.dataset.on === '1'); el.classList.add('pop'); player({ op: 'step', guide: el.dataset.guide, index: +el.dataset.index, value: el.dataset.on === '1' }); },
  'goal-guide': el => player({ op: 'goal_add', guide: el.dataset.id }).then(() => toast('Goal added: it now shows on your Coach page and HUD.', 'good')),
  'goal-item': el => player({ op: 'goal_add', item: el.dataset.name }).then(() => toast('Goal added.', 'good')),
  'goal-ach': el => player({ op: 'goal_add', achievement: el.dataset.id }).then(() => toast('Achievement goal set: it shows on your Coach page and HUD.', 'good')),
  'ach-toggle': el => { const id = el.dataset.id; S.achOpen.has(id) ? S.achOpen.delete(id) : S.achOpen.add(id); S.last = ''; render(); },
  'ach-tick': el => player({ op: 'ach', id: el.dataset.id, value: el.dataset.value === '1' }).then(() => { S.achData = null; }),
  achset: el => { S[el.dataset.key] = el.dataset.value; S.last = ''; render(); },
  'goal-remove': el => player({ op: 'goal_remove', id: el.dataset.id }),
  find: el => openFind(el.dataset.name),
  'market-open': (el, e) => { e.preventDefault(); openMarket(el.dataset.slug); },
  rank: el => { S.rank = el.dataset.value === '' ? null : +el.dataset.value; S.marketData = null; S.last = ''; render(); },
  copy: el => copy(el.dataset.text, el.dataset.what),
  mtab: el => { S.mtab = el.dataset.value; S.last = ''; render(); },
  'riv-grade': () => gradeRiven(),
  'riv-reset': () => { for (const k of [0, 1, 2, 'n']) { delete S['riv-s' + k]; delete S['rivv' + k]; } delete S.rivrolls; S.rivData = null; S.last = ''; render(); },
  'watch-add': el => player({ op: 'watch_add', slug: el.dataset.slug, below: $('#wbelow')?.value || null, rank: S.rank }).then(r => r && toast('Alert set. The coach checks now and every 5 minutes; in game the HUD tells you.', 'good')),
  'watch-remove': el => player({ op: 'watch_remove', slug: el.dataset.slug }),
  'relic-use': el => player({ op: 'relic', value: el.dataset.name }).then(() => toast('The HUD will show these prices on the reward screen.', 'good')),
  set: el => {
    let v = el.dataset.value; v = v === 'true' ? true : v === 'false' ? false : v === 'null' ? null : /^\d+(\.\d+)?$/.test(v) ? +v : v;
    const patch = el.dataset.sub ? { [el.dataset.key]: { [el.dataset.sub]: v } } : { [el.dataset.key]: v };
    if (el.classList.contains('switch')) el.classList.toggle('on');
    if (el.dataset.key === 'theme') { document.body.dataset.theme = v; }
    setSetting(patch);
  },
  avoid: el => { const a = new Set(S.st.settings.avoid || []); a.has(el.dataset.value) ? a.delete(el.dataset.value) : a.add(el.dataset.value); setSetting({ avoid: [...a] }); },
  toggle: el => { S[el.dataset.key] = !S[el.dataset.key]; S.last = ''; render(); },
  gfilter: el => { S.gfilter = el.dataset.value; S.last = ''; render(); },
  fissure: el => { S.fissure = el.dataset.value; S.relicQ = ''; S.last = ''; render(); },
  'tier-cat': el => { S.tierCat = el.dataset.value; S.tierSel = null; S.last = ''; render(); },
  'tier-for': el => { S.tierFor = el.dataset.value; S.last = ''; render(); },
  'tier-sel': el => selectTier(el.dataset.name),
  'tier-sel-any': el => {  // a cheaper option may sit in another list
    const cat = Object.entries(S.tierData?.lists || {}).find(([, rs]) => rs.some(r => r.name === el.dataset.name))?.[0];
    if (cat) { S.tierCat = cat; S.tierFor = 'All'; selectTier(el.dataset.name); } else openFind(el.dataset.name);
  },
  'build-track': el => trackLoadout(el.dataset.name),
  'fb-find': el => findBuilds(el.dataset.name),
  'fb-close': () => { S.fbName = null; S.fbData = null; S.last = ''; render(); },
  'fb-track': el => {
    const d = S.fbData, guide = !!+el.dataset.guide, b = (guide ? d?.guide : d?.starter)?.[+el.dataset.i];
    if (!b) return;
    const name = `${d.item.name}: ${b.name}`;
    player({ op: 'build_save', build: { item: d.item.name, name, mods: b.mods, arcanes: b.arcanes || [], url: guide ? b.url : null, source: guide ? 'guide' : 'starter',
      from: guide ? `${b.by} (${b.source}, ${b.date})` : 'a coach starter build' } }).then(r => { if (r?.id) { S.fbName = null; S.fbData = null; savedBuild(r, name); } });
  },
  btab: el => { S.btab = el.dataset.value; S.buildOpen = null; S.buildData = null; S.fbName = null; S.fbData = null; S.bname = null; S.last = ''; render(); },
  'build-save': el => {
    const name = (S.bname ?? '').trim().slice(0, 60);
    editBuild(el.dataset.id, b => { if (name) b.name = name; })?.then(() => { S.bname = null; toast('Saved to My builds.', 'good'); });
  },
  'build-copy': el => {
    const b = (S.st.player.builds || []).find(x => x.id === el.dataset.id);
    if (!b) return;
    const typed = (S.bname ?? '').trim(), { id, added, edited, ...rest } = b;
    const name = typed && typed !== b.name ? typed.slice(0, 60) : `${b.name.slice(0, 53)} (copy)`;  // a new name typed first names the copy
    player({ op: 'build_save', build: { ...rest, name } }).then(r => savedBuild(r, name));
  },
  'imp-save': () => {
    const d = S.imp;
    if (!d || d.error) return;
    const item = (S.impItem ?? d.item ?? '').trim(), name = ((S.impName ?? d.name ?? '').trim() || `${item} (imported)`).slice(0, 60);
    if (!item) return toast('Type which Warframe or weapon this build is for.', 'error');
    player({ op: 'build_save', build: { item, name, mods: d.mods, arcanes: d.arcanes, from: d.from, url: d.url, source: 'import', reactor: true } })
      .then(r => { if (r?.id) { S.imp = null; S.impText = ''; S.impName = null; S.impItem = null; savedBuild(r, name); } });
  },
  'imp-clear': () => { S.imp = null; S.impText = ''; S.impName = null; S.impItem = null; S.last = ''; render(); },
  'build-new': el => { S.fbName = null; S.fbData = null; newBuild(el.dataset.name); },
  'build-open': el => openBuild(el.dataset.id),
  'build-close': () => { S.buildOpen = null; S.buildData = null; S.bname = null; S.btab = 'mine'; S.last = ''; render(); },
  'build-have': el => player({ op: 'build_have', id: el.dataset.id, part: el.dataset.part, value: !!+el.dataset.value }).then(() => loadBuild(el.dataset.id)),
  'build-goal': el => player({ op: 'goal_add', build: el.dataset.id }).then(r => r && toast('Added to your goals: it shows on the Coach page and the HUD.', 'good')),
  'build-drop': el => editBuild(el.dataset.id, b => { b.mods = b.mods.filter(m => m !== el.dataset.part); b.arcanes = b.arcanes.filter(a => a !== el.dataset.part); }),
  'build-reactor': el => editBuild(el.dataset.id, b => { b.reactor = !b.reactor; }),
  'build-remove': el => { if (confirm('Delete this build? Its goal goes too.')) player({ op: 'build_remove', id: el.dataset.id }).then(() => { S.buildOpen = null; S.buildData = null; S.btab = 'mine'; S.last = ''; render(); toast('Build deleted.'); }); },
  refresh: el => api.post('/api/refresh', { what: el.dataset.what }).then(() => toast(el.dataset.what === 'game' ? 'Downloading fresh game data…' : 'Refreshing…')),
  'toggle-hud': () => api.post('/api/window', { action: 'hud' }).catch(() => toast('The HUD needs the coach window (Edge).', 'error')),
  'win-hide': () => api.post('/api/window', { action: 'hide' }),
  'travel-test': () => { toast('Switch to Warframe in your Orbiter: going in 3 seconds…', 'info', 3000); setTimeout(() => api.post('/api/travel', {}).then(r => toast(r.text, r.ok ? 'good' : 'info')), 3000); },
  'win-close': () => api.post('/api/window', { action: 'close' }),
  'hud-open': () => api.post('/api/window', { action: 'show' }),
  route: () => api.post('/api/route').then(() => toast(`Directions are on the HUD (${key('route')} shows them in game).`, 'good', 3000)),
  shortcuts: () => api.post('/api/window', { action: 'shortcuts' }).then(r => toast(r.paths?.length ? 'Added The Tenno Collective to your Desktop and Start menu.' : (r.error || 'Done.'), r.paths?.length ? 'good' : 'info')).catch(e => toast(e.message, 'error')),
  startup: el => { el.classList.toggle('on'); api.post('/api/window', { action: 'startup', value: el.dataset.value === '1' }).catch(e => toast(e.message, 'error')); },
  'update-check': () => api.post('/api/update', { action: 'check' }).then(() => toast('Checking for updates…', 'info', 2000)),
  'update-restart': () => api.post('/api/update', { action: 'restart' }),
  'hud-move': () => api.post('/api/window', { action: 'hud-move' }).then(() => toast('Drag the HUD where you want it, then right-click it to finish.', 'info', 6000)),
  'hud-window': () => api.post('/api/window', { action: 'hud-window' }),
  'pin-window': el => { S.pinned = !S.pinned; el.classList.toggle('primary', S.pinned); api.post('/api/window', { action: 'top', value: S.pinned }); },
  seen: () => player({ op: 'seen_version' }),
  onboarding: () => { S.onb = 0; S.skipOnb = false; showOnboarding(); },
  'onb-prev': () => { S.onb = Math.max(0, S.onb - 1); S.onbDraw(); },
  'onb-next': () => { if (S.onb < S.onbSteps - 1) { S.onb++; S.onbDraw(); } else { closeOverlay(); S.skipOnb = true; player({ op: 'onboarded' }); player({ op: 'seen_version' }); startTour(); } },
  tour: () => startTour(),
  'tour-next': () => { if (S.tour >= TOUR.length - 1) { endTour(); toast('That’s everything. Your next step is on the Coach page.', 'good'); } else { S.tour++; drawTour(); } },
  'tour-prev': () => { S.tour = Math.max(0, S.tour - 1); drawTour(); },
  'tour-end': () => endTour(),
  'upd-later': () => { closeOverlay(); toast('It installs by itself the next time the coach starts.', 'info', 3500); },
  reset: () => { if (confirm('Clear your ticks, goals, guide steps, Mastery Rank and unlock switches? Settings, builds and your price watchlist stay.')) player({ op: 'reset_all' }).then(() => toast('Progress cleared. The coach starts fresh from your game log.', 'good')); },
  quit: () => { if (confirm('Quit The Tenno Collective? The HUD closes too.')) api.post('/api/window', { action: 'quit' }); },
  'session-free': () => setSetting({ session_unlimited: !S.st.settings.session_unlimited }),
  restart: () => {  // the same safe restart as "Restart to update": this copy quits, then a fresh one opens
    toast('Restarting: the coach will be right back.', 'info');
    api.post('/api/update', { action: 'restart' }).then(r => { if (r && r.ok === false) toast(r.error || 'Could not restart.', 'error'); }).catch(() => {});
  },
  noop: () => { },
};
document.addEventListener('click', e => {
  const link = e.target.closest('a[href^="http"]');
  if (link) {  // web links open in your own browser (signed in, your extensions), not in a bare app window
    e.preventDefault();
    api.post('/api/window', { action: 'open', url: link.href }).catch(() => window.open(link.href, '_blank', 'noopener'));
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  ACT[el.dataset.act]?.(el, e);
});
// Borderless window: press the top bar (or the logo) to move it, the bottom-right corner to resize it.
document.addEventListener('mousedown', e => {
  if (e.button !== 0 || !document.body.classList.contains('frameless')) return;
  const grip = e.target.closest('#grip');
  if (!grip && (!e.target.closest('#top, #nav .brand') || e.target.closest('button, a, input, select'))) return;
  e.preventDefault();
  api.post('/api/window', { action: 'drag', mode: grip ? 'resize' : 'move' }).catch(() => { });
});
document.addEventListener('change', e => {
  const el = e.target, act = el.dataset.act;
  if (act === 'mr') player({ op: 'set_mr', value: el.value === '' ? null : +el.value });
  else if (act === 'session') setSetting({ session_minutes: +el.value });
  else if (act === 'scale') setSetting({ scale: +el.value });
  else if (act === 'hudop') setSetting({ hud: { opacity: +el.value } });
  else if (act === 'accent') setSetting({ accent: el.value });
  else if (act === 'build-forma') editBuild(el.dataset.id, b => { b.forma = Math.max(0, Math.min(20, +el.value || 0)); });
  else if (act?.startsWith('riv-')) S[act] = el.value;  // the riven helper's stat and rank pickers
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
  if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') { if (!$('#overlay').hidden && (!$('#overlay .onb') || S.st?.player?.onboarded)) closeOverlay(); else if (S.guide) go('guides', { guide: null }); return; }
  if (typing || e.ctrlKey || e.altKey || !$('#overlay').hidden) return;
  const v = VIEWS.find(v => v.key === e.key); if (v) go(v.id, v.id === 'guides' ? { guide: null } : {});
});

// ---------------- particles ----------------
function motes() {
  const c = $('#motes'), ctx = c.getContext('2d');
  let w, h, dots = [];
  const size = () => { w = c.width = innerWidth * devicePixelRatio; h = c.height = innerHeight * devicePixelRatio; dots = Array.from({ length: 46 }, () => ({ x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.6 + .4) * devicePixelRatio, v: (Math.random() * .25 + .08) * devicePixelRatio, p: Math.random() * 6.28 })); };
  size(); addEventListener('resize', size);
  const frame = () => {
    requestAnimationFrame(frame);
    if (document.hidden || !document.body.classList.contains('particles')) return;
    const col = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#4fd1c5';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = col;
    for (const d of dots) {
      d.y -= d.v; d.p += .015; d.x += Math.sin(d.p) * .2;
      if (d.y < -5) { d.y = h + 5; d.x = Math.random() * w; }
      ctx.globalAlpha = .25 + Math.sin(d.p * 1.7) * .2;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.28); ctx.fill();
    }
  };
  frame();
}

// ---------------- live connection ----------------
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
    if (HUD) hudPanel('alert', `<div class="hudpanel"><h4>${icon('bell')} Coach</h4>${esc(t.hud || t.text)}</div>`, t.sticky ? 25 : 12);  // the HUD's own short line, if any
    else toast(t.text, t.kind, t.sticky ? 0 : 5000);
  });
  es.addEventListener('route', e => {
    const r = JSON.parse(e.data);
    if (HUD) hudPanel('route', `<div class="hudpanel"><h4>${icon('route')} Where to go: ${esc(r.title)}</h4>${(r.lines || []).map(l => `<div class="r"><span>${esc(l)}</span></div>`).join('')}</div>`, 30);
  });
  es.addEventListener('rewards', e => {
    const r = JSON.parse(e.data);
    if (!HUD) return;
    const html = r.rewards?.length ? `<div class="hudpanel"><h4>${icon('relic')} ${esc(r.relic)}: best picks</h4>${r.rewards.slice(0, 6).map(x => `<div class="r"><span>${esc(x.item)}</span><b>${x.platinum != null ? x.platinum + 'p' : '–'}${x.ducats ? ` · ${x.ducats}d` : ''}</b></div>`).join('')}</div>`
      : `<div class="hudpanel"><h4>${icon('relic')} Relic rewards</h4><span class="dim">Pick your relic in Market › Relic helper to see prices here.</span></div>`;
    hudPanel('rewards', html, 30);
  });
  es.addEventListener('hover', e => {
    const n = JSON.parse(e.data);
    if (!HUD || !n?.name) return;
    const top = (n.rewards || []).filter(r => !/credits|endo/i.test(r.item)).slice(0, 4);
    hudPanel('hover', `<div class="hudpanel"><h4>${icon('map')} ${esc(n.name)} ${n.planet ? `(${esc(n.planet)})` : ''}</h4><div class="dim">${esc([n.type, n.faction, n.levels?.[0] ? `lv ${n.levels[0]}-${n.levels[1]}` : ''].filter(Boolean).join(' · '))}</div>${top.map(r => `<div class="r"><span>${esc(r.item)}</span><b>${r.rotation ? r.rotation + ' ' : ''}${r.chance}%</b></div>`).join('')}</div>`, 9);
  });
  es.onerror = () => { const b = $('#banner'); if (b) { b.hidden = false; b.textContent = 'Lost the connection to the coach. Is it still running? Retrying…'; } };
  es.onopen = () => { const b = $('#banner'); if (b && b.textContent.startsWith('Lost')) b.hidden = true; };
}

if (HUD) document.body.classList.add('hud');
else {
  const h = location.hash.slice(1);
  if (VIEWS.some(v => v.id === h)) { S.view = h; S.fromHash = true; }  // a page named in the address wins over "Open on"
  // back where you were in Builds after the window closes (a coach restart closes it) or the page reloads
  try { Object.assign(S, JSON.parse(localStorage.getItem('wfc-ui')) || {}); } catch { }
  addEventListener('pagehide', () => { try { localStorage.setItem('wfc-ui', JSON.stringify({ buildOpen: S.buildOpen, btab: S.btab })); } catch { } });
  document.querySelectorAll('[data-icon]').forEach(el => { el.outerHTML = icon(el.dataset.icon); });
  motes();
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
setInterval(tick, 1000);
connect();
