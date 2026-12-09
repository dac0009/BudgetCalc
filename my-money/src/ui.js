/* ===== My Money UI: screens, sheets, charts, storage. All math is in engine.js ===== */
const KEY = 'mymoney-v1', OLD_KEY = 'daybook-v1', THEME_KEY = 'mymoney-theme';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = n => money(n), M0 = n => money(Math.round(n), 0);
const todayISO = () => iso(new Date());
const fmt = (s, o) => parse(s).toLocaleDateString('en-US', o);
const dayName = s => fmt(s, { weekday: 'short', month: 'short', day: 'numeric' });
const shortDate = s => fmt(s, { month: 'short', day: 'numeric' });
const monthYear = s => fmt(s, { month: 'long', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };

/* ---------- state & storage (your data stays under mymoney-v1 on this phone) ---------- */
const readJSON = k => { try { return JSON.parse(ls.get(k)); } catch (e) { return null; } };
let S = load(readJSON(KEY)) || load(readJSON(OLD_KEY)) || defaultState();
let T = todayISO(), saveTimer, saveOk = true;
if (seedPaychecks(S)) { if (!S.started && isSetUp(S)) S.started = T; syncPension(S); ls.set(KEY, JSON.stringify(S)); }
/** Save on this device. `edit` = false for view-only changes (which tab, which month). */
function persist(edit = true) {
  if (edit) { S.updatedAt = Date.now(); syncPension(S); snapshot(); }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveOk = ls.set(KEY, JSON.stringify(S)); if (!saveOk) toast('Not saved: this browser blocks storage. Download a backup.'); }, 150);
  if (edit) queueSync();
}
/** One net-worth point per day. */
function snapshot() {
  const w = worth(S); if (!w.have && !w.owe) return;
  S.snapshots = S.snapshots.filter(s => s.date !== T).concat({ date: T, cash: r2(w.cash), invested: r2(w.invested), owe: r2(w.owe), net: r2(w.net) }).sort((a, b) => a.date < b.date ? -1 : 1);
}
function toast(t, undo) {
  const el = $('#toast'); el.innerHTML = esc(t) + (undo ? ' <button class="undo" type="button">Undo</button>' : '');
  el.classList.add('show'); el.classList.toggle('act', !!undo);
  if (undo) el.querySelector('.undo').onclick = () => { undo(); persist(); render(); el.classList.remove('show', 'act'); };
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show', 'act'), undo ? 4500 : 2400);
}

/* ---------- icons & art ---------- */
const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 1.6),
  overview: svg('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'),
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  pay: svg('<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>'),
  admin: svg('<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/><path d="M17.5 3.5l1 1.8 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z"/>'),
  bills: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18M8 14.5h2M14 14.5h2M8 17.5h2"/>'),
  ahead: svg('<path d="M3 17.5l5.5-5.5 4 4L21 7.5"/><path d="M15 7.5h6v6"/>'),
  stash: svg('<path d="M2.5 20 9 9.5l4 6 3-4.5 5.5 9z"/><circle cx="17.5" cy="5" r="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 2.6),
  back: svg('<path d="M15 5l-7 7 7 7"/>', 2.2),
};
/* ---------- screens ---------- */
const NAV = { today: 'Today', overview: 'Overview', ahead: 'Ahead', pay: 'Income', bills: 'Bills', stash: 'Stash', settings: 'Settings' };
const ALIAS = { spending: 'today', income: 'pay', calendar: 'bills', debt: 'bills', invest: 'stash', accounts: 'stash', goals: 'overview' };
const VIEWS = { today: vToday, overview: vOverview, ahead: vAhead, pay: vPay, bills: vBills, stash: vStash, settings: vSettings };
const TYPE_LABEL = { pay: 'Payday', extra: 'Extra income', bill: 'Bill', debt: 'Loan', card: 'Card due', invest: 'Investing', goal: 'To goals' };
let AFTER = [];
function render() {
  T = todayISO();
  const gate = typeof syncReady === 'function' && syncReady() && !signedIn();
  document.body.classList.toggle('gated', gate);
  if (gate) { $('#bnav').innerHTML = ''; $('#fab').innerHTML = ''; $('#top').innerHTML = ''; $('#view').innerHTML = vGate(); return; }
  const admin = typeof Sync !== 'undefined' && Sync.admin;
  if (admin) { NAV.admin = 'Admin'; VIEWS.admin = vAdmin; } else { delete NAV.admin; delete VIEWS.admin; }
  if (applyContributions(S, T)) persist();
  if (ALIAS[S.view]) S.view = ALIAS[S.view];
  if (!VIEWS[S.view]) S.view = 'today';
  const tab = k => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${NAV[k]}</span></button>`;
  $('#bnav').innerHTML = `<div class="side-brand">${WORDMARK}</div>` + Object.keys(NAV).map(tab).join('');
  $('#fab').innerHTML = S.view === 'settings' || S.view === 'admin' ? '' : `<button class="fab" data-act="add" aria-label="Add a purchase or income">${IC.plus}</button>`;
  $('#top').innerHTML = `<div class="top-row">${WORDMARK}<p class="date">${fmt(T, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div><h1>${S.view === 'ahead' ? 'Look ahead' : NAV[S.view]}</h1>`;
  AFTER = [];
  $('#view').innerHTML = VIEWS[S.view]();
  if (WIDE.matches) columns($('#view'));
  AFTER.forEach(f => f());
}
/** On a computer, cards go into two columns, each card into whichever column is shorter so far. */
const WIDE = matchMedia('(min-width: 960px)');
function columns(view) {
  const cols = [0, 1].map(() => { const c = document.createElement('div'); c.className = 'col'; return c; });
  const items = [...view.children].filter(el => !el.classList.contains('foot')), foot = view.querySelector(':scope > .foot');
  view.prepend(...cols);
  for (const el of items) (cols[0].offsetHeight <= cols[1].offsetHeight ? cols[0] : cols[1]).appendChild(el);
  if (foot) view.appendChild(foot);
}
WIDE.addEventListener?.('change', () => render());
const card = (title, body, extra = '', cls = '') => `<section class="card ${cls}">${title ? `<div class="head"><h2>${title}</h2>${extra}</div>` : ''}${body}</section>`;
const addBtn = (act, label = 'Add') => `<button class="btn-ghost" data-act="${act}">+ ${label}</button>`;
const row = (attrs, left, sub, right, rsub = '', lead = '') => `<button class="row" ${attrs}>${lead}<span class="row-main"><span class="row-t">${left}</span>${sub ? `<span class="row-s">${sub}</span>` : ''}</span><span class="row-r"><b>${right}</b>${rsub ? `<small>${rsub}</small>` : ''}</span></button>`;
const dot = c => `<i class="dot" style="--c:var(--c-${c})"></i>`;
const nm = (c, n) => c.querySelector(`[name="${n}"]`);
const opts = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${String(cur) === k ? 'selected' : ''}>${esc(typeof l === 'object' ? l.label : l)}</option>`).join('');

/* ---------- the CashOut mark and wordmark ---------- */
const MARK = `<svg class="mark-svg" viewBox="0 0 64 64" aria-hidden="true"><circle cx="31" cy="33" r="25" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="31" cy="33" r="20.5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray=".5 3.2" stroke-linecap="round"/><text x="29.5" y="45.5" text-anchor="middle" font-family="Instrument Serif,Georgia,serif" font-weight="400" font-size="42" fill="currentColor">C</text><path d="M37 29 L52 14 M42.5 13.5 H52.5 V23.5" fill="none" stroke="var(--card)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M37 29 L52 14 M42.5 13.5 H52.5 V23.5" fill="none" stroke="var(--stamp)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const WORDMARK = `<span class="brand">${MARK}<span class="wm">Cash<i>Out</i></span></span>`;
/** $1,700.42 → "One thousand seven hundred and 42/100", the way a check spells it. */
function checkWords(n) {
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const under1k = x => [x >= 100 ? ones[Math.floor(x / 100)] + ' hundred' : '', x % 100 < 20 ? ones[x % 100] : tens[Math.floor(x % 100 / 10)] + (x % 10 ? '-' + ones[x % 10] : '')].filter(Boolean).join(' ');
  const d = Math.floor(Math.abs(n)), c = Math.round((Math.abs(n) - d) * 100);
  const w = [d >= 1e6 ? under1k(Math.floor(d / 1e6)) + ' million' : '', d % 1e6 >= 1000 ? under1k(Math.floor(d % 1e6 / 1000)) + ' thousand' : '', under1k(d % 1000)].filter(Boolean).join(' ') || 'zero';
  return w[0].toUpperCase() + w.slice(1) + ` and ${String(c).padStart(2, '0')}/100`;
}
/** A receipt line: label, dotted leader, amount. */
const tapeLine = (l, v, cls = '') => `<div class="ln ${cls}"><span>${l}</span><i></i><b>${v}</b></div>`;

/* ---------- charts: plain SVG sized to the screen, tap or drag for exact numbers ---------- */
const svgEl = (w, h, inner) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;
function tipAt(box, html, x) {
  let t = box.querySelector('.tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; box.appendChild(t); }
  t.innerHTML = html; t.style.display = 'block';
  const w = t.offsetWidth; t.style.left = Math.max(0, Math.min(box.clientWidth - w, x - w / 2)) + 'px';
}
/** Tap or drag across a chart: the nearest point gets a crosshair and its exact numbers. */
function scrub(box, xs, tip, W) {
  const cross = box.querySelector('.cross'), mark = box.querySelector('.mark');
  const show = ev => {
    const r = box.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
    let i = 0; xs.forEach((x, j) => { if (Math.abs(x - px) < Math.abs(xs[i] - px)) i = j; });
    const t = tip(i); if (!t) return;
    if (cross) { cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]); cross.style.display = ''; }
    if (mark && t.y !== undefined) { mark.setAttribute('cx', xs[i]); mark.setAttribute('cy', t.y); mark.style.display = ''; }
    $$('[data-i]', box).forEach(g => g.classList.toggle('on', +g.dataset.i === i));
    tipAt(box, t.html, xs[i] * r.width / W);
  };
  box.onpointerdown = show;
  box.onpointermove = ev => { if (ev.pointerType === 'mouse' || ev.buttons) show(ev); };
  box.classList.add('scrub');
}
document.addEventListener('pointerdown', ev => { if (!ev.target.closest('.scrub')) $$('.scrub').forEach(b => { $$('.tip,.cross,.mark', b).forEach(e => e.style.display = 'none'); $$('[data-i].on', b).forEach(g => g.classList.remove('on')); }); });
/** $1.2k style for axis labels. */
const Mk = v => { const a = Math.abs(v), sg = v < 0 ? '−' : ''; return sg + '$' + (a >= 1e6 ? +(a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? +(a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : Math.round(a)); };
/** A few round values between lo and hi for hairline gridlines. */
function niceTicks(lo, hi, n = 3) {
  const span = hi - lo; if (!(span > 0)) return [];
  const raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw);
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}
/** Hairline gridlines with their values tucked in at the left edge. */
const gridLines = (W, lo, hi, y, n = 3) => niceTicks(lo, hi, n).map(v => `<line x1="0" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid${v === 0 ? ' zero' : ''}"/>`).join('');
/** Their values, drawn last so the line never covers them; the bottom one is left off (the date labels sit there). */
const gridLabels = (lo, hi, y, n = 3) => niceTicks(lo, hi, n).filter(v => y(v) < y(lo) - 12).map(v => `<text x="2" y="${(y(v) - 4).toFixed(1)}" class="lbl gl halo">${Mk(v)}</text>`).join('');
const widthOf = box => Math.max(240, Math.round(box.clientWidth || 320));

/** Money left this pay period: gold = what's actually left each day, dashed = an even pace down to $0 on payday. */
function drawTrail(box, bd) {
  if (!box) return;
  const W = widthOf(box), H = 112, Tp = 10, B = 18, n = bd.n;
  const left = [bd.total, ...bd.days.map(d => bd.total - d.spent)];
  const lo = Math.min(0, ...left), hi = Math.max(bd.total, ...left, 1);
  const x = k => (W - 2) * k / Math.max(1, n) + 1, y = v => Tp + (H - Tp - B) * (hi - v) / (hi - lo || 1);
  const pts = left.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`), last = left.length - 1, over = left[last] < 0;
  box.innerHTML = svgEl(W, H, `<defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="axis"/>
    <line x1="${x(0)}" y1="${y(bd.total)}" x2="${x(n)}" y2="${y(0)}" class="pace"/>
    <path d="M${x(0)},${y(Math.max(0, lo))} L${pts.join(' L')} L${x(last)},${y(Math.max(0, lo))}Z" fill="url(#tg)" class="area${over ? ' over' : ''}"/>
    <polyline points="${pts.join(' ')}" class="line${over ? ' over' : ''}"/>
    <circle cx="${x(last)}" cy="${y(left[last])}" r="4.5" class="now${over ? ' over' : ''}"/>
    <text x="1" y="${H - 3}" class="lbl">${shortDate(bd.start)}</text><text x="${W - 1}" y="${H - 3}" text-anchor="end" class="lbl">Payday ${shortDate(addDays(bd.end, 1))}</text>
    <line class="cross" y1="${Tp - 4}" y2="${y(lo)}" style="display:none"/><circle class="mark" r="4" style="display:none"/>`);
  scrub(box, left.map((_, k) => x(k)), k => ({ y: y(left[k]), html: k === 0 ? `<b>${M(bd.total)}</b> to spend this pay period` : `<b>${M(left[k])}</b> left after ${shortDate(bd.days[k - 1].date)}<br><span class="muted">Even pace ${M(bd.total - bd.days[k - 1].pace)}</span>` }), W);
}
/** Bars with an optional reference line (your average paycheck). The newest bar is solid, older ones softer;
 *  labels thin out to fit, and the line's value sits at its right end. */
function drawBars(box, bars, ref, refLabel) {
  if (!box) return;
  const W = widthOf(box), H = 140, B = 20, Tp = 16, n = Math.max(1, bars.length), gap = 2 + Math.min(6, Math.round(W / n * .18));
  const vals = bars.map(b => b.value), max = Math.max(ref ? ref * 1.15 : 0, ...vals, 1), bw = (W - gap * (n - 1)) / n;
  const lo = 0;                                                     // bars always start at $0 so their heights compare honestly
  const y = v => Tp + (H - Tp - B) * (1 - (v - lo) / (max - lo || 1)), cx = i => i * (bw + gap) + bw / 2;
  const every = Math.max(1, Math.ceil(36 / (bw + gap)));            // room for ~36px per label
  const show = i => (n - 1 - i) % every === 0;                      // count back from the newest so it always gets a label
  box.innerHTML = svgEl(W, H, bars.map((b, i) => {
    const x = i * (bw + gap), top = y(Math.max(lo, b.value)), h = Math.max(2, y(lo) - top), r = Math.min(4, bw / 2, h);
    const last = i === n - 1;
    return `<g data-i="${i}"><rect x="${x}" y="${Tp}" width="${bw}" height="${H - Tp - B}" class="hit"/>
      <path d="M${x},${y(lo)} V${y(lo) - h + r} Q${x},${y(lo) - h} ${x + r},${y(lo) - h} H${x + bw - r} Q${x + bw},${y(lo) - h} ${x + bw},${y(lo) - h + r} V${y(lo)}Z" class="bar ${b.cls || ''}${last ? ' latest' : ''}"/>
      ${show(i) ? `<text x="${cx(i)}" y="${H - 4}" text-anchor="${last && cx(i) > W - 20 ? 'end' : 'middle'}" class="lbl${last ? ' strong' : ''}">${b.label}</text>` : ''}</g>`;
  }).join('') + `<line x1="0" x2="${W}" y1="${y(lo)}" y2="${y(lo)}" class="axis"/>`
    + (ref ? `<line x1="0" x2="${W}" y1="${y(ref)}" y2="${y(ref)}" class="refline"/><text x="${W}" y="${y(ref) - 5}" text-anchor="end" class="lbl ref-lbl"><tspan class="halo">${refLabel}</tspan></text>` : ''));
  scrub(box, bars.map((_, i) => cx(i)), i => ({ html: bars[i].tip }), W);
}
/** Paychecks as pins on a ledger: a stem up from $0 for each, the newest inked in, the average drawn in red pencil. */
function drawStems(box, bars, ref, refLabel) {
  if (!box) return;
  const W = widthOf(box), H = 150, B = 22, Tp = 18, n = Math.max(1, bars.length), pad = 14;
  const vals = bars.map(b => b.value), max = Math.max(ref ? ref * 1.18 : 0, ...vals, 1);
  const lo = Math.max(0, Math.floor(Math.min(...vals, ref || Infinity) * .7 / 100) * 100);   // start below the lowest so the differences read; the axis says where
  const y = v => Tp + (H - Tp - B) * (1 - (v - lo) / (max - lo || 1)), cx = i => pad + (W - pad * 2) * (n === 1 ? .5 : i / (n - 1));
  const every = Math.max(1, Math.ceil(40 / ((W - pad * 2) / Math.max(1, n - 1))));
  const show = i => (n - 1 - i) % every === 0;
  const rules = [0, 1, 2, 3].map(k => Tp + (H - Tp - B) * k / 3).map(yy => `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" class="rule"/>`).join('');
  box.innerHTML = svgEl(W, H, rules + bars.map((b, i) => {
    const last = i === n - 1, x = cx(i);
    return `<g data-i="${i}"><rect x="${x - 14}" y="${Tp}" width="28" height="${H - Tp - B}" class="hit"/>
      <line x1="${x}" x2="${x}" y1="${y(lo)}" y2="${y(b.value)}" class="stem${last ? ' latest' : ''}"/>
      <circle cx="${x}" cy="${y(b.value)}" r="${last ? 6.5 : 5}" class="pin${last ? ' latest' : ''}${ref && b.value < ref ? ' under' : ''}"/>
      ${show(i) ? `<text x="${x}" y="${H - 5}" text-anchor="${last && x > W - 24 ? 'end' : i === 0 && x < 24 ? 'start' : 'middle'}" class="lbl${last ? ' strong' : ''}">${b.label}</text>` : ''}</g>`;
  }).join('') + `<line x1="0" x2="${W}" y1="${y(lo)}" y2="${y(lo)}" class="axis"/><text x="0" y="${y(lo) - 4}" class="lbl gl">${Mk(lo)}</text>`
    + (ref ? `<path d="M0,${y(ref).toFixed(1)} ${Array.from({ length: 12 }, (_, k) => `L${(W * (k + 1) / 12).toFixed(1)},${(y(ref) + (k % 2 ? -.8 : .8)).toFixed(1)}`).join(' ')}" class="pencil"/>` : ''));
  scrub(box, bars.map((_, i) => cx(i)), i => ({ html: bars[i].tip }), W);
}
/** A tiny tear-off calendar page for a date: month on top, the day big. `hot` tints it red-pencil for due soon. */
const calPage = (d, hot) => d ? `<span class="calpage${hot ? ' hot' : ''}" aria-hidden="true"><small>${fmt(d, { month: 'short' })}</small><b>${+d.slice(8)}</b></span>` : '';
/** A bucket's seal: an engraved rosette whose 60 ticks fill in as the goal gets closer. null means no goal. */
const SEAL_EDGE = (() => { let d = ''; for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, r = k % 2 ? 46 : 49; d += (k ? 'L' : 'M') + (50 + r * Math.sin(a)).toFixed(2) + ',' + (50 - r * Math.cos(a)).toFixed(2); } return d + 'Z'; })();
function sealSvg(f) {
  const n = 60, on = f === null ? 0 : Math.round(Math.max(0, Math.min(1, f)) * n);
  let ticks = '';
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, x = Math.sin(a), y = -Math.cos(a), r1 = k % 5 ? 35 : 32;
    ticks += `<line x1="${(50 + r1 * x).toFixed(2)}" y1="${(50 + r1 * y).toFixed(2)}" x2="${(50 + 41 * x).toFixed(2)}" y2="${(50 + 41 * y).toFixed(2)}" class="${k < on ? 'on' : ''}"/>`; }
  const label = f === null ? '—' : f >= 1 ? '✓' : Math.round(f * 100) + '%';
  return `<svg class="seal-svg${f !== null && f >= 1 ? ' full' : ''}${f === null ? ' open' : ''}" viewBox="0 0 100 100" aria-hidden="true"><path d="${SEAL_EDGE}" class="seal-edge"/><circle cx="50" cy="50" r="43.5" class="seal-ring"/><g class="seal-ticks">${ticks}</g><circle cx="50" cy="50" r="29" class="seal-ring"/><text x="50" y="50" class="seal-t">${label}</text></svg>`;
}
/** A value over time (net worth, pension). `step` draws it as a staircase: it only changes on paydays. */
function drawArea(box, pts, { step = false, cls = '', label, dateLbl = shortDate } = {}) {
  if (!box) return;
  if (pts.length < 2) { box.innerHTML = `<p class="hint">${label || 'Not enough history yet.'}</p>`; return; }
  const W = widthOf(box), H = 120, Tp = 12, B = 18, t0 = parse(pts[0].date).getTime(), t1 = parse(pts[pts.length - 1].date).getTime();
  const vals = pts.map(p => p.v), lo0 = Math.min(...vals), hi0 = Math.max(...vals), padV = (hi0 - lo0) * .12 || Math.abs(hi0) * .1 || 100;
  const lo = step ? Math.min(0, lo0) : lo0 - padV, hi = hi0 + padV * (step ? .6 : 1);
  const x = p => 2 + (parse(p.date).getTime() - t0) / (t1 - t0 || 1) * (W - 4), y = v => Tp + (H - Tp - B) * (hi - v) / (hi - lo || 1);
  let d = `M${x(pts[0])},${y(pts[0].v)}`;
  pts.slice(1).forEach((p, i) => { d += step ? ` H${x(p)} V${y(p.v)}` : ` L${x(p)},${y(p.v)}`; });
  box.innerHTML = svgEl(W, H, `<defs><linearGradient id="ag${cls}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs>
    ${gridLines(W, lo, hi, y)}
    <path d="${d} V${H - B} H${x(pts[0])}Z" fill="url(#ag${cls})" class="area"/><path d="${d}" class="line"/>
    ${gridLabels(lo, hi, y)}<text x="1" y="${H - 3}" class="lbl">${dateLbl(pts[0].date)}</text><text x="${W - 1}" y="${H - 3}" text-anchor="end" class="lbl">${dateLbl(pts[pts.length - 1].date)}</text>
    <line class="cross" y1="${Tp - 4}" y2="${H - B}" style="display:none"/><circle class="mark" r="4" style="display:none"/>`);
  box.classList.add(...(cls ? [cls] : []));
  scrub(box, pts.map(x), i => ({ y: y(pts[i].v), html: pts[i].tip }), W);
}
/** Balance over time like the pension: recorded (solid steps) and where it's headed (dashed), with exact numbers on tap. */
function drawGrowth(box, hist, proj, { cls = '' } = {}) {
  if (!box) return;
  if (hist.length === 1 && !proj.length) {   // one balance so far: a flat line through today, like a pension with one check
    const p = hist[0], W = widthOf(box), H = 130, Tp = 12, B = 18, yv = Tp + (H - Tp - B) * .45;
    box.innerHTML = svgEl(W, H, `<defs><linearGradient id="gg${cls}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs>
      <path d="M2,${yv} H${W - 2} V${H - B} H2Z" fill="url(#gg${cls})" class="area"/><path d="M2,${yv} H${W - 2}" class="line"/><circle cx="${W - 2}" cy="${yv}" r="4" class="now"/>
      <text x="1" y="${H - 3}" class="lbl">${p.date === T ? 'Set today' : 'Since ' + shortDate(p.date)}</text><text x="${W - 1}" y="${H - 3}" text-anchor="end" class="lbl">Today</text>`);
    box.classList.add(...(cls ? [cls] : []));
    return;
  }
  const all = [...hist, ...proj];
  if (all.length < 2) { box.innerHTML = '<p class="hint">Add a balance to see it grow.</p>'; return; }
  const W = widthOf(box), H = 130, Tp = 12, B = 18, t0 = parse(all[0].date).getTime(), t1 = parse(all[all.length - 1].date).getTime();
  const vals = all.map(p => p.total), lo0 = Math.min(...vals), hi0 = Math.max(...vals), pad = (hi0 - lo0) * .15 || Math.abs(hi0) * .05 || 100;
  const lo = Math.min(0, lo0), hi = hi0 + (hi0 - lo) * .12 || 100;   // from $0 up, like the pension
  const x = p => 2 + (parse(p.date).getTime() - t0) / (t1 - t0 || 1) * (W - 4), y = v => Tp + (H - Tp - B) * (hi - v) / (hi - lo || 1);
  let d = hist.length ? `M${x(hist[0])},${y(hist[0].total)}` : '';
  hist.slice(1).forEach(p => { d += ` H${x(p)} V${y(p.total)}`; });
  const last = hist[hist.length - 1] || proj[0], pd = `M${x(last)},${y(last.total)}` + proj.map(p => ` L${x(p)},${y(p.total)}`).join('');
  box.innerHTML = svgEl(W, H, `<defs><linearGradient id="gg${cls}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs>
    ${gridLines(W, lo, hi, y)}
    ${hist.length > 1 ? `<path d="${d} V${H - B} H${x(hist[0])}Z" fill="url(#gg${cls})" class="area"/><path d="${d}" class="line"/>` : ''}
    ${proj.length ? `<path d="${pd}" class="proj"/>` : ''}<circle cx="${x(last)}" cy="${y(last.total)}" r="4" class="now"/>
    ${gridLabels(lo, hi, y)}<text x="1" y="${H - 3}" class="lbl">${shortDate(all[0].date)}</text>${proj.length ? `<text x="${x(last)}" y="${H - 3}" text-anchor="middle" class="lbl strong">Today</text>` : ''}<text x="${W - 1}" y="${H - 3}" text-anchor="end" class="lbl">${proj.length ? monthYear(all[all.length - 1].date).replace(/ (\d\d)(\d\d)$/, " '$2") : all[all.length - 1].date === T ? 'Today' : shortDate(all[all.length - 1].date)}</text>
    <line class="cross" y1="${Tp - 4}" y2="${H - B}" style="display:none"/><circle class="mark" r="4" style="display:none"/>`);
  box.classList.add(...(cls ? [cls] : []));
  const n = hist.length;
  scrub(box, all.map(x), k => ({ y: y(all[k].total), html: `<b>${M0(all[k].total)}</b> ${k < n ? shortDate(all[k].date) : '≈ ' + monthYear(all[k].date)}${k >= n ? '<br><span class="muted">projected</span>' : k ? `<br><span class="muted">${all[k].total >= all[k - 1].total ? '+' : '−'}${M(Math.abs(all[k].total - all[k - 1].total))}</span>` : ''}` }), W);
}
/** A donut of where your money sits: one slice per account, colors in a fixed order (they follow the account, not its size).
 *  Past 8 places, the smallest fold into Other. The total sits in the middle; tap a slice or a key row to see it there. */
