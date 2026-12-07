/* ===== My Money UI: pages, editing, storage. All math is in engine.js ===== */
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

/* ---------- state & storage ---------- */
const readJSON = k => { try { return JSON.parse(ls.get(k)); } catch (e) { return null; } };
let S = load(readJSON(KEY)) || load(readJSON(OLD_KEY)) || defaultState();
let T = todayISO(), saveTimer, qCat = S.lastCat || 'groceries';
if (seedPaychecks(S)) { if (!S.started && isSetUp(S)) S.started = T; ls.set(KEY, JSON.stringify(S)); }
/** Save locally. `edit` = false for view-only changes (page, tab, month) so they never overwrite newer data from another device. */
function persist(edit = true) {
  if (edit) { S.updatedAt = Date.now(); if (typeof Sync !== 'undefined') Sync.later(); }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { const ok = ls.set(KEY, JSON.stringify(S)); if (!ok || typeof Sync === 'undefined' || !Sync.on()) $('#saved').textContent = ok ? 'Saved on this device' : 'Not saved: this browser blocks storage. Download a backup.'; }, 200);
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.remove('act'); el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }
/** One net-worth point per day, refreshed whenever a balance or debt changes. */
function snapshot() {
  const w = worth(S); if (!w.have && !w.owe) return;
  S.snapshots = S.snapshots.filter(s => s.date !== T).concat({ date: T, cash: r2(w.cash), invested: r2(w.invested), owe: r2(w.owe), net: r2(w.net) }).sort((a, b) => a.date < b.date ? -1 : 1);
}

/* ---------- icons & pages ---------- */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${d}</svg>`;
const IC = {
  spending: svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>'),
  income: svg('<path d="M12 2v20M5 9l7-7 7 7"/><path d="M4 22h16"/>'),
  calendar: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>'),
  bills: svg('<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>'),
  debt: svg('<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'),
  invest: svg('<path d="M3 17 9 11l4 4 8-8M15 7h6v6"/>'),
  goals: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>'),
  accounts: svg('<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  pay: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  stash: svg('<path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/>'),
  warn: svg('<path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
/* Four tabs. Old page names (from saved state or links) land on the tab that now holds them. */
const NAV = { today: 'Today', pay: 'Pay', bills: 'Bills', stash: 'Stash' };
const ALIAS = { spending: 'today', income: 'pay', calendar: 'bills', debt: 'bills', invest: 'stash', goals: 'stash', accounts: 'stash' };
const TITLES = { today: 'Today', pay: 'Pay', bills: 'Bills', stash: 'Stash', settings: 'Settings' };
const TYPE_LABEL = { pay: 'Paycheck', bill: 'Bill', debt: 'Loan payment', card: 'Card due', invest: 'Investing', goal: 'To goals' };
const opts = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(typeof l === 'object' ? l.label : l)}</option>`).join('');
const moneyIn = (bind, v, label = '') => `<span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" ${label ? `aria-label="${esc(label)}"` : ''} data-bind="${bind}" data-num value="${v ?? 0}"></span>`;
const field = (label, inner, cls = '') => `<label class="field ${cls}">${label}${inner}</label>`;
const dateIn = (bind, v, label) => `<input type="date" data-bind="${bind}" value="${v || ''}" ${label ? `aria-label="${esc(label)}"` : ''}>`;
const del = (act, id, name) => `<button class="icon-btn danger" data-act="${act}" data-id="${id}" aria-label="Delete ${esc(name)}">${IC.x}</button>`;

