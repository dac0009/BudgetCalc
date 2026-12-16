/* CashOut: the screens. The math is in money.js, sign-in and sync in sync.js. */
const KEY = 'money-v1', CASHOUT_KEY = 'mymoney-v1';
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const readJSON = k => { try { return JSON.parse(ls.get(k)); } catch (e) { return null; } };
const today = () => iso(new Date());
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = n => usd.format(n || 0);
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + usd.format(Math.abs(n || 0));
const short = d => parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const long = d => parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const now = () => Date.now();

let S = load(readJSON(KEY));
if (!S) {
  const old = readJSON(CASHOUT_KEY);
  if (old && typeof old === 'object' && (old.paychecks || old.bills)) {
    const r = fromCashOut(old, today()); S = r.s;
    if (r.left.length) setTimeout(() => toast('From CashOut. Left behind: ' + r.left.join(', ')), 400);
  } else S = blank();
}
const V = { tab: 'period', day: today(), month: monthKey(today()) };

function save() { if (!ls.set(KEY, JSON.stringify(S))) toast('Not saved: this browser blocks storage. Download a backup in Settings.'); if (typeof queueSync === 'function') queueSync(); }

/* ---------- small pieces ---------- */
function toast(text) {
  const el = $('#toast'); el.textContent = text; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}
const what = e => e.type === 'in' ? (e.pay ? 'Paycheck' : 'Money in') : e.type === 'out' ? (e.repeat ? 'Bill' : 'Money out')
  : `${ACCTS[e.acct || 'pnc']} → ${ACCTS[e.to]}`;
function row(e, { date = true } = {}) {
  const net = e.type === 'move' ? (e.to === 'pnc' ? e.amt : -e.amt) : e.type === 'in' ? e.amt : -e.amt;
  const acct = e.type !== 'move' && (e.acct || 'pnc') !== 'pnc' ? ' · ' + ACCTS[e.acct] : '';
  const coming = e.d > today() ? ' · coming' : '';
  return `<button class="row" data-act="${e.repeat ? 'once' : 'edit'}" data-id="${esc(e.id)}">
    <span class="row-main"><span class="row-t">${esc(e.note || what(e))}</span><span class="row-s">${[date && short(e.d), e.note && e.note !== what(e) && what(e)].filter(Boolean).join(' · ') || what(e)}${acct}${coming}</span></span>
    <span class="row-amt ${e.type === 'move' ? 'move' : net >= 0 ? 'pos' : 'neg'}">${e.type === 'move' ? money(e.amt) : signed(net)}</span></button>`;
}
const list = (items, opts) => items.length ? `<div class="list">${items.map(e => row(e, opts)).join('')}</div>` : '<p class="hint">Nothing yet.</p>';

/* ---------- screens ---------- */
function vPeriod() {
  const p = period(S, V.day, today()), due = payDue(S, today());
  const isNow = p.start <= today() && today() <= p.end;
  const bals = ['pnc', 'ally'].map(a => [a, balance(S, a, today())]).filter(([, b]) => b != null);
  return `
    ${due && isNow ? `<button class="prompt" data-act="add" data-type="in" data-pay="1" data-d="${due}"><b>Payday ${short(due)}</b><span>Enter what landed in PNC</span></button>` : ''}
    <section class="card hero">
      <div class="nav-row"><button class="icon" data-act="period" data-n="-7" aria-label="Earlier pay period">‹</button>
        <span>${short(p.start)} – ${short(p.end)}${isNow ? '' : ` <button class="link" data-act="period" data-n="0">Back to now</button>`}</span>
        <button class="icon" data-act="period" data-n="7" aria-label="Later pay period">›</button></div>
      <div class="big ${p.left < 0 ? 'neg' : ''}">${money(p.left)}</div>
      <div class="sub">${p.past ? 'Left over that pay period' : 'Left this pay period, after bills still coming'}</div>
      <div class="split">
        <div><span>Money in</span><b class="pos">${money(p.in)}</b></div>
        <div><span>Money out</span><b class="neg">${money(p.out)}</b></div>
        ${p.movedOut ? `<div><span>To Ally</span><b>${money(p.movedOut)}</b></div>` : ''}
        ${p.movedIn ? `<div><span>From Ally</span><b>${money(p.movedIn)}</b></div>` : ''}
      </div>
      ${bals.length ? `<div class="bals">${bals.map(([a, b]) => `<span>${ACCTS[a]} <b>${money(b)}</b></span>`).join('')}</div>` : ''}
    </section>
    <section class="card"><h2>This pay period</h2>${list(p.items.slice().reverse())}</section>`;
}