function drawPie(box, key, places) {
  if (!box) return;
  let list = places.filter(p => p.v > 0);
  const total = list.reduce((t, p) => t + p.v, 0);
  if (!total) { box.innerHTML = '<p class="hint">Set your account balances to see where your money is.</p>'; key.innerHTML = ''; return; }
  if (list.length > 8) {
    const keep = list.slice().sort((a, b) => b.v - a.v).slice(0, 7), rest = list.filter(p => !keep.includes(p));
    list = [...list.filter(p => keep.includes(p)), { l: 'Other', v: rest.reduce((t, p) => t + p.v, 0), s: rest.map(p => p.l).join(', '), other: true }];
  }
  list = list.map((p, i) => ({ ...p, c: p.other ? 'var(--c-other)' : `var(--p${i + 1})` }));   // eight fixed hues, in your accounts' order
  const S0 = 200, R = 96, r = 62, cx = S0 / 2, cy = S0 / 2, gapA = list.length > 1 ? 0.012 : 0;
  let a0 = -Math.PI / 2;
  const pt = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`;
  const arcs = list.map((p, i) => {
    const span = p.v / total * Math.PI * 2, s0 = a0 + gapA, s1 = a0 + span - gapA, big = s1 - s0 > Math.PI ? 1 : 0; a0 += span;
    const d = list.length === 1 ? `M${cx},${cy - R} A${R},${R} 0 1 1 ${cx - .01},${cy - R} L${cx - .01},${cy - r} A${r},${r} 0 1 0 ${cx},${cy - r}Z`
      : `M${pt(R, s0)} A${R},${R} 0 ${big} 1 ${pt(R, s1)} L${pt(r, s1)} A${r},${r} 0 ${big} 0 ${pt(r, s0)}Z`;
    return `<path d="${d}" class="slice" data-s="${i}" style="fill:${p.c}"/>`;
  }).join('');
  const center = (t, v, sub) => `<text x="${cx}" y="${cy - 14}" text-anchor="middle" class="pie-t">${esc(t)}</text><text x="${cx}" y="${cy + 12}" text-anchor="middle" class="pie-v">${v}</text><text x="${cx}" y="${cy + 32}" text-anchor="middle" class="pie-s">${sub}</text>`;
  box.innerHTML = `<svg viewBox="0 0 ${S0} ${S0}" role="img" aria-label="Where your money is">${arcs}<g class="pie-c">${center('Total', M0(total), plural(list.length, 'place'))}</g></svg>`;
  key.innerHTML = list.map((p, i) => `<button class="pie-row" data-s="${i}"><i class="dot" style="--c:${p.c}"></i><span class="pie-n">${esc(p.l)}<small>${esc(p.s)}</small></span><b>${M0(p.v)}</b><em>${Math.round(p.v / total * 100)}%</em></button>`).join('');
  const pick = i => {
    const on = i >= 0;
    $$('[data-s]', box.parentNode).forEach(e => e.classList.toggle('on', on && +e.dataset.s === i));
    box.classList.toggle('picking', on);
    box.querySelector('.pie-c').innerHTML = on ? center(list[i].l, M0(list[i].v), `${Math.round(list[i].v / total * 100)}% of your money`) : center('Total', M0(total), plural(list.length, 'place'));
  };
  let cur = -1;
  const wrap = box.parentNode;
  wrap.onclick = ev => { const t = ev.target.closest('[data-s]'); const i = t ? +t.dataset.s : -1; cur = i === cur ? -1 : i; pick(cur); };
  wrap.onpointerover = ev => { if (ev.pointerType !== 'mouse') return; const t = ev.target.closest('[data-s]'); pick(t ? +t.dataset.s : cur); };
  wrap.onpointerleave = () => pick(cur);
}
/** Next N days: paydays (gold flags) and everything due, as dots sized by amount. */
function drawTimeline(box, items, from, days) {
  if (!box) return;
  const W = widthOf(box), H = 104, base = 70, x = d => 10 + (W - 20) * daysBetween(from, d) / days;
  const big = Math.max(1, ...items.filter(e => e.type !== 'pay' && e.type !== 'extra').map(e => Math.abs(e.amount)));
  const stackAt = {}, marks = items.map(e => {
    if (e.type === 'pay') return { e, x: x(e.date), y: 18 };
    const k = e.date, n = stackAt[k] = (stackAt[k] || 0) + 1, r = 4 + 8 * Math.sqrt(Math.min(1, Math.abs(e.amount) / big));
    return { e, x: x(e.date), y: base - 4 - (n - 1) * 16 - r, r };
  });
  const ticks = [0, 7, 14, 21, 28].filter(t => t <= days).map(t => `<line x1="${x(addDays(from, t))}" x2="${x(addDays(from, t))}" y1="${base}" y2="${base + 5}" class="axis"/><text x="${x(addDays(from, t))}" y="${H - 6}" text-anchor="${t === 0 ? 'start' : 'middle'}" class="lbl">${t === 0 ? 'Today' : shortDate(addDays(from, t))}</text>`).join('');
  box.innerHTML = svgEl(W, H, `<line x1="4" x2="${W - 4}" y1="${base}" y2="${base}" class="axis strong"/>${ticks}
    ${marks.map((m, i) => m.e.type === 'pay'
      ? `<g data-i="${i}" class="flag"><line x1="${m.x}" x2="${m.x}" y1="12" y2="${base}" class="pay-pole"/><path d="M${m.x},12 h16 l-4,5 4,5 h-16z" class="pay-flag"/></g>`
      : `<g data-i="${i}"><circle cx="${m.x}" cy="${m.y}" r="${m.r}" class="tl ${m.e.type}"/></g>`).join('')}`);
  scrub(box, marks.map(m => m.x), i => { const e = marks[i].e; return { html: `<b>${e.amount > 0 ? '+' : ''}${M(Math.abs(e.amount))}</b> ${esc(e.name)}<br><span class="muted">${dayName(e.date)} · ${TYPE_LABEL[e.type]}</span>` }; }, W);
}

/* ---------- Today ---------- */
const RANGES = { period: 'Pay period', month: 'Month', last: 'Last month', d90: '90 days' };
function rangeDates() {
  if (S.range === 'last') return [monthStart(T, -1), monthStart(T)];
  if (S.range === 'month') return [monthStart(T), monthStart(T, 1)];
  if (S.range === 'd90') return [addDays(T, -89), addDays(T, 1)];
  const p = payPeriod(payInfo(S), T); return [p.start, p.next];
}
/** Today's ledger: a month at a time (the default) or one pay period at a time, stepping back with the arrows. */
let ledgerStep = 0;
function ledgerView(mode, step) {
  const b = budget(S, T);
  if (mode === 'period') {
    let d = T;
    for (let k = 0; k < -step; k++) d = addDays(budget(S, d).period.start, -1);   // the day before a period's start sits in the one before it
    const bp = budget(S, d), p = bp.period, from = bp.partial < 1 ? S.started : p.start, to = p.next;
    return { mode, from, to, label: `${shortDate(from)} – ${shortDate(addDays(to, -1))}`, name: step ? 'that pay period' : 'this pay period', total: Math.max(0, bp.available), spent: bp.spent, payday: p.next };
  }
  const m0 = new Date(+T.slice(0, 4), +T.slice(5, 7) - 1 + step, 1), from = iso(m0), to = iso(new Date(m0.getFullYear(), m0.getMonth() + 1, 1));
  const extra = extraBetween(S, from, to).reduce((t, i) => t + (+i.amount || 0), 0);
  const total = Math.max(0, b.spendable * b.checks / 12 + extra), spent = S.spends.filter(x => x.date >= from && x.date < to).reduce((t, x) => t + yourShare(x), 0);
  return { mode, from, to, label: fmt(from, { month: 'long', year: 'numeric' }), name: fmt(from, { month: 'long' }), total, spent, extra };
}
/** The ticket's tape: what you spent against what you had, with the plus or minus that's left. */
function spentLines(v, cur) {
  const signed = (left) => `<span class="${left < -0.005 ? 'neg' : 'good'}">${left < -0.005 ? '−' : '+'}${M0(Math.abs(left))}</span>`;
  const row = (label, x) => tapeLine(`${label} <span class="of">${M0(x.spent)} of ${M0(x.total)}</span>`, signed(x.total - x.spent));
  if (!cur) return row(`Spent in ${v.name}`, v);
  const pp = v.mode === 'period' ? v : ledgerView('period', 0), mo = v.mode === 'month' ? v : ledgerView('month', 0);
  return row('Spent this pay period', pp) + row('Spent this month', mo);
}
function ledgerTicket() {
  const mode = S.ledgerMode === 'period' ? 'period' : 'month', v = ledgerView(mode, ledgerStep), cur = ledgerStep === 0;
  const left = v.total - v.spent, days = daysBetween(v.from, v.to), daysLeft = cur ? daysBetween(T, v.to) : 0;
  const even = v.total / Math.max(1, days), byDay = {};
  for (const x of S.spends) if (x.date >= v.from && x.date < v.to) byDay[x.date] = (byDay[x.date] || 0) + yourShare(x);
  const pays = new Set(events ? Object.entries(events(S, v.from, v.to, null, T)).filter(([, l]) => l.some(e => e.type === 'pay')).map(([d]) => d) : []);
  const lead = mode === 'month' ? (new Date(+v.from.slice(0, 4), +v.from.slice(5, 7) - 1, 1).getDay()) : 0;
  const cells = Array.from({ length: lead }, () => '<div class="db-c blank"></div>').join('') + Array.from({ length: days }, (_, i) => {
    const d = addDays(v.from, i), x = byDay[d] || 0, past = d < T, now = d === T, over = x > even + 0.005;
    const mark = past || now ? (x ? `<span class="db-v${over ? ' over' : ''}">${M0(x)}</span>` : `<span class="db-v ok">${past ? '✓' : '·'}</span>`) : '';
    return `<div class="db-c${past ? ' past' : ''}${now ? ' now' : ''}${!past && !now ? ' fut' : ''}${over && (past || now) ? ' over' : ''}${pays.has(d) ? ' pay' : ''}" title="${dayName(d)}${past || now ? ` · spent ${M(x)}` : ''}${pays.has(d) ? ' · payday' : ''}"><span class="db-w">${mode === 'month' ? '' : fmt(d, { weekday: 'narrow' })}</span><span class="db-d">${+d.slice(8)}</span>${mark}</div>`;
  }).join('');
  const head = mode === 'month' ? `<div class="db-dow">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<span>${x}</span>`).join('')}</div>` : '';
  return `<section class="hero ticket">
    <div class="tk-bar"><div class="seg mini tk-seg" role="group" aria-label="Show"><button data-act="ledgerMode" data-v="month" aria-pressed="${mode === 'month'}">Month</button><button data-act="ledgerMode" data-v="period" aria-pressed="${mode === 'period'}">Pay period</button></div>
      <span class="tk-nav"><button class="icon-btn sm" data-act="ledgerStep" data-v="-1" aria-label="Earlier">‹</button><b>${v.label}</b><button class="icon-btn sm" data-act="ledgerStep" data-v="1" aria-label="Later" ${cur ? 'disabled' : ''}>›</button></span></div>
    <p class="eyebrow">${cur ? `Left to spend ${v.name === 'this pay period' ? 'this pay period' : 'in ' + v.name}` : `Spent in ${v.name}`}</p>
    <button class="hero-num${cur && left < -0.005 ? ' neg' : ''}" data-act="explain" aria-label="How this is worked out">${M(cur ? left : v.spent)}</button>
    <p class="hero-sub">${cur ? (left >= 0 ? `of <b>${M0(v.total)}</b> · ${plural(daysLeft, 'day')} to go` : `<b class="neg">over by ${M0(-left)}</b>`) : `of <b>${M0(v.total)}</b> · ${left >= 0 ? `<b class="good">${M0(left)} under</b>` : `<b class="neg">${M0(-left)} over</b>`}`}${v.payday && cur ? ` · payday <b>${dayName(v.payday)}</b>` : ''}</p>
    ${head}<div class="daybook" style="--cols:7" role="img" aria-label="Each day and what you spent">${cells}</div>
    <div class="tape">${spentLines(v, cur)}
    </div></section>`;
}
function vToday() {
  if (!RANGES[S.range]) S.range = 'period';
  let h = '';
  h += noticeSlips();
  if (isSetUp(S)) {
    h += ledgerTicket();
  } else {
    h += `<section class="hero"><p class="eyebrow">Left this pay period</p><p class="hero-sub">Add your last couple of paychecks to start.</p>
      <div class="btns"><button class="btn-gold" data-act="pastePay">Paste pay history</button><button class="btn" data-act="addPay">Add a paycheck</button></div></section>`;
  }
  h += card('Log a purchase', spendForm('todayAdd'), '', 'add-card');
  const [from, to] = rangeDates(), sp = spendingBetween(S, from, to), isMonth = S.range === 'month';
  const cats = Object.keys(SPEND_CATS).map(c => ({ c, v: sp.byCat[c] || 0, lim: isMonth ? +S.limits[c] || 0 : 0 })).filter(x => x.v > 0 || x.lim > 0).sort((a, b) => b.v - a.v);
  const top = Math.max(1, ...cats.map(x => Math.max(x.v, x.lim)));
  h += card('Where it went', `<div class="seg" role="group" aria-label="Time range">${Object.entries(RANGES).map(([k, l]) => `<button data-act="range" data-v="${k}" aria-pressed="${S.range === k}">${l}</button>`).join('')}</div>
    <p class="big-line"><b>${M0(sp.total)}</b> <span class="muted">· ${M0(sp.perDay)}/day · ${shortDate(from)}–${shortDate(addDays(to, -1))}</span></p>
    ${sp.total ? `<div class="share">${cats.filter(x => x.v > 0).map(x => `<button data-act="cat" data-v="${x.c}" style="flex-grow:${x.v};--c:var(--c-${x.c})" aria-label="${SPEND_CATS[x.c]} ${M0(x.v)}"></button>`).join('')}</div>` : ''}
    <div class="rows">${cats.map(x => { const over = x.lim && x.v > x.lim; return `<button class="row cat-row" data-act="cat" data-v="${x.c}">${dot(x.c)}<span class="row-main"><span class="row-t">${SPEND_CATS[x.c]}</span><span class="meter"><i class="${over ? 'over' : ''}" style="width:${(x.lim ? Math.min(1, x.v / x.lim) : x.v / top) * 100}%;--c:var(--c-${x.c})"></i></span></span><span class="row-r"><b class="${over ? 'neg' : ''}">${M0(x.v)}</b>${x.lim ? `<small>of ${M0(x.lim)}</small>` : `<small>${sp.total ? Math.round(x.v / sp.total * 100) : 0}%</small>`}</span></button>`; }).join('') || '<p class="hint">Nothing logged in this range.</p>'}</div>
    ${isMonth ? '' : '<p class="hint">Tap a category to set a monthly limit (shown on Month).</p>'}`);
  const byDay = {};
  for (const s of sp.list.slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0))) (byDay[s.date] = byDay[s.date] || []).push(s);
  h += card('Purchases', Object.entries(byDay).map(([d, list]) => `<div class="day-head"><span>${d === T ? 'Today' : dayName(d)}</span><span>${M(list.reduce((t, s) => t + yourShare(s), 0))}</span></div>${list.map(spendRow).join('')}`).join('') || '<p class="hint">Nothing logged yet.</p>');
  return h;
}
const viaLabel = via => { const p = via && via !== OTHER_VIA ? spendPlaces(S).find(x => x.key === via) : null; return p ? p.label : ''; };
const viaSelect = (name, v) => `<label class="field sf-via"><span>Paid with</span><select name="${name}">${spendPlaces(S).map(p => `<option value="${p.key}"${p.key === v ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>`;
function spendRow(s) {
  return row(`data-edit="spend" data-id="${s.id}"`, esc(s.note) || SPEND_CATS[s.cat] || 'Purchase', [SPEND_CATS[s.cat] || 'Other', esc(viaLabel(s.via))].filter(Boolean).join(' · '), M(yourShare(s)), '', dot(s.cat));
}
/** Log a purchase: it counts as spending, and goes on the card (owed goes up) or comes out of checking. */
function logSpend(s) {
  S.spends.push(s); applySpend(S, s, 1); if (s.via) S.lastVia = s.via;
  persist(); render();
  const on = viaLabel(s.via);
  toast(`Added ${M(s.amount)} · ${s.note || SPEND_CATS[s.cat]}${on ? ' · ' + on : ''}`, () => { applySpend(S, s, -1); S.spends = S.spends.filter(x => x.id !== s.id); });
}

/* ---------- log a purchase: what · amount · category ---------- */
function spendForm(id, inSheet = false) {
  const regs = regulars(S.spends, T);
  return `<form class="spend-form" id="${id}" autocomplete="off" novalidate>
    <div class="sf-grid">
      <label class="field sf-what"><span>What did you buy</span><input name="note" type="text" enterkeyhint="next" placeholder="e.g. Chipotle"></label>
      <label class="field sf-amt"><span>Amount</span><span class="money"><span>$</span><input name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00"></span></label>
      <label class="field sf-cat"><span>Category</span><select name="cat">${opts(SPEND_CATS, S.lastCat || 'other')}</select></label>
      ${viaSelect('via', defaultVia(S))}
      <label class="field sf-date"><span>Date</span><input name="date" type="date" value="${T}"></label>
      ${inSheet ? '' : '<button class="btn-gold sf-add" type="submit">Add purchase</button>'}
    </div>
    ${regs.length ? `<p class="sub-head"><span>Log again</span></p><div class="regs">${regs.map(r => `<button type="button" class="chip" data-act="again" data-note="${esc(r.note)}"><b>${esc(r.note)}</b> ${M(r.amount)}</button>`).join('')}</div>` : ''}</form>`;
}
function addSpend(f) {
  const v = n => nm(f, n)?.value || '', amount = parseFloat(v('amount')), note = v('note').trim();
  if (!(amount > 0)) { toast('Type an amount'); nm(f, 'amount').focus(); return false; }
  const cat = SPEND_CATS[v('cat')] ? v('cat') : 'other', date = validDate(v('date')) ? v('date') : T;
  const via = spendPlaces(S).some(p => p.key === v('via')) ? v('via') : defaultVia(S);
  const s = { id: uid(), date, amount: r2(amount), cat, via, note: note === note.toLowerCase() ? titleCase(note) : note, at: Date.now() };
  S.lastCat = cat; logSpend(s);
  return true;
}
/** Typing what you bought picks the category you used last time for it (or a good guess) until you choose one. */
document.addEventListener('input', ev => {
  const f = ev.target.closest && ev.target.closest('.spend-form'); if (!f || ev.target.name !== 'note') return;
  const cat = nm(f, 'cat'); if (cat.dataset.manual) return;
  const g = guessCat(ev.target.value, S.spends); if (g) cat.value = g;
});
document.addEventListener('change', ev => { const f = ev.target.closest && ev.target.closest('.spend-form'); if (f && ev.target.name === 'cat') ev.target.dataset.manual = '1'; });
document.addEventListener('submit', ev => { if (ev.target.id === 'todayAdd') { ev.preventDefault(); addSpend(ev.target); } });

/* ---------- Pay ---------- */
const freqWord = f => ({ weekly: 'Every week', biweekly: 'Every 2 weeks', semimonthly: 'Twice a month', monthly: 'Monthly' }[f] || '');
const dedSum = deds => Object.values(deds || {}).reduce((t, v) => t + (+v || 0), 0);
/**
 * A typical check, averaged over the checks the pay average uses (those with gross pay). Itemized checks use their own
 * deductions; the rest split gross − take-home into your usual pension, then taxes/health/other by your usual mix.
 */
function typicalCheck(info) {
  const u = usualDeds(S), mix = {}, groupOf = Object.fromEntries(S.deductionTypes.map(t => [t.id, t.group]));
  for (const t of S.deductionTypes) if (t.group !== 'retirement') mix[t.group] = (mix[t.group] || 0) + (u[t.id] || 0);
  const mixT = Object.values(mix).reduce((a, b) => a + b, 0), list = (info.recent || info.list).filter(p => +p.gross > 0);
  if (!list.length) return { n: 0, gross: info.amount + mixT + usualPension(S), groups: { ...mix, retirement: usualPension(S) }, net: info.amount };
  const tot = {}, add = (g, v) => { tot[g] = (tot[g] || 0) + v / list.length; };
  for (const p of list) {
    const ded = Math.max(0, +p.gross - +p.amount);
    if (hasItemized(p)) { let seen = 0; for (const [id, v] of Object.entries(p.deds)) if (groupOf[id]) { add(groupOf[id], +v); seen += +v; } if (ded - seen > 0.5) add('other', ded - seen); }
    else { const pen = Math.min(ded, usualPension(S)), rest = ded - pen; add('retirement', pen); if (mixT) for (const [g, v] of Object.entries(mix)) add(g, rest * v / mixT); else add('other', rest); }
  }
  return { n: list.length, gross: list.reduce((t, p) => t + +p.gross, 0) / list.length, groups: tot, net: list.reduce((t, p) => t + +p.amount, 0) / list.length };
}
function vPay() {
  const info = payInfo(S), ok = isSetUp(S);
  const next = ok ? paydays(info, addDays(T, 1), addDays(T, 40)).find(d => !info.last || d > info.last) : null;
  const perYear = PAY_FREQ[info.freq]?.perYear || 0;
  const who = String(S.name || '').trim() || 'You';
  let h = `<section class="hero paycheck">
    <div class="ck-head"><span class="ck-bank">${MARK}<span>CashOut Payroll</span></span><span class="ck-no">No. ${String(info.list.length).padStart(4, '0')}</span></div>
    <p class="eyebrow">Your average paycheck</p>
    <div class="ck-pay"><span class="ck-lbl">Pay to the<br>order of</span><button class="ck-to" data-act="setName" title="Change the name on your checks">${esc(who)}</button><span class="ck-amt">${info.amount ? M(info.amount) : '—'}</span></div>
    <p class="ck-words">${info.amount ? checkWords(info.amount) : 'Add two paychecks'}<i></i><span>Dollars</span></p>
    <div class="ck-foot"><span class="ck-memo"><small>Memo</small>${info.freq ? freqWord(info.freq) : 'pay schedule unknown'}${next ? ` · next ${dayName(next)}` : ''}</span><span class="ck-sig">Cash<i>Out</i></span></div>
    <p class="micr">⑆ LOW ${info.used ? M0(info.min) : '—'} ⑆ HIGH ${info.used ? M0(info.max) : '—'} ⑈ ${perYear ? M0(info.amount * perYear / 12) : '—'} A MONTH</p></section>`;
  h += vExtra();
  const recent = info.list.slice(-12);
  h += card('Paychecks', `<div class="chart" id="payChart"></div><p class="chart-note">Last ${plural(recent.length, 'paycheck')}, each a stub on the line. The red pencil line is your average, ${M0(info.amount)}. Tap one for details.</p>`);
  AFTER.push(() => drawStems($('#payChart'), recent.map(p => ({ value: +p.amount, label: fmt(p.date, { month: 'numeric', day: 'numeric' }), cls: 'pay',
    tip: `<b>${M(+p.amount)}</b> ${dayName(p.date)}${+p.gross ? `<br><span class="muted">Gross ${M(+p.gross)}${p.hours ? ` · ${p.hours} h` : ''}</span>` : ''}` })), info.amount, `avg ${M0(info.amount)}`));
  const tc = typicalCheck(info), G = { tax: 'Taxes', retirement: 'Pension', net: 'Take-home' };
  const parts = [['net', tc.net], ['tax', Object.entries(tc.groups).filter(([g]) => g !== 'retirement').reduce((t, [, v]) => t + v, 0)], ['retirement', tc.groups.retirement || 0]].filter(([, v]) => v > 0.5);
  const pct = v => tc.gross ? Math.round(v / tc.gross * 100) + '%' : '';
  h += card('Where a check goes', `<p class="big-line"><b>${M0(tc.gross)}</b> <span class="muted">gross · ${tc.n ? `average of ${plural(tc.n, 'check')}` : 'usual amounts'}</span></p>
    <div class="split">${parts.map(([k, v]) => `<span style="flex-grow:${v};--c:var(--g-${k})" title="${G[k]} ${M0(v)}"><em>${G[k]}</em><b>${pct(v)}</b></span>`).join('')}</div>
    <div class="tape in-card">
      ${tapeLine('Gross pay', M(tc.gross))}
      ${parts.filter(([k]) => k !== 'net').map(([k, v]) => tapeLine(`<i class="dot" style="--c:var(--g-${k})"></i>${G[k]}${k === 'retirement' ? ' <button class="link sm" data-act="nav" data-v="stash">see Stash</button>' : ''}`, '−' + M(v))).join('')}
      ${tapeLine(`<i class="dot" style="--c:var(--g-net)"></i>Take-home`, M(tc.net), 'total')}
    </div>`);
  h += card('All paychecks', info.list.slice().reverse().map(p => { const dv = info.amount ? +p.amount - info.amount : 0;
    return row(`data-edit="pc" data-id="${p.id}"`, dayName(p.date), [+p.gross ? `Gross ${M(+p.gross)}` : '', pensionOf(S, p) ? `pension ${M0(pensionOf(S, p))}` : '', dedSum(p.deds) ? 'itemized' : '', esc(p.note)].filter(Boolean).join(' · '), M(+p.amount),
      Math.abs(dv) >= 1 ? `<span class="vs ${dv > 0 ? 'up' : 'down'}">${dv > 0 ? '▲' : '▼'} ${M0(Math.abs(dv))} vs avg</span>` : 'average'); }).join('') || '<p class="hint">No paychecks yet.</p>',
    `<button class="btn-ghost" data-act="pastePay">Paste history</button>`);
  const autoLabel = `Auto${info.detected ? ` · ${freqWord(info.detected).replace('Every ', '').toLowerCase()}` : ''}`;
  const usual = Object.values(usualDeds(S)).reduce((a, b) => a + b, 0);
  h += card('Paystub', `<label class="row select-row"><span class="row-main"><span class="row-t">Pay schedule</span></span><select data-bind="payFreq">${opts({ auto: autoLabel, weekly: 'Every week', biweekly: 'Every 2 weeks', semimonthly: 'Twice a month', monthly: 'Monthly' }, S.payFreq || 'auto')}</select></label>
    <label class="row select-row"><span class="row-main"><span class="row-t">Average uses</span></span><select data-bind="avgOver">${opts({ all: 'Every paycheck', year: 'Last 12 months', 3: 'Last 3', 12: 'Last 12' }, String(S.avgOver || 'all'))}</select></label>
    <div class="sub-head"><span>Usual per paycheck</span><b>${M(usual)}</b></div>
    ${S.deductionTypes.map(t => row(`data-edit="ded" data-id="${t.id}"`, esc(t.name), t.group === 'retirement' ? 'Tracked on Stash · counts as investing' : 'Federal, state, FICA, health and anything else', M(+t.usual || 0))).join('')}`);
  return h;
}

/** Extra income: side work, gifts, refunds. It lands in the pay period it arrives in. */
function vExtra() {
  const list = (S.incomes || []).slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const p = isSetUp(S) ? payPeriod(payInfo(S), T) : null, yr = T.slice(0, 4);
  const inPeriod = p ? list.filter(i => i.date >= p.start && i.date < p.next).reduce((t, i) => t + +i.amount, 0) : 0;
  const inYear = list.filter(i => i.date.slice(0, 4) === yr).reduce((t, i) => t + +i.amount, 0);
  return card('Extra income', `${list.length ? `<p class="big-line"><b>${M0(inYear)}</b> <span class="muted">in ${yr}${inPeriod ? ` · ${M0(inPeriod)} this pay period` : ''}</span></p>` : ''}
    ${list.slice(0, 8).map(i => row(`data-edit="income" data-id="${i.id}"`, esc(i.from || i.name || 'Extra income'), [i.from && i.name ? esc(i.name) : '', dayName(i.date)].filter(Boolean).join(' · '), '+' + M(+i.amount), '', dot('extra'))).join('') || '<p class="hint">Money from anyone besides your paycheck: someone paying you back, side work, gifts, refunds. It adds to what\'s left this pay period.</p>'}
    ${list.length > 8 ? `<p class="hint">${plural(list.length - 8, 'older entry')} not shown.</p>` : ''}`, addBtn('addIncome'));
}

/* ---------- Bills ---------- */
function upcoming(days) {
  const ev = events(S, T, addDays(T, days + 1), null, T);
  return Object.entries(ev).flatMap(([date, list]) => list.filter(e => e.type !== 'goal').map(e => ({ ...e, date }))).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
function vBills() {
  const DAYS = 30, items = upcoming(DAYS), out = items.filter(e => e.amount < 0), due = out.reduce((t, e) => t + Math.abs(e.amount), 0);
  const nx = out[0], b = isSetUp(S) ? budget(S, T) : null;
  let h = `<section class="hero"><p class="eyebrow">Due in the next 30 days</p><p class="hero-num">${M0(due)}</p>
    <p class="hero-sub">${nx ? `Next: <b>${esc(nx.name.replace(/ due$/, ''))}</b> ${M0(Math.abs(nx.amount))} · ${nx.date === T ? 'today' : dayName(nx.date)}` : 'Nothing due.'}</p>
    <div class="chart timeline" id="timeline" role="img" aria-label="Paydays and bills over the next 30 days"></div>
    <div class="legend">${[['pay', 'Payday'], ['extra', 'Extra income'], ['bill', 'Bill'], ['card', 'Card'], ['debt', 'Loan'], ['invest', 'Investing']].filter(([k]) => k === 'pay' || items.some(e => e.type === k)).map(([k, l]) => `<span><i class="dot" style="--c:var(--t-${k})"></i>${l}</span>`).join('')}</div></section>`;
  AFTER.push(() => drawTimeline($('#timeline'), items, T, DAYS));
  h += vCalendar();
  const byCat = {};
  for (const x of S.bills) byCat[x.cat] = (byCat[x.cat] || 0) + monthlyOf({ amount: yourShare(x), freq: x.freq });
  const byNext = list => list.slice().sort((a, c) => (nextDate(a, T) || '9') < (nextDate(c, T) || '9') ? -1 : 1);
  h += card('Bills', `${S.bills.length ? `<p class="big-line"><b>${M0(b ? b.monthly.bills : Object.values(byCat).reduce((a, c) => a + c, 0))}</b> <span class="muted">a month${b ? ` · ${M0(b.perCheck.bills)} per paycheck` : ''}</span></p>` : ''}
    ${byNext(S.bills).map(billRow).join('') || '<p class="hint">No bills yet.</p>'}
    ${S.bills.some(x => x.varies) ? '<p class="hint">Bills marked “changes” are budgeted at the average of the last three amounts you entered. Tap <b>Enter</b> when one comes in.</p>' : ''}`, addBtn('addBill'));
  const s = debtSummary(S, T);
  const cardRows = cards(S).map(c => {
    const owed = +c.owed || 0, d = owed > 0 && validDate(c.due) ? nextDate({ freq: 'monthly', due: c.due }, T) : null;
    const buys = cardPurchases(S, c), bought = buys.reduce((t, x) => t + (+x.amount || 0), 0);
    const sub = [owed > 0 ? (d ? `Due ${dayName(d)}` : 'Tap to add the due date') : c.paidAt ? `Paid ${shortDate(iso(new Date(c.paidAt)))}` : 'Nothing owed', buys.length ? `${plural(buys.length, 'purchase')} ${M(bought)} logged` : ''].filter(Boolean).join(' · ');
    return `<div class="pay-row">${row(`data-edit="debt" data-id="${c.id}"`, esc(c.name), sub, M(owed), 'owed now')}${owed > 0 ? `<button class="btn-gold sm" data-act="payCard" data-id="${c.id}">Paid</button>` : ''}</div>`;
  }).join('');
  h += card('Credit cards', `${cards(S).length ? `<p class="big-line"><b>${M0(s.cardsOwed)}</b> <span class="muted">owed now</span></p>` : ''}${cardRows || '<p class="hint">Add a card and keep "owed now" up to date. Tap Paid when you pay it off.</p>'}
    ${cardRows ? '<p class="hint">Purchases you log as paid with a card are added to what it owes. Paid sets the card to $0 and takes that amount out of the account you pick.</p>' : ''}`, addBtn('addCard', 'Card'));
  const loanRows = loans(S).map(d => row(`data-edit="debt" data-id="${d.id}"`, esc(d.name), payoffText(d), M(+d.owed || 0), `${M0(+d.payment || 0)}/${(FREQ[d.freq || 'monthly']?.label || 'mo').toLowerCase().replace('every 2 weeks', '2 wk')}`)).join('');
  h += card('Loans', `${loans(S).length ? `<p class="big-line"><b>${M0(s.owed)}</b> <span class="muted">owed</span></p>` : ''}${loanRows || '<p class="hint">Student, car or personal loans: balance, payment and rate.</p>'}`, addBtn('addLoan', 'Loan'));
  return h;
}
function billRow(x) {
  const n = nextDate(x, T), soon = n ? daysBetween(T, n) : 99, when = n ? `${soon === 0 ? 'Due today' : soon === 1 ? 'Due tomorrow' : soon <= 7 ? `Due in ${soon} days` : fmt(n, { weekday: 'short' })} · ` : '';
  if (!x.varies) return row(`data-edit="bill" data-id="${x.id}"`, esc(x.name), `${when}${FREQ[x.freq]?.label || ''}`, M(yourShare(x)), 'fixed', calPage(n, soon <= 3));
  const need = billNeeds(x, T), act = n ? billActual(x, n) : null, last = billPaid(x).slice(-1)[0];
  const value = act ? M(+act.amount) : `≈ ${M0(billEstimate(x))}`, note = act ? 'entered' : last ? `last ${M0(+last.amount)}` : 'changes';
  return `<div class="pay-row">${row(`data-edit="bill" data-id="${x.id}"`, esc(x.name), `${when}${FREQ[x.freq]?.label || ''}`, value, note, calPage(n, soon <= 3))}${need ? `<button class="btn-gold sm" data-act="billAmount" data-id="${x.id}" data-v="${need}">Enter</button>` : ''}</div>`;
}
/** Enter what a changing bill actually came to for one due date. */
function billAmountSheet(id, due) {
  const b = S.bills.find(x => x.id === id); if (!b) return;
  const d = validDate(due) ? due : billNeeds(b, T) || nextDate(b, T), had = billActual(b, d), hist = billPaid(b).slice(-3).reverse();
  sheet({ title: `${esc(b.name)} bill`, action: 'Save', body: `<p class="sheet-msg">What did the ${esc(b.name)} bill due <b>${dayName(d)}</b> come to?${hist.length ? ` Last ${hist.length === 1 ? 'one' : hist.length}: ${hist.map(p => M0(+p.amount)).join(' · ')}.` : ''}</p>
    <div class="fields">${moneyField('amount', 'Amount', had ? had.amount : '', true)}</div>`,
    onOpen: f => focusIn(f, '[name=amount]'),
    onSave: f => {
      const v = parseFloat(f.elements.amount.value); if (!(v >= 0)) { toast('Enter the amount'); return false; }
      setBillActual(b, d, v, T); persist(); render(); toast(`${b.name}: ${M(v)} saved · now budgeting about ${M0(billEstimate(b))}`);
    } });
}
function payoffText(d) {
  if (!(+d.owed > 0)) return '<span class="good">Paid off</span>';
  const p = debtPayoff(d);
  if (p.months === Infinity) return '<span class="neg">Payment doesn’t cover interest</span>';
  return `Paid off ${monthYear(addDays(T, Math.round(p.months * 30.44)))}${p.interest > 0.5 ? ` · ${M0(p.interest)} interest` : ''}`;
}
function vCalendar() {
  S.calMonth = validDate(S.calMonth) ? S.calMonth : monthStart(T);
  S.calDay = validDate(S.calDay) ? S.calDay : T;
  const cal = calendarMonth(S, S.calMonth, T), fc = isSetUp(S) ? forecast(S, T, 90) : null, buf = +S.buffer || 0;
  const grid = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span class="dow">${d}</span>`).join('') + cal.days.map(d => {
    const bal = fc ? fc.byDay[d.date] : undefined, ev = d.events.filter(e => e.type !== 'goal');
    return `<button class="cd${d.inMonth ? '' : ' out'}${d.isToday ? ' today' : ''}${d.date === S.calDay ? ' sel' : ''}${bal !== undefined && bal < buf ? ' low' : ''}" data-act="calPick" data-v="${d.date}" aria-label="${dayName(d.date)}">
      <span class="n">${+d.date.slice(8)}</span><span class="dots">${ev.slice(0, 4).map(e => `<i style="--c:var(--t-${e.type})"></i>`).join('')}${d.spent ? '<i class="sp"></i>' : ''}</span></button>`;
  }).join('');
  const day = cal.days.find(x => x.date === S.calDay), purchases = S.spends.filter(s => s.date === S.calDay), bal = fc ? fc.byDay[S.calDay] : undefined;
  const evs = (day ? day.events : calendarMonth(S, S.calDay, T).days.find(x => x.date === S.calDay)?.events || []).filter(e => e.type !== 'goal');
  return card(`<button class="icon-btn" data-act="calMove" data-v="-1" aria-label="Previous month">${IC.back}</button>${fmt(S.calMonth, { month: 'long' })}<button class="icon-btn flip" data-act="calMove" data-v="1" aria-label="Next month">${IC.back}</button>`,
    `<div class="cal">${grid}</div>
    <p class="hint">${!fc ? 'Add paychecks to see paydays.' : !fc.updated ? 'Set your checking balance on Stash to see where it’s headed.' : `Lowest checking (90 days): <b class="${fc.low.bal < buf ? 'neg' : ''}">${M0(fc.low.bal)}</b> on ${shortDate(fc.low.date)}${fc.low.bal < buf ? ` · under your ${M0(buf)} minimum` : ''}`}</p>
    <div class="day-head"><span>${S.calDay === T ? 'Today' : fmt(S.calDay, { weekday: 'long', month: 'short', day: 'numeric' })}</span><span>${bal !== undefined ? `checking ${S.calDay > T ? '≈' : ''}${M0(bal)}` : ''}</span></div>
    ${evs.map(e => `<div class="row static"><i class="dot" style="--c:var(--t-${e.type})"></i><span class="row-main"><span class="row-t">${esc(e.name)}</span><span class="row-s">${TYPE_LABEL[e.type]}${e.info ? ' · already counted as spending' : ''}</span></span><span class="row-r"><b class="${e.amount > 0 ? 'good' : ''}">${e.amount > 0 ? '+' : e.est ? '≈ −' : '−'}${M(Math.abs(e.amount))}</b></span></div>`).join('')}
    ${purchases.map(spendRow).join('')}${!evs.length && !purchases.length ? '<p class="hint">Nothing this day.</p>' : ''}`,
    `<button class="btn-ghost" data-act="calToday">Today</button>`, 'cal-card');
}