/* ---------- rendering ---------- */
const part = (title, html) => `<h2 class="part">${title}</h2>${html}`;
const VIEWS = {
  today: vSpending, pay: vIncome, settings: vSettings,
  bills: () => vCalendar() + part('Bills', vBills()) + part('Cards & loans', vDebt()),
  stash: () => vAccounts() + part('Goals', vGoals()) + part('Investing', vInvest()),
};
const UPDATES = {
  today: updSpending, pay: updIncome,
  bills: () => { updCalendar(); updBills(); updDebt(); },
  stash: () => { updAccounts(); updGoals(); updInvest(); },
};
function render() {
  T = todayISO();
  if (ALIAS[S.view]) S.view = ALIAS[S.view];
  if (!VIEWS[S.view]) S.view = 'today';
  const tab = k => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${NAV[k]}</span></button>`;
  const plus = `<button class="nav-add" data-act="addSpend" aria-label="Add">${IC.plus}</button>`;
  $('#nav').innerHTML = `<button class="btn primary side-add" data-act="addSpend">${IC.plus}Add</button>` + Object.keys(NAV).map(tab).join('');
  $('#bnav').innerHTML = tab('today') + tab('pay') + plus + tab('bills') + tab('stash');
  $('#topbar').innerHTML = `<h1>${TITLES[S.view]}</h1><button class="icon-btn gear" data-act="nav" data-v="settings" aria-label="Settings" ${S.view === 'settings' ? 'aria-current="page"' : ''}>${IC.settings}</button>`;
  $('#view').innerHTML = VIEWS[S.view]();
  update();
}
function update() { (UPDATES[S.view] || (() => {}))(); }

/* ---------- shared pieces ---------- */
const dedSum = deds => Object.values(deds || {}).reduce((t, v) => t + (+v || 0), 0);
function paycheckFields(p, withDeds) {
  const deds = p ? (p.deds || {}) : usualDeds(S), prefilled = !p && Object.keys(deds).length;
  const calc = p && +p.gross > 0 && Math.abs(+p.gross - dedSum(p.deds) - +p.amount) < 0.01;   // take-home came from gross − deductions
  const money = (name, v, ph = '0.00', extra = '') => `<span class="money-in"><span>$</span><input name="${name}" type="number" step="0.01" min="0" inputmode="decimal" placeholder="${ph}" value="${v ?? ''}" ${extra}></span>`;
  const groups = Object.entries(DED_GROUPS).map(([g, label]) => {
    const ts = S.deductionTypes.filter(t => t.group === g);
    return ts.length ? `<div class="ded-group"><p class="ded-group-name">${label}</p><div class="ded-grid">${ts.map(t => `<label class="ded"><span>${esc(t.name)}</span>${money('ded-' + t.id, deds[t.id])}</label>`).join('')}</div></div>` : '';
  }).join('');
  return `<div class="paycheck-form">
      <label class="field big-field">Take-home (what landed)${money('amount', p ? p.amount : '', '0.00', (p && !calc ? 'data-manual="1" ' : '') + 'class="big-num"')}</label>
      ${field('Date', `<input name="date" type="date" value="${p ? p.date : T}">`)}</div>
    ${withDeds ? `<details class="ded-box"${p && +p.gross ? ' open' : ''}><summary>Paystub details <span class="muted small">gross & deductions${prefilled ? ', usual amounts filled in' : ''}</span></summary>
      ${field('Gross pay', money('gross', p && +p.gross ? p.gross : '', 'from your paystub'))}
      ${groups}<p class="small" data-ded-check></p>
      ${field('Note', `<input name="note" type="text" placeholder="e.g. overtime" value="${esc(p?.note || '')}">`)}</details>`
      : `<input type="hidden" name="note" value="${esc(p?.note || '')}">`}`;
}
function paycheckForm(withDeds = true) {
  return `<form class="stack pay-add" id="payAdd" autocomplete="off">${paycheckFields(null, withDeds)}<div><button class="btn primary" type="submit">Add paycheck</button></div></form>`;
}
/** Keep take-home = gross − deductions while you type (unless you typed take-home yourself), and show the check. */
function payCalc(f) {
  if (!f || !f.amount) return;
  const tot = S.deductionTypes.reduce((t, x) => t + (parseFloat(f['ded-' + x.id]?.value) || 0), 0);
  const gross = parseFloat(f.gross?.value) || 0, net = f.amount;
  if (gross > 0 && !net.dataset.manual) net.value = (gross - tot).toFixed(2);
  const out = f.querySelector('[data-ded-check]'); if (!out) return;
  const diff = gross > 0 && net.value !== '' ? gross - tot - parseFloat(net.value) : 0;
  out.innerHTML = tot || gross ? `Deductions <b>${M(tot)}</b>${gross > 0 ? ` · gross − deductions = <b>${M(gross - tot)}</b>` : ''}${Math.abs(diff) > 0.009 ? ` · <span class="warn">take-home is ${M(Math.abs(diff))} ${diff > 0 ? 'less than that. A deduction may be missing.' : 'more than that. A deduction may be too high.'}</span>` : ''}` : '';
}
function readPaycheck(f) {
  const gross = parseFloat(f.gross?.value) || 0, deds = {};
  for (const t of S.deductionTypes) { const v = parseFloat(f['ded-' + t.id]?.value); if (v > 0) deds[t.id] = r2(v); }
  let amount = parseFloat(f.amount.value);
  if (!(amount > 0) && gross > 0) amount = gross - dedSum(deds);
  return { date: validDate(f.date.value) ? f.date.value : T, amount: r2(amount), gross: gross > 0 ? r2(gross) : 0, deds, note: f.note.value.trim() };
}
const freqWord = f => ({ weekly: 'every week', biweekly: 'every 2 weeks', semimonthly: 'twice a month (15th & last day)', monthly: 'once a month' }[f] || '');
function purchaseForm(id, inModal) {
  return `<form class="quick" id="${id}" autocomplete="off">
    <div class="quick-row">
      <span class="money-in big-in"><span>$</span><input name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00" aria-label="Amount spent"></span>
      <input name="note" type="text" placeholder="What was it?" aria-label="What was it">
      <span class="money-in back-in" title="Paid back to you"><span>↩$</span><input name="back" type="number" step="0.01" min="0" inputmode="decimal" placeholder="${esc(payer())} paid" aria-label="Paid back by ${esc(payer())}"></span>
      <input name="date" type="date" value="${T}" aria-label="Date">
      ${inModal ? '' : '<button class="btn primary" type="submit">Add</button>'}</div>
    <div class="chips" role="group" aria-label="Category">${Object.entries(SPEND_CATS).map(([k, l]) => `<button type="button" data-act="qcat" data-v="${k}" aria-pressed="${qCat === k}">${l}</button>`).join('')}</div>
    ${inModal ? '<div class="btn-row end"><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Add</button></div>' : ''}</form>`;
}
const payer = () => S.payer || 'Sidney';
const backOf = (form, amt) => Math.min(amt, Math.max(0, parseFloat(form.back?.value) || 0));
function addPurchase(form) {
  const amt = parseFloat(form.amount.value), date = form.date.value;
  if (!(amt > 0)) { toast('Type an amount first'); form.amount.focus(); return false; }
  const back = backOf(form, amt);
  S.spends.push({ id: uid(), date: validDate(date) ? date : T, amount: r2(amt), ...(back ? { back: r2(back) } : {}), cat: qCat, note: form.note.value.trim(), at: Date.now() });
  S.lastCat = qCat; persist();
  toast(`Added ${M(amt - back)}${back ? ` (${M(amt)} − ${M(back)} from ${payer()})` : ''} · ${SPEND_CATS[qCat]}`);
  return true;
}
function spendRow(s) {
  return `<div class="spend tap" data-edit="spend" data-id="${s.id}" role="button" tabindex="0"><span class="tag">${SPEND_CATS[s.cat] || 'Other'}</span><span class="spend-note">${esc(s.note) || '<span class="muted">—</span>'}${+s.back ? ` <span class="small pos">↩ ${M(+s.back)} ${esc(payer())}</span>` : ''}</span>
    <b>${M(yourShare(s))}${+s.back ? `<small class="back"> of ${M(+s.amount)}</small>` : ''}</b><span class="chev" aria-hidden="true">›</span></div>`;
}

/* ---------- Spending ---------- */
const RANGES = { month: 'This month', last: 'Last month', period: 'This pay period', d90: 'Last 90 days' };
function rangeDates() {
  if (S.range === 'last') return [monthStart(T, -1), monthStart(T)];
  if (S.range === 'period') { const p = payPeriod(payInfo(S), T); return [p.start, p.next]; }
  if (S.range === 'd90') return [addDays(T, -89), addDays(T, 1)];
  return [monthStart(T), monthStart(T, 1)];
}
function vSpending() {
  if (!RANGES[S.range]) S.range = 'month';
  const hero = isSetUp(S) ? `<section class="panel hero">
      <p class="eyebrow">Safe to spend today</p><p class="big" id="safe"></p><p class="sub" id="safeSub"></p>
      <div class="chart burn" id="burn" role="img"></div>
      <p class="small" id="meterTxt"></p>
      <details><summary class="small">Breakdown</summary><div id="how"></div></details></section>`
    : `<section class="panel stack"><h2>What’s safe to spend each day</h2>
      <p class="muted">${payInfo(S).list.length === 1 ? 'Add one more paycheck to set your pay schedule.' : 'Add your last couple of paychecks to start.'}</p>
      <div class="btn-row"><button class="btn primary" data-act="pastePay">Paste pay history</button><button class="btn" data-act="addPay">Add one paycheck</button></div></section>`;
  return `${hero}
    <section class="panel quick-type">
      <form id="typeAdd" autocomplete="off"><div class="type-row">
        <input name="q" type="text" inputmode="text" enterkeyhint="done" placeholder="Type it: 23 chipotle · 200 costco half" aria-label="What did you spend?">
        <button class="btn primary" type="submit">Add</button></div>
        <div class="type-preview" id="typePreview"></div></form>
      <div class="regulars" id="regulars"></div></section>
    <section class="panel"><div class="panel-head"><h2>Last 14 days</h2><p class="small muted" id="daysNote"></p></div><div class="chart days-chart" id="daysChart"></div></section>
    <div class="seg" role="group" aria-label="Time range">${Object.entries(RANGES).map(([k, l]) => `<button data-act="range" data-v="${k}" aria-pressed="${S.range === k}">${l}</button>`).join('')}</div>
    <section class="panel"><div class="panel-head"><h2>Purchases</h2></div><div id="spList"></div></section>
    <section class="panel"><div class="panel-head"><h2>By category</h2><button class="btn sm" data-act="toggleLimits">${S.editLimits ? 'Done' : 'Limits'}</button></div>
      <div class="stats" id="spStats"></div><div class="bars" id="catBars"></div></section>`;
}
/* ---------- charts (plain SVG, sized to the screen) ---------- */
const svgEl = (w, h, inner) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;
function tipAt(box, html, x) {
  let t = box.querySelector('.tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; box.appendChild(t); }
  t.innerHTML = html; t.style.display = 'block';
  const w = t.offsetWidth; t.style.left = Math.max(0, Math.min(box.clientWidth - w, x - w / 2)) + 'px';
}
const hideTip = box => { const t = box.querySelector('.tip'); if (t) t.style.display = 'none'; };
/** Pay-period burn-down: gold = what you've spent so far, dashed = an even pace to payday. */
function drawBurn(box, bd) {
  if (!box) return;
  const W = Math.max(260, box.clientWidth || 320), H = 128, L = 4, R = 4, Tp = 18, B = 20;
  const max = Math.max(bd.total, ...bd.days.map(d => d.spent), 1);
  const x = i => L + (W - L - R) * (bd.n <= 1 ? 0 : i / (bd.n - 1)), y = v => Tp + (H - Tp - B) * (1 - v / max);
  const pts = bd.days.map((d, i) => `${x(i).toFixed(1)},${y(d.spent).toFixed(1)}`);
  const last = bd.days.length - 1, over = bd.ahead < 0;
  const area = pts.length ? `M${x(0)},${y(0)} L${pts.join(' L')} L${x(last)},${y(0)}Z` : '';
  box.innerHTML = svgEl(W, H, `
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="axis"/>
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(bd.n - 1)}" y2="${y(bd.total)}" class="pace"/>
    <text x="${W - R}" y="${y(bd.total) - 6}" text-anchor="end" class="lbl">Even pace · ${M0(bd.total)}</text>
    ${area ? `<path d="${area}" class="spent-area${over ? ' over' : ''}"/><polyline points="${pts.join(' ')}" class="spent-line${over ? ' over' : ''}"/>
    <circle cx="${x(last)}" cy="${y(bd.days[last].spent)}" r="5" class="spent-dot${over ? ' over' : ''}"/>` : ''}
    <text x="${L}" y="${H - 4}" class="lbl">${shortDate(bd.start)}</text>
    <text x="${W - R}" y="${H - 4}" text-anchor="end" class="lbl">Payday ${shortDate(addDays(bd.end, 1))}</text>
    <line class="cross" x1="0" x2="0" y1="${Tp - 6}" y2="${y(0)}" style="display:none"/>`);
  box.setAttribute('aria-label', `Spent ${M(bd.days[last]?.spent || 0)} so far this pay period; an even pace would be ${M(bd.days[last]?.pace || 0)}.`);
  const cross = box.querySelector('.cross');
  box.onpointermove = ev => {
    const r = box.getBoundingClientRect(), i = Math.max(0, Math.min(last, Math.round((ev.clientX - r.left - L) / (W - L - R) * (bd.n - 1))));
    const d = bd.days[i]; if (!d) return;
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.style.display = '';
    tipAt(box, `<b>${M(d.spent)}</b> spent by ${shortDate(d.date)}<br><span class="muted">Even pace ${M(d.pace)}</span>`, x(i));
  };
  box.onpointerleave = () => { cross.style.display = 'none'; hideTip(box); };
}
/** Last 14 days as bars, with your daily amount as a line. */
function drawDays(box, days, perDay) {
  if (!box) return;
  const W = Math.max(260, box.clientWidth || 320), H = 120, B = 18, Tp = 8, gap = 4;
  const max = Math.max(perDay * 1.3, ...days.map(d => d.total), 1), bw = (W - gap * (days.length - 1)) / days.length;
  const y = v => Tp + (H - Tp - B) * (1 - v / max);
  box.innerHTML = svgEl(W, H, days.map((d, i) => {
    const x = i * (bw + gap), h = Math.max(d.total ? 2 : 0, y(0) - y(d.total)), r = Math.min(4, bw / 2, h);
    return `<g class="bar-hit" data-i="${i}"><rect x="${x}" y="${Tp}" width="${bw}" height="${H - Tp - B}" fill="transparent"/>
      ${h ? `<path d="M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + bw - r} Q${x + bw},${y(0) - h} ${x + bw},${y(0) - h + r} V${y(0)}Z" class="day-bar${perDay && d.total > perDay ? ' over' : ''}"/>` : ''}
      <text x="${x + bw / 2}" y="${H - 4}" text-anchor="middle" class="lbl${d.date === T ? ' strong' : ''}">${fmt(d.date, { weekday: 'narrow' })}</text></g>`;
  }).join('') + `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="axis"/>` + (perDay ? `<line x1="0" x2="${W}" y1="${y(perDay)}" y2="${y(perDay)}" class="pace"/>` : ''));
  const note = $('#daysNote'); if (note) note.textContent = perDay ? `Line = ${M0(perDay)}/day` : '';
  box.onpointermove = ev => {
    const g = ev.target.closest('.bar-hit'); if (!g) return hideTip(box);
    const d = days[+g.dataset.i]; tipAt(box, `<b>${M(d.total)}</b> ${dayName(d.date)}`, +g.dataset.i * (bw + gap) + bw / 2);
  };
  box.onpointerleave = () => hideTip(box);
}

/* ---------- typed quick add ---------- */
function typePreview() {
  const f = $('#typeAdd'), out = $('#typePreview'); if (!f || !out) return;
  const q = parseQuick(f.q.value, S.spends, payer());
  out.innerHTML = !q ? '' : `<span class="pv-amt">${M(q.amount - q.back)}</span> ${q.note ? `<b>${esc(q.note)}</b>` : ''}
    <select name="cat" aria-label="Category">${opts(SPEND_CATS, q.cat)}</select>
    ${q.back ? `<span class="pos small">↩ ${M(q.back)} ${esc(payer())}</span>` : ''}`;
}
function addTyped(f) {
  const q = parseQuick(f.q.value, S.spends, payer());
  if (!q) { toast('Start with an amount, like 23 chipotle'); return; }
  q.cat = f.cat?.value || q.cat;
  const s = { id: uid(), date: T, amount: q.amount, ...(q.back ? { back: q.back } : {}), cat: q.cat, note: q.note, at: Date.now() };
  S.spends.push(s); S.lastCat = q.cat; persist();
  f.q.value = ''; render();
  undoToast(`Added ${M(q.amount - q.back)} · ${q.note || SPEND_CATS[q.cat]}`, s.id);
}
function undoToast(text, id) {
  const el = $('#toast'); el.innerHTML = `${esc(text)} <button class="undo" type="button">Undo</button>`; el.classList.add('show', 'act');
  el.querySelector('.undo').onclick = () => { S.spends = S.spends.filter(x => x.id !== id); persist(); render(); el.classList.remove('show', 'act'); };
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show', 'act'), 4500);
}
document.addEventListener('input', ev => { if (ev.target.closest && ev.target.closest('#typeAdd') && ev.target.name === 'q') typePreview(); });
document.addEventListener('submit', ev => { if (ev.target.id === 'typeAdd') { ev.preventDefault(); addTyped(ev.target); } });

function updSpending() {
  const T0 = T;
  if (isSetUp(S) && $('#safe')) {
    const b = budget(S, T0), p = b.period;
    const safe = $('#safe'); safe.textContent = M(b.safeToday); safe.classList.toggle('neg', b.safeToday < -0.005);
    $('#safeSub').innerHTML = b.spendableNow <= 0 ? `<span class="neg">Bills and savings use your whole paycheck.</span>`
      : b.left >= 0 ? `<b>${M(b.left)}</b> left · payday ${dayName(p.next)}`
      : `<span class="neg">You’re ${M(-b.left)} over for this pay period.</span> Payday is ${dayName(p.next)}.`;
    const bd = burnDown(S, T0);
    drawBurn($('#burn'), bd);
    $('#meterTxt').innerHTML = `${M(b.spent)} of ${M(Math.max(0, b.thisPeriod))} spent · <b class="${bd.ahead < 0 ? 'neg' : 'pos'}">${M(Math.abs(bd.ahead))} ${bd.ahead < 0 ? 'over' : 'under'} pace</b>`;
    $('#how').innerHTML = [[b.payIsActual ? 'This paycheck' : 'Average paycheck', b.payNow], ['Bills', -b.perCheck.bills], ['Debt payments', -b.perCheck.debt], ['Investing (from checking)', -b.perCheck.invest], ['Goals', -b.perCheck.goals]]
      .map(([l, v]) => `<div class="kv"><span>${l}</span><b>${v < 0 ? '−' + M(-v) : M(v)}</b></div>`).join('')
      + `<div class="kv total"><span>To spend</span><b>${M(b.spendableNow)}</b></div>`
      + (b.partial < 1 ? `<div class="kv"><span>Started mid-period (${Math.round(b.partial * p.days)} of ${p.days} days)</span><b>${M(b.thisPeriod)}</b></div>` : '')
      + `<div class="kv"><span>Spent before today</span><b>${b.spent - b.spentToday > 0.005 ? '−' + M(b.spent - b.spentToday) : M(0)}</b></div>
         <div class="kv"><span>Per day, after today’s purchases</span><b>${M(b.safeToday)}</b></div>`;
  }
  drawDays($('#daysChart'), dailyTotals(S, T0, 14), isSetUp(S) ? Math.max(0, budget(S, T0).perDay) : 0);
  $('#regulars').innerHTML = regulars(S.spends, T0).map(r => `<button class="chip-reg" data-act="again" data-note="${esc(r.note)}"><b>${esc(r.note)}</b> ${M(r.amount)}</button>`).join('');
  typePreview();
  const [from, to] = rangeDates(), sp = spendingBetween(S, from, to), isMonth = S.range === 'month';
  $('#spStats').innerHTML = `<div class="stat"><span>Spent</span><b>${M(sp.total)}</b><small>${shortDate(from)} – ${shortDate(addDays(to, -1))}</small></div>
    <div class="stat"><span>Per day</span><b>${M(sp.perDay)}</b></div><div class="stat"><span>Purchases</span><b>${sp.list.length}</b></div>`;
  if (S.editLimits) {
    $('#catBars').innerHTML = `<p class="small muted">Per month. 0 means no limit.</p>` + Object.entries(SPEND_CATS).map(([c, l]) => `<div class="bar-row"><span>${l}</span>${moneyIn('limit.' + c, S.limits[c] || 0, l + ' monthly limit')}<span></span></div>`).join('');
  } else {
    const cats = Object.keys(SPEND_CATS).map(c => [c, sp.byCat[c] || 0, isMonth ? +S.limits[c] || 0 : 0]).filter(([, v, lim]) => v > 0 || lim > 0).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...cats.map(([, v, lim]) => Math.max(v, lim)));
    $('#catBars').innerHTML = cats.map(([c, v, lim]) => {
      const over = lim > 0 && v > lim;
      return `<div class="bar-row"><span>${SPEND_CATS[c]}</span><div class="bar" title="${lim ? `${M(v)} of ${M(lim)}` : M(v)}"><div class="${over ? 'over' : ''}" style="width:${(lim ? Math.min(v, lim) / lim * 100 : v / max * 100)}%"></div></div>
        <b class="${over ? 'neg' : ''}">${M0(v)}${lim ? `<small> / ${M0(lim)}</small>` : ''}</b></div>`;
    }).join('') || '<p class="small muted">No purchases in this range yet.</p>';
  }
  const byDay = {};
  for (const s of sp.list.slice().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at)) (byDay[s.date] = byDay[s.date] || []).push(s);
  $('#spList').innerHTML = Object.entries(byDay).map(([d, list]) => `<div class="day-group"><div class="day-head"><span>${d === T0 ? 'Today' : dayName(d)}</span><b>${M(list.reduce((t, s) => t + +s.amount, 0))}</b></div>${list.map(spendRow).join('')}</div>`).join('')
    || '<p class="empty">Nothing logged yet.</p>';
}

/* ---------- Income ---------- */
function vIncome() {
  const info = payInfo(S), list = info.list.slice().reverse();
  const autoLabel = `Automatic${info.detected ? `: ${freqWord(info.detected)}` : ' (needs 2 paychecks)'}`;
  return `<section class="panel"><div class="stats" id="payStats"></div><p class="small" id="payNote"></p></section>
    <section class="panel" id="dedSummary"></section>
    <div class="grid g2">
      <section class="panel"><div class="panel-head"><h2>Pay settings</h2></div>
        <div class="fields">
          ${field('How often you’re paid', `<select data-bind="payFreq" data-rr>${opts({ auto: autoLabel, weekly: 'Every week', biweekly: 'Every 2 weeks', semimonthly: 'Twice a month (15th & last day)', monthly: 'Once a month' }, S.payFreq || 'auto')}</select>`)}
          ${field('Average uses', `<select data-bind="avgOver" data-rr>${opts({ all: 'Every paycheck', year: 'Last 12 months', 3: 'Last 3 paychecks', 12: 'Last 12 paychecks' }, String(S.avgOver || 'all'))}</select>`)}</div></section>
      <section class="panel"><div class="panel-head"><h2>Recent paychecks</h2><p>Line = average</p></div><div class="days pay-chart" id="payChart"></div></section></div>
    <section class="panel"><div class="panel-head"><h2>All paychecks</h2><button class="btn sm" data-act="pastePay">Paste pay history</button></div>
      ${list.map(p => `<div class="pay-row tap" data-edit="pc" data-id="${p.id}" role="button" tabindex="0">
        <span class="pay-date">${dayName(p.date)}${p.note ? ` <span class="tag">${esc(p.note)}</span>` : ''}</span>
        <span class="small muted">${+p.gross ? `Gross ${M(+p.gross)}` : ''}${dedSum(p.deds) ? ` · deductions −${M(dedSum(p.deds))}` : ''}</span>
        <b>${M(+p.amount)}</b>
        <span class="chev" aria-hidden="true">›</span></div>`).join('') || '<p class="empty">No paychecks yet.</p>'}</section>
    <section class="panel"><div class="panel-head"><h2>Your deductions</h2><button class="btn sm" data-act="addDed">+ Add deduction</button></div>
      <p class="small muted" style="margin-bottom:6px">New paychecks start with these amounts. Retirement goes to your Pension.</p>
      <div class="ded-row ded-head"><span>Deduction</span><span>Usual amount</span><span>Group</span><span></span></div>
      ${S.deductionTypes.map(t => `<div class="ded-row"><input type="text" aria-label="Deduction name" data-bind="ded.${t.id}.name" value="${esc(t.name)}">
        ${moneyIn(`ded.${t.id}.usual`, t.usual || 0, t.name + ' usual amount')}
        <select aria-label="Group" data-bind="ded.${t.id}.group" data-rr>${opts(DED_GROUPS, t.group)}</select>${del('delDed', t.id, t.name)}</div>`).join('') || '<p class="small muted">No deductions listed.</p>'}
      <p class="small" id="usualTotal"></p></section>`;
}
function updIncome() {
  const info = payInfo(S), ok = isSetUp(S);
  const next = ok ? paydays(info, addDays(T, 1), addDays(T, 40)).find(d => !info.last || d > info.last) : null;
  const perYear = PAY_FREQ[info.freq]?.perYear || 0;
  $('#payStats').innerHTML = `<div class="stat"><span>Average paycheck</span><b>${info.amount ? M(info.amount) : '—'}</b><small>${info.source === 'paychecks' ? `last ${plural(info.used, 'paycheck')}` : info.source === 'estimate' ? 'your earlier estimate' : 'add a paycheck'}</small></div>
    <div class="stat"><span>Lowest – highest</span><b>${info.used > 1 ? `${M0(info.min)} – ${M0(info.max)}` : '—'}</b></div>
    <div class="stat"><span>How often</span><b class="cap">${info.freq ? freqWord(info.freq) : '—'}</b><small>${info.freq && S.payFreq === 'auto' ? 'auto' : info.freq ? 'set by you' : 'needs 2 paychecks'}</small></div>
    <div class="stat"><span>Next paycheck</span><b>${next ? dayName(next) : '—'}</b><small>${next ? `about ${M0(info.amount)}` : ''}</small></div>
    <div class="stat"><span>About per month</span><b>${perYear ? M0(info.amount * perYear / 12) : '—'}</b></div>`;
  $('#payNote').innerHTML = info.source === 'estimate' ? `Using your earlier estimate (${M(info.amount)}) until you add paychecks.`
    : info.list.length === 1 && !info.freq ? 'Add one more paycheck to set your pay schedule.'
    : info.source === 'paychecks' ? '' : '';
  const ds = deductionSummary(S), box = $('#dedSummary');
  if (!ds) box.innerHTML = `<div class="panel-head"><h2>Where your gross pay goes</h2></div><p class="small muted">Add gross pay to a paycheck to see this.</p>`;
  else {
    const gross = ds.gross || ds.total + ds.net, parts = [['tax', ds.byGroup.tax || 0], ['health', ds.byGroup.health || 0], ['retirement', ds.byGroup.retirement || 0], ['other', ds.byGroup.other || 0], ['net', ds.net]];
    const pct = v => gross ? ` <small>${Math.round(v / gross * 1000) / 10}%</small>` : '';
    box.innerHTML = `<div class="panel-head"><h2>Where your gross pay goes</h2><p>Avg of ${plural(ds.count, 'paycheck')}</p></div>
      <div class="gross-bar">${parts.filter(([, v]) => v > 0).map(([k, v]) => `<div class="seg-${k}" style="flex-grow:${v}" title="${k === 'net' ? 'Take-home' : DED_GROUPS[k]}: ${M(v)}"></div>`).join('')}</div>
      <div class="stats">${ds.gross ? `<div class="stat"><span>Gross pay</span><b>${M(ds.gross)}</b></div>` : ''}
        ${parts.filter(([k, v]) => v > 0).map(([k, v]) => `<div class="stat key-${k}"><span>${k === 'net' ? 'Take-home' : DED_GROUPS[k]}</span><b>${M(v)}</b>${k === 'tax' && ds.taxRate ? `<small>${Math.round(ds.taxRate * 1000) / 10}% of gross</small>` : gross ? `<small>${Math.round(v / gross * 1000) / 10}% of gross</small>` : ''}</div>`).join('')}</div>
      <details><summary class="small">Details</summary>${ds.byType.filter(t => t.avg > 0).sort((a, b) => b.avg - a.avg).map(t => `<div class="kv"><span>${esc(t.name)} <span class="muted small">${DED_GROUPS[t.group]}</span></span><b>${M(t.avg)}</b></div>`).join('')}
        <div class="kv total"><span>All deductions</span><b>${M(ds.total)}</b></div></details>`;
  }
  payCalc($('#payAdd'));
  const ut = Object.values(usualDeds(S)).reduce((a, b) => a + b, 0); $('#usualTotal').innerHTML = `Total: <b>${M(ut)}</b> per paycheck`;
  const recent = info.list.slice(-12), top = Math.max(1, ...recent.map(p => +p.amount)) * 1.1;
  $('#payChart').style.gridTemplateColumns = `repeat(${Math.max(recent.length, 1)},1fr)`;
  $('#payChart').innerHTML = recent.length ? recent.map(p => `<div class="day" title="${dayName(p.date)}: ${M(+p.amount)}${p.note ? ' · ' + esc(p.note) : ''}"><div class="col"><div style="height:${p.amount / top * 100}%"></div></div><span>${fmt(p.date, { month: 'numeric', day: 'numeric' })}</span></div>`).join('')
    + `<i class="line" style="bottom:calc(18px + ${info.amount / top} * (100% - 18px))"></i>` : '<p class="small muted">Your paychecks will show here.</p>';
}

/* ---------- Calendar ---------- */
function vCalendar() {
  S.calMonth = validDate(S.calMonth) ? S.calMonth : monthStart(T);
  S.calDay = validDate(S.calDay) ? S.calDay : T;
  return `<section class="panel">
      <div class="cal-head"><button class="icon-btn" data-act="calMove" data-v="-1" aria-label="Previous month">‹</button><h2>${monthYear(S.calMonth)}</h2><button class="icon-btn" data-act="calMove" data-v="1" aria-label="Next month">›</button><button class="btn sm" data-act="calToday">Today</button></div>
      <div class="legend">${['pay', 'bill', 'debt', 'card', 'invest'].map(t => `<span><i class="dot ${t}"></i>${TYPE_LABEL[t]}</span>`).join('')}<span><i class="dot spent"></i>Spent</span></div>
      <div class="stats" id="calTotals"></div>
      <div class="cal" id="cal" role="grid"></div>
      <p class="small" id="calLow"></p></section>
    <section class="panel" id="calDay"></section>`;
}
function updCalendar() {
  const cal = calendarMonth(S, S.calMonth, T), fc = isSetUp(S) ? forecast(S, T, 90) : null, buf = +S.buffer || 0;
  const t = cal.totals;
  $('#calTotals').innerHTML = [['Paychecks', t.pay, 'pos'], ['Bills', t.bill], ['Loans', t.debt], ['Cards due', t.card], ['Investing', t.invest], ['Spent', t.spent]].filter(([l, v]) => v || ['Paychecks', 'Bills', 'Spent'].includes(l)).map(([l, v, c]) => `<div class="stat"><span>${l}</span><b class="${c || ''}">${M0(v)}</b></div>`).join('');
  $('#cal').innerHTML = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="cal-dow">${d}</div>`).join('') + cal.days.map(d => {
    const bal = fc ? fc.byDay[d.date] : undefined;
    return `<button class="cal-day${d.inMonth ? '' : ' out'}${d.isToday ? ' today' : ''}${d.date === S.calDay ? ' sel' : ''}${bal !== undefined && bal < buf ? ' low' : ''}" data-act="calPick" data-v="${d.date}" aria-label="${dayName(d.date)}">
      <span class="cal-num">${+d.date.slice(8)}</span>
      <span class="cal-items">${d.events.filter(e => e.type !== 'goal').map(e => `<span class="ev ${e.type}"><span class="ev-name">${esc(e.name)}</span> <span class="ev-amt">${M0(Math.abs(e.amount))}</span></span>`).join('')}</span>
      <span class="cal-dots">${d.events.filter(e => e.type !== 'goal').map(e => `<i class="dot ${e.type}"></i>`).join('')}${d.spent ? '<i class="dot spent"></i>' : ''}</span>
      ${d.spent ? `<span class="cal-spent">${M0(d.spent)} spent</span>` : ''}</button>`;
  }).join('');
  $('#calLow').innerHTML = !fc ? '<span class="muted">Add paychecks on Income to see paydays here.</span>'
    : `${fc.updated ? '' : '<span class="muted">Add your checking balance on Accounts for real numbers. </span>'}Lowest checking in 90 days: <b class="${fc.low.bal < buf ? 'neg' : ''}">${M(fc.low.bal)}</b> on ${dayName(fc.low.date)}${fc.low.bal < buf ? ` · below your ${M0(buf)} minimum (red days)` : ''}`;
  const day = cal.days.find(x => x.date === S.calDay) || { date: S.calDay, events: calendarMonth(S, S.calDay, T).days.find(x => x.date === S.calDay)?.events || [] };
  const purchases = S.spends.filter(s => s.date === S.calDay), bal = fc ? fc.byDay[S.calDay] : undefined;
  $('#calDay').innerHTML = `<div class="panel-head"><h2>${fmt(S.calDay, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>${bal !== undefined ? `<p>Checking: <b class="${bal < buf ? 'neg' : ''}">${M(bal)}</b>${S.calDay > T ? ' (est.)' : ''}</p>` : ''}</div>
    ${day.events.map(e => `<div class="kv"><span><i class="dot ${e.type}"></i>${esc(e.name)} <span class="muted small">${TYPE_LABEL[e.type]}</span></span><b class="${e.amount > 0 ? 'pos' : ''}">${e.amount > 0 ? '+' : '−'}${M(Math.abs(e.amount))}</b></div>`).join('')}
    ${purchases.map(spendRow).join('')}
    ${!day.events.length && !purchases.length ? '<p class="small muted">Nothing scheduled or spent this day.</p>' : ''}`;
}