function vCalendar() {
  const [y, m] = V.month.split('-').map(Number), first = V.month + '-01', last = V.month + '-' + String(lastDay(y, m - 1)).padStart(2, '0');
  const items = itemsBetween(S, first, last), lead = parse(first).getDay(), t = today();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= lastDay(y, m - 1); d++) {
    const date = V.month + '-' + String(d).padStart(2, '0'), day = items.filter(e => e.d === date);
    const net = flow(day, 'pnc').net, payday = isPayday(S, date), bill = day.some(e => e.repeat);
    cells.push(`<button class="day${date === t ? ' today' : ''}${payday ? ' payday' : ''}" data-act="day" data-d="${date}" aria-label="${long(date)}">
      <b>${d}</b>${day.length ? `<i class="${net >= 0 ? 'pos' : 'neg'}">${net ? signed(Math.round(net)).replace('.00', '') : '·'}</i>` : ''}${bill ? '<em></em>' : ''}</button>`);
  }
  const f = flow(items, 'pnc');
  return `<section class="card">
    <div class="nav-row"><button class="icon" data-act="month" data-n="-1" aria-label="Last month">‹</button>
      <span>${parse(first).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
      <button class="icon" data-act="month" data-n="1" aria-label="Next month">›</button></div>
    <div class="cal-head">${'SMTWTFS'.split('').map(c => `<span>${c}</span>`).join('')}</div>
    <div class="cal">${cells.join('')}</div>
    <p class="hint">Paydays are underlined. A dot means a bill. Tap a day to see or add to it.</p>
    <div class="split"><div><span>In this month</span><b class="pos">${money(f.in)}</b></div><div><span>Out this month</span><b class="neg">${money(f.out)}</b></div></div>
  </section>`;
}

function vBills() {
  const rs = S.repeats.filter(r => !r.del).sort((a, b) => (a.freq === 'payday' ? 0 : a.day) - (b.freq === 'payday' ? 0 : b.day));
  const total = rs.filter(r => r.type === 'out' && r.freq !== 'payday').reduce((t, r) => t + num(r.amt), 0);
  return `<section class="card"><h2>Bills and transfers</h2>
    ${rs.length ? `<div class="list">${rs.map(r => `<button class="row" data-act="repeat" data-id="${esc(r.id)}">
      <span class="row-main"><span class="row-t">${esc(r.name)}</span><span class="row-s">${r.freq === 'payday' ? 'Every payday' : ordinal(r.day)} · ${r.type === 'move' ? `${ACCTS[r.acct]} → ${ACCTS[r.to]}` : 'from ' + ACCTS[r.acct || 'pnc']}${num(r.amt) ? '' : ' · amount changes'}</span></span>
      <span class="row-amt ${r.type === 'move' ? 'move' : 'neg'}">${num(r.amt) ? money(r.amt) : '—'}</span></button>`).join('')}</div>` : '<p class="hint">No bills yet.</p>'}
    <div class="btns"><button class="btn" data-act="repeat">+ Bill</button><button class="btn" data-act="repeat" data-type="move">+ Monthly transfer</button></div>
    <p class="hint">Bills: ${money(total)} a month. Each one counts as money out on its day. Tap one on the calendar to change that one time or skip it.</p></section>`;
}
const ordinal = d => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');