/* ---------- Stash ---------- */
function vStash() {
  const w = worth(S), pn = pension(S), info = payInfo(S);
  const invs = S.investments.filter(i => i.id !== PENSION_ID);
  const places = [...S.accounts.map(a => ({ l: a.name, v: +a.balance || 0, s: CASH_KINDS[a.kind] || 'Cash' })),
    ...invs.map(i => ({ l: i.name, v: +i.balance || 0, s: INVEST_KINDS[i.kind] || 'Investment' })),
    { l: 'Pension', v: pn.total, s: 'From your paychecks' }].map((x, k) => ({ ...x, k }));
  let h = card('All your money', `<div class="pie-wrap"><div class="chart pie" id="pie"></div><div class="pie-key" id="pieKey"></div></div>`, '', 'pie-card');
  AFTER.push(() => drawPie($('#pie'), $('#pieKey'), places));
  const ppts = [...(pn.before ? [{ date: addDays(pn.points[0]?.date || T, -14), v: pn.before, tip: `<b>${M(pn.before)}</b> before your first logged check` }] : []),
    ...pn.points.map(p => ({ date: p.date, v: p.total, tip: `<b>${M(p.total)}</b> after ${shortDate(p.date)}<br><span class="muted">+${M(p.amount)} ${p.itemized ? 'from the paystub' : 'usual amount'}</span>` }))];
  h += `<section class="card pension"><div class="head"><h2>Pension</h2><span class="tag">counts as investing</span></div>
    <p class="big-num">${M(pn.total)}</p><p class="muted">contributed · ${plural(pn.count, 'paycheck')}${pn.before ? ` + ${M0(pn.before)} before` : ''}</p>
    <div class="chart" id="pchart"></div>
    ${row('data-act="pensionUsual"', 'Per paycheck', pn.byType.filter(t => t.usual > 0).map(t => `${esc(t.name.replace(/^Pension /, ''))} ${M(t.usual)}`).join(' + ') || 'Set your pension deductions', M(pn.usual), `≈ ${M0(pn.perYear)}/yr`)}
    ${pn.perCheck !== pn.usual ? `<p class="hint">Last check: ${M(pn.perCheck)} (itemized).</p>` : ''}
    ${row('data-act="pensionBefore"', 'Before ' + (pn.points[0] ? shortDate(pn.points[0].date) + ', ' + pn.points[0].date.slice(0, 4) : 'your first check'), 'Contributions before your pay history', M(pn.before))}
    <p class="hint">Taken out before take-home, so it never comes out of safe-to-spend.</p></section>`;
  AFTER.push(() => drawArea($('#pchart'), ppts, { step: true, cls: 'inv', label: 'Add paychecks to see it grow.' }));
  const cash = S.accounts.reduce((t, a) => t + (+a.balance || 0), 0);
  h += card('Cash', `<p class="big-line"><b>${M0(cash)}</b> <span class="muted">across ${plural(S.accounts.length, 'account')}</span></p>` + S.accounts.map(a => {
    const sub = Array.isArray(a.buckets) ? (a.buckets.length ? `${plural(a.buckets.length, 'bucket')}` : 'Add buckets to split it up') : a.updatedAt ? 'Updated ' + shortDate(iso(new Date(a.updatedAt))) : 'Tap to set the balance';
    return row(`data-edit="acct" data-id="${a.id}"`, esc(a.name), sub, M(+a.balance || 0), CASH_KINDS[a.kind] || '') + (Array.isArray(a.buckets) ? `<div class="buckets">${a.buckets.map(b => {
      const pct = +b.target > 0 ? Math.min(100, (+b.balance || 0) / +b.target * 100) : 0;
      const by = b.date ? ` · by ${fmt(b.date, { month: 'short', year: 'numeric' })}` : '';
      return `<button class="bond" data-act="bucket" data-id="${a.id}" data-b="${b.id}" aria-label="${esc(b.name)} ${M0(+b.balance || 0)}${+b.target > 0 ? ' of ' + M0(+b.target) : ''}">${sealSvg(+b.target > 0 ? pct / 100 : null)}<span class="bond-txt"><span class="bond-n">${esc(b.name)}</span><b>${M0(+b.balance || 0)}</b><small>${+b.target > 0 ? `of ${M0(+b.target)}${by}` : 'no goal set'}</small></span></button>`;
    }).join('')}<button class="bond add" data-act="addBucket" data-id="${a.id}"><span class="bond-plus">+</span><span class="bond-txt"><span class="bond-n">New bucket</span><small>split this account up</small></span></button></div>` : '');
  }).join('') || '<p class="hint">No accounts.</p>', addBtn('addAcct'));
  h += investCards();
  return h;
}