/* ---------- Bills ---------- */
const byNext = list => list.slice().sort((a, b) => (nextDate(a, T) || '9') < (nextDate(b, T) || '9') ? -1 : 1);
function vBills() {
  return `<section class="panel"><p id="billSummary"></p></section>
    <section class="panel"><div class="panel-head"><h2>Your bills</h2><button class="btn sm" data-act="addBill">+ Add bill</button></div>
      ${byNext(S.bills).map(b => `<div class="item">
        <div class="item-top"><input type="text" class="item-name" aria-label="Bill name" data-bind="bill.${b.id}.name" value="${esc(b.name)}">${del('delBill', b.id, b.name)}</div>
        <div class="fields">${field('Amount', moneyIn(`bill.${b.id}.amount`, b.amount))}${field(`${esc(payer())} pays back`, moneyIn(`bill.${b.id}.back`, b.back || 0))}${field('How often', `<select data-bind="bill.${b.id}.freq">${opts(FREQ, b.freq)}</select>`)}
          ${field('Next due', dateIn(`bill.${b.id}.due`, b.due))}${field('Category', `<select data-bind="bill.${b.id}.cat">${opts(BILL_CATS, b.cat)}</select>`)}</div>
        <p class="small muted" data-next="${b.id}"></p></div>`).join('') || '<p class="empty">No bills yet.</p>'}</section>`;
}
function nextNote(item, amount, freq) {
  const nx = nextDate({ freq, due: item.due }, T);
  return (nx ? `Next ${dayName(nx)}` : 'Add a date to put it on the calendar') + (freq !== 'monthly' && amount ? ` · about ${M(monthlyOf({ amount, freq }))} a month` : '');
}
function updBills() {
  const b = budget(S, T), byCat = {};
  for (const x of S.bills) byCat[x.cat] = (byCat[x.cat] || 0) + monthlyOf({ amount: yourShare(x), freq: x.freq });
  $('#billSummary').innerHTML = S.bills.length ? `<b>${M(b.monthly.bills)}</b> a month${isSetUp(S) ? ` · <b>${M(b.perCheck.bills)}</b> per paycheck` : ''}
    <span class="muted">${Object.entries(byCat).sort((a, c) => c[1] - a[1]).map(([c, v]) => `${BILL_CATS[c] || 'Other'} ${M0(v)}`).join(' · ')}</span>` : 'No bills yet.';
  for (const x of S.bills) { const el = $(`[data-next="${x.id}"]`); if (el) el.textContent = nextNote(x, x.amount, x.freq) + (+x.back ? ` · your share ${M(yourShare(x))}` : ''); }
}

