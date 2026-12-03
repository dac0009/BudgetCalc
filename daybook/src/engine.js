/* ===== Daybook engine: pure functions, no DOM. Dates are local 'YYYY-MM-DD' strings. ===== */
const PAY_FREQ = {
  weekly:      { label: 'Weekly',                 perYear: 52 },
  biweekly:    { label: 'Every 2 weeks',          perYear: 26 },
  semimonthly: { label: 'Twice a month (15th & last day)', perYear: 24 },
  monthly:     { label: 'Monthly',                perYear: 12 },
};
const BILL_FREQ = {
  monthly:   { label: 'Monthly',       perYear: 12 },
  weekly:    { label: 'Weekly',        perYear: 52 },
  biweekly:  { label: 'Every 2 weeks', perYear: 26 },
  quarterly: { label: 'Quarterly',     perYear: 4 },
  yearly:    { label: 'Yearly',        perYear: 1 },
};
const BILL_CATS = { housing: 'Housing', utilities: 'Utilities', phone: 'Phone & internet', insurance: 'Insurance', subscriptions: 'Subscriptions', transport: 'Car & transport', debt: 'Debt payments', other: 'Other' };
const SPEND_CATS = { groceries: 'Groceries', eating: 'Eating out', transport: 'Gas & transport', shopping: 'Shopping', fun: 'Fun', health: 'Health', home: 'Home', other: 'Other' };
const ACCOUNT_KINDS = { checking: 'Checking', savings: 'Savings', investment: 'Investments', other: 'Other' };

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const sum = (list, f = x => x) => list.reduce((t, x) => t + f(x), 0);

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();               // m is 0-based and may overflow
const dayInMonth = (y, m, day) => iso(new Date(y, m, Math.min(day, lastDay(y, m))));

/** Dates of a repeating schedule in [from, to). Weekly/biweekly step from the anchor; monthly-type keep the anchor's day. */
function repeats(freq, anchor, from, to) {
  const out = [];
  if (!validDate(anchor) || from >= to) return out;
  if (freq === 'weekly' || freq === 'biweekly') {
    const step = freq === 'weekly' ? 7 : 14;
    for (let d = addDays(anchor, Math.ceil(daysBetween(anchor, from) / step) * step); d < to; d = addDays(d, step)) out.push(d);
    return out;
  }
  const a = parse(anchor), f = parse(from);
  if (freq === 'semimonthly') {
    for (let m = f.getMonth(), y = f.getFullYear(); ; m++) {
      for (const day of [15, 31]) { const d = dayInMonth(y, m, day); if (d >= to) return out; if (d >= from) out.push(d); }
    }
  }
  const step = { monthly: 1, quarterly: 3, yearly: 12 }[freq] || 1;
  const k = Math.floor(((f.getFullYear() - a.getFullYear()) * 12 + f.getMonth() - a.getMonth()) / step) - 1;
  for (let i = k; ; i++) {
    const d = dayInMonth(a.getFullYear(), a.getMonth() + i * step, a.getDate());
    if (d >= to) return out;
    if (d >= from) out.push(d);
  }
}
const paydays = (pay, from, to) => repeats(pay.freq, pay.anchor, from, to);
const billDates = (bill, from, to) => repeats(bill.freq, bill.due, from, to);
const nextBillDate = (bill, today) => billDates(bill, today, addDays(today, 400))[0] || null;

/** The pay period containing `today`: from the last payday (inclusive) to the next one (exclusive). */
function payPeriod(pay, today) {
  const before = paydays(pay, addDays(today, -40), addDays(today, 1));
  const next = paydays(pay, addDays(today, 1), addDays(today, 40))[0] || addDays(today, 14);
  const start = before.length ? before[before.length - 1] : addDays(next, -14);
  return { start, next, days: daysBetween(start, next), daysLeft: daysBetween(today, next) };
}