function vSettings() {
  const cashout = readJSON(CASHOUT_KEY);
  return `<section class="card"><h2>Pay</h2>
      <label class="field"><span>Paid</span><select data-act="payEvery"><option value="14" ${S.payEvery === 14 ? 'selected' : ''}>Every two weeks</option><option value="7" ${S.payEvery === 7 ? 'selected' : ''}>Every week</option></select></label>
      <label class="field"><span>A payday</span><input type="date" data-act="payAnchor" value="${S.payAnchor}"></label>
      <p class="hint">A pay period runs from payday to the day before the next one. This one is ${short(period(S, today(), today()).start)} to ${short(period(S, today(), today()).end)}.</p></section>
    <section class="card"><h2>Balances</h2>
      ${['pnc', 'ally'].map(a => { const b = balance(S, a, today()); return `<button class="row" data-act="bal" data-a="${a}"><span class="row-main"><span class="row-t">${ACCTS[a]}</span><span class="row-s">${b == null ? 'Not set' : 'Set ' + short(S.bal[a].asOf) + ', moves with what you enter since'}</span></span><span class="row-amt">${b == null ? 'Set' : money(b)}</span></button>`; }).join('')}
      <p class="hint">Optional. Set what's in the account today and it keeps track from there.</p></section>
    ${typeof accountCard === 'function' ? accountCard() : ''}
    <section class="card"><h2>Backup</h2><div class="btns"><button class="btn" data-act="backup">Download a backup</button><label class="btn">Restore a backup<input type="file" accept=".json,application/json" data-act="restore" hidden></label></div>
      ${cashout && isEmpty(S) ? '<button class="btn" data-act="import">Bring my CashOut data across</button>' : ''}
      ${S.imported ? `<p class="hint">Paychecks, purchases, extra income and monthly bills came across from CashOut on ${short(S.imported)}. CashOut's own copy wasn't changed.</p>` : ''}</section>`;
}

function render() {
  const views = { period: vPeriod, calendar: vCalendar, bills: vBills, settings: vSettings };
  $('#main').innerHTML = views[V.tab]();
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === V.tab ? 'page' : 'false'));
}