/* ---------- investments: a total, then a card per account with its own graph ---------- */
/** How much of the estimate to draw: as many months ahead as there's history behind (3 to 12), so the real part isn't squeezed. */
const ahead = (hist, proj) => proj.slice(0, Math.min(12, Math.max(3, hist.length ? Math.ceil(daysBetween(hist[0].date, T) / 30.44) : 3)));
function investCards() {
  const invs = S.investments.filter(i => i.id !== PENSION_ID), pn = pension(S), info = payInfo(S), pf = info.freq && FREQ[info.freq] ? info.freq : 'biweekly';
  // the pension counts here too: what you've put in, plus each paycheck's amount ahead (no market growth guessed)
  const penInv = { balance: pn.total, contrib: pn.usual, freq: pf, growth: 0 };
  const total = pn.total + invs.reduce((t, i) => t + (+i.balance || 0), 0), ih = investHistory(S, T, true), proj = projectInvestments([penInv, ...invs], T, 12);
  const yearOut = proj.length ? proj[proj.length - 1].total : total;
  const perMonth = monthlyOf({ amount: pn.usual, freq: pf }) + invs.reduce((t, i) => t + (isRecurring(i) && i.autoContrib !== false ? monthlyOf({ amount: i.contrib, freq: i.freq || 'monthly' }) : 0), 0);
  const parts = [{ n: 'Pension', v: pn.total }, ...invs.map(i => ({ n: i.name, v: +i.balance || 0 }))];
  let h = `<section class="card invest"><div class="head"><h2>Total investments</h2>${addBtn('addInv')}</div>
    <p class="big-num">${M0(total)}</p><p class="muted">Pension and ${plural(invs.length, 'account')}</p>
    <div class="chart" id="itotal"></div>
    <div class="kv-row"><span><small>Putting in</small><b>${M0(perMonth)}/mo</b></span><span><small>In a year (est.)</small><b>${M0(yearOut)}</b></span></div>
    <div class="inv-parts">${parts.map(x => `<span><small>${esc(x.n)}</small><b>${M0(x.v)}</b></span>`).join('')}</div></section>`;
  AFTER.push(() => drawGrowth($('#itotal'), ih, ahead(ih, proj), { cls: 'it' }));
  invs.forEach((i, k) => {
    const rec = isRecurring(i) && +i.contrib > 0, hist = invSeries(i, T), first = hist[0], gain = first ? (+i.balance || 0) - first.total : 0;
    const pr = rec || growthOf(i) > 0 ? projectInvestments([i], T, 12) : [];
    const sched = `${M(+i.contrib)} ${(FREQ[i.freq || 'monthly']?.label || '').toLowerCase()}${i.payroll ? ' from your paycheck' : ''}${i.autoContrib === false ? ' · not added automatically' : ''}`;
    const nx = rec && i.autoContrib !== false ? (i.payroll ? (isSetUp(S) ? paydays(payInfo(S), addDays(T, 1), addDays(T, 40))[0] : null) : validDate(i.due) ? nextDate({ freq: i.freq || 'monthly', due: i.due }, addDays(T, 1)) : null) : null;
    const since = first && first.date < T ? `${gain >= 0 ? '+' : '−'}${M0(Math.abs(gain))} since ${shortDate(first.date)}` : '';
    const est = pr.length ? `≈ ${M0(pr[pr.length - 1].total)} in a year at ${growthOf(i)}%/yr` : '';
    h += `<section class="card invest-one"><div class="head"><h2>${esc(i.name)}</h2><span class="tag">${INVEST_KINDS[i.kind] || 'Investment'}</span></div>
      <p class="big-num">${M(+i.balance || 0)}</p><p class="muted">${[since, est].filter(Boolean).join(' · ') || (i.updatedAt ? 'Updated ' + shortDate(iso(new Date(i.updatedAt))) : '')}</p>
      <div class="chart" id="ic${k}"></div>${hist.length < 2 ? `<p class="hint">${+i.balance ? 'To fill in the past, tap Update balance and pick an earlier date.' : 'Tap Update balance to set what’s in it.'}</p>` : ''}
      ${rec ? row(`data-edit="inv" data-id="${i.id}"`, 'Contribution', sched + (nx ? ` · next ${shortDate(nx)}` : ''), M(+i.contrib), 'edit') : ''}
      <div class="btns"><button class="btn" data-edit="inv" data-id="${i.id}">Update balance</button><button class="btn" data-act="addToInv" data-id="${i.id}">+ Add money</button></div></section>`;
    const pts = hist.length ? hist : [{ date: T, total: +i.balance || 0 }];
    AFTER.push(() => drawGrowth($('#ic' + k), pts, ahead(pts, pr), { cls: 'i' + k }));
  });
  h += `<p class="hint span">Update a balance whenever you check it. Pick an earlier date to fill in the past. Accounts you pay into on a schedule get that amount added on its dates, like your pension each payday, and a dashed estimate.</p>`;
  return h;
}