/* ---------- starting data ---------- */
function defaultState() {
  return {
    version: 1,
    view: 'today',
    name: '',
    pay: { amount: 0, freq: 'biweekly', anchor: '' },
    started: '', // first day you used it: the pay period you start in only counts from here
    buffer: 200,
    bills: [],
    goals: [],
    accounts: [
      { id: uid(), name: 'Checking', kind: 'checking', balance: 0, updatedAt: 0 },
      { id: uid(), name: 'Savings', kind: 'savings', balance: 0, updatedAt: 0 },
    ],
    spends: [],
    snapshots: [],
  };
}
function load(raw) {
  if (!raw || typeof raw !== 'object' || !raw.pay || !Array.isArray(raw.spends)) return null;
  const st = { ...defaultState(), ...raw };
  for (const k of ['bills', 'goals', 'accounts', 'spends', 'snapshots']) if (!Array.isArray(st[k])) st[k] = [];
  if (!PAY_FREQ[st.pay.freq]) st.pay.freq = 'biweekly';
  return st;
}
const isSetUp = st => num(st.pay.amount) > 0 && validDate(st.pay.anchor);

/* ---------- the day-to-day number ---------- */
const billsPerYear = st => sum(st.bills, b => num(b.amount) * (BILL_FREQ[b.freq]?.perYear || 0));
const goalDone = g => num(g.target) > 0 && num(g.saved) >= num(g.target);

/**
 * Each paycheck: pay − (bills averaged per paycheck) − goal contributions = money to spend this period.
 * Averaging bills means a rent-heavy paycheck and a light one give the same daily number.
 */
function budget(st, today) {
  const pay = num(st.pay.amount), perYear = PAY_FREQ[st.pay.freq]?.perYear || 26;
  const billsPerCheck = billsPerYear(st) / perYear;
  const goalsPerCheck = sum(st.goals.filter(g => !goalDone(g)), g => num(g.perCheck));
  const spendable = pay - billsPerCheck - goalsPerCheck;
  const period = payPeriod(st.pay, today);
  const partial = validDate(st.started) && st.started > period.start ? daysBetween(st.started, period.next) / period.days : 1;
  const thisPeriod = spendable * Math.min(1, partial);
  const spent = sum(st.spends.filter(s => s.date >= period.start && s.date < period.next), s => num(s.amount));
  const spentToday = sum(st.spends.filter(s => s.date === today), s => num(s.amount));
  const left = thisPeriod - spent;
  const allowanceToday = (left + spentToday) / Math.max(1, period.daysLeft);
  return {
    pay, perYear, billsPerCheck, goalsPerCheck, spendable, thisPeriod, partial: Math.min(1, partial), period, spent, spentToday, left,
    allowanceToday, safeToday: allowanceToday - spentToday,
    perDay: spendable / Math.max(1, period.days),
    monthly: { income: pay * perYear / 12, bills: billsPerYear(st) / 12, goals: goalsPerCheck * perYear / 12, spending: spendable * perYear / 12 },
  };
}

/* ---------- checking forecast ---------- */
/**
 * Day by day from when checking was last updated: paychecks in, goal transfers and bills out,
 * logged spending since the update, and your daily amount from today on.
 */
function forecast(st, today, horizon = 60) {
  const b = budget(st, today);
  const checking = st.accounts.filter(a => a.kind === 'checking');
  const updatedAt = Math.max(0, ...checking.map(a => num(a.updatedAt)));
  const asOf = updatedAt ? iso(new Date(updatedAt)) : today;
  const start = asOf < today ? asOf : today;
  let bal = sum(checking, a => num(a.balance));
  if (updatedAt) bal -= sum(st.spends.filter(s => num(s.at) > updatedAt && s.date <= today), s => num(s.amount));
  const end = addDays(today, horizon);
  const pays = new Set(paydays(st.pay, addDays(start, 1), end));
  const billsOn = {};
  for (const bill of st.bills) for (const d of billDates(bill, addDays(start, 1), end)) (billsOn[d] = billsOn[d] || []).push(bill);
  const restPerDay = b.period.daysLeft > 1 ? Math.max(0, b.left - Math.max(0, b.safeToday)) / (b.period.daysLeft - 1) : 0;
  const rows = [];
  let low = null, todayBal = bal;
  for (let d = start; d < end; d = addDays(d, 1)) {
    const events = [];
    if (d > start && pays.has(d)) {
      bal += b.pay; events.push({ kind: 'pay', name: 'Payday', amount: b.pay });
      if (b.goalsPerCheck > 0) { bal -= b.goalsPerCheck; events.push({ kind: 'goal', name: 'Move to goals', amount: -b.goalsPerCheck }); }
    }
    if (d > start) for (const bill of billsOn[d] || []) { bal -= num(bill.amount); events.push({ kind: 'bill', name: bill.name, amount: -num(bill.amount), cat: bill.cat }); }
    if (d === today) bal -= Math.max(0, b.safeToday);
    else if (d > today) bal -= d < b.period.next ? restPerDay : Math.max(0, b.perDay);
    if (d === today) todayBal = bal;
    if (d >= today && events.length) rows.push({ date: d, events, bal });
    if (d >= today && (!low || bal < low.bal)) low = { bal, date: d };
  }
  return { rows, low, todayBal, asOf: start, hasChecking: checking.length > 0, updated: !!updatedAt };
}