/* ---------- sheets ---------- */
function sheet(title, body, onSave, extra = '') {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<form class="sheet" novalidate><h2>${esc(title)}</h2>${body}<div class="btns">${extra}<button type="button" class="btn" data-close>Cancel</button><button class="btn-main">Save</button></div></form>`;
  document.body.append(bg);
  const f = $('form', bg), close = () => bg.remove();
  bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-close]')) close(); });
  f.addEventListener('submit', ev => { ev.preventDefault(); if (onSave(f) !== false) { close(); save(); render(); } });
  const first = $('input[inputmode=decimal], input', f); if (first) setTimeout(() => first.focus(), 50);
  return { f, close };
}
const acctSelect = (name, v) => `<select name="${name}">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const amountField = v => `<label class="field"><span>Amount</span><input name="amt" inputmode="decimal" placeholder="0.00" value="${v ? num(v).toFixed(2) : ''}"></label>`;
const amountOf = f => { const a = r2(num(String(f.amt.value).replace(/[$,]/g, ''))); if (!(a > 0)) { toast('Enter an amount.'); return null; } return a; };

/** Add or change money in, money out, or a move between PNC and Ally. */
function entrySheet(e) {
  const isNew = !e.id;
  e = { type: 'out', d: V.tab === 'calendar' ? V.day : today(), acct: 'pnc', ...e };
  const types = { out: 'Money out', in: 'Money in', move: 'Move' };
  const body = `<div class="seg">${Object.entries(types).map(([k, l]) => `<button type="button" data-type="${k}" aria-pressed="${k === e.type}">${l}</button>`).join('')}</div>
    ${amountField(e.amt)}
    <label class="field"><span>Date</span><input name="d" type="date" value="${e.d}"></label>
    <div data-show="in out"><label class="field"><span data-label>${e.type === 'in' ? 'Into' : 'From'}</span>${acctSelect('acct', e.acct)}</label></div>
    <div data-show="move" class="two"><label class="field"><span>From</span>${acctSelect('from', e.type === 'move' ? e.acct : 'pnc')}</label><label class="field"><span>To</span>${acctSelect('to', e.to || 'ally')}</label></div>
    <label class="field"><span>What for</span><input name="note" value="${esc(e.note || '')}" placeholder="Optional"></label>
    <label class="check" data-show="in"><input type="checkbox" name="pay" ${e.pay ? 'checked' : ''}> This is my paycheck</label>`;
  const { f } = sheet(isNew ? 'Add' : 'Change', body, f => {
    const amt = amountOf(f); if (amt == null) return false;
    if (!isDate(f.d.value)) { toast('Pick a date.'); return false; }
    const type = $('[aria-pressed=true]', f).dataset.type;
    const out = { id: e.id || uid(), d: f.d.value, type, amt, note: f.note.value.trim(), t: now() };
    if (type === 'move') { out.acct = f.from.value; out.to = f.to.value; if (out.acct === out.to) { toast('Pick two different accounts.'); return false; } }
    else out.acct = f.acct.value;
    if (type === 'in' && f.pay.checked) out.pay = true;
    S.entries = S.entries.filter(x => x.id !== out.id).concat(out);
    toast(isNew ? 'Added' : 'Saved');
  }, isNew ? '' : '<button type="button" class="btn danger" data-del>Delete</button>');
  const show = type => {
    $$('[data-type]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === type));
    $$('[data-show]', f).forEach(d => { d.hidden = !d.dataset.show.split(' ').includes(type); });
    $('[data-label]', f).textContent = type === 'in' ? 'Into' : 'From';
  };
  show(e.type);
  f.addEventListener('click', ev => {
    const b = ev.target.closest('[data-type]'); if (b) show(b.dataset.type);
    if (ev.target.closest('[data-del]')) { const x = S.entries.find(i => i.id === e.id); if (x) { x.del = true; x.t = now(); } f.parentNode.remove(); save(); render(); toast('Deleted'); }
  });
}

/** A bill or monthly transfer. */
function repeatSheet(r) {
  const isNew = !r.id;
  r = { type: 'out', acct: 'pnc', to: 'ally', day: 1, ...r };
  const body = `<label class="field"><span>Name</span><input name="name" value="${esc(r.name || (r.type === 'move' ? 'To Ally' : ''))}"></label>
    ${amountField(r.amt)}<p class="hint">Leave it blank if it changes every month, and add each month's amount on the calendar.</p>
    <label class="field"><span>How often</span><select name="freq"><option value="monthly">Every month</option><option value="payday" ${r.freq === 'payday' ? 'selected' : ''}>Every payday</option></select></label>
    <label class="field" data-day><span>Day of the month</span><input name="day" type="number" min="1" max="31" value="${r.day}"></label>
    ${r.type === 'move' ? `<div class="two"><label class="field"><span>From</span>${acctSelect('from', r.acct)}</label><label class="field"><span>To</span>${acctSelect('to', r.to)}</label></div>`
      : `<label class="field"><span>Comes out of</span>${acctSelect('from', r.acct)}</label>`}`;
  const { f } = sheet(isNew ? (r.type === 'move' ? 'Monthly transfer' : 'Bill') : 'Change ' + r.name, body, f => {
    const name = f.name.value.trim(), freq = f.freq.value, day = freq === 'payday' ? r.day : Math.round(num(f.day.value));
    if (!name) { toast('Give it a name.'); return false; }
    if (!(day >= 1 && day <= 31)) { toast('Pick a day from 1 to 31.'); return false; }
    const amt = f.amt.value.trim() ? amountOf(f) : 0; if (amt == null) return false;
    const out = { ...r, id: r.id || uid(), name, amt, day, freq, acct: f.from.value, t: now(), start: r.start || today().slice(0, 8) + '01' };
    if (r.type === 'move') { out.to = f.to.value; if (out.to === out.acct) { toast('Pick two different accounts.'); return false; } } else delete out.to;
    S.repeats = S.repeats.filter(x => x.id !== out.id).concat(out);
    toast('Saved');
  }, isNew ? '' : '<button type="button" class="btn danger" data-del>Delete</button>');
  const showDay = () => { $('[data-day]', f).hidden = f.freq.value === 'payday'; };
  showDay(); f.freq.addEventListener('change', showDay);
  f.addEventListener('click', ev => {
    if (!ev.target.closest('[data-del]')) return;
    const x = S.repeats.find(i => i.id === r.id); if (x) { x.del = true; x.t = now(); }
    f.parentNode.remove(); save(); render(); toast('Deleted. Past months on the calendar drop it too.');
  });
}

/** One month of a bill: a different amount, or skip it. */
function onceSheet(item) {
  const r = S.repeats.find(x => x.id === item.repeat), key = item.id, o = S.once[key] || {};
  const body = `<p class="hint">${esc(r.name)} on ${long(item.d)}. Changes here are for ${r.freq === 'payday' ? 'this payday' : parse(item.d).toLocaleDateString('en-US', { month: 'long' })} only.</p>
    ${amountField(o.amt != null ? o.amt : r.amt)}
    <label class="check"><input type="checkbox" name="skip"> Skip it this time</label>`;
  sheet(r.name, body, f => {
    if (f.skip.checked) { S.once[key] = { skip: true, t: now() }; toast('Skipped this time'); return; }
    const amt = amountOf(f); if (amt == null) return false;
    S.once[key] = { amt, t: now() }; toast('Saved for this time');
  }, `<button type="button" class="btn" data-edit-repeat="${esc(r.id)}">Change every time</button>`);
}

function daySheet(date) {
  V.day = date;
  const items = itemsBetween(S, date, date), f = flow(items, 'pnc');
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><h2>${long(date)}</h2>
    ${items.length ? `<div class="split"><div><span>In</span><b class="pos">${money(f.in + f.movedIn)}</b></div><div><span>Out</span><b class="neg">${money(f.out + f.movedOut)}</b></div></div>` : ''}
    ${list(items, { date: false })}
    <div class="btns"><button class="btn" data-close>Close</button><button class="btn-main" data-act="add" data-d="${date}">+ Add to this day</button></div></div>`;
  document.body.append(bg);
  bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-close]') || ev.target.closest('[data-act]')) bg.remove(); });
}

function balSheet(a) {
  const b = S.bal[a];
  const { f } = sheet(ACCTS[a] + ' balance', `${amountField(balance(S, a, today()))}<p class="hint">What's in ${ACCTS[a]} right now. From today on, what you enter moves it.</p>`, f => {
    const raw = String(f.amt.value).replace(/[$,]/g, '').trim();
    S.bal[a] = raw === '' ? null : { amt: r2(num(raw)), asOf: today() }; S.setT = now();
  }, b ? '<button type="button" class="btn" data-clear>Clear</button>' : '');
  f.addEventListener('click', ev => { if (ev.target.closest('[data-clear]')) { S.bal[a] = null; S.setT = now(); f.parentNode.remove(); save(); render(); } });
}

