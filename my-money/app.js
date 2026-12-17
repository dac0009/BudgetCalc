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
const PAL = ['#c2573f', '#d08a2e', '#3f8f5a', '#4f7fc9', '#8a55b5', '#2a9d9a', '#c4588f', '#7a8f2e', '#9a8f7e'];
/** A category's colour: its own for the built-in ones, a steady pick from the palette for ones you add. */
const catColor = k => CATS[k] || k === 'ally' || k === 'left' ? `var(--c-${k})` : PAL[[...String(k)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];

let S = load(readJSON(KEY));
if (!S) {
  const old = readJSON(CASHOUT_KEY);
  if (old && typeof old === 'object' && (old.paychecks || old.bills)) {
    const r = fromCashOut(old, today()); S = r.s;
    if (r.left.length) setTimeout(() => toast('From CashOut. Left behind: ' + r.left.join(', ')), 400);
  } else S = blank();
}
const V = { tab: 'period', day: today(), month: monthKey(today()), range: 'period' };

function save() { if (!ls.set(KEY, JSON.stringify(S))) toast('Not saved: this browser blocks storage. Download a backup in Settings.'); if (typeof queueSync === 'function') queueSync(); }

/* ---------- small pieces ---------- */
function toast(text) {
  const el = $('#toast'); el.textContent = text; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}
const what = e => e.type === 'in' ? (e.pay ? 'Paycheck' : 'Money in') : e.type === 'out' ? (e.repeat || e.bill ? 'Bill' : cats(S)[catOf(e, S)])
  : `${ACCTS[e.acct || 'pnc']} → ${ACCTS[e.to]}`;
function row(e, { date = true } = {}) {
  const net = e.type === 'move' ? (e.to === 'pnc' ? e.amt : -e.amt) : e.type === 'in' ? e.amt : -e.amt;
  const acct = e.type !== 'move' && (e.acct || 'pnc') !== 'pnc' ? ' · ' + ACCTS[e.acct] : '';
  const tag = e.expected ? (e.d > today() ? ' · coming' : '') : e.bill ? ' · paid' : e.d > today() ? ' · coming' : '';
  return `<button class="row" data-act="${e.repeat ? 'once' : 'edit'}" data-id="${esc(e.id)}">
    <i class="dot" style="--c:${catColor(e.type === 'move' ? 'ally' : e.type === 'in' ? 'left' : catOf(e, S))}"></i>
    <span class="row-main"><span class="row-t">${esc(e.note || what(e))}</span><span class="row-s">${[date && short(e.d), e.note && e.note !== what(e) && what(e)].filter(Boolean).join(' · ') || what(e)}${acct}${tag}</span></span>
    <span class="row-amt ${e.type === 'move' ? 'move' : net >= 0 ? 'pos' : 'neg'}">${e.type === 'move' ? money(e.amt) : signed(net)}</span></button>`;
}
const list = (items, opts) => items.length ? `<div class="list">${items.map(e => row(e, opts)).join('')}</div>` : '<p class="hint">Nothing yet.</p>';
const pct = (a, t) => t ? Math.round(a / t * 100) + '%' : '';
const ordinal = d => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');
const everyText = () => S.payEvery === 7 ? 'every week' : 'every two weeks';
const nextPayday = () => addDays(today(), mod(-daysFrom(S.payAnchor, today()), S.payEvery));

/* ---------- charts ---------- */
/** A donut: one slice per part, in the order given. Tap a legend row to see what's in it. */
function donut(parts, total, center, sub, act = '') {
  const C = 2 * Math.PI * 40, shown = parts.filter(x => x.amt > 0);
  let at = 0;
  const arcs = shown.map(x => {
    const len = x.amt / total * C, gap = shown.length > 1 ? Math.min(1.2, len / 3) : 0;
    const a = `<circle r="40" cx="60" cy="60" fill="none" stroke="${x.color || catColor(x.key)}" stroke-width="17" stroke-dasharray="${(len - gap).toFixed(2)} ${(C - len + gap).toFixed(2)}" stroke-dashoffset="${(-at).toFixed(2)}" transform="rotate(-90 60 60)"/>`;
    at += len; return a;
  }).join('');
  const tag = act ? 'button' : 'div';
  const rows = shown.map(x => `<${tag} class="row" ${act ? `data-act="${act}" data-k="${esc(x.key)}"` : ''}><i class="dot" style="--c:${x.color || catColor(x.key)}"></i><span class="row-main"><span class="row-t">${esc(x.label)}</span></span><span class="row-pct">${pct(x.amt, total)}</span><span class="row-amt">${money(x.amt)}</span></${tag}>`).join('');
  return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 120 120" role="img" aria-label="${esc(center + ' ' + sub)}">
    <circle r="40" cx="60" cy="60" fill="none" stroke="var(--line)" stroke-width="17"/>${arcs}
    <text x="60" y="58" text-anchor="middle" class="d-t">${esc(center)}</text><text x="60" y="73" text-anchor="middle" class="d-s">${esc(sub)}</text></svg>
    <div class="list">${rows}</div></div>`;
}

/** Bars for past pay periods: money in beside money out (with what went to Ally on top), and what was left. */
function bars(h) {
  const W = 330, H = 170, top = 22, base = H - 26, gw = W / h.length, bw = Math.min(18, gw / 3.2);
  const max = Math.max(1, ...h.map(x => Math.max(x.in, x.out + x.saved)));
  const y = v => base - v / max * (base - top);
  const g = h.map((x, i) => {
    const cx = gw * i + gw / 2, l = x.left;
    return `<g class="bar${x.now ? ' now' : ''}" data-act="goperiod" data-d="${x.start}">
      <rect x="${cx - gw / 2}" y="0" width="${gw}" height="${H}" fill="transparent"/>
      <rect x="${cx - bw - 1}" y="${y(x.in)}" width="${bw}" height="${base - y(x.in)}" rx="3" fill="var(--pos)"/>
      <rect x="${cx + 1}" y="${y(x.out)}" width="${bw}" height="${base - y(x.out)}" rx="3" fill="var(--neg)"/>
      ${x.saved ? `<rect x="${cx + 1}" y="${y(x.out + x.saved)}" width="${bw}" height="${y(x.out) - y(x.out + x.saved)}" rx="3" fill="var(--move)"/>` : ''}
      <text x="${cx}" y="${Math.min(y(x.in), y(x.out + x.saved)) - 6}" text-anchor="middle" class="b-v ${l < 0 ? 'neg' : 'pos'}">${(l < 0 ? '−' : '+') + '$' + Math.round(Math.abs(l)).toLocaleString('en-US')}</text>
      <text x="${cx}" y="${H - 8}" text-anchor="middle" class="b-l">${short(x.start)}</text></g>`;
  }).join('');
  return `<svg class="bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out, last ${h.length} pay periods"><line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="var(--line)"/>${g}</svg>
    <div class="key"><span><i class="dot" style="--c:var(--pos)"></i>In</span><span><i class="dot" style="--c:var(--neg)"></i>Out</span><span><i class="dot" style="--c:var(--move)"></i>To Ally</span><span>Number on top: left over</span></div>`;
}

/* ---------- screens ---------- */
function setupCard() {
  const st = setupSteps(S);
  if (st.pay && st.bills && st.moves) return '';
  const cashout = readJSON(CASHOUT_KEY);
  const step = (done, label, sub, act, extra = '') => `<button class="row step${done ? ' done' : ''}" data-act="${act}" ${extra}><i class="tick">${done ? '✓' : ''}</i><span class="row-main"><span class="row-t">${label}</span><span class="row-s">${sub}</span></span><span class="row-amt">${done ? 'Change' : 'Add'}</span></button>`;
  return `<section class="card"><h2>Set up CashOut</h2><div class="list">
    ${step(st.pay, 'Your pay days', 'When you get paid. You enter each paycheck yourself when it lands.', 'paysheet')}
    ${step(st.bills, 'Your bills', 'Rent, phone, loans: anything that comes out every month', st.bills ? 'tab' : 'repeat', st.bills ? 'data-to="plan"' : '')}
    ${step(st.moves, 'Regular transfers', 'Money you move to savings, like PNC to Ally', st.moves ? 'tab' : 'repeat', st.moves ? 'data-to="plan"' : 'data-type="move"')}
    </div>${cashout && isEmpty(S) ? '<div class="btns"><button class="btn" data-act="import">Bring my old CashOut data across</button></div>' : ''}
    <p class="hint">You can change any of these later on the Plan tab.</p></section>`;
}

function vPeriod() {
  const p = period(S, V.day, today()), due = payDue(S, today());
  const isNow = p.start <= today() && today() <= p.end;
  const bals = ['pnc', 'ally'].map(a => [a, balance(S, a, today())]).filter(([, b]) => b != null);
  const w = whereItWent(S, p), pd = addDays(p.start, mod(-daysFrom(S.payAnchor, p.start), S.payEvery));
  return `${setupCard()}
    ${due && isNow && setupSteps(S).pay ? `<button class="prompt" data-act="add" data-type="in" data-pay="1" data-d="${pd <= today() ? pd : today()}"><b>Payday ${short(pd)}</b><span>Enter what landed in PNC once it's there</span></button>` : ''}
    <section class="card hero">
      <div class="nav-row"><button class="icon" data-act="period" data-n="-1" aria-label="Earlier pay period">‹</button>
        <span>${short(p.start)} – ${short(p.end)}${isNow ? '' : ` <button class="link" data-act="period" data-n="0">Back to now</button>`}</span>
        <button class="icon" data-act="period" data-n="1" aria-label="Later pay period">›</button></div>
      <div class="big ${p.left < 0 ? 'neg' : ''}">${money(p.left)}</div>
      <div class="sub">${p.past ? 'Left over that pay period' : 'Left this pay period, after bills still coming'}</div>
      <div class="split">
        <div><span>Money in</span><b class="pos">${money(p.in)}</b></div>
        <div><span>Money out</span><b class="neg">${money(p.out)}</b></div>
        ${p.movedOut ? `<div><span>To Ally</span><b class="move">${money(p.movedOut)}</b></div>` : ''}
        ${p.movedIn ? `<div><span>From Ally</span><b class="move">${money(p.movedIn)}</b></div>` : ''}
      </div>
      ${bals.length ? `<div class="bals">${bals.map(([a, b]) => `<span>${ACCTS[a]} <b>${money(b)}</b></span>`).join('')}</div>` : ''}
    </section>
    ${w.total ? `<section class="card"><h2>Where ${p.past ? 'that' : 'this'} paycheck ${p.past ? 'went' : 'is going'}</h2>${donut(w.parts, w.total, money(p.in + p.movedIn), 'came in', 'cat')}
      ${w.short ? `<p class="hint">You're short ${money(w.short)}: more is going out than came in.</p>` : ''}</section>` : ''}
    <section class="card"><h2>This pay period</h2>${list(p.items.slice().reverse())}</section>`;
}

function vCalendar() {
  const [y, m] = V.month.split('-').map(Number), first = V.month + '-01', last = V.month + '-' + String(lastDay(y, m - 1)).padStart(2, '0');
  const items = itemsBetween(S, first, last), lead = parse(first).getDay(), t = today();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= lastDay(y, m - 1); d++) {
    const date = V.month + '-' + String(d).padStart(2, '0'), day = items.filter(e => e.d === date);
    const net = flow(day, 'pnc').net, payday = isPayday(S, date), bill = day.some(e => e.repeat && e.type === 'out');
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

/** The dates the Charts tab's spending card covers. */
function chartRange() {
  if (V.range === 'month') { const [y, m] = V.month.split('-').map(Number); return { from: V.month + '-01', to: V.month + '-' + String(lastDay(y, m - 1)).padStart(2, '0'), label: parse(V.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }; }
  const p = periodOf(S, V.day); return { from: p.start, to: p.end, label: short(p.start) + ' – ' + short(p.end) };
}
function vCharts() {
  const r = chartRange(), items = itemsBetween(S, r.from, r.to), cs = byCat(S, items), names = cats(S);
  const spend = cs.filter(x => x.cat !== 'bills'), billsAmt = (cs.find(x => x.cat === 'bills') || {}).amt || 0;
  const total = cs.reduce((t, x) => t + x.amt, 0), spendTotal = spend.reduce((t, x) => t + x.amt, 0);
  const h = pastPeriods(S, today(), 6, today()), done = h.filter(x => !x.now);
  const avgLeft = done.length ? done.reduce((t, x) => t + x.left, 0) / done.length : 0;
  return `<section class="card"><h2>Last 6 pay periods</h2>${bars(h)}
      ${done.length ? `<p class="hint">On average you had ${money(avgLeft)} left at the end of a pay period. Tap a pay period to open it.</p>` : ''}</section>
    <section class="card"><h2>Where it went</h2>
      <div class="seg"><button data-act="range" data-v="period" aria-pressed="${V.range !== 'month'}">Pay period</button><button data-act="range" data-v="month" aria-pressed="${V.range === 'month'}">Month</button></div>
      <div class="nav-row sm"><button class="icon" data-act="crange" data-n="-1" aria-label="Earlier">‹</button><span>${r.label}</span><button class="icon" data-act="crange" data-n="1" aria-label="Later">›</button></div>
      ${total ? donut(cs.map(x => ({ key: x.cat, label: names[x.cat], amt: x.amt })), total, money(total), 'went out', 'cat') : '<p class="hint">Nothing went out in this time.</p>'}
      ${total ? `<p class="hint">Spending ${money(spendTotal)}, bills ${money(billsAmt)}. Tap a row to see what's in it. Change categories in Settings.</p>` : ''}</section>`;
}

function vPlan() {
  const rs = S.repeats.filter(r => !r.del);
  const bills = rs.filter(r => r.type === 'out').sort((a, b) => (a.freq === 'payday' ? 0 : a.day) - (b.freq === 'payday' ? 0 : b.day));
  const moves = rs.filter(r => r.type === 'move' || r.type === 'in'), tot = planTotals(S);
  const checks = S.entries.filter(e => !e.del && e.pay).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 4);
  const when = r => r.freq === 'payday' ? 'Every payday' : ordinal(r.day) + ' of the month';
  const status = r => {
    const st = repeatStatus(S, r, today());
    if (st.state === 'paid') return `<span class="pill ok">Paid ${short(st.d)}</span>`;
    if (st.state === 'skipped') return '<span class="pill">Skipped</span>';
    return `<button class="pill" data-act="once" data-id="${esc(st.id)}">${st.d < today() ? (r.type === 'in' ? 'Came in ' : r.type === 'move' ? 'Moved ' : 'Came out ') + short(st.d) : r.type === 'out' ? 'Mark paid' : 'Mark done'}</button>`;
  };
  const rrow = r => `<div class="row plan-row"><button class="row-main plain" data-act="repeat" data-id="${esc(r.id)}"><span class="row-t">${esc(r.name)}</span><span class="row-s">${when(r)} · ${r.type === 'move' ? `${ACCTS[r.acct]} → ${ACCTS[r.to]}` : r.type === 'in' ? 'into ' + ACCTS[r.acct || 'pnc'] : 'from ' + ACCTS[r.acct || 'pnc']}${num(r.amt) ? '' : ' · amount changes'}</span></button>
    ${status(r)}<span class="row-amt ${r.type === 'move' ? 'move' : r.type === 'in' ? 'pos' : 'neg'}">${num(r.amt) ? money(r.amt) : '—'}</span></div>`;
  const billParts = bills.filter(r => num(r.amt) > 0).map((r, i) => ({ key: r.id, label: r.name, amt: num(r.amt) * (r.freq === 'payday' ? 365.25 / 12 / S.payEvery : 1), color: PAL[i % PAL.length] }));
  return `${setupCard()}
    <section class="card"><h2>Paycheck</h2>
      <button class="row" data-act="paysheet"><span class="row-main"><span class="row-t">Paid ${everyText()}</span><span class="row-s">Next payday ${short(nextPayday())}</span></span><span class="row-amt">Change</span></button>
      ${checks.length ? `<h3 class="sub-h">Paychecks you entered</h3>${list(checks)}` : ''}
      <div class="btns"><button class="btn" data-act="add" data-type="in" data-pay="1">+ Enter a paycheck</button></div>
      <p class="hint">Your pay changes, so nothing is counted until you enter it. Tap a paycheck to fix it.</p></section>
    <section class="card"><h2>Bills</h2>
      ${bills.length ? `<p class="big-line"><b>${money(tot.bills)}</b> a month · about ${money(tot.bills / (365.25 / 12 / S.payEvery))} per paycheck</p>` : ''}
      ${billParts.length > 1 ? donut(billParts, billParts.reduce((t, x) => t + x.amt, 0), money(tot.bills), 'a month') : ''}
      ${bills.length ? `<div class="list">${bills.map(rrow).join('')}</div>` : '<p class="hint">No bills yet.</p>'}
      <div class="btns"><button class="btn" data-act="repeat">+ Bill</button></div>
      <p class="hint">A bill counts on its day at its usual amount. When you pay it, tap Mark paid, or add the payment with + and pick the bill: the amount you paid takes its place.</p></section>
    <section class="card"><h2>Transfers and other income</h2>
      ${moves.length ? `<div class="list">${moves.map(rrow).join('')}</div>` : '<p class="hint">Nothing yet.</p>'}
      <div class="btns"><button class="btn" data-act="repeat" data-type="move">+ Transfer</button><button class="btn" data-act="repeat" data-type="in">+ Regular income</button></div></section>`;
}

function vSettings() {
  const cashout = readJSON(CASHOUT_KEY);
  return `<section class="card"><h2>Balances</h2>
      ${['pnc', 'ally'].map(a => { const b = balance(S, a, today()); return `<button class="row" data-act="bal" data-a="${a}"><span class="row-main"><span class="row-t">${ACCTS[a]}</span><span class="row-s">${b == null ? 'Not set' : 'Set ' + short(S.bal[a].asOf) + ', moves with what you enter since'}</span></span><span class="row-amt">${b == null ? 'Set' : money(b)}</span></button>`; }).join('')}
      <p class="hint">Optional. Set what's in the account today and it keeps track from there.</p></section>
    <section class="card"><h2>Categories</h2>
      <div class="list">${Object.entries(cats(S)).map(([k, l]) => `<button class="row" data-act="catedit" data-k="${esc(k)}"><i class="dot" style="--c:${catColor(k)}"></i><span class="row-main"><span class="row-t">${esc(l)}</span>${k === 'bills' ? '<span class="row-s">Anything on the Plan tab</span>' : ''}</span><span class="row-amt">Change</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" data-act="catedit">+ Category</button></div></section>
    <section class="card"><h2>Pay schedule</h2><button class="row" data-act="paysheet"><span class="row-main"><span class="row-t">Paid ${everyText()}</span><span class="row-s">Next payday ${short(nextPayday())}</span></span><span class="row-amt">Change</span></button></section>
    ${typeof accountCard === 'function' ? accountCard() : ''}
    <section class="card"><h2>Backup</h2><div class="btns"><button class="btn" data-act="backup">Download a backup</button><label class="btn">Restore a backup<input type="file" accept=".json,application/json" data-act="restore" hidden></label></div>
      ${cashout && isEmpty(S) ? '<button class="btn" data-act="import">Bring my CashOut data across</button>' : ''}
      ${S.imported ? `<p class="hint">Paychecks, purchases, extra income and monthly bills came across from CashOut on ${short(S.imported)}. CashOut's own copy wasn't changed.</p>` : ''}</section>`;
}

function render() {
  const views = { period: vPeriod, calendar: vCalendar, charts: vCharts, plan: vPlan, settings: vSettings };
  if (!views[V.tab]) V.tab = 'period';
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

/** Add or change money in, money out, or a move between PNC and Ally. Money out can pay one of your bills. */
function entrySheet(e) {
  const isNew = !e.id;
  e = { type: 'out', d: V.tab === 'calendar' ? V.day : today(), acct: 'pnc', ...e };
  const types = { out: 'Money out', in: 'Money in', move: 'Move' };
  const bills = S.repeats.filter(r => !r.del && r.type === 'out');
  const rOf = id => S.repeats.find(r => !r.del && id && r.id === String(id).split('|')[0]);
  const picked = e.bill && rOf(e.bill) && rOf(e.bill).type === 'out' ? 'bill:' + rOf(e.bill).id : cats(S)[e.cat] && e.cat !== 'bills' ? e.cat : null;
  const guess = note => { const b = billNamed(S, note), g = guessCat(note); return b ? 'bill:' + b.id : g === 'bills' || !cats(S)[g] ? 'other' : g; };
  const moveRepeat = (from, to) => S.repeats.find(r => !r.del && r.type === 'move' && (r.acct || 'pnc') === from && r.to === to);
  const body = `<div class="seg">${Object.entries(types).map(([k, l]) => `<button type="button" data-type="${k}" aria-pressed="${k === e.type}">${l}</button>`).join('')}</div>
    ${amountField(e.amt)}
    <label class="field"><span>What for</span><input name="note" value="${esc(e.note || '')}" placeholder="Optional" autocomplete="off"></label>
    <div data-show="out"><label class="field"><span>Category</span><select name="cat">
      ${bills.length ? `<optgroup label="Pays a bill">${bills.map(r => `<option value="bill:${esc(r.id)}">${esc(r.name)}</option>`).join('')}</optgroup>` : ''}
      <optgroup label="Spending">${Object.entries(cats(S)).filter(([k]) => k !== 'bills').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</optgroup></select></label></div>
    <label class="field"><span>Date</span><input name="d" type="date" value="${e.d}"></label>
    <div data-show="in out"><label class="field"><span data-label>${e.type === 'in' ? 'Into' : 'From'}</span>${acctSelect('acct', e.acct)}</label></div>
    <div data-show="move" class="two"><label class="field"><span>From</span>${acctSelect('from', e.type === 'move' ? e.acct : 'pnc')}</label><label class="field"><span>To</span>${acctSelect('to', e.to || 'ally')}</label></div>
    <label class="check" data-show="move" data-regular hidden><input type="checkbox" name="regular" ${e.bill ? 'checked' : ''}> <span data-regular-t></span></label>
    <label class="check" data-show="in"><input type="checkbox" name="pay" ${e.pay ? 'checked' : ''}> This is my paycheck</label>
    <p class="hint" data-billnote hidden></p>`;
  const { f } = sheet(isNew ? 'Add' : 'Change', body, f => {
    const amt = amountOf(f); if (amt == null) return false;
    if (!isDate(f.d.value)) { toast('Pick a date.'); return false; }
    const type = $('[aria-pressed=true]', f).dataset.type;
    const out = { id: e.id || uid(), d: f.d.value, type, amt, note: f.note.value.trim(), t: now() };
    let msg = isNew ? 'Added' : 'Saved';
    if (type === 'move') {
      out.acct = f.from.value; out.to = f.to.value; if (out.acct === out.to) { toast('Pick two different accounts.'); return false; }
      const r = moveRepeat(out.acct, out.to); if (r && f.regular.checked) { out.bill = occurrenceFor(S, r, out.d); msg = r.name + ' for this ' + (r.freq === 'payday' ? 'pay period' : 'month') + ' marked done'; }
    } else out.acct = f.acct.value;
    if (type === 'out') {
      const v = f.cat.value;
      if (v.startsWith('bill:')) { const r = rOf(v.slice(5)); out.bill = occurrenceFor(S, r, out.d); out.cat = 'bills'; if (!out.note) out.note = r.name; msg = r.name + ' marked paid'; }
      else out.cat = v;
    }
    if (type === 'in' && f.pay.checked) out.pay = true;
    S.entries = S.entries.filter(x => x.id !== out.id).concat(out);
    toast(msg);
  }, isNew ? '' : '<button type="button" class="btn danger" data-del>Delete</button>');
  let catTouched = !!picked;
  f.cat.value = picked || guess(e.note);
  const billNote = () => {
    const v = f.cat.value, el = $('[data-billnote]', f), type = $('[aria-pressed=true]', f).dataset.type;
    if (type !== 'out' || !v.startsWith('bill:')) { el.hidden = true; return; }
    const r = rOf(v.slice(5)), st = repeatStatus(S, r, isDate(f.d.value) ? f.d.value : today());
    el.hidden = false;
    el.textContent = `This pays ${r.name} for ${r.freq === 'payday' ? 'this pay period' : parse(st.id.split('|')[1] + '-01').toLocaleDateString('en-US', { month: 'long' })}. The planned ${money(r.amt)} comes off and what you enter counts instead.`;
  };
  const regular = () => {
    const r = moveRepeat(f.from.value, f.to.value), box = $('[data-regular]', f);
    box.hidden = $('[aria-pressed=true]', f).dataset.type !== 'move' || !r;
    if (r) $('[data-regular-t]', f).textContent = `This is my regular ${r.name} (${money(r.amt)} ${r.freq === 'payday' ? 'each payday' : 'a month'})`;
  };
  const show = type => {
    $$('[data-type]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === type));
    $$('[data-show]', f).forEach(d => { d.hidden = !d.dataset.show.split(' ').includes(type); });
    $('[data-label]', f).textContent = type === 'in' ? 'Into' : 'From';
    regular(); billNote();
  };
  show(e.type);
  f.note.addEventListener('input', () => { if (!catTouched) { f.cat.value = guess(f.note.value); billNote(); } });
  f.cat.addEventListener('change', () => { catTouched = true; billNote(); });
  f.d.addEventListener('change', billNote);
  f.from.addEventListener('change', regular); f.to.addEventListener('change', regular);
  f.addEventListener('click', ev => {
    const b = ev.target.closest('[data-type]'); if (b) show(b.dataset.type);
    if (ev.target.closest('[data-del]')) { const x = S.entries.find(i => i.id === e.id); if (x) { x.del = true; x.t = now(); } f.parentNode.remove(); save(); render(); toast('Deleted'); }
  });
}

/** Your pay schedule: dates only. Each paycheck is entered by hand when it lands. */
function paySheet() {
  const body = `<label class="field"><span>Paid</span><select name="every"><option value="14" ${S.payEvery === 14 ? 'selected' : ''}>Every two weeks</option><option value="7" ${S.payEvery === 7 ? 'selected' : ''}>Every week</option></select></label>
    <label class="field"><span>A recent or next payday</span><input name="anchor" type="date" value="${S.payAnchor}"></label>
    <p class="hint">Pay periods start on the Thursday of a payday week and run two weeks. Your pay changes, so there's no amount here: enter each paycheck when it lands.</p>`;
  sheet('Your pay days', body, f => {
    if (!isDate(f.anchor.value)) { toast('Pick a payday.'); return false; }
    S.payEvery = +f.every.value; S.payAnchor = f.anchor.value; S.setT = now();
    toast('Saved. Paydays ' + everyText() + ' from ' + short(S.payAnchor));
  });
}

/** A bill, a regular transfer, or regular income other than your paycheck. */
function repeatSheet(r) {
  const isNew = !r.id;
  r = { type: 'out', acct: 'pnc', to: 'ally', day: 1, ...r };
  const kind = { out: 'Bill', move: 'Transfer', in: 'Regular income' }[r.type];
  const body = `<label class="field"><span>Name</span><input name="name" value="${esc(r.name || (r.type === 'move' ? 'To Ally' : ''))}" placeholder="${r.type === 'out' ? 'Rent, phone, car insurance…' : ''}"></label>
    ${amountField(r.amt)}<p class="hint">Leave it blank if it changes every time, and enter each amount when it comes.</p>
    <label class="field"><span>How often</span><select name="freq"><option value="monthly">Every month</option><option value="payday" ${r.freq === 'payday' ? 'selected' : ''}>Every payday</option></select></label>
    <label class="field" data-day><span>Day of the month</span><input name="day" type="number" min="1" max="31" value="${r.day}"></label>
    ${r.type === 'move' ? `<div class="two"><label class="field"><span>From</span>${acctSelect('from', r.acct)}</label><label class="field"><span>To</span>${acctSelect('to', r.to)}</label></div>`
      : `<label class="field"><span>${r.type === 'in' ? 'Goes into' : 'Comes out of'}</span>${acctSelect('from', r.acct)}</label>`}
    ${isNew ? '' : thisTime(r)}`;
  const { f } = sheet(isNew ? kind : 'Change ' + r.name, body, f => {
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
  f.addEventListener('click', ev => {
    const k = ev.target.closest('[data-skip]'); if (!k) return;
    const key = k.dataset.skip;
    if (S.once[key] && S.once[key].skip) { S.once[key] = { t: now() }; toast('Back on'); } else { S.once[key] = { skip: true, t: now() }; toast('Skipped this time'); }
    f.parentNode.remove(); save(); render();
  });
  showDay(); f.freq.addEventListener('change', showDay);
  f.addEventListener('click', ev => {
    if (!ev.target.closest('[data-del]')) return;
    const x = S.repeats.find(i => i.id === r.id); if (x) { x.del = true; x.t = now(); }
    f.parentNode.remove(); save(); render(); toast('Deleted. Past months on the calendar drop it too.');
  });
}

/** The this-month (or this-payday) part of a bill's sheet: paid, skipped or due, with the buttons to change that. */
function thisTime(r) {
  const st = repeatStatus(S, r, today()), when = r.freq === 'payday' ? 'This payday' : parse(st.id.split('|')[1] + '-01').toLocaleDateString('en-US', { month: 'long' });
  const done = r.type === 'out' ? 'paid' : 'done';
  const line = st.state === 'paid' ? `${when}: ${done} ${money(st.amt)} on ${short(st.d)}.` : st.state === 'skipped' ? `${when}: skipped.` : `${when}: ${money(st.amt)} due ${short(st.d)}.`;
  const paidEntry = st.state === 'paid' && S.entries.find(e => !e.del && e.bill === st.id);
  return `<h2 class="sub-h">${when}</h2><p class="hint">${line}</p><div class="btns">
    ${st.state === 'due' ? `<button type="button" class="btn-main" data-paid="${esc(st.id)}">Mark ${done}</button><button type="button" class="btn" data-once-open="${esc(st.id)}">Change amount</button>` : ''}
    ${paidEntry ? `<button type="button" class="btn" data-edit-entry="${esc(paidEntry.id)}">Change what I ${r.type === 'out' ? 'paid' : 'moved'}</button>` : ''}
    ${st.state !== 'paid' ? `<button type="button" class="btn" data-skip="${esc(st.id)}">${st.state === 'skipped' ? 'Undo skip' : 'Skip ' + (r.freq === 'payday' ? 'this time' : 'this month')}</button>` : ''}</div>`;
}

/** One time of a bill or transfer: mark it paid, change the amount just this time, or skip it. */
function onceSheet(item) {
  const r = S.repeats.find(x => x.id === item.repeat), key = item.id, o = S.once[key] || {};
  const when = r.freq === 'payday' ? 'this payday' : parse(item.d).toLocaleDateString('en-US', { month: 'long' });
  const doneLabel = r.type === 'out' ? 'Mark paid' : 'Mark done';
  const body = `<p class="hint">${esc(r.name)} on ${long(item.d)}${item.d > today() ? '' : ', counted at ' + money(item.amt)}.</p>
    <div class="btns"><button type="button" class="btn-main" data-paid="${esc(key)}">${doneLabel}</button></div>
    <p class="hint">Enter what you actually paid and when. It takes the place of the planned ${money(item.amt)}.</p>
    <h2 class="sub-h">Or just for ${when}</h2>
    ${amountField(o.amt != null ? o.amt : r.amt)}
    <label class="check"><input type="checkbox" name="skip"> Skip it this time</label>`;
  sheet(r.name, body, f => {
    if (f.skip.checked) { S.once[key] = { skip: true, t: now() }; toast('Skipped this time'); return; }
    const amt = amountOf(f); if (amt == null) return false;
    S.once[key] = { amt, t: now() }; toast('Saved for this time');
  }, `<button type="button" class="btn" data-edit-repeat="${esc(r.id)}">Change every time</button>`);
}
/** Open the add sheet filled in for one time of a repeat, so entering it marks it paid. */
function markPaid(key) {
  const it = findItem(key); if (!it) return;
  const r = S.repeats.find(x => x.id === it.repeat);
  entrySheet({ type: r.type, amt: it.amt, d: it.d < today() ? it.d : today(), note: r.name, acct: r.acct || 'pnc', to: r.to, bill: key });
}

/** What's in one slice of a chart. */
function catSheet(cat, from, to) {
  const items = itemsBetween(S, from, to).filter(e => cat === 'ally' ? e.type === 'move' : cat === 'left' ? false : e.type === 'out' && (e.acct || 'pnc') === 'pnc' && catOf(e, S) === cat);
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  const total = items.reduce((t, e) => t + num(e.amt), 0);
  bg.innerHTML = `<div class="sheet"><h2>${esc(cat === 'ally' ? 'Moves with Ally' : cat === 'left' ? 'Left' : cats(S)[cat])} · ${money(total)}</h2>
    <p class="hint">${short(from)} – ${short(to)}${cat === 'left' ? '. What came in minus everything that went out and to Ally.' : ''}</p>
    ${cat === 'left' ? '' : list(items.slice().reverse())}
    <div class="btns"><button class="btn" data-close>Close</button></div></div>`;
  document.body.append(bg);
  bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-close]') || ev.target.closest('[data-act]')) bg.remove(); });
}

/** Add, rename or remove a category. Bills and Other always stay. */
function catEditSheet(k) {
  const isNew = !k, name = k ? cats(S)[k] : '', keep = k === 'bills' || k === 'other';
  const used = k ? S.entries.filter(e => !e.del && e.type === 'out' && catOf(e, S) === k).length : 0;
  const { f } = sheet(isNew ? 'New category' : 'Change ' + name, `<label class="field"><span>Name</span><input name="name" value="${esc(name)}" maxlength="40" autocomplete="off"></label>
    ${!isNew && !keep ? `<p class="hint">${used ? `${used} thing${used === 1 ? '' : 's'} you entered ${used === 1 ? 'is' : 'are'} in it. If you remove it, ${used === 1 ? 'it moves' : 'they move'} to Other.` : 'Nothing you entered is in it yet.'}</p>` : ''}`, f => {
    const n = f.name.value.trim(); if (!n) { toast('Give it a name.'); return false; }
    const id = k || n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) + '-' + uid().slice(-4);
    S.cats = S.cats || {}; S.cats[id] = { name: n, t: now() }; toast(isNew ? 'Added' : 'Saved');
  }, isNew || keep ? '' : '<button type="button" class="btn danger" data-del>Remove</button>');
  f.addEventListener('click', ev => {
    if (!ev.target.closest('[data-del]')) return;
    S.cats = S.cats || {}; S.cats[k] = { name, del: true, t: now() };
    f.parentNode.remove(); save(); render(); toast('Removed. ' + (used ? 'What was in it is now under Other.' : ''));
  });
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
  const tab = ev.target.closest('[data-tab]'); if (tab) { V.tab = tab.dataset.tab; if (V.tab === 'period' || V.tab === 'charts') V.day = today(); render(); scrollTo(0, 0); return; }
  const pd = ev.target.closest('[data-paid]'); if (pd) { ev.target.closest('.sheet-bg').remove(); markPaid(pd.dataset.paid); return; }
  const oo = ev.target.closest('[data-once-open]'); if (oo) { ev.target.closest('.sheet-bg').remove(); const it = findItem(oo.dataset.onceOpen); if (it) onceSheet(it); return; }
  const ee = ev.target.closest('[data-edit-entry]'); if (ee) { ev.target.closest('.sheet-bg').remove(); entrySheet({ ...S.entries.find(e => e.id === ee.dataset.editEntry) }); return; }
  const er = ev.target.closest('[data-edit-repeat]'); if (er) { ev.target.closest('.sheet-bg').remove(); repeatSheet(S.repeats.find(r => r.id === er.dataset.editRepeat)); return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  const d = b.dataset;
  switch (d.act) {
    case 'add': entrySheet({ type: d.type || 'out', d: d.d || today(), pay: !!d.pay, note: d.pay ? 'Paycheck' : '', amt: d.amt ? num(d.amt) : undefined }); break;
    case 'edit': entrySheet({ ...S.entries.find(e => e.id === d.id) }); break;
    case 'once': { const it = findItem(d.id), r = S.repeats.find(x => x.id === String(d.id).split('|')[0]); if (it) onceSheet(it); else if (r) entrySheet({ type: r.type, note: r.name, acct: r.acct, to: r.to, bill: d.id }); break; }
    case 'paysheet': paySheet(); break;
    case 'catedit': catEditSheet(d.k); break;
    case 'tab': V.tab = d.to; render(); scrollTo(0, 0); break;
    case 'goperiod': V.tab = 'period'; V.day = d.d; render(); scrollTo(0, 0); break;
    case 'range': V.range = d.v; render(); break;
    case 'crange': if (V.range === 'month') V.month = addMonths(V.month, +d.n); else V.day = addDays(periodOf(S, V.day).start, +d.n * S.payEvery); render(); break;
    case 'cat': { const r = V.tab === 'charts' ? chartRange() : periodOf(S, V.day); catSheet(d.k, r.from || r.start, r.to || r.end); break; }
    case 'repeat': repeatSheet(d.id ? S.repeats.find(r => r.id === d.id) : { type: d.type || 'out' }); break;
    case 'period': V.day = d.n === '0' ? today() : addDays(periodOf(S, V.day).start, +d.n * S.payEvery); render(); break;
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