/* ---------- spending ---------- */
function spendingBetween(st, from, to) {
  const list = st.spends.filter(s => s.date >= from && s.date < to);
  const byCat = {};
  for (const s of list) byCat[s.cat] = (byCat[s.cat] || 0) + num(s.amount);
  const total = sum(list, s => num(s.amount));
  return { list, byCat, total, perDay: total / Math.max(1, daysBetween(from, to)) };
}
function dailyTotals(st, today, days) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) { const d = addDays(today, -i); out.push({ date: d, total: sum(st.spends.filter(s => s.date === d), s => num(s.amount)) }); }
  return out;
}

/* ---------- goals ---------- */
function goalStatus(g, today, pay) {
  const target = num(g.target), saved = num(g.saved), per = num(g.perCheck);
  const remaining = Math.max(0, target - saved);
  const due = validDate(g.date) ? g.date : null;
  const checksLeft = due ? paydays(pay, addDays(today, 1), addDays(due, 1)).length : null;
  const needed = remaining <= 0 || !due ? 0 : checksLeft > 0 ? remaining / checksLeft : remaining;
  let eta = null;
  if (remaining <= 0) eta = today;
  else if (per > 0 && validDate(pay.anchor)) { const n = Math.ceil(remaining / per - 1e-9); eta = paydays(pay, addDays(today, 1), addDays(today, n * 32 + 32))[n - 1] || null; }
  return {
    remaining, per, due, checksLeft, needed, eta,
    pct: target > 0 ? Math.min(100, saved / target * 100) : 0,
    done: target > 0 && remaining <= 0,
    onTrack: remaining <= 0 || (!!eta && (!due || eta <= due)),
  };
}

/* ---------- debts and net worth ---------- */
/** Months to pay off a balance with a monthly payment, and the interest paid on the way. */
function payoff(owed, aprPct, monthly) {
  const B = num(owed), P = num(monthly), r = num(aprPct) / 1200;
  if (B <= 0) return { months: 0, interest: 0 };
  if (P <= 0 || P <= B * r) return { months: Infinity, interest: Infinity };
  let bal = B, interest = 0, n = 0;
  while (bal > 0.005 && n < 1200) { const i = bal * r; interest += i; bal += i - P; n++; }
  return n >= 1200 ? { months: Infinity, interest: Infinity } : { months: n, interest };
}
const monthlyOf = bill => num(bill.amount) * (BILL_FREQ[bill.freq]?.perYear || 0) / 12;
function worth(st) {
  const have = sum(st.accounts, a => num(a.balance));
  const cash = sum(st.accounts.filter(a => a.kind === 'checking' || a.kind === 'savings'), a => num(a.balance));
  const owe = sum(st.bills.filter(b => b.cat === 'debt'), b => num(b.owed));
  return { have, cash, owe, net: have - owe };
}

function money(n, dp) { const neg = n < 0; const v = Math.abs(n); const s = v.toLocaleString('en-US', { minimumFractionDigits: dp ?? (v % 1 && v < 10000 ? 2 : 0), maximumFractionDigits: dp ?? (v < 10000 ? 2 : 0) }); return (neg ? '−$' : '$') + s; }

if (typeof module !== 'undefined') module.exports = { PAY_FREQ, BILL_FREQ, BILL_CATS, SPEND_CATS, ACCOUNT_KINDS, num, r2, uid, clone, iso, parse, addDays, daysBetween, validDate, repeats, paydays, billDates, nextBillDate, payPeriod, defaultState, load, isSetUp, budget, forecast, spendingBetween, dailyTotals, goalStatus, payoff, monthlyOf, worth, money };