/* ---------- Debt ---------- */
const LOAN_KINDS = Object.fromEntries(Object.entries(DEBT_KINDS).filter(([k]) => k !== 'card'));
function vDebt() {
  return `<section class="panel"><div class="stats" id="debtStats"></div><p class="small" id="debtTip"></p></section>
    <section class="panel"><div class="panel-head"><h2>Credit cards</h2><button class="btn sm" data-act="addCard">+ Card</button></div>
      ${cards(S).map(c => `<div class="card-row">
        <input type="text" aria-label="Card name" data-bind="debt.${c.id}.name" value="${esc(c.name)}">
        ${field('Owed now', moneyIn(`debt.${c.id}.owed`, c.owed))}${field('Due', dateIn(`debt.${c.id}.due`, c.due))}
        ${del('delDebt', c.id, c.name)}<span class="small muted" data-card="${c.id}"></span></div>`).join('') || '<p class="empty">No cards.</p>'}</section>
    <section class="panel"><div class="panel-head"><h2>Loans</h2><button class="btn sm" data-act="addDebt">+ Loan</button></div>
      ${byNext(loans(S).map(d => ({ ...d, freq: d.freq || 'monthly' }))).map(d => `<div class="item">
        <div class="item-top"><input type="text" class="item-name" aria-label="Loan name" data-bind="debt.${d.id}.name" value="${esc(d.name)}"><select aria-label="Kind" data-bind="debt.${d.id}.kind" data-rr>${opts(LOAN_KINDS, d.kind)}</select>${del('delDebt', d.id, d.name)}</div>
        <div class="fields">${field('Still owe', moneyIn(`debt.${d.id}.owed`, d.owed))}${field('Interest rate %', `<input type="number" step="0.01" data-bind="debt.${d.id}.apr" data-num value="${d.apr ?? 0}">`)}
          ${field('Payment', moneyIn(`debt.${d.id}.payment`, d.payment))}${field('How often', `<select data-bind="debt.${d.id}.freq">${opts(FREQ, d.freq)}</select>`)}${field('Next due', dateIn(`debt.${d.id}.due`, d.due))}</div>
        <p class="small" data-payoff="${d.id}"></p></div>`).join('') || '<p class="empty">No loans.</p>'}</section>`;
}
function payoffText(d) {
  if (!(+d.owed > 0)) return '<span class="pos">Paid off</span>';
  const p = debtPayoff(d), monthly = monthlyOf({ amount: d.payment, freq: d.freq || 'monthly' });
  if (p.months === Infinity) return `<span class="neg">${monthly > 0 ? 'Payment doesn’t cover the interest.' : 'Add a payment to see the payoff date.'}</span>`;
  return `Paid off <b>${monthYear(addDays(T, Math.round(p.months * 30.44)))}</b> (${plural(p.months, 'month')})${p.interest > 0.5 ? ` · <span class="neg">${M0(p.interest)}</span> in interest` : ''}`;
}
function updDebt() {
  const s = debtSummary(S, T), hasLoans = loans(S).length;
  $('#debtStats').innerHTML = `<div class="stat"><span>Cards owed</span><b>${M(s.cardsOwed)}</b><small>${s.nextCard ? `${esc(s.nextCard.c.name)} due ${shortDate(s.nextCard.d)}` : 'paid in full'}</small></div>`
    + (hasLoans ? `<div class="stat"><span>Loans owed</span><b class="${s.owed ? 'neg' : ''}">${M(s.owed)}</b></div><div class="stat"><span>Loan payments</span><b>${M(s.monthly)}</b><small>a month</small></div>
    <div class="stat"><span>Interest left</span><b>${isFinite(s.interest) ? M0(s.interest) : '—'}</b></div>
    <div class="stat"><span>Loans paid off</span><b>${!s.owed ? 'Now' : isFinite(s.months) ? monthYear(addDays(T, Math.round(s.months * 30.44))) : 'Never'}</b></div>` : '');
  for (const c of cards(S)) { const el = $(`[data-card="${c.id}"]`); if (el) { const d = +c.owed > 0 && validDate(c.due) ? nextDate({ freq: 'monthly', due: c.due }, T) : null; el.textContent = d ? `Pay ${M(+c.owed)} by ${dayName(d)}` : +c.owed > 0 ? 'Add the due date' : 'Nothing owed'; } }
  $('#debtTip').innerHTML = s.highest && +s.highest.apr > 0 && loans(S).filter(d => +d.owed > 0).length > 1 ? `Pay extra on <b>${esc(s.highest.name)}</b> first (${s.highest.apr}%).` : '';
  for (const d of loans(S)) { const el = $(`[data-payoff="${d.id}"]`); if (el) el.innerHTML = payoffText(d) + `<span class="muted"> · ${nextNote(d, d.payment, d.freq || 'monthly')}</span>`; }
}

