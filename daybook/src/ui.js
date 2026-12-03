/* ===== Daybook UI: pages, editing, storage. All math is in engine.js ===== */
const KEY = 'daybook-v1', THEME_KEY = 'daybook-theme', PAL_KEY = 'daybook-pal';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = n => money(n), M0 = n => money(Math.round(n), 0);
const todayISO = () => iso(new Date());
const fmt = (s, o) => parse(s).toLocaleDateString('en-US', o);
const dayName = s => fmt(s, { weekday: 'short', month: 'short', day: 'numeric' });
const shortDate = s => fmt(s, { month: 'short', day: 'numeric' });
const monthYear = s => fmt(s, { month: 'short', year: 'numeric' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- state & storage ---------- */
let S = (() => { try { return load(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; } })() || defaultState();
let T = todayISO(), storageOK = true, saveTimer, qCat = S.lastCat || 'groceries';
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; $('#saved').textContent = 'Saved on this device'; }
    catch (e) { storageOK = false; $('#saved').textContent = 'Not saved: this browser blocks storage. Download a backup.'; }
  }, 200);
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200); }
/** Keep one net-worth point per day, updated whenever a balance or debt changes. */
function snapshot() {
  const w = worth(S); if (!w.have && !w.owe) return;
  S.snapshots = S.snapshots.filter(s => s.date !== T).concat({ date: T, have: r2(w.have), owe: r2(w.owe), net: r2(w.net) }).sort((a, b) => a.date < b.date ? -1 : 1);
}

/* ---------- icons & pages ---------- */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${d}</svg>`;
const IC = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  spending: svg('<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>'),
  bills: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>'),
  goals: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>'),
  accounts: svg('<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  settings: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  warn: svg('<path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
const SEMI = '2026-01-15';
const VIEWS = { today: 'Today', spending: 'Spending', bills: 'Bills', goals: 'Goals', accounts: 'Accounts', settings: 'Settings' };
const TITLES = { spending: 'Spending', bills: 'Bills & calendar', goals: 'Savings goals', accounts: 'Accounts & net worth', settings: 'Settings' };
const opts = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(typeof l === 'object' ? l.label : l)}</option>`).join('');
const moneyIn = (bind, v, label = '', extra = '') => `<span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" ${label ? `aria-label="${esc(label)}"` : ''} data-bind="${bind}" data-num value="${v ?? 0}" ${extra}></span>`;