/* ---------- Look ahead: what's free each month, when your buckets fill, your year, and where it's all headed ---------- */
const aheadSave = mp => S.aheadSave !== undefined && isFinite(+S.aheadSave) ? Math.max(0, +S.aheadSave) : Math.max(0, Math.round(mp.free / 25) * 25);
const aheadRaise = () => S.aheadRaise !== undefined && isFinite(+S.aheadRaise) ? +S.aheadRaise : 3;
const aheadYears = () => [1, 5, 10].includes(+S.aheadYears) ? +S.aheadYears : 5;
const my = d => fmt(d, { month: 'short', year: 'numeric' });
function vAhead() {
  if (!isSetUp(S)) return card('Look ahead', '<p class="hint">Add a paycheck on Income first. Look ahead works from your real pay, bills and spending.</p>');
  const mp = monthPicture(S, T), save = aheadSave(mp), max = Math.max(1000, Math.ceil(Math.max(mp.free, save) * 1.5 / 100) * 100);
  const parts = [{ l: 'Bills', v: mp.bills, c: 'var(--t-bill)' }, { l: 'Loans', v: mp.debt, c: 'var(--t-debt)' }, { l: 'Investing', v: mp.invest, c: 'var(--t-invest)' }, { l: 'Spending', v: mp.spending, c: 'var(--c-fun)' }, { l: 'Free', v: Math.max(0, mp.free), c: 'var(--hero-num)' }];
  let h = `<section class="hero"><p class="eyebrow">Free each month</p><p class="hero-num${mp.free < 0 ? ' neg' : ''}">${M0(mp.free)}</p>
    <p class="hero-sub">${M0(mp.income + mp.extra)} coming in${mp.extra > 0.5 ? ` (with ${M0(mp.extra)} extra)` : ''}, after bills, loans, investing and your real spending</p>
    ${share(parts, 'hero-share')}
    <div class="ah-legend">${parts.map(x => `<span><i class="dot" style="--c:${x.c}"></i>${x.l} <b>${M0(x.v)}</b></span>`).join('')}</div>
    ${mp.pace.logged ? '' : '<p class="hero-note">Spending is $0 until you log purchases, so this is high for now.</p>'}</section>`;
  // the one slider that moves everything below it
  h += `<section class="card ah-save"><div class="head"><h2>Saving each month</h2><span class="tag" id="ah-save-tag">${save > mp.free + 0.5 ? 'more than is free' : `${mp.free > 0 ? Math.round(save / mp.free * 100) : 0}% of what's free`}</span></div>
    <p class="big-num" id="ah-save-v">${M0(save)}</p>
    <input type="range" class="slider" data-slide="aheadSave" min="0" max="${max}" step="25" value="${save}" aria-label="Saving each month">
    <div class="slider-ends"><span>$0</span><span>${M0(max)}</span></div>
    <p class="hint">Drag it and every date below moves. It starts at what's free each month.</p></section>`;
  h += `<div id="ah-goals">${aheadGoals(mp, save)}</div>`;
  h += aheadYear();
  h += `<div id="ah-growth">${aheadGrowth(save)}</div>`;
  h += `<div id="ah-recs">${aheadRecs(save)}</div>`;
  return h;
}
function aheadGoals(mp, save) {
  const ally = S.accounts.find(a => Array.isArray(a.buckets)) || S.accounts.find(a => a.id === 'acct-ally');
  const plan = bucketPlan(S, T, save), open = plan.filter(x => !x.done), done = plan.filter(x => x.done);
  const others = allBuckets(S).filter(b => !(+b.target > 0));
  const last = open.reduce((m, x) => x.date && x.date > m ? x.date : m, addDays(T, 180)), span = Math.max(1, daysBetween(T, last));
  const pos = d => Math.max(0, Math.min(100, daysBetween(T, d) / span * 100));
  const rows = open.map(x => {
    const late = x.due && !x.onTrack, pct = Math.min(100, x.saved / x.target * 100);
    const sub = x.date ? `${M0(x.saved)} of ${M0(x.target)} · ${x.due ? (x.onTrack ? `on track for ${my(x.due)}` : `wanted by ${my(x.due)}: needs ${M0(x.perMonthForDue)}/mo`) : `${M0(x.need)} to go`}`
      : `${M0(x.saved)} of ${M0(x.target)} · ${save > 0 ? 'more than 50 years at this rate' : 'set an amount above'}`;
    return `<button class="ah-goal" data-act="bucket" data-id="${x.acctId}" data-b="${x.id}">
      <span class="ah-goal-top"><b>${esc(x.name)}</b><span class="${late ? 'neg' : 'good'}">${x.date ? my(x.date) : 'Not yet'}</span></span>
      <span class="ah-track"><i class="fill" style="width:${pct}%"></i>${x.date ? `<i class="eta${late ? ' late' : ''}" style="left:${pos(x.date)}%"></i>` : ''}${x.due ? `<i class="due" style="left:${pos(x.due)}%"></i>` : ''}</span>
      <span class="row-s">${sub}</span></button>`;
  }).join('');
  const body = (rows ? `<div class="ah-axis"><span>Now</span><span>${my(last)}</span></div>${rows}` : `<p class="hint">Give a savings bucket a target (and a date if you want one) and it shows up here with the month you'll reach it.</p>`)
    + (done.length ? `<p class="hint">Reached: ${done.map(x => esc(x.name)).join(', ')}.</p>` : '')
    + (others.length ? `<p class="hint">No target yet: ${others.map(b => `<button class="link" data-act="bucket" data-id="${b.acctId}" data-b="${b.id}">${esc(b.name)}</button>`).join(', ')}.</p>` : '')
    + (open.length ? `<p class="hint">Buckets with a date go first, then the rest in your order. Each gets the full amount until it's full.</p>` : '');
  return card('Savings goals', body, ally ? addBtn(`addBucketAhead`, 'Goal') : '');
}
function aheadYear() {
  const y = yearAhead(S, T), out = [{ l: 'Taxes', v: y.taxes, c: 'var(--c-other)' }, { l: 'Pension & investing', v: y.pension + y.invest, c: 'var(--t-invest)' }, { l: 'Bills', v: y.bills, c: 'var(--t-bill)' }, { l: 'Loans', v: y.debt, c: 'var(--t-debt)' }, { l: 'Spending', v: y.spending, c: 'var(--c-fun)' }, { l: 'Left to save', v: Math.max(0, y.save), c: 'var(--good)' }];
  const line = (l, v, sub = '', cls = '') => `<div class="row static led ${cls}"><span class="row-main"><span class="row-t">${l}</span>${sub ? `<span class="row-s">${sub}</span>` : ''}</span><i class="lead"></i><span class="row-r"><b>${v}</b></span></div>`;
  return card('Your next 12 months', `<p class="big-line"><b>${M0(y.gross)}</b> <span class="muted">earned before taxes · ${Math.round(y.checks)} paychecks</span></p>
    ${share(out)}<div class="ah-legend in-card">${out.filter(x => x.v > 0).map(x => `<span><i class="dot" style="--c:${x.c}"></i>${x.l}</span>`).join('')}</div>
    ${line('Earned', M0(y.gross))}${line('Taxes', '−' + M0(y.taxes))}${line('Pension', '−' + M0(y.pension), 'yours, it builds on Stash')}
    ${line('Take-home', M0(y.takeHome), '', 'total-row')}${y.extra > 0.5 ? line('Extra income', '+' + M0(y.extra), 'at your 90-day average') : ''}
    ${line('Bills', '−' + M0(y.bills))}${line('Loan payments', '−' + M0(y.debt))}${y.invest > 0.5 ? line('Investing from checking', '−' + M0(y.invest)) : ''}${line('Spending', '−' + M0(y.spending), 'at your real average')}
    ${line('Left for the year', `<span class="${y.save < 0 ? 'neg' : 'good'}">${M0(y.save)}</span>`, '', 'total-row')}`);
}
function aheadGrowth(save) {
  const yrs = aheadYears(), raise = aheadRaise();
  return card('Where it\'s headed', `<div class="seg ah-yrs">${[1, 5, 10].map(n => `<button data-act="aheadYears" data-v="${n}" aria-pressed="${n === yrs}">${n} year${n > 1 ? 's' : ''}</button>`).join('')}</div>
    <div id="ah-gbody">${aheadGrowthBody(save)}</div>
    <label class="field ah-raise"><span>Raise each year <b id="ah-raise-v">${raise}%</b></span><input type="range" class="slider" data-slide="aheadRaise" min="0" max="10" step="0.5" value="${raise}" aria-label="Raise each year"></label>`);
}
function aheadGrowthBody(save) {
  const yrs = aheadYears(), raise = aheadRaise(), g = growthPath(S, T, yrs, { raise, savePerMonth: save }), end = g.pts[g.pts.length - 1], now = g.pts[0];
  const step = yrs === 1 ? 1 : yrs === 5 ? 3 : 6, cardsOwed = sum(cards(S), c => +c.owed || 0);
  const pts = g.pts.filter(p => p.m % step === 0 || p === end).map(p => ({ date: p.date, v: p.net, tip: `<b>${M0(p.net)}</b> ${my(p.date)}<br><span class="muted">cash ${M0(p.cash)} · invested ${M0(p.invest + p.pension)} · owe ${M0(p.debt)}</span>` }));
  AFTER.push(() => drawArea($('#ah-chart'), pts, { cls: 'inv', dateLbl: d => d === T ? 'Today' : my(d) }));
  const debtFree = now.debt > cardsOwed + 0.5 ? g.pts.find(p => p.m > 0 && p.debt <= cardsOwed + 0.5) : null;
  return `<p class="big-line"><b>${M0(end.net)}</b> <span class="muted">net worth by ${my(end.date)} · now ${M0(now.net)}</span></p>
    <div class="chart" id="ah-chart"></div>
    <div class="inv-parts"><span><small>Cash saved</small><b>${M0(end.cash)}</b></span><span><small>Investments</small><b>${M0(end.invest)}</b></span><span><small>Pension</small><b>${M0(end.pension)}</b></span><span><small>Still owed</small><b>${M0(end.debt)}</b></span></div>
    <p class="hint">Saving ${M0(save)} a month, growing with each raise. Investments grow at their own rate, the pension gets each paycheck's amount, and loans are paid down.${debtFree ? ` Loans are paid off around ${my(debtFree.date)}, and those payments go to savings after that.` : ''} Costs stay at today's level, so treat this as a rough guide.</p>`;
}
function aheadRecs(save) {
  const recs = recommendations(S, T, { savePerMonth: save, raise: aheadRaise() });
  return recs.length ? card('What to do next', `<div class="recs">${recs.map(r => `<div class="rec ${r.tone}"><b>${esc(r.title)}</b><p>${esc(r.text)}</p></div>`).join('')}</div>`) : '';
}
/** Dragging a slider on Look ahead redraws just the parts it changes. */
document.addEventListener('input', ev => {
  const el = ev.target.closest('[data-slide]'); if (!el) return;
  S[el.dataset.slide] = +el.value;
  const mp = monthPicture(S, T), save = aheadSave(mp);
  if (el.dataset.slide === 'aheadSave') {
    $('#ah-save-v').textContent = M0(save);
    $('#ah-save-tag').textContent = save > mp.free + 0.5 ? 'more than is free' : `${mp.free > 0 ? Math.round(save / mp.free * 100) : 0}% of what's free`;
    $('#ah-goals').innerHTML = aheadGoals(mp, save);
  } else $('#ah-raise-v').textContent = el.value + '%';
  AFTER = [];
  $('#ah-gbody').innerHTML = aheadGrowthBody(save);
  $('#ah-recs').innerHTML = aheadRecs(save);
  AFTER.forEach(f => f());
});
document.addEventListener('change', ev => { if (ev.target.closest('[data-slide]')) persist(false); });