/* ---------- Investing ---------- */
function vInvest() {
  return `<section class="panel"><div class="stats" id="invStats"></div></section>
    <section class="panel"><div class="panel-head"><h2>Your investments</h2><button class="btn sm" data-act="addInv">+ Add investment</button></div>
      ${S.investments.map(i => `<div class="item">
        <div class="item-top"><input type="text" class="item-name" aria-label="Investment name" data-bind="inv.${i.id}.name" value="${esc(i.name)}"><select aria-label="Kind" data-bind="inv.${i.id}.kind">${opts(INVEST_KINDS, i.kind)}</select>${del('delInv', i.id, i.name)}</div>
        <div class="fields">${field('Balance now', moneyIn(`inv.${i.id}.balance`, i.balance))}${field('You put in', moneyIn(`inv.${i.id}.contrib`, i.contrib))}
          ${field('How often', `<select data-bind="inv.${i.id}.freq">${opts(FREQ, i.freq || 'monthly')}</select>`)}${i.payroll ? '' : field('Next contribution', dateIn(`inv.${i.id}.due`, i.due))}</div>
        <label class="check"><input type="checkbox" data-bind="inv.${i.id}.payroll" ${i.payroll ? 'checked' : ''}>Comes out of my paycheck (like a 401(k))</label>
        <p class="small muted" data-inv="${i.id}"></p></div>`).join('') || '<p class="empty">No investments yet.</p>'}</section>`;
}
function updInvest() {
  const b = budget(S, T), w = worth(S), fromChecking = b.monthly.invest, payroll = b.monthly.payrollInvest;
  $('#invStats').innerHTML = `<div class="stat"><span>Invested now</span><b>${M(w.invested)}</b></div>
    <div class="stat"><span>Each month</span><b>${M(fromChecking + payroll)}</b><small>${M0(payroll)} paycheck · ${M0(fromChecking)} checking</small></div>
    <div class="stat"><span>Per year</span><b>${M0((fromChecking + payroll) * 12)}</b></div>`
;
  for (const i of S.investments) {
    const el = $(`[data-inv="${i.id}"]`); if (!el) continue;
    el.textContent = i.auto ? 'Fills in from your pension deductions.' + (i.updatedAt ? ` Updated ${shortDate(iso(new Date(i.updatedAt)))}.` : '')
      : i.payroll ? 'Comes out of your paycheck.' + (i.updatedAt ? ` Updated ${shortDate(iso(new Date(i.updatedAt)))}.` : '')
      : +i.contrib > 0 ? nextNote(i, i.contrib, i.freq || 'monthly') + ' · from checking' : 'No regular contribution.';
  }
}