/* ---------- rendering ---------- */
function render() {
  T = todayISO();
  if (!VIEWS[S.view]) S.view = 'today';
  const nav = Object.entries(VIEWS).map(([k, l]) => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${l}</span></button>`).join('');
  $('#nav').innerHTML = nav; $('#bnav').innerHTML = nav;
  const title = S.view === 'today' ? fmt(T, { weekday: 'long', month: 'long', day: 'numeric' }) : TITLES[S.view];
  $('#topbar').innerHTML = `<h1>${title}</h1>${S.view === 'today' && S.name ? `<p class="muted">Hi, ${esc(S.name)}.</p>` : ''}`;
  $('#view').innerHTML = { today: vToday, spending: vSpending, bills: vBills, goals: vGoals, accounts: vAccounts, settings: vSettings }[S.view]();
  update();
}
function update() {
  ({ today: updToday, spending: updSpending, bills: updBills, goals: updGoals, accounts: updAccounts }[S.view] || (() => {}))();
}

/* ---------- Today ---------- */
function vToday() {
  if (!isSetUp(S)) return `<section class="panel stack setup">
      <h2>First, your paycheck</h2>
      <p class="muted">Your daily number starts from what lands in your account each payday. You can change this any time in Settings.</p>
      ${payFields()}
      <div><button class="btn primary" data-act="finishSetup">Start</button></div></section>`;
  return `<section class="panel hero">
      <p class="eyebrow">Safe to spend today</p>
      <p class="big" id="safe"></p>
      <p class="sub" id="safeSub"></p>
      <div class="meter" aria-hidden="true"><div id="meterFill"></div><i id="meterNow"></i></div>
      <p class="small muted" id="meterTxt"></p></section>
    <form class="panel quick" id="quickAdd" autocomplete="off">
      <div class="quick-row">
        <span class="money-in big-in"><span>$</span><input id="qAmt" type="number" step="0.01" min="0" inputmode="decimal" placeholder="0.00" aria-label="Amount spent"></span>
        <input id="qNote" type="text" placeholder="What was it?" aria-label="Note">
        <input id="qDate" type="date" value="${T}" aria-label="Date">
        <button class="btn primary" type="submit">Add</button></div>
      <div class="chips" role="group" aria-label="Category">${Object.entries(SPEND_CATS).map(([k, l]) => `<button type="button" data-act="qcat" data-v="${k}" aria-pressed="${qCat === k}">${l}</button>`).join('')}</div></form>
    <div class="grid g2">
      <div class="panel"><div class="panel-head"><h2>Today</h2><b id="todayTotal"></b></div><div id="todayList"></div></div>
      <div class="panel"><div class="panel-head"><h2>Before payday</h2><p id="payTxt"></p></div><div id="upcoming"></div></div></div>
    <details class="panel"><summary>How today’s number works</summary><div id="how"></div></details>`;
}
function payFields() {
  return `<div class="fields">
    <label class="field">Your name<input type="text" data-bind="name" value="${esc(S.name)}" placeholder="Optional"></label>
    <label class="field">Take-home per paycheck${moneyIn('pay.amount', S.pay.amount || '')}</label>
    <label class="field">How often<select data-bind="pay.freq" data-rr>${opts(PAY_FREQ, S.pay.freq)}</select></label>
    ${S.pay.freq === 'semimonthly' ? '' : `<label class="field">A recent or next payday<input type="date" data-bind="pay.anchor" value="${S.pay.anchor}"></label>`}</div>`;
}
function spendRow(s, withDate) {
  return `<div class="spend"><span class="tag">${SPEND_CATS[s.cat] || 'Other'}</span><span class="spend-note">${esc(s.note) || '<span class="muted">—</span>'}${withDate ? ` <span class="muted small">${dayName(s.date)}</span>` : ''}</span>
    <b>${M(+s.amount)}</b><button class="icon-btn" data-act="editSpend" data-id="${s.id}" aria-label="Edit">✎</button><button class="icon-btn danger" data-act="delSpend" data-id="${s.id}" aria-label="Delete">${IC.x}</button></div>`;
}
function updToday() {
  if (!isSetUp(S) || !$('#safe')) return; // still on the setup card
  const b = budget(S, T), p = b.period;
  const safe = $('#safe'); safe.textContent = M(b.safeToday); safe.classList.toggle('neg', b.safeToday < -0.005);
  $('#safeSub').innerHTML = b.spendable <= 0 ? `<span class="neg">Bills and goals take your whole paycheck.</span> See the breakdown below.`
    : b.left >= 0 ? `<b>${M(b.left)}</b> left until payday on ${dayName(p.next)} · ${plural(p.daysLeft, 'day')}`
    : `<span class="neg">You’re ${M(-b.left)} over for this pay period.</span> Payday is ${dayName(p.next)}.`;
  const used = b.thisPeriod > 0 ? Math.min(100, b.spent / b.thisPeriod * 100) : 100;
  $('#meterFill').style.width = used + '%'; $('#meterFill').classList.toggle('over', b.left < 0);
  $('#meterNow').style.left = ((p.days - p.daysLeft) / p.days * 100) + '%';
  $('#meterTxt').textContent = `Spent ${M(b.spent)} of ${M(Math.max(0, b.thisPeriod))} this pay period. The mark shows how far into it you are.`;
  const todays = S.spends.filter(s => s.date === T).sort((a, c) => c.at - a.at);
  $('#todayTotal').textContent = M(b.spentToday);
  $('#todayList').innerHTML = todays.map(s => spendRow(s)).join('') || '<p class="small muted">Nothing yet today.</p>';
  $('#payTxt').textContent = `Payday ${dayName(p.next)}`;
  const due = S.bills.flatMap(bl => billDates(bl, T, p.next).map(d => ({ d, bl }))).sort((a, c) => a.d < c.d ? -1 : 1);
  $('#upcoming').innerHTML = due.map(({ d, bl }) => `<div class="kv"><span>${esc(bl.name)} <span class="muted small">${dayName(d)}</span></span><b>${M(+bl.amount)}</b></div>`).join('')
    + `<div class="kv"><span>Payday <span class="muted small">${dayName(p.next)}</span></span><b class="pos">+${M(b.pay)}</b></div>`;
  $('#how').innerHTML = `<div class="kv"><span>Each paycheck</span><b>${M(b.pay)}</b></div>
    <div class="kv"><span>Bills, averaged per paycheck</span><b>−${M(b.billsPerCheck)}</b></div>
    <div class="kv"><span>Goals</span><b>−${M(b.goalsPerCheck)}</b></div>
    <div class="kv total"><span>To spend each pay period</span><b>${M(b.spendable)}</b></div>
    ${b.partial < 1 ? `<div class="kv"><span>You started partway through this one, so it counts ${plural(Math.round(b.partial * p.days), 'day')} of ${p.days}</span><b>${M(b.thisPeriod)}</b></div>` : ''}
    <div class="kv"><span>Spent before today</span><b>−${M(b.spent - b.spentToday)}</b></div>
    <div class="kv"><span>Split over ${plural(p.daysLeft, 'day')} left, then minus today’s spending</span><b>${M(b.safeToday)}</b></div>
    <p class="small muted" style="margin-top:8px">Bills are averaged across paychecks, so a rent-heavy paycheck and a light one give the same daily amount. The Bills page shows when they actually leave checking.</p>`;
}

/* ---------- Spending ---------- */
const RANGES = { period: 'This pay period', month: 'This month', last: 'Last month', d90: 'Last 90 days' };
function rangeDates() {
  const d = parse(T), first = iso(new Date(d.getFullYear(), d.getMonth(), 1));
  if (S.range === 'month') return [first, iso(new Date(d.getFullYear(), d.getMonth() + 1, 1))];
  if (S.range === 'last') return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), first];
  if (S.range === 'd90') return [addDays(T, -89), addDays(T, 1)];
  const p = payPeriod(S.pay, T); return [p.start, p.next];
}
function vSpending() {
  if (!RANGES[S.range]) S.range = 'period';
  return `<div class="seg" role="group" aria-label="Time range">${Object.entries(RANGES).map(([k, l]) => `<button data-act="range" data-v="${k}" aria-pressed="${S.range === k}">${l}</button>`).join('')}</div>
    <div class="grid g2" style="margin-top:16px">
      <div class="panel"><div class="stats" id="spStats"></div><div class="bars" id="catBars"></div></div>
      <div class="panel"><div class="panel-head"><h2>Last 14 days</h2><p>The line is your daily amount</p></div><div class="days" id="days"></div></div></div>
    <div class="panel" style="margin-top:16px"><div class="panel-head"><h2>Purchases</h2><button class="btn sm" data-act="exportCsv">Download CSV</button></div><div id="spList"></div></div>`;
}
function updSpending() {
  const [from, to] = rangeDates(), sp = spendingBetween(S, from, to);
  $('#spStats').innerHTML = `<div class="stat"><span>Spent</span><b>${M(sp.total)}</b><small>${shortDate(from)} – ${shortDate(addDays(to, -1))}</small></div>
    <div class="stat"><span>Per day</span><b>${M(sp.perDay)}</b></div><div class="stat"><span>Purchases</span><b>${sp.list.length}</b></div>`;
  const cats = Object.entries(sp.byCat).sort((a, b) => b[1] - a[1]), max = cats[0]?.[1] || 1;
  $('#catBars').innerHTML = cats.map(([c, v]) => `<div class="bar-row"><span>${SPEND_CATS[c] || 'Other'}</span><div class="bar"><div style="width:${v / max * 100}%"></div></div><b>${M0(v)}</b></div>`).join('') || '<p class="small muted">No purchases in this range.</p>';
  const days = dailyTotals(S, T, 14), perDay = isSetUp(S) ? Math.max(0, budget(S, T).perDay) : 0, top = Math.max(perDay * 1.4, ...days.map(d => d.total), 1);
  $('#days').innerHTML = days.map(d => `<div class="day" title="${dayName(d.date)}: ${M(d.total)}"><div class="col"><div style="height:${d.total / top * 100}%" class="${d.total > perDay && perDay ? 'over' : ''}"></div></div><span>${fmt(d.date, { weekday: 'narrow' })}</span></div>`).join('')
    + (perDay ? `<i class="line" style="bottom:calc(18px + ${perDay / top} * (100% - 18px))" title="Daily amount ${M(perDay)}"></i>` : '');
  const byDay = {}; for (const s of sp.list.slice().sort((a, b) => b.date < a.date ? -1 : b.date > a.date ? 1 : b.at - a.at)) (byDay[s.date] = byDay[s.date] || []).push(s);
  $('#spList').innerHTML = Object.entries(byDay).map(([d, list]) => `<div class="day-group"><div class="day-head"><span>${dayName(d)}</span><b>${M(list.reduce((t, s) => t + +s.amount, 0))}</b></div>${list.map(s => spendRow(s)).join('')}</div>`).join('') || '<p class="empty">Nothing logged in this range. Add purchases on the Today page.</p>';
}

/* ---------- Bills ---------- */
function vBills() {
  const sorted = S.bills.slice().sort((a, b) => (nextBillDate(a, T) || '9') < (nextBillDate(b, T) || '9') ? -1 : 1);
  return `<div class="layout-side"><div class="stack">
      <div class="panel"><p id="billSummary"></p></div>
      <div class="panel"><div class="panel-head"><h2>Your bills</h2><button class="btn sm" data-act="addBill">+ Add bill</button></div>
        ${sorted.map(billRow).join('') || '<p class="empty">No bills yet. Add rent, phone, subscriptions, loan payments…</p>'}</div></div>
    <aside class="panel sticky stack"><div><h2>Checking, next 60 days</h2><p class="small" id="fcLow"></p></div><div id="fcRows" class="fc"></div>
      <p class="small muted">Paychecks in, bills and goal transfers out, and your daily amount spent each day.</p></aside></div>`;
}
function billRow(b) {
  return `<div class="bill" data-id="${b.id}">
    <div class="bill-top">
      <input type="text" class="bill-name" aria-label="Bill name" data-bind="bill.${b.id}.name" value="${esc(b.name)}">
      ${moneyIn(`bill.${b.id}.amount`, b.amount, 'Amount')}
      <select aria-label="How often" data-bind="bill.${b.id}.freq">${opts(BILL_FREQ, b.freq)}</select>
      <button class="icon-btn danger" data-act="delBill" data-id="${b.id}" aria-label="Delete ${esc(b.name)}">${IC.x}</button></div>
    <div class="bill-sub"><label class="field inline">Next due<input type="date" data-bind="bill.${b.id}.due" value="${b.due || ''}"></label>
      <select aria-label="Category" data-bind="bill.${b.id}.cat" data-rr>${opts(BILL_CATS, b.cat)}</select><span class="small muted" data-bnote="${b.id}"></span></div>
    ${b.cat === 'debt' ? `<div class="debt-row"><label class="field">Still owe${moneyIn(`bill.${b.id}.owed`, b.owed)}</label>
      <label class="field">Interest rate %<input type="number" step="0.01" data-bind="bill.${b.id}.apr" data-num value="${b.apr ?? 0}"></label><span class="small" data-payoff="${b.id}"></span></div>` : ''}</div>`;
}
function payoffText(b) {
  if (!(+b.owed > 0)) return '';
  const p = payoff(b.owed, b.apr, monthlyOf(b));
  if (p.months === Infinity) return `<span class="neg">${monthlyOf(b) > 0 ? 'This payment doesn’t cover the interest' : 'Add a payment'}</span>`;
  return `Paid off <b>${monthYear(addDays(T, Math.round(p.months * 30.44)))}</b>${p.interest > 0.5 ? ` · ${M0(p.interest)} in interest` : ''}`;
}
function updBills() {
  const b = budget(S, T);
  $('#billSummary').innerHTML = S.bills.length ? `Bills cost about <b>${M(b.monthly.bills)}</b> a month. Each paycheck sets aside <b>${M(b.billsPerCheck)}</b> for them, so your daily amount stays steady.` : 'Add your regular bills and they come out of each paycheck before your daily amount.';
  for (const bl of S.bills) {
    const n = $(`[data-bnote="${bl.id}"]`); if (n) { const nx = nextBillDate(bl, T); n.textContent = (nx ? `Next ${dayName(nx)}` : 'Add a due date') + (bl.freq !== 'monthly' ? ` · about ${M(monthlyOf(bl))} a month` : ''); }
    const p = $(`[data-payoff="${bl.id}"]`); if (p) p.innerHTML = payoffText(bl);
  }
  if (!isSetUp(S)) { $('#fcLow').textContent = 'Set up your paycheck on the Today page to see this.'; $('#fcRows').innerHTML = ''; return; }
  const fc = forecast(S, T, 60), buf = +S.buffer || 0;
  const low = fc.low;
  $('#fcLow').innerHTML = (!fc.updated ? '<span class="muted">Starting from $0. Add your checking balance on Accounts for real numbers.</span><br>' : `<span class="muted">From your balance on ${shortDate(fc.asOf)}.</span><br>`)
    + (low ? `Lowest point <b class="${low.bal < buf ? 'neg' : ''}">${M(low.bal)}</b> on ${dayName(low.date)}${low.bal < buf ? `, under the ${M0(buf)} you want to keep.` : '.'}` : '');
  const rows = fc.rows.slice();
  if (low && !rows.some(r => r.date === low.date) && low.date !== T) rows.push({ date: low.date, bal: low.bal, events: [{ kind: 'low', name: 'Lowest point', amount: 0 }] }), rows.sort((a, c) => a.date < c.date ? -1 : 1);
  $('#fcRows').innerHTML = `<div class="fc-row"><span class="fc-date">Today</span><span class="fc-what muted">After today’s spending</span><b class="${fc.todayBal < 0 ? 'neg' : ''}">${M0(fc.todayBal)}</b></div>`
    + rows.map(r => `<div class="fc-row${r.date === low?.date ? ' low' : ''}"><span class="fc-date">${dayName(r.date)}</span><span class="fc-what">${r.events.map(e => e.kind === 'low' ? '<span class="muted">Lowest point (daily spending)</span>' : `<span class="${e.kind === 'pay' ? 'pos' : ''}">${esc(e.name)} ${e.amount > 0 ? '+' : ''}${M0(e.amount)}</span>`).join('<br>')}</span><b class="${r.bal < 0 ? 'neg' : r.bal < buf ? 'warn' : ''}">${M0(r.bal)}</b></div>`).join('');
}

/* ---------- Goals ---------- */
function vGoals() {
  return `<div class="stack"><div class="panel row-between"><p id="goalSummary"></p><button class="btn primary" data-act="addGoal">+ Add goal</button></div>
    <div class="grid g3">${S.goals.map(g => `<div class="panel goal">
      <div class="goal-head"><input type="text" aria-label="Goal name" data-bind="goal.${g.id}.name" value="${esc(g.name)}"><button class="icon-btn danger" data-act="delGoal" data-id="${g.id}" aria-label="Delete ${esc(g.name)}">${IC.x}</button></div>
      <div class="fields"><label class="field">Goal${moneyIn(`goal.${g.id}.target`, g.target)}</label><label class="field">Saved so far${moneyIn(`goal.${g.id}.saved`, g.saved)}</label>
        <label class="field">Want it by<input type="date" data-bind="goal.${g.id}.date" value="${g.date || ''}"></label></div>
      <div class="progress"><div data-gbar="${g.id}"></div></div>
      <label class="field per">Put in each paycheck${moneyIn(`goal.${g.id}.perCheck`, g.perCheck)}</label>
      <p class="small" data-gstatus="${g.id}"></p></div>`).join('') || '<p class="empty">No goals yet. An emergency fund is a good first one.</p>'}</div></div>`;
}
function updGoals() {
  const b = budget(S, T);
  $('#goalSummary').innerHTML = b.goalsPerCheck ? `Goals take <b>${M(b.goalsPerCheck)}</b> from each paycheck, about ${M(b.monthly.goals)} a month.` : 'Nothing goes to goals yet. Set an amount per paycheck on a goal.';
  for (const g of S.goals) {
    const st = goalStatus(g, T, S.pay), el = $(`[data-gstatus="${g.id}"]`); if (!el) continue;
    $(`[data-gbar="${g.id}"]`).style.width = st.pct + '%';
    const fix = st.needed > 0 && !st.onTrack ? `<button class="btn sm" data-act="fundGoal" data-id="${g.id}">Use ${M0(Math.ceil(st.needed))} per paycheck</button>` : '';
    const add = st.per > 0 && !st.done ? `<button class="btn sm" data-act="creditGoal" data-id="${g.id}">I moved this paycheck’s ${M0(st.per)}</button>` : '';
    const txt = st.done ? '<b class="pos">Fully saved.</b>'
      : !st.due ? (st.eta ? `Done around <b>${monthYear(st.eta)}</b>.` : 'Pick a date to see what it takes.')
      : !st.per ? `Needs <b>${M(st.needed)}</b> a paycheck to reach it by ${monthYear(st.due)}.`
      : st.onTrack ? `On track: done by <b>${monthYear(st.eta)}</b>.`
      : `At this pace it’s done <b class="neg">${st.eta ? monthYear(st.eta) : 'too far out'}</b>, after your ${monthYear(st.due)} date.`;
    el.innerHTML = `${txt}<span class="btn-row">${fix}${add}</span>`;
  }
}

/* ---------- Accounts ---------- */
function vAccounts() {
  return `<div class="stack"><div class="panel"><div class="stats" id="worthStats"></div></div>
    <div class="grid g2">
      <div class="panel"><div class="panel-head"><h2>What you have</h2></div>
        ${S.accounts.map(a => `<div class="acct">
          <input type="text" aria-label="Account name" data-bind="acct.${a.id}.name" value="${esc(a.name)}">
          <select aria-label="Kind" data-bind="acct.${a.id}.kind">${opts(ACCOUNT_KINDS, a.kind)}</select>
          ${moneyIn(`acct.${a.id}.balance`, a.balance, a.name + ' balance')}
          <button class="icon-btn danger" data-act="delAcct" data-id="${a.id}" aria-label="Remove ${esc(a.name)}">${IC.x}</button>
          <span class="small muted acct-upd" data-upd="${a.id}"></span></div>`).join('')}
        <button class="btn sm add" data-act="addAcct">+ Add account</button></div>
      <div class="panel"><div class="panel-head"><h2>Net worth over time</h2></div><div id="nwChart"></div></div></div>
    <div class="panel"><div class="panel-head"><h2>What you owe</h2><button class="btn sm" data-act="nav" data-v="bills">Edit on Bills</button></div><div id="owe"></div></div></div>`;
}
function updAccounts() {
  const w = worth(S), b = isSetUp(S) ? budget(S, T) : null, monthlyOut = b ? b.monthly.bills + Math.max(0, b.monthly.spending) : 0;
  $('#worthStats').innerHTML = `<div class="stat"><span>What you have</span><b>${M(w.have)}</b></div><div class="stat"><span>What you owe</span><b class="${w.owe > 0 ? 'neg' : ''}">${M(w.owe)}</b></div>
    <div class="stat"><span>Net worth</span><b class="${w.net < 0 ? 'neg' : 'pos'}">${M(w.net)}</b></div>
    <div class="stat"><span>Cash cushion</span><b>${monthlyOut > 0 ? (Math.floor(w.cash / monthlyOut * 10) / 10) + ' months' : '—'}</b><small>checking and savings ÷ a month of bills and spending</small></div>`;
  for (const a of S.accounts) { const el = $(`[data-upd="${a.id}"]`); if (el) el.textContent = a.updatedAt ? 'Updated ' + shortDate(iso(new Date(a.updatedAt))) : ''; }
  $('#nwChart').innerHTML = nwChart();
  const debts = S.bills.filter(x => x.cat === 'debt' && +x.owed > 0);
  $('#owe').innerHTML = debts.map(x => `<div class="kv"><span>${esc(x.name)}${+x.apr ? ` <span class="muted small">${x.apr}%</span>` : ''}<br><span class="small muted">${payoffText(x)}</span></span><b>${M(+x.owed)}</b></div>`).join('')
    || '<p class="small muted">Nothing owed. To track a loan or card, add it on Bills as a Debt payment and fill in “Still owe”.</p>';
}
function nwChart() {
  const pts = S.snapshots; if (pts.length < 2) return '<p class="small muted">Each day you update a balance, today’s net worth is saved. The chart shows up after two days.</p>';
  const W = 600, H = 200, P = 8, t0 = parse(pts[0].date).getTime(), t1 = parse(pts[pts.length - 1].date).getTime();
  const vals = pts.map(p => p.net), pad = (Math.max(...vals) - Math.min(...vals)) * .15 || 100, lo = Math.min(...vals) - pad, hi = Math.max(...vals) + pad, span = hi - lo;
  const x = p => P + (parse(p.date).getTime() - t0) / (t1 - t0 || 1) * (W - 2 * P), y = v => P + (hi - v) / span * (H - 2 * P);
  const line = pts.map(p => `${x(p).toFixed(1)},${y(p.net).toFixed(1)}`).join(' ');
  return `<svg class="nw" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net worth from ${M0(vals[0])} to ${M0(vals[vals.length - 1])}">
    ${lo < 0 && hi > 0 ? `<line x1="${P}" x2="${W - P}" y1="${y(0)}" y2="${y(0)}" class="zero"/>` : ''}<polyline points="${line}"/>
    ${pts.map(p => `<circle cx="${x(p).toFixed(1)}" cy="${y(p.net).toFixed(1)}" r="3"><title>${shortDate(p.date)}: ${M0(p.net)}</title></circle>`).join('')}</svg>
    <div class="row-between small muted"><span>${shortDate(pts[0].date)} · ${M0(vals[0])}</span><span>${shortDate(pts[pts.length - 1].date)} · <b class="${vals[vals.length - 1] < 0 ? 'neg' : 'pos'}">${M0(vals[vals.length - 1])}</b></span></div>`;
}

/* ---------- Settings ---------- */
const PALETTES = { french: 'The French Dispatch', budapest: 'The Grand Budapest Hotel', moonrise: 'Moonrise Kingdom', tenenbaums: 'The Royal Tenenbaums', aquatic: 'The Life Aquatic', fox: 'Fantastic Mr. Fox', asteroid: 'Asteroid City', darjeeling: 'The Darjeeling Limited' };
let look = 'french', theme = 'dark';
try { look = localStorage.getItem(PAL_KEY) || look; theme = localStorage.getItem(THEME_KEY) || theme; } catch (e) {}
if (!PALETTES[look]) look = 'french';
function applyLook() { const r = document.documentElement; r.setAttribute('data-pal', look); if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme); }
function vSettings() {
  return `<div class="grid g2">
    <div class="panel stack"><h2>You and your pay</h2>${payFields()}
      <label class="field" style="max-width:220px">Always keep in checking${moneyIn('buffer', S.buffer)}</label>
      <p class="small muted">The calendar on Bills warns you if checking is headed below this.</p></div>
    <div class="panel stack"><h2>Look</h2><div class="fields">
      <label class="field">Colors<select id="palSel">${opts(PALETTES, look)}</select></label>
      <label class="field">Day or night<select id="themeSel">${opts({ auto: 'Match this device', light: 'Day', dark: 'Night' }, theme)}</select></label></div></div>
    <div class="panel stack"><h2>Backup</h2>
      <p class="small ${storageOK ? 'muted' : 'neg'}">${storageOK ? 'Everything is saved in this browser only. To use it on another device, download a backup here and import it there.' : 'This browser is blocking storage, so changes will be lost when you close the page. Download a backup now.'}</p>
      <div class="btn-row"><button class="btn primary" data-act="exportJson">Download backup</button><button class="btn" data-act="copyJson">Copy backup</button><button class="btn" data-act="exportCsv">Purchases as CSV</button></div>
      <label class="field">Import a backup<input type="file" id="impFile" accept=".json,application/json"></label>
      <textarea id="impText" placeholder="Or paste backup text here"></textarea>
      <div><button class="btn" data-act="importText">Import pasted backup</button></div></div>
    <div class="panel stack"><h2>Start over</h2><p class="small muted">Deletes your pay, bills, goals, accounts and every purchase on this device.</p><div><button class="btn danger" data-act="reset">Start over</button></div></div></div>`;
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
async function importText(txt) {
  let st = null; try { st = load(JSON.parse(txt)); } catch (e) {}
  if (!st) { toast('That isn’t a Daybook backup.'); return; }
  if (!await confirmAct('Replace everything on this device with this backup?')) return;
  S = st; S.view = 'today'; persist(); render(); toast('Backup imported');
}

/* ---------- dialogs ---------- */
function modal(html, onOpen) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'modal-bg';
    o.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    const done = v => { o.remove(); document.removeEventListener('keydown', key); res(v); };
    const key = ev => { if (ev.key === 'Escape') done(null); };
    o.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('[data-m]'); if (b) done(b.dataset.m === '1' ? o : b.dataset.m === 'del' ? 'del' : null); else if (ev.target === o) done(null); });
    o.addEventListener('submit', ev => { ev.preventDefault(); done(o); });
    document.addEventListener('keydown', key); document.body.appendChild(o); (onOpen || (() => o.querySelector('[data-m="1"]').focus()))(o);
  });
}
const confirmAct = async msg => !!await modal(`<p>${esc(msg)}</p><div class="btn-row end"><button class="btn" data-m="0">Cancel</button><button class="btn primary" data-m="1">Continue</button></div>`);
async function editSpend(id) {
  const s = S.spends.find(x => x.id === id); if (!s) return;
  const r = await modal(`<form class="stack"><h2>Edit purchase</h2><div class="fields">
      <label class="field">Amount<span class="money-in"><span>$</span><input name="amount" type="number" step="0.01" inputmode="decimal" value="${s.amount}"></span></label>
      <label class="field">Category<select name="cat">${opts(SPEND_CATS, s.cat)}</select></label>
      <label class="field">Date<input name="date" type="date" value="${s.date}"></label></div>
      <label class="field">Note<input name="note" type="text" value="${esc(s.note)}"></label>
      <div class="btn-row end"><button type="button" class="btn danger" data-m="del">Delete</button><button type="button" class="btn" data-m="0">Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
    o => o.querySelector('[name=amount]').focus());
  if (r === 'del') S.spends = S.spends.filter(x => x !== s);
  else if (r) { const f = r.querySelector('form'), a = parseFloat(f.amount.value); if (a > 0) s.amount = r2(a); s.cat = f.cat.value; s.note = f.note.value.trim(); if (validDate(f.date.value)) s.date = f.date.value; }
  else return;
  persist(); render();
}