/* ---------- Overview: everything you have and owe, and a month at a glance ---------- */
const share = (parts, cls = '') => `<div class="share ${cls}">${parts.filter(p => p.v > 0).map(p => `<span style="flex-grow:${p.v};--c:${p.c}" title="${esc(p.l)} ${M0(p.v)}"></span>`).join('')}</div>`;
/** Two fixed hues, by what the money is: cash (blue) and invested (green, the pension included). Loans and cards match the calendar. */
const GROUP_C = { cash: 'var(--c-home)', invest: 'var(--t-invest)', card: 'var(--t-card)', loan: 'var(--t-debt)' };
const groupLegend = gs => `<div class="share-legend">${gs.filter(g => g.v > 0).map(g => `<span><i class="dot" style="--c:${g.c}"></i>${g.l} <b>${M0(g.v)}</b></span>`).join('')}</div>`;
function vOverview() {
  const w = worth(S), pn = pension(S), invs = S.investments.filter(i => i.id !== PENSION_ID), ds = debtSummary(S, T);
  const noCash = S.accounts.every(a => !(+a.balance > 0));
  let h = `<section class="hero"><p class="eyebrow">Net worth</p><p class="hero-num${w.net < 0 ? ' neg' : ''}">${M0(w.net)}</p>
    <p class="hero-sub">You have <b>${M0(w.have)}</b> and owe <b>${M0(w.owe)}</b></p>
    ${share([{ v: w.cash, c: 'var(--hero-num)', l: 'Cash' }, { v: w.invested, c: 'var(--hero-muted)', l: 'Invested' }, { v: w.owe, c: 'var(--hero-bad,var(--bad))', l: 'Owe' }], 'hero-share')}
    <div class="trio"><span><small>Cash</small><b>${M0(w.cash)}</b></span><span><small>Invested</small><b>${M0(w.invested)}</b></span><span><small>Owe</small><b class="neg">${M0(w.owe)}</b></span></div>
    ${noCash ? `<p class="hero-note">Your bank balances are all $0, so this leaves out your cash. <button class="link" data-act="nav" data-v="stash">Set them on Stash</button></p>` : ''}</section>`;
  // where it is
  const assets = [
    ...S.accounts.map(a => ({ l: a.name, v: +a.balance || 0, s: Array.isArray(a.buckets) && a.buckets.length ? a.buckets.map(b => `${esc(b.name)} ${M0(+b.balance || 0)}`).join(' · ') : CASH_KINDS[a.kind] || 'Cash', nav: 'stash' })),
    ...invs.map(i => ({ l: i.name, v: +i.balance || 0, s: INVEST_KINDS[i.kind] || 'Investment', nav: 'stash' })),
    { l: 'Pension', v: pn.total, s: 'Contributed from your paychecks', nav: 'stash' },
  ].map((x, k) => ({ ...x, c: k < S.accounts.length ? GROUP_C.cash : GROUP_C.invest }));
  const have = assets.reduce((t, x) => t + x.v, 0);
  h += card('Where your money is', `<p class="big-line"><b>${M0(have)}</b></p>${share(assets.map(x => ({ v: x.v, c: x.c, l: x.l })))}${groupLegend([{ l: 'Cash', v: assets.filter(x => x.c === GROUP_C.cash).reduce((t, x) => t + x.v, 0), c: GROUP_C.cash }, { l: 'Invested', v: assets.filter(x => x.c === GROUP_C.invest).reduce((t, x) => t + x.v, 0), c: GROUP_C.invest }])}
    <div class="rows">${assets.map(x => row(`data-act="nav" data-v="${x.nav}"`, esc(x.l), x.s, M0(x.v), have ? Math.round(x.v / have * 100) + '%' : '', `<i class="dot" style="--c:${x.c}"></i>`)).join('')}</div>`);
  // what you owe
  const debts = S.debts.filter(d => +d.owed > 0).sort((a, b) => +b.owed - +a.owed).map(d => ({ d, c: isCard(d) ? GROUP_C.card : GROUP_C.loan }));
  h += card('What you owe', debts.length ? `<p class="big-line"><b>${M0(w.owe)}</b>${ds.monthly ? ` <span class="muted">· ${M0(ds.monthly)}/mo in payments</span>` : ''}</p>${share(debts.map(x => ({ v: +x.d.owed, c: x.c, l: x.d.name })))}${groupLegend([{ l: 'Cards', v: ds.cardsOwed, c: GROUP_C.card }, { l: 'Loans', v: ds.owed, c: GROUP_C.loan }])}
    <div class="rows">${debts.map(({ d, c }) => row('data-act="nav" data-v="bills"', esc(d.name), isCard(d) ? 'Credit card' + (validDate(d.due) ? ` · due ${shortDate(nextDate({ freq: 'monthly', due: d.due }, T))}` : '') : payoffText(d), M0(+d.owed), w.owe ? Math.round(+d.owed / w.owe * 100) + '%' : '', `<i class="dot" style="--c:${c}"></i>`)).join('')}</div>
    ${ds.months && ds.months !== Infinity ? `<p class="hint">At your current payments, loans are paid off around ${monthYear(addDays(T, Math.round(ds.months * 30.44)))}${ds.interest > 1 ? `, with about ${M0(ds.interest)} in interest` : ''}.</p>` : ''}` : '<p class="hint">Nothing owed. Add cards and loans on Bills.</p>');
  // a month
  if (isSetUp(S)) {
    const gm = goalMoney(S, T), b = gm.budget, m = b.monthly, k = b.checks / 12, spendM = gm.pace.perDay * 30.44, extraM = gm.extraPerCheck * k;
    const left = m.income + extraM - m.bills - m.debt - m.invest - m.goals - spendM;
    const line = (l, v, sub = '', cls = '') => `<div class="row static led ${cls}"><span class="row-main"><span class="row-t">${l}</span>${sub ? `<span class="row-s">${sub}</span>` : ''}</span><i class="lead"></i><span class="row-r"><b>${v}</b></span></div>`;
    h += card('An average month', `${line('Take-home pay', M0(m.income), `${M0(b.pay)} × ${Math.round(b.checks)} paychecks a year`)}${extraM > 0.5 ? line('Extra income', '+' + M0(extraM), 'average of the last 90 days') : ''}
      ${line('Bills', '−' + M0(m.bills))}${line('Loan payments', '−' + M0(m.debt))}${m.invest > 0.5 ? line('Investing from checking', '−' + M0(m.invest)) : ''}${m.goals > 0.5 ? line('Set aside for goals', '−' + M0(m.goals)) : ''}
      ${line('Spending', '−' + M0(spendM), gm.pace.logged ? `your real average over ${gm.pace.days} days` : 'log purchases to see this')}
      ${line('Left over', `<span class="${left < 0 ? 'neg' : 'good'}">${left < 0 ? '−' : ''}${M0(Math.abs(left))}</span>`, '', 'total-row')}
      <p class="hint">Also going to your future from your paycheck: ${M0(m.payrollInvest)}/mo (pension${S.investments.some(i => i.payroll && i.id !== PENSION_ID) ? ' and payroll investing' : ''}).</p>`);
  }
  return h;
}

/* ---------- Settings ---------- */
/** Themes: each is a full palette AND typeface in style.css under [data-theme="…"].
 *  sw = background, card, accent for the preview; font = the face its numbers are set in; paper = drawn like a ledger. */
const THEMES = {
  ledger:      { label: 'Ledger',       note: 'Cream paper, ink, bottle green', sw: ['#EDE6D6', '#FBF8F0', '#1F4D3A'], font: "'Instrument Serif',Georgia,serif", paper: true },
  nightledger: { label: 'Night Ledger', note: 'The ledger by lamplight',        sw: ['#13110D', '#1C1914', '#D9A441'], font: "'Instrument Serif',Georgia,serif", paper: true },
  greenback:   { label: 'Greenback',    note: 'Banknote green and gold',        sw: ['#0D2219', '#122D21', '#D8BE72'], font: "'DM Serif Display',Georgia,serif", paper: true },
  typewriter:  { label: 'Typewriter',   note: 'Blue ink on white bond',         sw: ['#F2EFE6', '#FFFEF9', '#2343A0'], font: "'Courier Prime',monospace", paper: true },
  goldblue:    { label: 'Gold & Blue',  note: 'WVU blue with gold numbers',     sw: ['#001A38', '#002855', '#EAAA00'], font: "'Instrument Serif',Georgia,serif", paper: true },
  oldgold:     { label: 'Old Gold',     note: 'Wild Flour paper, WVU blue ink', sw: ['#EFE5CB', '#FBF6E8', '#002855'], font: "'Instrument Serif',Georgia,serif", paper: true },
  starcity:    { label: 'Star City',    note: 'White, Safety Blue and gold',    sw: ['#F3F5F8', '#002855', '#EAAA00'], font: "'Instrument Serif',Georgia,serif", paper: true },
  midnight:    { label: 'Midnight',     note: 'Modern dark, indigo',            sw: ['#0B0E14', '#161B26', '#7C8CFF'], font: 'system-ui,sans-serif' },
  porcelain:   { label: 'Porcelain',    note: 'Modern bright white',            sw: ['#F5F6F8', '#FFFFFF', '#4F46E5'], font: 'system-ui,sans-serif' },
};
// CashOut starts everyone on Ledger once; after that, whatever they pick sticks. Retired themes map to their closest.
const OLD_THEMES = { dark: 'nightledger', light: 'ledger', graphite: 'nightledger', navy: 'goldblue', sand: 'ledger', mono: 'typewriter' };
const LOOK_KEY = 'cashout-theme';
let theme = ls.get(LOOK_KEY) || 'ledger';
theme = OLD_THEMES[theme] || theme;
if (theme !== 'auto' && !THEMES[theme]) theme = 'ledger';
const darkPref = matchMedia('(prefers-color-scheme: dark)');
function applyLook() {
  const r = document.documentElement, name = theme === 'auto' ? (darkPref.matches ? 'nightledger' : 'ledger') : theme;
  r.setAttribute('data-theme', name);
  r.classList.toggle('paper', !!THEMES[name].paper);
  $('meta[name=theme-color]').setAttribute('content', getComputedStyle(r).getPropertyValue('--bg').trim() || THEMES[name].sw[0]);
}
darkPref.addEventListener?.('change', () => theme === 'auto' && applyLook());
const swatch = ([bg, cd, ac], font) => `<span class="sw" style="--sw-bg:${bg};--sw-card:${cd};--sw-ac:${ac}"><i></i><i></i><i></i><em style="font-family:${font};color:${ac}">$1,284</em></span>`;
/** Alerts: you pick exactly what you hear about. They show on Today, and as notifications on devices you turn them on for. */
function alertsCard() {
  const a = alertPrefs(S), flag = (k, l, sub) => `<label class="row select-row tick"><span class="row-main"><span class="row-t">${l}</span>${sub ? `<span class="row-s">${sub}</span>` : ''}</span><input type="checkbox" data-alert-flag="${k}" ${a[k] ? 'checked' : ''}></label>`;
  const push = typeof pushState === 'function' ? pushState() : { ok: false, why: '' };
  return card('Alerts', `<div class="notify-box">${push.on ? `<p><b>Notifications are on</b> for this device.</p><button class="btn" data-act="pushOff">Turn off here</button>`
      : push.ok ? `<p><b>Get these as notifications</b>, even when CashOut is closed.</p><button class="btn-gold" data-act="pushOn">Turn on for this device</button>`
      : `<p>${push.why}</p>`}</div>
    <div class="sub-head"><span>Low balance</span><span>warn under</span></div>
    ${S.accounts.map(acct => `<label class="row select-row"><span class="row-main"><span class="row-t">${esc(acct.name)}</span><span class="row-s">${CASH_KINDS[acct.kind] || 'Cash'} · has ${M0(+acct.balance || 0)}</span></span><span class="money"><span>$</span><input type="number" inputmode="decimal" step="1" min="0" data-alert-low="${acct.id}" value="${+a.low[acct.id] || ''}" placeholder="off" aria-label="Warn when ${esc(acct.name)} is under"></span></label>`).join('')}
    <div class="sub-head"><span>Coming due</span></div>
    <label class="row select-row"><span class="row-main"><span class="row-t">Remind me</span></span><select data-alert="due">${opts(ALERT_DUE, String(a.due))}</select></label>
    ${+a.due ? flag('bill', 'Bills') + flag('card', 'Credit card payments') + flag('debt', 'Loan payments') + flag('invest', 'Money going to investments') : ''}
    <div class="sub-head"><span>Also tell me</span></div>
    ${flag('payday', 'Payday', 'the day before and the day of')}${flag('pace', 'When I go over', 'more than the pay period or the month allows')}${flag('goals', 'When a savings bucket hits its goal')}`, '', 'alerts-card');
}
document.addEventListener('change', ev => {
  const t = ev.target, al = S.alerts = { ...(S.alerts || {}) };
  if (t.dataset.alertFlag) { al[t.dataset.alertFlag] = t.checked; persist(); return; }
  if (t.dataset.alert === 'due') { al.due = +t.value; persist(); render(); return; }
  if (t.dataset.alertLow) { al.low = { ...alertPrefs(S).low, [t.dataset.alertLow]: Math.max(0, +t.value || 0) }; persist(); }
});
/** Today: what needs you, as slips pinned above the ticket. */
function noticeSlips() {
  const list = alertsNow(S, T);
  if (!list.length) return '';
  const ic = { low: '⚠', bill: '✉', card: '▭', debt: '⚖', invest: '↗', pay: '✦', pace: '!', goal: '✓' };
  return `<section class="slips" aria-label="Alerts">${list.slice(0, 4).map(x => `<div class="slip ${x.kind}"><span class="slip-ic" aria-hidden="true">${ic[x.kind] || '•'}</span><span class="slip-t"><b>${esc(x.title)}</b><small>${esc(x.body)}</small></span></div>`).join('')}
    ${list.length > 4 ? `<p class="hint">+${list.length - 4} more · <button class="link sm" data-act="nav" data-v="settings">alert settings</button></p>` : ''}</section>`;
}
function vSettings() {
  const adminRow = typeof Sync !== 'undefined' && Sync.admin ? card('', row('data-act="nav" data-v="admin"', 'Admin', 'Sign-ups and update emails', '›', '', `<span class="row-ic">${IC.admin}</span>`), '', 'admin-link') : '';
  return accountCard() + adminRow + card('Theme', `<div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="theme-opt" data-act="theme" data-v="${k}" aria-pressed="${theme === k}">${swatch(t.sw, t.font)}<span class="theme-t">${t.label}</span><span class="theme-s">${t.note}</span></button>`).join('')}</div>
    <button class="row" data-act="theme" data-v="auto" aria-pressed="${theme === 'auto'}"><span class="row-main"><span class="row-t">Match my device</span><span class="row-s">Ledger by day, Night Ledger at night</span></span><span class="row-r"><b class="check-mark">${theme === 'auto' ? '✓' : ''}</b></span></button>`)
    + alertsCard()
    + card('Preferences', `    <label class="row select-row"><span class="row-main"><span class="row-t">Keep in checking</span><span class="row-s">Calendar warns below</span></span><span class="money"><span>$</span><input type="number" inputmode="decimal" step="1" data-bind="buffer" data-num value="${+S.buffer || 0}" aria-label="Minimum in checking"></span></label>
`)
    + card('Backup', `<p class="hint">${signedIn() ? 'Your account keeps a copy too. A download is still a good extra backup.' : 'Everything lives only on this device. Download a copy now and then.'}</p>
      <p class="hint">${S.lastBackup ? `Last download: ${dayName(S.lastBackup)}` : 'No backup downloaded yet.'}</p>
      <div class="btns"><button class="btn-gold" data-act="exportJson">Download backup</button><button class="btn" data-act="copyJson">Copy</button><button class="btn" data-act="exportCsv">Purchases CSV</button></div>
      <div class="sub-head"><span>Restore</span></div>
      <label class="btn file-btn">Choose a backup file<input type="file" id="impFile" accept=".json,application/json"></label>
      <textarea id="impText" placeholder="…or paste backup text here" rows="3"></textarea>
      <div class="btns"><button class="btn" data-act="importText">Restore pasted backup</button></div>`)
    + card('', `<div class="btns"><button class="btn danger" data-act="reset">${signedIn() ? 'Sign out and erase this device' : 'Erase everything on this device'}</button></div>${signedIn() ? '<p class="hint">Your account’s copy stays. Sign in again to bring it back.</p>' : ''}`)
    + `<p class="foot">CashOut ${esc(APP_VERSION)} · saved on this device${saveOk ? '' : ' (blocked)'}${signedIn() ? ' and in your account' : ''}</p>`;
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
async function importText(txt) {
  let st = null; try { st = load(JSON.parse(txt)); } catch (e) {}
  if (!st) { toast('That isn’t a backup from this app.'); return; }
  if (!await confirmSheet('Replace everything on this phone with this backup?', 'Restore')) return;
  S = st; S.view = 'today'; persist(); render(); toast('Backup restored');
}

/* ---------- sheets: Cancel · title · action in the header, so the keyboard never hides the button ---------- */
const vv = window.visualViewport;
function vvSync() {
  const h = vv ? vv.height : innerHeight, kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--vvh', h + 'px'); document.documentElement.style.setProperty('--kb', kb + 'px');
}
vv?.addEventListener('resize', vvSync); vv?.addEventListener('scroll', vvSync); vvSync();
let openSheet = null;
/**
 * Open a bottom sheet. onSave(body) → false keeps it open. onDelete shows a Delete button that asks once more on the same button.
 */
function sheet({ title, body, action = 'Save', onSave, onDelete, onOpen, cancel = 'Cancel' }) {
  closeSheet();
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><button type="button" class="link" data-s="cancel">${cancel}</button><h2>${title}</h2>${action ? `<button type="button" class="btn-gold sm" data-s="save">${action}</button>` : '<span></span>'}</div>
    <form class="sheet-body" autocomplete="off" novalidate>${body}${onDelete ? '<button type="button" class="btn danger wide" data-s="del">Delete</button>' : ''}</form></div>`;
  const form = bg.querySelector('form');
  const save = () => { if (!onSave || onSave(form) !== false) closeSheet(); };
  bg.addEventListener('click', ev => {
    const b = ev.target.closest('[data-s]');
    if (ev.target === bg) return closeSheet();
    if (!b) return;
    if (b.dataset.s === 'cancel') closeSheet();
    if (b.dataset.s === 'save') save();
    if (b.dataset.s === 'del') { if (b.dataset.armed) { onDelete(); closeSheet(); } else { b.dataset.armed = 1; b.textContent = 'Tap again to delete'; } }
  });
  form.addEventListener('submit', ev => { ev.preventDefault(); save(); });
  document.body.appendChild(bg); document.body.classList.add('locked'); $('#toast').classList.remove('show', 'act');
  openSheet = bg; requestAnimationFrame(() => bg.classList.add('in'));
  if (onOpen) onOpen(form);
  return form;
}
function closeSheet() { if (openSheet) { openSheet.remove(); openSheet = null; document.body.classList.remove('locked'); } }
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeSheet(); });
const confirmSheet = (msg, action = 'Continue') => new Promise(res => { let ok = false; sheet({ title: 'Are you sure?', body: `<p class="sheet-msg">${esc(msg)}</p>`, action, onSave: () => { ok = true; } }); const o = openSheet; new MutationObserver((_, mo) => { if (!o.isConnected) { mo.disconnect(); res(ok); } }).observe(document.body, { childList: true }); });
const focusIn = (form, sel) => { const el = form.querySelector(sel); if (el) { el.focus(); if (el.select && el.type !== 'date') try { el.select(); } catch (e) {} } };