/* ---------- Goals ---------- */
function vGoals() {
  return `<section class="panel row-between"><p id="goalSummary"></p><button class="btn primary" data-act="addGoal">+ Add goal</button></section>
    <div class="grid g3">${S.goals.map(g => `<section class="panel goal">
      <div class="goal-head"><input type="text" aria-label="Goal name" data-bind="goal.${g.id}.name" value="${esc(g.name)}">${del('delGoal', g.id, g.name)}</div>
      <div class="fields">${field('Goal', moneyIn(`goal.${g.id}.target`, g.target))}${field('Saved so far', moneyIn(`goal.${g.id}.saved`, g.saved))}${field('Want it by', dateIn(`goal.${g.id}.date`, g.date))}</div>
      <div class="progress"><div data-gbar="${g.id}"></div></div>
      ${field('Put in each paycheck', moneyIn(`goal.${g.id}.perCheck`, g.perCheck), 'per')}
      <p class="small" data-gstatus="${g.id}"></p></section>`).join('') || '<p class="empty">No goals yet.</p>'}</div>`;
}
function updGoals() {
  const b = budget(S, T);
  $('#goalSummary').innerHTML = b.perCheck.goals ? `<b>${M(b.perCheck.goals)}</b> per paycheck to goals` : 'Nothing going to goals yet.';
  for (const g of S.goals) {
    const st = goalStatus(g, T, payInfo(S)), el = $(`[data-gstatus="${g.id}"]`); if (!el) continue;
    $(`[data-gbar="${g.id}"]`).style.width = st.pct + '%';
    const fix = st.needed > 0 && !st.onTrack ? `<button class="btn sm" data-act="fundGoal" data-id="${g.id}">Use ${M0(Math.ceil(st.needed))} per paycheck</button>` : '';
    const add = st.per > 0 && !st.done ? `<button class="btn sm" data-act="creditGoal" data-id="${g.id}">+ ${M0(st.per)} saved</button>` : '';
    const txt = st.done ? '<b class="pos">Fully saved.</b>'
      : !st.due ? (st.eta ? `Done around <b>${monthYear(st.eta)}</b>.` : 'Add a date.')
      : !st.per ? `<b>${M(st.needed)}</b> a paycheck to hit ${monthYear(st.due)}.`
      : st.onTrack ? `On track for <b>${monthYear(st.eta)}</b>.`
      : `Late: <b class="neg">${st.eta ? monthYear(st.eta) : 'too far out'}</b> (goal ${monthYear(st.due)}).`;
    el.innerHTML = `${txt}<span class="btn-row">${fix}${add}</span>`;
  }
}

/* ---------- Accounts ---------- */
function vAccounts() {
  return `<section class="panel"><div class="stats" id="worthStats"></div></section>
    <div class="grid g2">
      <section class="panel"><div class="panel-head"><h2>Checking & savings</h2></div>
        ${S.accounts.map(a => `<div class="acct">
          <input type="text" aria-label="Account name" data-bind="acct.${a.id}.name" value="${esc(a.name)}">
          <select aria-label="Kind" data-bind="acct.${a.id}.kind">${opts(CASH_KINDS, a.kind)}</select>
          ${moneyIn(`acct.${a.id}.balance`, a.balance, a.name + ' balance')}${del('delAcct', a.id, a.name)}
          <span class="small muted acct-upd" data-upd="${a.id}"></span></div>`).join('')}
        <button class="btn sm add" data-act="addAcct">+ Add account</button>
        <p class="small muted" style="margin-top:10px">Investments (below) and loans (on <button class="link" data-act="nav" data-v="bills">Bills</button>) count toward net worth too.</p></section>
      <section class="panel"><div class="panel-head"><h2>Net worth over time</h2></div><div id="nwChart"></div></section></div>`;
}
function updAccounts() {
  const w = worth(S), b = isSetUp(S) ? budget(S, T) : null;
  const monthlyOut = b ? b.monthly.bills + b.monthly.debt + Math.max(0, b.monthly.spending) : 0;
  $('#worthStats').innerHTML = `<div class="stat"><span>Cash</span><b>${M(w.cash)}</b></div><div class="stat"><span>Investments</span><b>${M(w.invested)}</b></div>
    <div class="stat"><span>Debt</span><b class="${w.owe ? 'neg' : ''}">${M(w.owe)}</b></div><div class="stat"><span>Net worth</span><b class="${w.net < 0 ? 'neg' : 'pos'}">${M(w.net)}</b></div>
    <div class="stat"><span>Cash cushion</span><b>${monthlyOut > 0 ? (Math.floor(w.cash / monthlyOut * 10) / 10) + ' months' : '—'}</b></div>`;
  for (const a of S.accounts) { const el = $(`[data-upd="${a.id}"]`); if (el) el.textContent = a.updatedAt ? 'Updated ' + shortDate(iso(new Date(a.updatedAt))) : ''; }
  $('#nwChart').innerHTML = nwChart();
}
function nwChart() {
  const pts = S.snapshots; if (pts.length < 2) return '<p class="small muted">Update a balance on two different days to see this.</p>';
  const W = 600, H = 200, P = 8, t0 = parse(pts[0].date).getTime(), t1 = parse(pts[pts.length - 1].date).getTime();
  const vals = pts.map(p => p.net), pad = (Math.max(...vals) - Math.min(...vals)) * .15 || 100, lo = Math.min(...vals) - pad, hi = Math.max(...vals) + pad;
  const x = p => P + (parse(p.date).getTime() - t0) / (t1 - t0 || 1) * (W - 2 * P), y = v => P + (hi - v) / (hi - lo) * (H - 2 * P);
  return `<svg class="nw" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net worth from ${M0(vals[0])} to ${M0(vals[vals.length - 1])}">
    ${lo < 0 && hi > 0 ? `<line x1="${P}" x2="${W - P}" y1="${y(0)}" y2="${y(0)}" class="zero"/>` : ''}<polyline points="${pts.map(p => `${x(p).toFixed(1)},${y(p.net).toFixed(1)}`).join(' ')}"/>
    ${pts.map(p => `<circle cx="${x(p).toFixed(1)}" cy="${y(p.net).toFixed(1)}" r="3"><title>${shortDate(p.date)}: ${M0(p.net)}</title></circle>`).join('')}</svg>
    <div class="row-between small muted"><span>${shortDate(pts[0].date)} · ${M0(vals[0])}</span><span>${shortDate(pts[pts.length - 1].date)} · <b class="${vals[vals.length - 1] < 0 ? 'neg' : 'pos'}">${M0(vals[vals.length - 1])}</b></span></div>`;
}