/* ---------- editing ---------- */
function bindTarget(path) {
  const p = path.split('.');
  if (p[0] === 'pay') return [S.pay, p[1]];
  if (p.length === 1) return [S, p[0]];
  const list = { bill: S.bills, goal: S.goals, acct: S.accounts }[p[0]];
  return [list && list.find(x => x.id === p[1]), p[2]];
}
function setBind(el) {
  const path = el.dataset.bind, [o, key] = bindTarget(path); if (!o) return;
  o[key] = el.hasAttribute('data-num') ? (isFinite(parseFloat(el.value)) ? parseFloat(el.value) : 0) : el.value;
  if (path.startsWith('acct.') && key === 'balance') { o.updatedAt = Date.now(); snapshot(); }
  if (path.startsWith('bill.') && key === 'owed') snapshot();
}
document.addEventListener('input', ev => {
  const el = ev.target; if (!el.dataset.bind || el.tagName === 'SELECT') return;
  if (el.type === 'date' && !el.value) return;
  setBind(el); persist(); update();
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'palSel') { look = el.value; try { localStorage.setItem(PAL_KEY, look); } catch (e) {} applyLook(); return; }
  if (el.id === 'themeSel') { theme = el.value; try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} applyLook(); return; }
  if (el.id === 'impFile') { const f = el.files[0]; if (f) f.text().then(importText); return; }
  if (!el.dataset.bind || el.tagName !== 'SELECT') return;
  setBind(el); persist();
  if (el.dataset.bind === 'pay.freq') S.pay.anchor = el.value === 'semimonthly' ? SEMI : S.pay.anchor === SEMI ? '' : S.pay.anchor; // 15th & last day need no date
  if (el.hasAttribute('data-rr')) render(); else update();
});
document.addEventListener('submit', ev => {
  if (ev.target.id !== 'quickAdd') return;
  ev.preventDefault();
  const amt = parseFloat($('#qAmt').value), date = $('#qDate').value;
  if (!(amt > 0)) { toast('Type an amount first'); $('#qAmt').focus(); return; }
  S.spends.push({ id: uid(), date: validDate(date) ? date : T, amount: r2(amt), cat: qCat, note: $('#qNote').value.trim(), at: Date.now() });
  S.lastCat = qCat; persist();
  $('#qAmt').value = ''; $('#qNote').value = ''; $('#qDate').value = T; $('#qAmt').focus();
  updToday(); toast(`Added ${M(amt)} · ${SPEND_CATS[qCat]}`);
});

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const { act, v, id } = el.dataset;
  switch (act) {
    case 'nav': S.view = v; persist(); render(); window.scrollTo(0, 0); return;
    case 'qcat': qCat = v; $$('[data-act="qcat"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); $('#qAmt').focus(); return;
    case 'finishSetup': if (!isSetUp(S)) { toast('Add your take-home pay and a payday'); return; } S.started = S.started || T; break;
    case 'range': S.range = v; break;
    case 'editSpend': editSpend(id); return;
    case 'delSpend': S.spends = S.spends.filter(x => x.id !== id); toast('Deleted'); break;
    case 'addBill': S.bills.push({ id: uid(), name: 'New bill', amount: 0, freq: 'monthly', due: addDays(T, 7), cat: 'other' }); break;
    case 'delBill': { const b = S.bills.find(x => x.id === id); if (!await confirmAct(`Delete “${b.name}”?`)) return; S.bills = S.bills.filter(x => x !== b); snapshot(); break; }
    case 'addGoal': S.goals.push({ id: uid(), name: S.goals.length ? 'New goal' : 'Emergency fund', target: 1000, saved: 0, date: addDays(T, 365), perCheck: 0 }); break;
    case 'delGoal': { const g = S.goals.find(x => x.id === id); if (!await confirmAct(`Delete the goal “${g.name}”?`)) return; S.goals = S.goals.filter(x => x !== g); break; }
    case 'fundGoal': { const g = S.goals.find(x => x.id === id); g.perCheck = Math.ceil(goalStatus(g, T, S.pay).needed); break; }
    case 'creditGoal': { const g = S.goals.find(x => x.id === id); g.saved = r2(Math.min(+g.target || Infinity, (+g.saved || 0) + (+g.perCheck || 0))); toast(`${g.name}: ${M0(g.saved)} saved`); break; }
    case 'addAcct': S.accounts.push({ id: uid(), name: 'New account', kind: 'savings', balance: 0, updatedAt: 0 }); break;
    case 'delAcct': { const a = S.accounts.find(x => x.id === id); if (!await confirmAct(`Remove “${a.name}”?`)) return; S.accounts = S.accounts.filter(x => x !== a); snapshot(); break; }
    case 'exportJson': download(`daybook-backup-${T}.json`, JSON.stringify(S, null, 2), 'application/json'); return;
    case 'exportCsv': download(`daybook-purchases-${T}.csv`, csv([['Date', 'Category', 'Note', 'Amount'], ...S.spends.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(s => [s.date, SPEND_CATS[s.cat] || 'Other', s.note || '', s.amount])]), 'text/csv'); return;
    case 'copyJson': try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { const t = $('#impText'); t.value = JSON.stringify(S); t.select(); toast('Copy the selected text'); } return;
    case 'importText': importText($('#impText').value); return;
    case 'reset': if (!await confirmAct('Delete everything in the Daybook on this device? Download a backup first if you might want it.')) return; S = defaultState(); S.view = 'today'; toast('Started over'); break;
    default: return;
  }
  persist(); render();
});
// Roll over to a new day if the app stays open past midnight
document.addEventListener('visibilitychange', () => { if (!document.hidden && todayISO() !== T) render(); });

applyLook();
render();