/* ---------- edit any item: one schema per kind ---------- */
const moneyField = (name, label, v, big) => `<label class="field${big ? ' big' : ''}"><span>${label}</span><span class="money"><span>$</span><input name="${name}" type="number" step="0.01" inputmode="decimal" value="${v === '' || v === undefined || v === null ? '' : +v}" placeholder="0.00"></span></label>`;
const textField = (name, label, v, ph = '') => `<label class="field"><span>${label}</span><input name="${name}" type="text" value="${esc(v)}" placeholder="${esc(ph)}"></label>`;
const selectField = (name, label, o, v) => `<label class="field"><span>${label}</span><select name="${name}">${opts(o, v)}</select></label>`;
const dateField = (name, label, v) => `<label class="field"><span>${label}</span><input name="${name}" type="date" value="${v || ''}"></label>`;
/** An investment you pay into on a schedule (401(k), monthly mutual fund), vs. one that just holds a balance (crypto, Robinhood). */
const isRecurring = i => i.recurring !== undefined ? !!i.recurring : +i.contrib > 0;
const LOAN_KINDS = Object.fromEntries(Object.entries(DEBT_KINDS).filter(([k]) => k !== 'card'));
const INV_KINDS = Object.fromEntries(Object.entries(INVEST_KINDS).filter(([k]) => k !== 'pension'));
const SCHEMA = {
  bill: { list: () => S.bills, title: 'Bill', rerender: 'varies',
    fields: b => [['varies', 'check', 'The amount changes each time (water, electric, gas)'], ['amount', 'money', b.varies ? (billPaid(b).length ? 'Your guess (used until you enter real amounts)' : 'About how much') : 'Amount'], ['name', 'text', 'Name'], ['due', 'date', 'Next due'], ['freq', 'select', 'How often', FREQ], ['cat', 'select', 'Category', BILL_CATS]] },
  debt: { list: () => S.debts, title: d => isCard(d) ? 'Credit card' : 'Loan', rerender: 'kind',
    fields: d => isCard(d) ? [['owed', 'money', 'Owed now'], ['due', 'date', 'Next due date'], ['name', 'text', 'Name'], ['kind', 'select', 'Kind', DEBT_KINDS]]
      : [['owed', 'money', 'Still owe'], ['payment', 'money', 'Payment'], ['name', 'text', 'Name'], ['due', 'date', 'Next due'], ['freq', 'select', 'How often', FREQ], ['apr', 'pct', 'Interest rate %'], ['kind', 'select', 'Kind', DEBT_KINDS]] },
  inv: { list: () => S.investments, title: i => i.name || 'Investment', rerender: ['payroll', 'recurring'],
    fields: i => [['balance', 'money', 'Balance'], ['asOf', 'date', 'As of'], ['name', 'text', 'Name'], ['kind', 'select', 'Kind', INV_KINDS],
      ['recurring', 'check', 'I put money in on a schedule'],
      ...(isRecurring(i) ? [['contrib', 'money', 'How much each time'], ['freq', 'select', 'How often', FREQ], ['payroll', 'check', 'Comes out of my paycheck'], ...(i.payroll ? [] : [['due', 'date', 'Next contribution']]),
        ['autoContrib', 'checkOn', 'Add it to the balance automatically'], ['growth', 'pct', 'Expected growth % a year (for the estimate)']] : [])] },
  acct: { list: () => S.accounts, title: 'Account', fields: a => [...(hasBuckets(a) ? [] : [['balance', 'money', 'Balance']]), ['name', 'text', 'Name'], ['kind', 'select', 'Kind', CASH_KINDS]] },
  goal: { list: () => S.goals, title: 'Goal', fields: () => [['saved', 'money', 'Saved so far'], ['target', 'money', 'Goal'], ['perCheck', 'money', 'Put in each paycheck'], ['name', 'text', 'Name'], ['date', 'date', 'Want it by']] },
  ded: { list: () => S.deductionTypes, title: d => d.group === 'retirement' ? 'Pension per check' : 'Taxes per check', fields: () => [['usual', 'money', 'Usual amount per check']], noDelete: true },
  income: { list: () => S.incomes, title: 'Extra income', fields: () => [['amount', 'money', 'How much'], ['from', 'text', 'From who'], ['name', 'text', 'What for (optional)'], ['date', 'date', 'Date']] },
};
function fieldsHTML(kind, x) {
  return SCHEMA[kind].fields(x).map(([k, type, label, o], i) =>
    type === 'money' ? moneyField(k, label, x[k], i === 0)
    : type === 'pct' ? `<label class="field"><span>${label}</span><input name="${k}" type="number" step="0.01" inputmode="decimal" value="${k === 'growth' ? growthOf(x) : +x[k] || 0}"></label>`
    : type === 'text' ? textField(k, label, x[k])
    : type === 'select' ? selectField(k, label, o, x[k])
    : type === 'date' ? dateField(k, label, x[k])
    : type === 'checkOn' ? `<label class="check"><input type="checkbox" name="${k}" ${x[k] !== false ? 'checked' : ''}>${label}</label>`
    : `<label class="check"><input type="checkbox" name="${k}" ${x[k] ? 'checked' : ''}>${label}</label>`).join('');
}
function readFields(kind, x, form) {
  for (const [k, type] of SCHEMA[kind].fields(x)) {
    const el = form.elements[k]; if (!el) continue;
    if (type === 'money' || type === 'pct') x[k] = r2(Math.max(type === 'pct' ? 0 : -Infinity, parseFloat(el.value) || 0));
    else if (type === 'check' || type === 'checkOn') x[k] = el.checked;
    else if (type === 'date') { if (validDate(el.value)) x[k] = el.value; }
    else x[k] = type === 'text' ? el.value.trim() || x[k] : el.value;
  }
  return x;
}
function editItem(kind, id, fresh) {
  const sc = SCHEMA[kind], x = fresh || sc.list().find(y => y.id === id); if (!x) return;
  if (kind === 'inv' && x.id === PENSION_ID) return pensionUsualSheet();
  const work = clone(x), title = typeof sc.title === 'function' ? sc.title(work) : sc.title;
  if (kind === 'inv' && work.recurring === undefined) work.recurring = isRecurring(work);
  if (kind === 'inv') work.asOf = T;
  sheet({ title: fresh ? `New ${title.toLowerCase()}` : title, action: fresh ? 'Add' : 'Save', body: `<div class="fields" data-fields>${fieldsHTML(kind, work)}</div>`,
    onOpen: f => {
      focusIn(f, fresh && kind !== 'income' ? '[name=name]' : 'input[type=number]');
      if (sc.rerender) f.addEventListener('change', ev => { if (![].concat(sc.rerender).includes(ev.target.name)) return; readFields(kind, work, f); f.querySelector('[data-fields]').innerHTML = fieldsHTML(kind, work); f.closest('.sheet').querySelector('h2').textContent = typeof sc.title === 'function' ? sc.title(work) : sc.title; });
    },
    onSave: f => {
      readFields(kind, work, f);
      if (kind === 'acct' && +work.balance !== +x.balance) work.updatedAt = Date.now();
      let past = false;
      if (kind === 'inv') {
        const d = validDate(work.asOf) && work.asOf <= T ? work.asOf : T; delete work.asOf;
        if (fresh || +work.balance !== +x.balance || d !== T) { const entered = +work.balance; work.balance = +x.balance || 0; past = !setBalance(work, entered, d); if (!past) work.updatedAt = Date.now(); }
      }
      if (kind === 'inv') {
        work.contribThrough = T;   // contributions count from tomorrow on
        if (!work.recurring) { work.contrib = 0; work.payroll = false; work.growth = 0; }   // just a balance: nothing scheduled, no estimate
        else if (!(+work.contrib > 0)) { toast('How much do you put in each time?'); return false; }
      }
      if (!work.name) work.name = typeof sc.title === 'function' ? sc.title(work) : sc.title;
      Object.assign(x, work);
      if (fresh) sc.list().push(x);
      persist(); render(); toast(fresh ? `Added ${x.name}` : past ? 'Added to the graph · balance now unchanged' : 'Saved');
    },
    onDelete: fresh || sc.noDelete ? null : () => { const l = sc.list(); l.splice(l.indexOf(x), 1); persist(); render(); toast(`Deleted ${x.name}`); },
  });
}
const NEW = {
  addBill: () => ['bill', { id: uid(), name: '', amount: 0, freq: 'monthly', due: addDays(T, 7), cat: 'utilities', varies: true }],
  addCard: () => ['debt', { id: uid(), name: '', kind: 'card', owed: 0, due: addDays(T, 20) }],
  addLoan: () => ['debt', { id: uid(), name: '', kind: 'student', owed: 0, apr: 0, payment: 0, freq: 'monthly', due: addDays(T, 20) }],
  addInv: () => ['inv', { id: uid(), name: '', kind: 'brokerage', balance: 0, recurring: false, contrib: 0, freq: 'monthly', due: addDays(T, 14), payroll: false, updatedAt: 0, growth: 6, contribThrough: T }],
  addAcct: () => ['acct', { id: uid(), name: '', kind: 'savings', balance: 0, updatedAt: 0 }],
  addIncome: () => ['income', { id: uid(), from: '', name: '', amount: 0, date: T }],
};
function pensionUsualSheet() {
  const types = S.deductionTypes.filter(t => t.group === 'retirement');
  sheet({ title: 'Pension per check', body: `<p class="sheet-msg">Your usual amounts. Paychecks without itemized deductions (the built-in and pasted ones) use these.</p>
      <div class="fields">${types.map((t, i) => moneyField('p-' + t.id, esc(t.name), t.usual || 0, i === 0)).join('')}</div>`,
    onOpen: f => focusIn(f, 'input'),
    onSave: f => { for (const t of types) t.usual = r2(Math.max(0, parseFloat(f.elements['p-' + t.id].value) || 0)); persist(); render(); toast(`Pension ${M(pension(S).usual)} per check`); } });
}
function numberSheet(title, value, onSave, note = '') {
  sheet({ title, body: `${note ? `<p class="sheet-msg">${note}</p>` : ''}<div class="fields">${moneyField('v', title, value, true)}</div>`, onOpen: f => focusIn(f, 'input'),
    onSave: f => { onSave(r2(Math.max(0, parseFloat(f.v.value) || 0))); persist(); render(); } });
}
function explainSheet() {
  const b = budget(S, T), p = b.period, line = (l, v, cls = '') => `<div class="kv ${cls}"><span>${l}</span><b>${v}</b></div>`, neg = v => v > 0.005 ? '−' + M(v) : M(0);
  sheet({ title: 'Left this pay period', action: 'Done', cancel: '', body: `<p class="sheet-msg">What’s left of this paycheck after everything scheduled and what you’ve spent, until payday (${dayName(p.next)}).</p>
    ${line(b.payIsActual ? 'This paycheck' : 'Average paycheck', M(b.payNow))}${line('Bills (your share)', neg(b.perCheck.bills))}${line('Loan payments', neg(b.perCheck.debt))}
    ${line('Investing from checking', neg(b.perCheck.invest))}${line('Goals', neg(b.perCheck.goals))}${line('To spend this pay period', M(b.spendableNow), 'total')}
    ${b.partial < 1 ? line(`Started mid-period (${Math.round(b.partial * p.days)} of ${p.days} days)`, M(b.thisPeriod)) : ''}
    ${b.extra ? line('Extra income', '+' + M(b.extra)) : ''}${line('Spent this pay period', neg(b.spent))}${line('Left this pay period', M(b.left), b.left < 0 ? 'total neg' : 'total')}
    ${line(`Left per day · ${plural(p.daysLeft, 'day')} to payday`, M(Math.max(0, b.left) / Math.max(1, p.daysLeft)))}
    <p class="hint">Pension and taxes are already out of take-home, so they aren’t taken out again. Bills and loans are averaged per paycheck to keep the number steady.</p>` });
}
function catSheet(c) {
  const [from, to] = rangeDates(), list = spendingBetween(S, from, to).list.filter(s => s.cat === c).sort((a, b) => a.date < b.date ? 1 : -1);
  sheet({ title: SPEND_CATS[c], body: `<div class="fields">${moneyField('lim', 'Monthly limit (0 = none)', S.limits[c] || '', true)}</div>
    <div class="day-head"><span>${RANGES[S.range]}</span><span>${M(list.reduce((t, s) => t + yourShare(s), 0))}</span></div>${list.map(spendRow).join('') || '<p class="hint">Nothing in this range.</p>'}`,
    onSave: f => { const v = r2(Math.max(0, parseFloat(f.lim.value) || 0)); if (v) S.limits[c] = v; else delete S.limits[c]; persist(); render(); } });
}

/* ---------- credit card payments & Ally buckets ---------- */
function payCardSheet(id) {
  const c = cards(S).find(x => x.id === id); if (!c || !(+c.owed > 0)) return;
  const places = payPlaces(S), cur = defaultPayFrom(S);
  sheet({ title: `Pay ${esc(c.name)}`, action: 'Paid', body: `<p class="sheet-msg">Sets ${esc(c.name)} to $0 and takes <b>${M(+c.owed)}</b> out of the account you pick.</p>
    <div class="fields"><label class="field"><span>Paid from</span><select name="from">${places.map(p => `<option value="${p.key}" ${p.key === cur ? 'selected' : ''}>${esc(p.label)} · ${M(p.balance)}</option>`).join('')}</select></label></div>`,
    onSave: f => {
      const r = payCard(S, id, Date.now(), f.from.value); if (!r) { toast('Pick an account'); return false; }
      persist(); render(); toast(`${r.card.name} paid · ${M(r.amount)} out of ${r.bucket ? r.bucket.name : r.account ? r.account.name : 'cash'}`, r.undo);
    } });
}
/** A bucket inside an account (Ally Savings): its own name, balance and optional target. The account adds them up. */
function editBucket(aid, bid) {
  const a = S.accounts.find(x => x.id === aid); if (!a) return;
  a.buckets = a.buckets || [];
  const fresh = !bid, b = fresh ? { id: uid(), name: '', balance: 0, target: 0 } : a.buckets.find(x => x.id === bid); if (!b) return;
  sheet({ title: fresh ? `New bucket in ${esc(a.name)}` : esc(b.name), action: fresh ? 'Add' : 'Save',
    body: `<div class="fields">${textField('name', 'Name', b.name, 'e.g. Vacation, Car, Wedding')}${moneyField('balance', 'In this bucket', fresh ? '' : b.balance, true)}${moneyField('target', 'Target (optional)', +b.target || '')}${dateField('date', 'Want it by (optional)', b.date || '')}</div>
      ${fresh && !a.buckets.length && +a.balance > 0 ? `<p class="hint">Once ${esc(a.name)} has buckets, its balance is what they add up to. Put the ${M(+a.balance)} it has now into your buckets.</p>` : ''}
      <p class="hint">A bucket with a target shows up on Look ahead with the month you'll reach it.</p>`,
    onOpen: f => focusIn(f, fresh ? '[name=name]' : '[name=balance]'),
    onSave: f => {
      const name = f.elements.name.value.trim(); if (!name) { toast('Name the bucket'); return false; }
      Object.assign(b, { name, balance: r2(parseFloat(f.elements.balance.value) || 0), target: r2(Math.max(0, parseFloat(f.elements.target.value) || 0)), date: validDate(f.elements.date.value) ? f.elements.date.value : '' });
      if (fresh) a.buckets.push(b);
      syncBuckets(S); a.updatedAt = Date.now(); persist(); render(); toast(fresh ? `Added ${name}` : 'Saved');
    },
    onDelete: fresh ? null : () => { a.buckets.splice(a.buckets.indexOf(b), 1); syncBuckets(S); persist(); render(); toast(`Deleted ${b.name}`); } });
}