/* ---------- Settings ---------- */
let theme = ls.get(THEME_KEY) || ls.get('daybook-theme') || 'dark';
if (!['auto', 'light', 'dark'].includes(theme)) theme = 'dark';
function applyLook() {
  const r = document.documentElement;
  if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme);
  const light = theme === 'light' || (theme === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  $('meta[name=theme-color]').setAttribute('content', light ? '#002855' : '#001830');
}
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => theme === 'auto' && applyLook());
function vSettings() {
  return `<div class="grid g2">

    <section class="panel stack"><h2>Paid back by</h2>${field('Name', `<input type="text" data-bind="payer" value="${esc(S.payer || 'Sidney')}">`, 'narrow')}</section>
    <section class="panel stack"><h2>Checking</h2>
      ${field('Always keep in checking', moneyIn('buffer', S.buffer), 'narrow')}</section>
    <section class="panel stack"><h2>Look</h2><div class="fields">
      ${field('Day or night', `<select id="themeSel">${opts({ dark: 'Night', light: 'Day', auto: 'Match this device' }, theme)}</select>`)}</div></section>
    <section class="panel stack"><h2>Backup</h2>
      <p class="small muted">A file copy of all your data.</p>
      <div class="btn-row"><button class="btn primary" data-act="exportJson">Download backup</button><button class="btn" data-act="copyJson">Copy backup</button><button class="btn" data-act="exportCsv">Purchases as CSV</button></div>
      ${field('Import a backup', '<input type="file" id="impFile" accept=".json,application/json">')}
      <textarea id="impText" placeholder="Or paste backup text here"></textarea>
      <div><button class="btn" data-act="importText">Import pasted backup</button></div></section>
    <section class="panel stack"><h2>Start over</h2><p class="small muted">Erases everything on this device.</p><div><button class="btn danger" data-act="reset">Start over</button></div></section></div>`;
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
async function importText(txt) {
  let st = null; try { st = load(JSON.parse(txt)); } catch (e) {}
  if (!st) { toast('That isn’t a backup from this app.'); return; }
  if (!await confirmAct('Replace everything on this device with this backup?')) return;
  S = st; S.view = 'spending'; persist(); render(); toast('Backup imported');
}

/* ---------- dialogs ---------- */
function modal(html, onOpen) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'modal-bg';
    o.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    const done = v => { o.remove(); document.removeEventListener('keydown', key); res(v); };
    const key = ev => { if (ev.key === 'Escape') done(null); };
    o.addEventListener('click', ev => { const b = ev.target.closest('[data-m]'); if (b) { ev.stopPropagation(); done(b.dataset.m === '1' ? o : b.dataset.m === 'del' ? 'del' : null); } else if (ev.target === o) done(null); });
    o.addEventListener('submit', ev => { ev.preventDefault(); ev.stopPropagation(); done(o); });
    document.addEventListener('keydown', key); document.body.appendChild(o); (onOpen || (() => o.querySelector('[data-m="1"]').focus()))(o);
  });
}
const confirmAct = async msg => !!await modal(`<p>${esc(msg)}</p><div class="btn-row end"><button class="btn" data-m="0">Cancel</button><button class="btn primary" data-m="1">Continue</button></div>`);
/** Paste the check history table from the payroll site; every check is added at once. */
async function pastePay() {
  const sum = found => {
    const fresh = found.filter(p => !S.paychecks.some(x => x.date === p.date));
    if (!found.length) return '<span class="muted">Paste the table and the checks show up here.</span>';
    const avg = payInfo({ ...S, paychecks: S.paychecks.concat(fresh) }).amount;
    return fresh.length ? `<b>${plural(fresh.length, 'paycheck')}</b> · ${shortDate(fresh[0].date)} to ${shortDate(fresh[fresh.length - 1].date)}${fresh.length < found.length ? ` · ${found.length - fresh.length} already added` : ''}<br>Average take-home: <b>${M(avg)}</b>`
      : 'All of these are already added.';
  };
  const r = await modal(`<h2>Paste pay history</h2>
    <p class="small muted" style="margin:8px 0 12px">On your payroll site, select the check list (all pages), copy, and paste it here. Each check’s date, gross and take-home are read; nothing else is kept.</p>
    <textarea name="paste" rows="7" style="width:100%" placeholder="12-04-2026   63.50   2,273.59   1,452.69 …"></textarea>
    <p class="small" id="pasteSum" style="margin:10px 0">${sum([])}</p>
    <div class="btn-row end"><button type="button" class="btn" data-m="0">Cancel</button><button type="button" class="btn primary" data-m="1">Add paychecks</button></div>`,
    o => { const ta = o.querySelector('textarea'); ta.addEventListener('input', () => { o.querySelector('#pasteSum').innerHTML = sum(parsePayTable(ta.value)); }); ta.focus(); });
  if (!r) return;
  const fresh = parsePayTable(r.querySelector('textarea').value).filter(p => !S.paychecks.some(x => x.date === p.date));
  if (!fresh.length) { toast('No new paychecks found'); return; }
  for (const p of fresh) S.paychecks.push({ id: uid(), ...p, deds: {}, note: '' });
  if (isSetUp(S)) S.started = S.started || T;
  persist(); render(); toast(`Added ${plural(fresh.length, 'paycheck')} · average ${M(payInfo(S).amount || 0)}`);
}
/** The one Add button: a purchase, a paycheck, or money paid back. */
function addPaycheck(f) {
  const pc = readPaycheck(f);
  if (!(pc.amount > 0)) { toast('Enter gross pay or take-home first'); return false; }
  const was = isSetUp(S);
  S.paychecks.push({ id: uid(), ...pc });
  const pen = pensionOf(S, pc); if (pen > 0) applyPension(S, pen, pen);
  if (!was && isSetUp(S)) S.started = S.started || T;
  persist(); toast(`Added ${M(pc.amount)} paycheck${pen > 0 ? ` · ${M(pen)} to your Pension` : ''}`);
  return true;
}
function backOptions() {
  const recent = S.spends.filter(s => s.date >= addDays(T, -45) && yourShare(s) > 0).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 30);
  return recent.map(s => `<option value="s:${s.id}">${shortDate(s.date)} · ${esc(s.note || SPEND_CATS[s.cat] || 'Purchase')} · ${M(+s.amount)}</option>`).join('')
    + S.bills.map(b => `<option value="b:${b.id}">Bill · ${esc(b.name)} · ${M(+b.amount)}</option>`).join('');
}
async function addSpendModal(mode = 'spent') {
  const tabs = { spent: 'Spent', paid: 'Got paid', back: 'Paid back' };
  const bodies = {
    spent: purchaseForm('modalAdd', true),
    paid: `<form class="stack" id="modalPay" autocomplete="off">${paycheckFields(null, true)}
      <div class="btn-row end"><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Add paycheck</button></div></form>`,
    back: `<form class="stack" id="modalBack" autocomplete="off">
      ${backOptions() ? `${field(`What ${esc(payer())} paid you back for`, `<select name="what">${backOptions()}</select>`)}
      ${field('Amount', `<span class="money-in"><span>$</span><input name="amount" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00"></span>`)}
      <p class="small muted">Takes it off your share of that purchase or bill.</p>
      <div class="btn-row end"><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Add payback</button></div>`
      : '<p class="muted">Log a purchase or bill first, then add what was paid back.</p>'}</form>`,
  };
  const r = await modal(`<div class="seg sheet-tabs" role="tablist">${Object.entries(tabs).map(([k, l]) => `<button type="button" role="tab" data-sheet="${k}" aria-pressed="${k === mode}">${l}</button>`).join('')}</div>
    ${Object.entries(bodies).map(([k, b]) => `<div class="sheet" data-body="${k}" ${k === mode ? '' : 'hidden'}>${b}</div>`).join('')}`, o => {
    const show = m => { mode = m; $$('[data-sheet]', o).forEach(b => b.setAttribute('aria-pressed', b.dataset.sheet === m)); $$('[data-body]', o).forEach(d => d.hidden = d.dataset.body !== m); const first = $(`[data-body="${m}"] [name=amount], [data-body="${m}"] [name=gross]`, o); if (first) first.focus(); };
    o.addEventListener('click', ev => { const t = ev.target.closest('[data-sheet]'); if (t) show(t.dataset.sheet); });
    const sel = o.querySelector('[name=what]'), amt = o.querySelector('#modalBack [name=amount]');
    const half = () => { const [k, id] = sel.value.split(':'), x = (k === 's' ? S.spends : S.bills).find(y => y.id === id); if (x) amt.value = r2(yourShare(x) / 2).toFixed(2); };
    if (sel) { sel.addEventListener('change', half); half(); }
    show(mode);
  });
  if (!r || r === 'del') return;
  if (mode === 'spent') { if (addPurchase(r.querySelector('#modalAdd'))) { persist(); render(); } else addSpendModal('spent'); return; }
  if (mode === 'paid') { if (addPaycheck(r.querySelector('#modalPay'))) render(); return; }
  const f = r.querySelector('#modalBack'); if (!f || !f.what) return;
  const [k, id] = f.what.value.split(':'), x = (k === 's' ? S.spends : S.bills).find(y => y.id === id), a = parseFloat(f.amount.value);
  if (!x || !(a > 0)) { toast('Type an amount'); return; }
  x.back = r2(Math.min(+x.amount, (+x.back || 0) + a));
  persist(); render(); toast(`${M(a)} from ${payer()} · your share now ${M(yourShare(x))}`);
}
async function editPaycheck(id) {
  const p = S.paychecks.find(x => x.id === id); if (!p) return;
  const r = await modal(`<form class="stack"><h2>Edit paycheck</h2>${paycheckFields(p, true)}
      <div class="btn-row end"><button type="button" class="btn danger" data-m="del">Delete</button><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
    o => { payCalc(o.querySelector('form')); });
  const before = pensionOf(S, p);
  if (r === 'del') { S.paychecks = S.paychecks.filter(x => x !== p); if (before) applyPension(S, -before); }
  else if (r) {
    const pc = readPaycheck(r.querySelector('form')); if (!(pc.amount > 0)) { toast('Take-home has to be more than $0'); return; }
    Object.assign(p, pc); const after = pensionOf(S, p);
    if (after !== before) applyPension(S, after - before, p === payInfo(S).list.at(-1) ? after : undefined);
  }
  else return;
  persist(); render();
}
async function editSpend(id) {
  const s = S.spends.find(x => x.id === id); if (!s) return;
  const r = await modal(`<form class="stack"><h2>Edit purchase</h2><div class="fields">
      ${field('Amount', `<span class="money-in"><span>$</span><input name="amount" type="number" step="0.01" inputmode="decimal" value="${s.amount}"></span>`)}
      ${field(`${esc(payer())} paid back`, `<span class="money-in"><span>$</span><input name="back" type="number" step="0.01" min="0" inputmode="decimal" value="${+s.back || ''}" placeholder="0.00"></span>`)}
      ${field('Category', `<select name="cat">${opts(SPEND_CATS, s.cat)}</select>`)}${field('Date', `<input name="date" type="date" value="${s.date}">`)}</div>
      <div><button type="button" class="btn sm" data-half>Half paid back</button></div>
      ${field('Note', `<input name="note" type="text" value="${esc(s.note)}">`)}
      <div class="btn-row end"><button type="button" class="btn danger" data-m="del">Delete</button><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
    () => {});
  if (r === 'del') S.spends = S.spends.filter(x => x !== s);
  else if (r) { const f = r.querySelector('form'), a = parseFloat(f.amount.value); if (a > 0) s.amount = r2(a); const bk = backOf(f, s.amount); if (bk) s.back = r2(bk); else delete s.back; s.cat = f.cat.value; s.note = f.note.value.trim(); if (validDate(f.date.value)) s.date = f.date.value; }
  else return;
  persist(); render();
}