/* ---------- taps ---------- */
const findItem = id => { const k = String(id).split('|')[1]; if (!k) return null; const [a, b] = k.length === 10 ? [k, k] : [k + '-01', k + '-31']; return itemsBetween(S, a, b).find(e => e.id === id); };
document.addEventListener('click', ev => {
  const tab = ev.target.closest('[data-tab]'); if (tab) { V.tab = tab.dataset.tab; if (V.tab === 'period') V.day = today(); render(); scrollTo(0, 0); return; }
  const er = ev.target.closest('[data-edit-repeat]'); if (er) { ev.target.closest('.sheet-bg').remove(); repeatSheet(S.repeats.find(r => r.id === er.dataset.editRepeat)); return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  const d = b.dataset;
  switch (d.act) {
    case 'add': entrySheet({ type: d.type || 'out', d: d.d || today(), pay: !!d.pay, note: d.pay ? 'Paycheck' : '' }); break;
    case 'edit': entrySheet({ ...S.entries.find(e => e.id === d.id) }); break;
    case 'once': { const it = findItem(d.id); if (it) onceSheet(it); break; }
    case 'repeat': repeatSheet(d.id ? S.repeats.find(r => r.id === d.id) : { type: d.type || 'out' }); break;
    case 'period': V.day = d.n === '0' ? today() : addDays(V.day, +d.n); render(); break;
    case 'month': V.month = addMonths(V.month, +d.n); render(); break;
    case 'day': daySheet(d.d); break;
    case 'bal': balSheet(d.a); break;
    case 'backup': backup(); break;
    case 'import': { const r = fromCashOut(readJSON(CASHOUT_KEY), today()); S = merge(S, r.s); save(); render(); toast('Brought across' + (r.left.length ? '. Left behind: ' + r.left.join(', ') : '')); break; }
    default: if (typeof syncAction === 'function') syncAction(d.act, b);
  }
});
document.addEventListener('change', ev => {
  const d = ev.target.dataset || {};
  if (d.act === 'payEvery') { S.payEvery = +ev.target.value; S.setT = now(); save(); render(); toast('Saved'); }
  if (d.act === 'payAnchor' && isDate(ev.target.value)) { S.payAnchor = ev.target.value; S.setT = now(); save(); render(); toast('Paydays go from ' + short(S.payAnchor)); }
  if (d.act === 'restore' && ev.target.files[0]) {
    ev.target.files[0].text().then(txt => {
      const r = load(JSON.parse(txt)); if (!r) throw new Error('not a CashOut backup');
      S = r; save(); render(); toast('Backup restored');
    }).catch(e => toast('Couldn’t restore: ' + e.message));
  }
});
function backup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
  a.download = 'cashout-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

save(); render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