/* ---------- purchases & paychecks ---------- */
function editSpend(id) {
  const s = S.spends.find(x => x.id === id); if (!s) return;
  const c = cards(S).find(x => x.id === s.via), settled = !!(c && +c.paidAt > +s.at);
  sheet({ title: 'Purchase', body: `<div class="fields">${textField('note', 'What did you buy', s.note, 'e.g. Chipotle')}${moneyField('amount', 'Amount', s.amount, true)}
      ${selectField('cat', 'Category', SPEND_CATS, s.cat)}${viaSelect('via', s.via || OTHER_VIA)}${dateField('date', 'Date', s.date)}</div>
      ${settled ? `<p class="hint">${esc(c.name)} was paid after this, so changing it won't change what the card owes.</p>` : ''}`,
    onOpen: f => focusIn(f, '[name=amount]'),
    onSave: f => { const a = parseFloat(f.amount.value); if (!(a > 0)) { toast('Amount has to be more than $0'); return false; }
      const via = spendPlaces(S).some(p => p.key === f.via.value) ? f.via.value : s.via;
      updateSpend(S, s, { amount: r2(a), via, cat: f.cat.value, note: f.note.value.trim(), ...(validDate(f.date.value) ? { date: f.date.value } : {}) });
      persist(); render(); toast('Saved'); },
    onDelete: () => { const i = S.spends.indexOf(s); applySpend(S, s, -1); S.spends.splice(i, 1); persist(); render(); toast('Deleted', () => { S.spends.splice(i, 0, s); if (!settled) applySpend(S, s, 1); }); } });
}
function paycheckFields(p) {
  const deds = p ? (p.deds || {}) : usualDeds(S), calc = p && +p.gross > 0 && Math.abs(+p.gross - dedSum(p.deds) - +p.amount) < 0.01;
  const m = (name, v, extra = '') => `<span class="money"><span>$</span><input name="${name}" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00" value="${v ?? ''}" ${extra}></span>`;
  const groups = Object.entries(DED_GROUPS).map(([g, label]) => { const ts = S.deductionTypes.filter(t => t.group === g); return ts.length ? `<p class="sub-head"><span>${g === 'retirement' ? 'Pension' : label}</span></p><div class="ded-grid">${ts.map(t => `<label class="field"><span>${esc(t.name)}</span>${m('ded-' + t.id, deds[t.id])}</label>`).join('')}</div>` : ''; }).join('');
  return `<div data-paycheck><div class="fields paycheck-form"><label class="field big"><span>Take-home (what landed)</span>${m('amount', p ? p.amount : '', p && !calc ? 'data-manual="1"' : '')}</label>
    ${dateField('date', 'Date', p ? p.date : T)}</div>
    <details class="stub"${p && hasItemized(p) ? ' open' : ''}><summary>Paystub details <span class="muted">${p ? (hasItemized(p) ? 'itemized' : 'uses usual pension') : 'usual amounts filled in'}</span></summary>
      <div class="fields">${`<label class="field"><span>Gross pay</span>${m('gross', p && +p.gross ? p.gross : '')}</label>`}${textField('note', 'Note', p?.note || '', 'e.g. overtime')}</div>
      ${groups}<p class="hint" data-ded-check></p></details></div>`;
}
/** Keep take-home = gross − deductions while you type (unless you typed take-home yourself). */
function payCalc(f) {
  if (!f || !nm(f, 'amount')) return;
  const val = n => parseFloat(nm(f, n)?.value) || 0;
  const tot = S.deductionTypes.reduce((t, x) => t + val('ded-' + x.id), 0);
  const gross = val('gross'), net = nm(f, 'amount');
  if (gross > 0 && !net.dataset.manual) net.value = (gross - tot).toFixed(2);
  const pen = S.deductionTypes.filter(t => t.group === 'retirement').reduce((t, x) => t + val('ded-' + x.id), 0);
  const out = f.querySelector('[data-ded-check]'); if (!out) return;
  const diff = gross > 0 && net.value !== '' ? gross - tot - parseFloat(net.value) : 0;
  out.innerHTML = `Deductions <b>${M(tot)}</b> · pension <b>${M(pen)}</b>${gross > 0 ? ` · gross − deductions = <b>${M(gross - tot)}</b>` : ''}${Math.abs(diff) > 0.009 ? `<br><span class="warn">Take-home is ${M(Math.abs(diff))} ${diff > 0 ? 'less' : 'more'} than that.</span>` : ''}`;
}
function readPaycheck(f) {
  const v = n => nm(f, n)?.value || '', gross = parseFloat(v('gross')) || 0, deds = {};
  for (const t of S.deductionTypes) { const x = parseFloat(v('ded-' + t.id)); if (x > 0) deds[t.id] = r2(x); }
  let amount = parseFloat(v('amount'));
  if (!(amount > 0) && gross > 0) amount = gross - dedSum(deds);
  return { date: validDate(v('date')) ? v('date') : T, amount: r2(amount), gross: gross > 0 ? r2(gross) : 0, deds, note: v('note').trim() };
}
document.addEventListener('input', ev => {
  const f = ev.target.closest && ev.target.closest('[data-paycheck]'); if (!f) return;
  if (ev.target.name === 'amount') { if (ev.target.value) ev.target.dataset.manual = '1'; else delete ev.target.dataset.manual; }
  payCalc(f);
});
function savePaycheck(f, existing) {
  const pc = readPaycheck(f);
  if (!(pc.amount > 0)) { toast('Enter take-home or gross pay'); return false; }
  const was = isSetUp(S);
  if (existing) Object.assign(existing, pc); else S.paychecks.push({ id: uid(), ...pc });
  if (!was && isSetUp(S)) S.started = S.started || T;
  persist(); render(); toast(`${existing ? 'Saved' : 'Added'} ${M(pc.amount)} paycheck · ${M(pensionOf(S, pc))} to pension`);
}
function editPaycheck(id) {
  const p = S.paychecks.find(x => x.id === id); if (!p) return;
  sheet({ title: 'Paycheck', body: paycheckFields(p), onOpen: f => { payCalc(nm(f, 'amount').closest('[data-paycheck]')); focusIn(f, '[name=amount]'); }, onSave: f => savePaycheck(f, p),
    onDelete: () => { const i = S.paychecks.indexOf(p); S.paychecks.splice(i, 1); persist(); render(); toast('Paycheck deleted', () => S.paychecks.splice(i, 0, p)); } });
}
/** The one + button: a purchase, extra income (from who, how much), or a paycheck. */
function addSheet(mode = 'spent') {
  const tabs = { spent: 'Purchase', extra: 'Extra income', paid: 'Paycheck' };
  const focusFor = m => `[data-pane="${m}"] ${m === 'spent' ? '[name=note]' : m === 'paid' ? '[name=amount]' : '[name=xFrom]'}`;
  const froms = [...new Set((S.incomes || []).map(i => i.from).filter(Boolean))].slice(-8);
  const body = `<div class="seg wide" role="tablist">${Object.entries(tabs).map(([k, l]) => `<button type="button" data-tab="${k}" aria-pressed="${k === mode}">${l}</button>`).join('')}</div>
    <div data-pane="spent">${spendForm('sheetAdd', true).replace(/^<form[^>]*>|<\/form>$/g, '')}</div>
    <div data-pane="extra"><div class="fields sf-grid">
      <label class="field"><span>From who</span><input name="xFrom" type="text" list="fromList" placeholder="e.g. a friend, Venmo, side job"></label>
      <label class="field"><span>How much</span><span class="money"><span>$</span><input name="xAmt" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00"></span></label>
      <label class="field"><span>What for (optional)</span><input name="xName" type="text" placeholder="e.g. half of groceries"></label>
      ${dateField('xDate', 'Date', T)}</div>
      <datalist id="fromList">${froms.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      <p class="hint">Adds to what's left this pay period. Your paychecks and their average don't change.</p></div>
    <div data-pane="paid">${paycheckFields(null)}</div>`;
  const form = sheet({ title: 'Add', action: 'Add', body,
    onOpen: f => {
      const show = m => { mode = m; $$('[data-tab]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === m)); $$('[data-pane]', f).forEach(d => { d.hidden = d.dataset.pane !== m; }); };
      f.addEventListener('click', ev => { const t = ev.target.closest('[data-tab]'); if (t) { show(t.dataset.tab); focusIn(f, focusFor(t.dataset.tab)); } });
      show(mode); focusIn(f, focusFor(mode));
    },
    onSave: f => {
      const pane = f.querySelector(`[data-pane="${mode}"]`);
      if (mode === 'spent') return addSpend(pane);
      if (mode === 'paid') return savePaycheck(pane);
      const a = parseFloat(f.elements.xAmt.value), from = f.elements.xFrom.value.trim();
      if (!(a > 0)) { toast('Type how much'); f.elements.xAmt.focus(); return false; }
      if (!from) { toast('Who was it from?'); f.elements.xFrom.focus(); return false; }
      const x = { id: uid(), date: validDate(f.elements.xDate.value) ? f.elements.xDate.value : T, amount: r2(a), from, name: f.elements.xName.value.trim() };
      S.incomes.push(x); persist(); render(); toast(`+${M(a)} from ${from}`, () => { S.incomes = S.incomes.filter(y => y.id !== x.id); });
    } });
  return form;
}
/** Paste the check history table from the payroll site; every check is added at once. */
function pastePay() {
  const summary = found => {
    const fresh = found.filter(p => !S.paychecks.some(x => x.date === p.date));
    if (!found.length) return 'Paste the table and the checks show up here.';
    const avg = payInfo({ ...S, paychecks: S.paychecks.concat(fresh) }).amount;
    return fresh.length ? `<b>${plural(fresh.length, 'paycheck')}</b> · ${shortDate(fresh[0].date)}–${shortDate(fresh[fresh.length - 1].date)}${fresh.length < found.length ? ` · ${found.length - fresh.length} already added` : ''}<br>New average: <b>${M(avg)}</b>` : 'All of these are already added.';
  };
  sheet({ title: 'Paste pay history', action: 'Add', body: `<p class="sheet-msg">On your payroll site, select the check list, copy, and paste. Date, gross and take-home are read; pension uses your usual amounts.</p>
    <textarea name="paste" rows="6" placeholder="12-04-2026   63.50   2,273.59   1,452.69 …"></textarea><p class="hint" data-sum>${summary([])}</p>`,
    onOpen: f => { f.paste.addEventListener('input', () => { f.querySelector('[data-sum]').innerHTML = summary(parsePayTable(f.paste.value)); }); f.paste.focus(); },
    onSave: f => {
      const fresh = parsePayTable(f.paste.value).filter(p => !S.paychecks.some(x => x.date === p.date));
      if (!fresh.length) { toast('No new paychecks found'); return false; }
      for (const p of fresh) S.paychecks.push({ id: uid(), ...p, deds: {}, note: '' });
      if (isSetUp(S)) S.started = S.started || T;
      persist(); render(); toast(`Added ${plural(fresh.length, 'paycheck')}`);
    } });
}

/* ---------- inline settings fields ---------- */
document.addEventListener('input', ev => {
  const el = ev.target; if (!el.dataset || !el.dataset.bind || el.tagName === 'SELECT') return;
  S[el.dataset.bind] = el.hasAttribute('data-num') ? (parseFloat(el.value) || 0) : el.value; persist();
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'impFile') { const f = el.files[0]; if (f) f.text().then(importText); return; }
  if (el.dataset && el.dataset.bind && el.tagName === 'SELECT') { S[el.dataset.bind] = el.value; persist(); render(); }
});

/* ---------- taps ---------- */
document.addEventListener('click', ev => {
  const r = ev.target.closest('[data-edit]'); if (!r || ev.target.closest('[data-act]') && ev.target.closest('[data-act]') !== r) return;
  const { edit, id } = r.dataset;
  if (edit === 'spend') editSpend(id); else if (edit === 'pc') editPaycheck(id); else editItem(edit, id);
});
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const { act, v, id } = el.dataset;
  if (NEW[act]) { const [kind, x] = NEW[act](); return editItem(kind, null, x); }
  switch (act) {
    case 'nav': if (v === 'settings') S.prev = S.view; S.view = v; persist(false); render(); window.scrollTo(0, 0); return;
    case 'add': addSheet(); return;
    case 'addPay': addSheet('paid'); return;
    case 'explain': explainSheet(); return;
    case 'pushOn': pushOn(); return;
    case 'pushOff': pushOff(); return;
    case 'newPassword': newPasswordSheet(); return;
    case 'setName': sheet({ title: 'Name on your checks', body: `<div class="fields">${textField('name', 'Your name', S.name || '', 'First name or nickname')}</div>`, onOpen: f => focusIn(f, 'input'),
      onSave: f => { S.name = f.name.value.trim().slice(0, 40); persist(); render(); } }); return;
    case 'range': S.range = v; persist(false); render(); return;
    case 'ledgerMode': S.ledgerMode = v; ledgerStep = 0; persist(false); render(); return;
    case 'ledgerStep': ledgerStep = Math.min(0, Math.max(-24, ledgerStep + +v)); render(); return;
    case 'cat': catSheet(v); return;
    case 'again': {
      const r = regulars(S.spends, T).find(x => x.note === el.dataset.note); if (!r) return;
      const s = { id: uid(), date: T, amount: r.amount, cat: r.cat, via: defaultVia(S), note: r.note, at: Date.now() };
      closeSheet(); logSpend(s); return;
    }
    case 'pastePay': pastePay(); return;
    case 'addToInv': {
      const inv = S.investments.find(x => x.id === id); if (!inv) return;
      sheet({ title: `Add to ${esc(inv.name)}`, action: 'Add', body: `<p class="sheet-msg">Now ${M(+inv.balance || 0)}. What you put in is added to the balance and the graph.</p><div class="fields">${moneyField('v', 'Amount added', '', true)}${dateField('d', 'Date', T)}</div>`,
        onOpen: f => focusIn(f, '[name=v]'),
        onSave: f => {
          const a = parseFloat(f.v.value); if (!(a > 0)) { toast('Type an amount'); return false; }
          const d = validDate(f.d.value) && f.d.value <= T ? f.d.value : T, was = clone(inv);
          if (!(inv.history || []).length && +inv.balance > 0) recordBalance(inv, addDays(d, -1));   // start the line from the old balance
          addToBalance(inv, a, d); inv.updatedAt = Date.now();
          persist(); render(); toast(`+${M(a)} to ${inv.name} · now ${M(+inv.balance)}`, () => Object.assign(inv, was));
        } });
      return;
    }
    case 'payCard': payCardSheet(id); return;
    case 'billAmount': billAmountSheet(id, v); return;
    case 'aheadYears': S.aheadYears = +v; persist(false); render(); return;
    case 'addBucketAhead': { const a = S.accounts.find(x => x.id === 'acct-ally') || S.accounts.find(x => Array.isArray(x.buckets)); if (a) editBucket(a.id, null); return; }
    case 'addBucket': editBucket(id, null); return;
    case 'bucket': editBucket(id, el.dataset.b); return;
    case 'pensionUsual': pensionUsualSheet(); return;
    case 'pensionBefore': numberSheet('Contributed before', S.pensionBefore || '', n => { S.pensionBefore = n; }, 'Pension you paid in before your first paycheck in the app. Check your PERS statement.'); return;
    case 'calMove': S.calMonth = monthStart(S.calMonth, +v); persist(false); render(); return;
    case 'calToday': S.calMonth = monthStart(T); S.calDay = T; persist(false); render(); return;
    case 'calPick': S.calDay = v; if (v.slice(0, 7) !== S.calMonth.slice(0, 7)) S.calMonth = monthStart(v); persist(false); render(); return;
    case 'theme': theme = v; ls.set(LOOK_KEY, theme); applyLook(); render(); return;
    case 'exportJson': download(`my-money-backup-${T}.json`, JSON.stringify(S, null, 2), 'application/json'); S.lastBackup = T; persist(false); render(); return;
    case 'exportCsv': download(`my-money-purchases-${T}.csv`, csv([['Date', 'Category', 'What', 'Amount'], ...S.spends.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(s => [s.date, SPEND_CATS[s.cat] || 'Other', s.note || '', s.amount])]), 'text/csv'); return;
    case 'copyJson': try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { const t = $('#impText'); t.value = JSON.stringify(S); t.select(); toast('Copy the selected text'); } return;
    case 'importText': importText($('#impText').value); return;
    case 'reset': {
      const inAcct = signedIn();
      if (!await confirmSheet(inAcct ? 'Sign out and erase what’s on this device? Your account keeps its copy.' : 'Erase everything on this device? Download a backup first.', 'Erase')) return;
      if (inAcct) await signOut();   // first, so the empty copy is never synced over your account's
      S = defaultState(); seedPaychecks(S); persist(); render(); toast(inAcct ? 'Signed out and erased this device' : 'Started over'); return;
    }
    case 'syncNow': syncNow(); return;
    case 'restoreBefore': if (!await confirmSheet('Add back everything this device had before you signed in? Nothing in your account is removed.', 'Add it back')) return; toast(restoreBeforeSignIn() ? 'Added back and syncing' : 'Nothing to add back'); return;
    case 'signOut': await signOut(); toast('Signed out. Your data is safe in your account.'); return;
    case 'adminReload': case 'adminCopy': case 'adminCsv': case 'adminMail': adminAction(act); return;
  }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && todayISO() !== T) render(); });
let lastW = innerWidth; addEventListener('resize', () => { if (Math.abs(innerWidth - lastW) > 30) { lastW = innerWidth; render(); } });

/* start-up is at the end of sync.js, which is bundled right after this file */