/* ---------- editing ---------- */
const LISTS = { ded: () => S.deductionTypes, pc: () => S.paychecks, bill: () => S.bills, debt: () => S.debts, inv: () => S.investments, acct: () => S.accounts, goal: () => S.goals };
function bindTarget(path) {
  const p = path.split('.');
  if (p[0] === 'pay') return [S.pay, p[1]];
  if (p[0] === 'limit') return [S.limits, p[1]];
  if (p.length === 1) return [S, p[0]];
  if (p[0] === 'pc') return [S.paychecks.find(x => x.id === p[1]), p[2]];
  if (p[0] === 'ded') return [S.deductionTypes.find(x => x.id === p[1]), p[2]];
  return [LISTS[p[0]] && LISTS[p[0]]().find(x => x.id === p[1]), p[2]];
}
function setBind(el) {
  const path = el.dataset.bind, [o, key] = bindTarget(path); if (!o) return;
  o[key] = el.type === 'checkbox' ? el.checked : el.hasAttribute('data-num') ? (isFinite(parseFloat(el.value)) ? parseFloat(el.value) : 0) : el.value;
  if (key === 'balance') { o.updatedAt = Date.now(); snapshot(); }
  if (path.startsWith('debt.') && key === 'owed') snapshot();
}
document.addEventListener('input', ev => {
  const pf = ev.target.closest('form') && ev.target.closest('form').querySelector('.paycheck-form') ? ev.target.closest('form') : null;
  if (pf) { if (ev.target.name === 'amount') { if (ev.target.value) ev.target.dataset.manual = '1'; else delete ev.target.dataset.manual; } payCalc(pf); return; }
});
document.addEventListener('input', ev => {
  const el = ev.target; if (!el.dataset.bind || el.tagName === 'SELECT' || el.type === 'checkbox') return;
  if (el.type === 'date' && !el.value) return;
  setBind(el); persist(); update();
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'themeSel') { theme = el.value; ls.set(THEME_KEY, theme); applyLook(); return; }
  if (el.id === 'impFile') { const f = el.files[0]; if (f) f.text().then(importText); return; }
  if (!el.dataset.bind || !(el.tagName === 'SELECT' || el.type === 'checkbox')) return;
  setBind(el);
  persist();
  if (el.hasAttribute('data-rr') || el.type === 'checkbox') render(); else update();
});
document.addEventListener('submit', ev => {
  if (ev.target.id === 'payAdd') {
    ev.preventDefault();
    const f = ev.target, pc = readPaycheck(f);
    if (!(pc.amount > 0)) { toast('Enter gross pay or take-home first'); f.amount.focus(); return; }
    const was = isSetUp(S);
    S.paychecks.push({ id: uid(), ...pc });
    const pen = pensionOf(S, pc); if (pen > 0) applyPension(S, pen, pen);
    if (!was && isSetUp(S)) S.started = S.started || T;
    persist(); render(); toast(`Added ${M(pc.amount)} paycheck${pen > 0 ? ` · ${M(pen)} to your Pension` : ''}`);
    const again = $('#payAdd'); if (again) again.amount.focus();
    return;
  }
  if (ev.target.id !== 'quickAdd') return;
  ev.preventDefault();
  const f = ev.target;
  if (addPurchase(f)) { f.amount.value = ''; f.note.value = ''; f.date.value = T; update(); f.amount.focus(); }
});

document.addEventListener('click', ev => {
  const h = ev.target.closest('[data-half]'); if (!h) return;
  const f = h.closest('form'); f.back.value = (Math.round((parseFloat(f.amount.value) || 0) * 50) / 100).toFixed(2);
});
document.addEventListener('click', ev => {
  const row = !ev.target.closest('button, a, input, select') && ev.target.closest('[data-edit]');
  if (row) (row.dataset.edit === 'pc' ? editPaycheck : editSpend)(row.dataset.id);
});
document.addEventListener('keydown', ev => { const row = ev.target.closest && ev.target.closest('[data-edit]'); if (row && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); row.click(); } });
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const { act, v, id } = el.dataset;
  const confirmDel = async (list, name) => { const x = LISTS[list]().find(y => y.id === id); if (!x || !await confirmAct(`Delete “${x.name}”?`)) return false; const arr = LISTS[list](); arr.splice(arr.indexOf(x), 1); snapshot(); return true; };
  switch (act) {
    case 'nav': S.view = v; persist(false); render(); window.scrollTo(0, 0); return;
    case 'addSpend': addSpendModal(); return;
    case 'addPay': addSpendModal('paid'); return;
    case 'qcat': { qCat = v; const scope = el.closest('form'); $$('[data-act="qcat"]', scope).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); scope.amount.focus(); return; }
    case 'range': S.range = v; persist(false); render(); return;
    case 'toggleLimits': S.editLimits = !S.editLimits; persist(false); render(); return;
    case 'editSpend': editSpend(id); return;
    case 'delPc': { const p = S.paychecks.find(x => x.id === id); if (!p || !await confirmAct(`Delete the ${M(+p.amount)} paycheck from ${dayName(p.date)}?`)) return; S.paychecks = S.paychecks.filter(x => x !== p); { const pen = pensionOf(S, p); if (pen) applyPension(S, -pen); } break; }
    case 'editPc': editPaycheck(id); return;
    case 'again': {
      const r = regulars(S.spends, T).find(x => x.note === el.dataset.note); if (!r) return;
      const s = { id: uid(), date: T, amount: r.amount, ...(r.back ? { back: r.back } : {}), cat: r.cat, note: r.note, at: Date.now() };
      S.spends.push(s); persist(); render(); undoToast(`Added ${M(r.amount - r.back)} · ${r.note}`, s.id); return;
    }
    case 'pastePay': pastePay(); return;
    case 'addDed': S.deductionTypes.push({ id: uid(), name: 'New deduction', group: 'other', usual: 0 }); break;
    case 'delDed': if (!await confirmDel('ded')) return; break;
    case 'delSpend': S.spends = S.spends.filter(x => x.id !== id); toast('Deleted'); break;
    case 'calMove': S.calMonth = monthStart(S.calMonth, +v); persist(false); render(); return;
    case 'calToday': S.calMonth = monthStart(T); S.calDay = T; persist(false); render(); return;
    case 'calPick': S.calDay = v; if (v.slice(0, 7) !== S.calMonth.slice(0, 7)) S.calMonth = monthStart(v); persist(false); render(); return;
    case 'addBill': S.bills.push({ id: uid(), name: 'New bill', amount: 0, freq: 'monthly', due: addDays(T, 7), cat: 'other' }); break;
    case 'addDebt': S.debts.push({ id: uid(), name: 'New loan', kind: 'student', owed: 0, apr: 0, payment: 0, freq: 'monthly', due: addDays(T, 14) }); break;
    case 'addCard': S.debts.push({ id: uid(), name: 'New card', kind: 'card', owed: 0, due: addDays(T, 20) }); break;
    case 'addInv': S.investments.push({ id: uid(), name: 'New investment', kind: 'brokerage', balance: 0, contrib: 0, freq: 'monthly', due: addDays(T, 14), payroll: false, updatedAt: 0 }); break;
    case 'addAcct': S.accounts.push({ id: uid(), name: 'New account', kind: 'savings', balance: 0, updatedAt: 0 }); break;
    case 'addGoal': S.goals.push({ id: uid(), name: S.goals.length ? 'New goal' : 'Emergency fund', target: 1000, saved: 0, date: addDays(T, 365), perCheck: 0 }); break;
    case 'delBill': if (!await confirmDel('bill')) return; break;
    case 'delDebt': if (!await confirmDel('debt')) return; break;
    case 'delInv': if (!await confirmDel('inv')) return; break;
    case 'delAcct': if (!await confirmDel('acct')) return; break;
    case 'delGoal': if (!await confirmDel('goal')) return; break;
    case 'fundGoal': { const g = S.goals.find(x => x.id === id); g.perCheck = Math.ceil(goalStatus(g, T, payInfo(S)).needed); break; }
    case 'creditGoal': { const g = S.goals.find(x => x.id === id); g.saved = r2(Math.min(+g.target || Infinity, (+g.saved || 0) + (+g.perCheck || 0))); toast(`${g.name}: ${M0(g.saved)} saved`); break; }
    case 'exportJson': download(`my-money-backup-${T}.json`, JSON.stringify(S, null, 2), 'application/json'); return;
    case 'exportCsv': download(`my-money-purchases-${T}.csv`, csv([['Date', 'Category', 'Note', 'Amount', 'Paid back', 'Your share'], ...S.spends.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(s => [s.date, SPEND_CATS[s.cat] || 'Other', s.note || '', s.amount, +s.back || 0, yourShare(s)])]), 'text/csv'); return;
    case 'copyJson': try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { const t = $('#impText'); t.value = JSON.stringify(S); t.select(); toast('Copy the selected text'); } return;
    case 'importText': importText($('#impText').value); return;
    case 'reset': if (!await confirmAct('Erase everything on this device?')) return; S = defaultState(); toast('Started over'); break;
    default: return;
  }
  persist(); render();
});
// Roll over to a new day if the app stays open past midnight
document.addEventListener('visibilitychange', () => { if (!document.hidden && todayISO() !== T) render(); });

applyLook();
if (!readJSON(KEY)?.deductionTypes) persist(false); // save the new name and the deduction list right away, so their IDs stay fixed
render();
