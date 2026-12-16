/* ===== My Money engine: pure functions, no DOM. Dates are local 'YYYY-MM-DD' strings. ===== */
const PAY_FREQ = {
  weekly:      { label: 'Weekly',                          perYear: 52 },
  biweekly:    { label: 'Every 2 weeks',                   perYear: 26 },
  semimonthly: { label: 'Twice a month (15th & last day)', perYear: 24 },
  monthly:     { label: 'Monthly',                         perYear: 12 },
};
const FREQ = {
  monthly:   { label: 'Monthly',       perYear: 12 },
  weekly:    { label: 'Weekly',        perYear: 52 },
  biweekly:  { label: 'Every 2 weeks', perYear: 26 },
  quarterly: { label: 'Quarterly',     perYear: 4 },
  yearly:    { label: 'Yearly',        perYear: 1 },
};
const BILL_CATS = { housing: 'Housing', utilities: 'Utilities', phone: 'Phone & internet', insurance: 'Insurance', subscriptions: 'Subscriptions', transport: 'Car & transport', other: 'Other' };
const DEBT_KINDS = { card: 'Credit card', student: 'Student loan', car: 'Car loan', personal: 'Personal loan', mortgage: 'Mortgage', other: 'Other' };
const INVEST_KINDS = { pension: 'Pension', '401k': '401(k) / 403(b)', ira: 'IRA / Roth IRA', brokerage: 'Brokerage', hsa: 'HSA', crypto: 'Crypto', other: 'Other' };
const CASH_KINDS = { checking: 'Checking', savings: 'Savings' };
const DED_GROUPS = { tax: 'Taxes', retirement: 'Pension' };
// The old itemized paystub list: only used to fill in missing usual amounts when older saved data is loaded.
const LEGACY_DEDUCTIONS = [
  ['Federal W/T', 'tax', 0], ['FICA Medicare', 'tax', 0], ['FICA Social Security', 'tax', 0], ['New Jersey W/T', 'tax', 0],
  ['NJ Family Leave Ins.', 'tax', 0], ['NJ SDI', 'tax', 0], ['NJ SUI', 'tax', 0], ['NJ SUI (nr)', 'tax', 0],
  ['Horizon Direct Access 15', 'health', 0],
  ['Pension CI', 'retirement', 0], ['Pension PERS', 'retirement', 0], ['Pension PERS (back deduction)', 'retirement', 0], ['Pension XTRA CI', 'retirement', 0],
];
/** Two lines per paycheck: everything that isn't pension is lumped into Taxes. [id, name, group, usual per paycheck] */
const TAX_ID = 'ded-tax', PEN_ID = 'ded-pension';
const DEFAULT_DEDUCTIONS = [[TAX_ID, 'Taxes', 'tax', 0], [PEN_ID, 'Pension', 'retirement', 0]];   // you set your own on Income
const defaultDeductions = () => DEFAULT_DEDUCTIONS.map(([id, name, group, usual]) => ({ id, name, group, usual }));
/**
 * Fold an itemized deduction list (federal, FICA, state, health… and several pension lines) into Taxes + Pension.
 * Paychecks keep their totals: each check's deductions are summed into the two lines. Ids are fixed so two
 * devices that both upgrade still agree.
 */
function collapseDeductions(st) {
  const types = st.deductionTypes || [], isPen = t => t.group === 'retirement';
  const usual = f => r2(sum(types.filter(f), t => num(t.usual)));
  const tax = { id: TAX_ID, name: 'Taxes', group: 'tax', usual: usual(t => !isPen(t)) };
  const pen = { id: PEN_ID, name: 'Pension', group: 'retirement', usual: usual(isPen) };
  const penIds = new Set(types.filter(isPen).map(t => t.id));
  for (const p of st.paychecks || []) {
    if (!p.deds || !Object.keys(p.deds).length) continue;
    let t = 0, n = 0;
    for (const [id, v] of Object.entries(p.deds)) if (penIds.has(id) || id === PEN_ID) n += num(v); else t += num(v);
    p.deds = {}; if (t > 0) p.deds[TAX_ID] = r2(t); if (n > 0) p.deds[PEN_ID] = r2(n);
  }
  st.deductionTypes = [tax, pen];
}
/** The usual amount for each deduction: what a new paycheck starts with. */
const usualDeds = st => Object.fromEntries(st.deductionTypes.filter(t => num(t.usual) > 0).map(t => [t.id, num(t.usual)]));
/* ---------- pension: every retirement-group deduction is investing ---------- */
const PENSION_ID = 'pension-auto';
const isPensionType = t => t.group === 'retirement';
/** A paycheck has itemized deductions if any deduction on it is above $0. */
const hasItemized = pc => Object.values(pc?.deds || {}).some(v => num(v) > 0);
/** Your usual pension per paycheck (Pension CI + PERS + any back deduction / XTRA CI you set). */
const usualPension = st => r2(sum((st.deductionTypes || []).filter(isPensionType), t => num(t.usual)));
/** Pension taken from one paycheck: its itemized amounts, or your usual amounts if it has none (built-in and pasted checks). */
const pensionOf = (st, pc) => hasItemized(pc) ? r2(sum((st.deductionTypes || []).filter(isPensionType), t => num(pc.deds?.[t.id]))) : usualPension(st);
/**
 * Everything you've put into your pension, worked out from your paychecks every time (never a running
 * balance, so it can't drift or count a paycheck twice). `pensionBefore` = contributions before your first logged check.
 */
function pension(st) {
  const info = payInfo(st), before = Math.max(0, num(st.pensionBefore));
  let total = before;
  const points = info.list.map(p => { const amount = pensionOf(st, p); total += amount; return { date: p.date, amount, total: r2(total), itemized: hasItemized(p), id: p.id }; });
  const usual = usualPension(st), last = points[points.length - 1];
  const perCheck = last ? last.amount : usual, checks = PAY_FREQ[info.freq]?.perYear || 26;
  return { total: r2(total), before, usual, perCheck, perYear: r2(usual * checks), count: points.length, points,
    byType: (st.deductionTypes || []).filter(isPensionType).map(t => ({ id: t.id, name: t.name, usual: num(t.usual) })) };
}
/**
 * Keep the one auto "Pension" investment in step with pension(): balance = total contributed, contribution = per check.
 * It's a payroll deduction (already out of take-home), so it never comes out of safe-to-spend again.
 */
function syncPension(st) {
  const list = st.investments || (st.investments = []);
  const p = pension(st);
  let inv = list.find(i => i.id === PENSION_ID);
  if (!inv) {
    if (!(p.total > 0) && !(p.usual > 0)) return null;
    inv = { id: PENSION_ID, name: 'Pension', kind: 'pension', balance: 0, contrib: 0, freq: 'biweekly', due: '', payroll: true, auto: true, updatedAt: 0 };
    list.push(inv);
  }
  for (let i = list.length - 1; i >= 0; i--) if (list[i].id === PENSION_ID && list[i] !== inv) list.splice(i, 1); // only ever one
  Object.assign(inv, { kind: 'pension', payroll: true, auto: true, balance: p.total, contrib: p.perCheck });
  const f = payInfo(st).freq; if (f && FREQ[f]) inv.freq = f;
  return inv;
}
const invBalance = (st, i) => i.id === PENSION_ID ? pension(st).total : num(i.balance);
const SPEND_CATS = { groceries: 'Groceries', eating: 'Eating out', transport: 'Gas & transport', shopping: 'Shopping', fun: 'Fun', health: 'Health', home: 'Home', other: 'Other' };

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
const monthStart = (s, n = 0) => { const d = parse(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };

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

/** The pay period containing `today`: from the last payday (inclusive) to the next one (exclusive). */
function payPeriod(pay, today) {
  const before = paydays(pay, addDays(today, -40), addDays(today, 1));
  const next = paydays(pay, addDays(today, 1), addDays(today, 40))[0] || addDays(today, 14);
  const start = before.length ? before[before.length - 1] : addDays(next, -14);
  return { start, next, days: daysBetween(start, next), daysLeft: daysBetween(today, next) };
}

/* ---------- data ---------- */
function defaultState() {
  return {
    version: 2,
    view: 'spending',
    name: '',
    paychecks: [],        // { id, date, amount (take-home), gross, deds: { typeId: amount }, note }
    deductionTypes: defaultDeductions(), // { id, name, group }: what comes out of each paycheck; editable
    payFreq: 'auto',      // 'auto' works it out from paycheck dates
    payDay: '4',          // weekday the money arrives (0 Sunday … 6 Saturday); 'auto' goes by the dates paychecks were logged on
    avgOver: 'all',       // which paychecks the average uses: 'all', 'year' (last 12 months) or a count
    pay: { amount: 0, freq: 'biweekly', anchor: '' }, // older fixed estimate, used only until a paycheck is logged
    started: '',          // first day used: the pay period you start in only counts from here
    buffer: 200,          // keep at least this in checking
    bills: [],            // { id, name, amount, back, freq, due, cat }
    debts: [],            // loans: { id, name, kind, owed, apr, payment, freq, due }; cards (kind 'card'): { id, name, kind, owed, due }, paid in full
    investments: [],      // { id, name, kind, balance, contrib, freq, due, payroll, history }
    invV3: true,          // Robinhood, NYL and Crypto blocks
    accounts: starterAccounts(), // { id, name, kind, balance, updatedAt, buckets? }: buckets = [{ id, name, balance, target, date }]
    acctV2: true,         // the four PNC/Ally accounts
    goals: [],            // { id, name, target, saved, date, perCheck }
    spends: [],           // { id, date, amount, back (paid back to you), cat, note, at }
    incomes: [],          // extra income on top of paychecks: { id, date, amount, from (who), name (what for) }
    dedV2: true,          // deductions are Taxes + Pension
    noBack: true,         // "paid back" is gone: money someone gives you is extra income
    payer: '',            // who usually pays you back
    limits: {},           // spending category -> monthly limit
    snapshots: [],        // { date, cash, invested, owe, net }
  };
}

/* ---------- cash accounts: PNC Checking, PNC Reserve, PNC Savings, Ally Savings (with buckets) ---------- */
const ACCOUNTS = [['acct-pnc-checking', 'PNC Checking', 'checking'], ['acct-pnc-reserve', 'PNC Reserve', 'savings'], ['acct-pnc-savings', 'PNC Savings', 'savings'], ['acct-ally', 'Ally Savings', 'savings']];
/** Someone new starts with a plain checking and savings (savings can hold buckets for goals). */
const starterAccounts = () => [{ id: 'acct-checking', name: 'Checking', kind: 'checking', balance: 0, updatedAt: 0 }, { id: 'acct-savings', name: 'Savings', kind: 'savings', balance: 0, updatedAt: 0, buckets: [] }];
const defaultAccounts = () => ACCOUNTS.map(([id, name, kind]) => ({ id, name, kind, balance: 0, updatedAt: 0, ...(id === 'acct-ally' ? { buckets: [] } : {}) }));
/**
 * Older data had "Checking" and "Savings": they become PNC Checking and PNC Savings (balances kept),
 * and any of the four that's missing is added. Ids are fixed so two devices that both upgrade agree.
 */
function upgradeAccounts(st) {
  const byName = n => st.accounts.find(a => String(a.name).trim().toLowerCase() === n.toLowerCase());
  const chk = byName('Checking'); if (chk && !byName('PNC Checking')) chk.name = 'PNC Checking';
  const sav = byName('Savings'); if (sav && !byName('PNC Savings')) sav.name = 'PNC Savings';
  for (const [id, name, kind] of ACCOUNTS) if (!byName(name) && !st.accounts.some(a => a.id === id)) st.accounts.push({ id, name, kind, balance: 0, updatedAt: 0 });
  const ally = byName('Ally Savings'); if (ally && !Array.isArray(ally.buckets)) ally.buckets = [];
  const order = ACCOUNTS.map(([, n]) => n.toLowerCase()), rank = a => { const i = order.indexOf(String(a.name).toLowerCase()); return i < 0 ? 99 : i; };
  st.accounts.sort((a, b) => rank(a) - rank(b));
}
/** Every bucket (Ally's, or any account's), in your order. */
const allBuckets = st => (st.accounts || []).flatMap(a => (a.buckets || []).map(b => ({ ...b, acct: a.name, acctId: a.id })));
const hasBuckets = a => Array.isArray(a.buckets) && a.buckets.length > 0;
/** An account with buckets is worth what its buckets add up to. */
function syncBuckets(st) { for (const a of st.accounts || []) if (hasBuckets(a)) a.balance = r2(sum(a.buckets, b => num(b.balance))); }

/* ---------- investment blocks: Robinhood, NYL and Crypto are always there ---------- */
const INVESTMENTS = [['inv-robinhood', 'Robinhood', 'brokerage', /robin\s*hood/i], ['inv-nyl', 'NYL', 'other', /\bnyl\b|new york life/i], ['inv-crypto', 'Crypto', 'crypto', /crypto|coinbase|bitcoin|btc/i]];
const blankInv = (id, name, kind) => ({ id, name, kind, balance: 0, recurring: false, contrib: 0, freq: 'monthly', due: '', payroll: false, growth: 0, updatedAt: 0, history: [] });
const defaultInvestments = () => INVESTMENTS.map(([id, name, kind]) => blankInv(id, name, kind));
/**
 * Make sure the Robinhood, NYL and Crypto blocks exist. One you already have (matched by name, or a crypto-kind account)
 * is kept as it is; a missing one is added at $0. Those three come first, in that order. Ids are fixed so two devices agree.
 */
function ensureInvestments(st) {
  const list = st.investments, taken = new Set();
  for (const [id, name, kind, re] of INVESTMENTS) {
    const have = list.find(i => !taken.has(i) && i.id !== PENSION_ID && (i.id === id || re.test(String(i.name)) || (kind === 'crypto' && i.kind === 'crypto')));
    if (have) taken.add(have); else { const n = blankInv(id, name, kind); list.push(n); taken.add(n); }
  }
  const rank = i => { const k = INVESTMENTS.findIndex(([id, , , re]) => i.id === id || re.test(String(i.name)) || (id === 'inv-crypto' && i.kind === 'crypto')); return k < 0 ? 99 : k; };
  st.investments = list.map((i, k) => [i, k]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([i]) => i);
}

/** Accept a saved state (this version, or the earlier Daybook format). */
function load(raw) {
  if (!raw || typeof raw !== 'object' || !raw.pay || !Array.isArray(raw.spends)) return null;
  const st = { ...defaultState(), ...raw };
  if (raw.version !== 2) {
    // Daybook v1: debts were bills in the 'debt' category; investment accounts sat with cash accounts.
    const oldBills = Array.isArray(raw.bills) ? raw.bills : [];
    st.bills = oldBills.filter(b => b.cat !== 'debt').map(b => ({ ...b, cat: BILL_CATS[b.cat] ? b.cat : 'other' }));
    st.debts = oldBills.filter(b => b.cat === 'debt').map(b => ({ id: b.id, name: b.name, kind: 'other', owed: num(b.owed), apr: num(b.apr), payment: num(b.amount), freq: b.freq, due: b.due }));
    const accts = Array.isArray(raw.accounts) ? raw.accounts : [];
    st.accounts = accts.filter(a => a.kind === 'checking' || a.kind === 'savings');
    st.investments = accts.filter(a => !(a.kind === 'checking' || a.kind === 'savings')).map(a => ({ id: a.id, name: a.name, kind: 'other', balance: num(a.balance), contrib: 0, freq: 'monthly', due: '', payroll: false, updatedAt: a.updatedAt || 0 }));
    st.snapshots = (raw.snapshots || []).map(s => ({ date: s.date, cash: num(s.have), invested: 0, owe: num(s.owe), net: num(s.net) }));
    st.view = 'spending';
    st.version = 2;
  }
  for (const k of ['paychecks', 'bills', 'debts', 'investments', 'accounts', 'goals', 'spends', 'incomes', 'snapshots']) if (!Array.isArray(st[k])) st[k] = [];
  if (!st.payFreq) st.payFreq = 'auto';
  if (!Array.isArray(st.deductionTypes)) st.deductionTypes = defaultDeductions();
  for (const t of st.deductionTypes) if (t.usual === undefined) {
    const d = LEGACY_DEDUCTIONS.find(([n]) => n.toLowerCase() === String(t.name).toLowerCase());
    t.usual = d ? d[2] : 0;
  }
  if (!raw.dedV2) { collapseDeductions(st); st.dedV2 = true; }
  if (!raw.noBack) { foldPaidBack(st); st.noBack = true; }
  if (!raw.acctV2) { upgradeAccounts(st); st.acctV2 = true; }
  if (!raw.invV3) { ensureInvestments(st); st.invV3 = true; }
  if (!raw.billV2) { for (const b of st.bills) if (b.varies === undefined) b.varies = b.cat === 'utilities' || VARIES_RE.test(String(b.name)); st.billV2 = true; }
  dedupePay(st);
  syncBuckets(st);
  if (!st.avgOver || +st.avgOver === 6) st.avgOver = 'all';   // every paycheck is the default (6 was the old one)
  if (!st.limits || typeof st.limits !== 'object') st.limits = {};
  if (!PAY_FREQ[st.pay.freq]) st.pay.freq = 'biweekly';
  // Pension v2: the Pension balance is now worked out from every paycheck. Keep the old running balance for reference.
  if (!st.pensionV2) {
    const old = st.investments.find(i => i.id === PENSION_ID);
    if (old && old.oldBalance === undefined) old.oldBalance = num(old.balance);
    st.pensionV2 = true;
  }
  if (!isFinite(parseFloat(st.pensionBefore))) st.pensionBefore = 0;
  // Investments keep a balance history for the chart; older ones start from their current balance.
  for (const i of st.investments) if (i.id !== PENSION_ID && !Array.isArray(i.history)) {
    i.history = [];
    if (num(i.balance) > 0) recordBalance(i, num(i.updatedAt) > 0 ? iso(new Date(num(i.updatedAt))) : iso(new Date()));
  }
  syncPension(st);
  return st;
}
/* ---------- pay, from the paychecks you log ---------- */
/**
 * A paycheck saved twice (same date, same take-home) counts once. The copy you entered yourself stays;
 * one that came with the starting pay history goes. Returns how many were dropped.
 */
function dedupePay(st) {
  const keep = new Map(), mine = p => (String(p.id).startsWith('base-') ? 0 : 2) + (p.note ? 1 : 0);
  for (const p of st.paychecks || []) {
    const k = p.date + '|' + r2(num(p.amount)), had = keep.get(k);
    if (!had || mine(p) > mine(had)) keep.set(k, p);
  }
  const before = (st.paychecks || []).length;
  st.paychecks = (st.paychecks || []).filter(p => keep.get(p.date + '|' + r2(num(p.amount))) === p);
  return before - st.paychecks.length;
}
const SEMI_ANCHOR = '2026-01-15'; // twice-monthly pay is always the 15th and the last day
/** How often you're paid, read from paycheck dates. Needs two paychecks; null until then. */
function detectFreq(dates) {
  const ds = [...new Set(dates)].sort().slice(-9);
  if (ds.length < 2) return null;
  const gaps = ds.slice(1).map((d, i) => daysBetween(ds[i], d)).sort((a, b) => a - b);
  const g = gaps[Math.floor(gaps.length / 2)];
  if (g <= 10) return 'weekly';
  if (g <= 20) {
    const onSemiDays = ds.every(d => { const x = parse(d), day = x.getDate(), last = lastDay(x.getFullYear(), x.getMonth()); return (day >= 13 && day <= 17) || day >= last - 3 || day <= 2; });
    return onSemiDays && !gaps.every(x => x === 14) ? 'semimonthly' : 'biweekly';
  }
  if (g <= 45) return 'monthly';
  return null;
}
/**
 * Everything about your pay: the average of your recent paychecks, how often you're paid
 * (detected, or chosen), and the schedule anchored on your latest paycheck.
 */
/**
 * Pay stubs often carry a different date than the day the money lands (a Friday check date, paid Thursday).
 * With a payday set, weekly and every-2-weeks paychecks count on the nearest such weekday (up to 3 days either way).
 */
function paidOn(st, freq) {
  const want = parseInt(st.payDay, 10);
  if (!(want >= 0 && want <= 6) || !(freq === 'weekly' || freq === 'biweekly')) return null;
  return d => { let k = (want - parse(d).getDay() + 7) % 7; if (k > 3) k -= 7; return addDays(d, k); };
}
/** The paycheck already logged for the same payday as `date` (stub dates count on your payday), if any. */
function payOnSameDay(st, date, exceptId) {
  const info = payInfo(st), shift = paidOn(st, info.freq) || (d => d), when = shift(date);
  return (st.paychecks || []).find(p => p.id !== exceptId && validDate(p.date) && shift(p.date) === when) || null;
}
/** The current pay period, and whether its paycheck still needs entering (it's payday or after, and none is logged). */
function payDue(st, today) {
  if (!isSetUp(st)) return null;
  const info = payInfo(st), p = payPeriod(info, today);
  if (info.list.some(x => x.date >= p.start && x.date < p.next)) return null;
  return { date: p.start, next: p.next, today: p.start === today };
}
function payInfo(st) {
  const list = (st.paychecks || []).filter(p => validDate(p.date) && num(p.amount) > 0).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  if (list.length) {
    const yearAgo = addDays(list[list.length - 1].date, -364);
    const recent = !st.avgOver || st.avgOver === 'all' ? list : st.avgOver === 'year' ? list.filter(p => p.date >= yearAgo) : list.slice(-Math.max(1, +st.avgOver));
    const amounts = recent.map(p => num(p.amount));
    const detected = detectFreq(list.map(p => p.date));
    const freq = st.payFreq && st.payFreq !== 'auto' && PAY_FREQ[st.payFreq] ? st.payFreq : detected;
    const shift = paidOn(st, freq), paid = list.map(p => shift ? { ...p, logged: p.date, date: shift(p.date) } : p);
    const last = paid[paid.length - 1].date;
    return { source: 'paychecks', amount: sum(amounts) / amounts.length, freq, detected, anchor: freq === 'semimonthly' ? SEMI_ANCHOR : last,
      last, list: paid, recent, used: recent.length, min: Math.min(...amounts), max: Math.max(...amounts) };
  }
  if (num(st.pay?.amount) > 0 && validDate(st.pay.anchor) && PAY_FREQ[st.pay.freq])
    return { source: 'estimate', amount: num(st.pay.amount), freq: st.pay.freq, detected: null, anchor: st.pay.anchor, last: null, list: [], used: 0, min: num(st.pay.amount), max: num(st.pay.amount) };
  return { source: 'none', amount: 0, freq: null, detected: null, anchor: '', last: null, list: [], used: 0, min: 0, max: 0 };
}
const isSetUp = st => { const p = payInfo(st); return p.amount > 0 && !!p.freq && validDate(p.anchor); };

/**
 * Average deductions over the same recent paychecks the pay average uses, counting only paychecks
 * where you entered gross pay or deductions. Null until there's at least one.
 */
function deductionSummary(st) {
  const info = payInfo(st);
  const detailed = (info.recent || []).filter(p => num(p.gross) > 0 || Object.values(p.deds || {}).some(v => num(v) > 0));
  if (!detailed.length) return null;
  const n = detailed.length, withGross = detailed.filter(p => num(p.gross) > 0);
  const byType = st.deductionTypes.map(t => ({ ...t, avg: sum(detailed, p => num(p.deds?.[t.id])) / n }));
  const byGroup = {};
  for (const t of byType) byGroup[t.group] = (byGroup[t.group] || 0) + t.avg;
  const gross = withGross.length ? sum(withGross, p => num(p.gross)) / withGross.length : 0;
  const checks = PAY_FREQ[info.freq]?.perYear || 0;
  return { count: n, byType, byGroup, total: sum(byType, t => t.avg), gross, net: sum(detailed, p => num(p.amount)) / n,
    taxRate: gross ? (byGroup.tax || 0) / gross : null, retirementMonthly: (byGroup.retirement || 0) * checks / 12 };
}

/* ---------- money that leaves checking on a schedule ---------- */
/** Bills, debt payments and investment contributions (not ones taken from your paycheck before payday). */
function scheduled(st) {
  return [
    ...st.bills.map(b => ({ id: b.id, type: 'bill', name: b.name, amount: billEstimate(b), freq: b.freq, due: b.due, varies: !!b.varies, src: b })),
    ...loans(st).map(d => ({ id: d.id, type: 'debt', name: d.name, amount: num(d.payment), freq: d.freq || 'monthly', due: d.due })),
    ...st.investments.filter(i => !i.payroll && num(i.contrib) > 0).map(i => ({ id: i.id, type: 'invest', name: i.name, amount: num(i.contrib), freq: i.freq || 'monthly', due: i.due })),
  ];
}
const perYear = item => num(item.amount) * (FREQ[item.freq]?.perYear || 0);
const monthlyOf = item => perYear(item) / 12;
const nextDate = (item, today) => repeats(item.freq, item.due, today, addDays(today, 400))[0] || null;
/** Credit cards are paid in full each month: no interest, and the payment just covers purchases already logged as spending. */
const isCard = d => d.kind === 'card';
const loans = st => st.debts.filter(d => !isCard(d));
const cards = st => st.debts.filter(isCard);
/** What a purchase or bill really costs you: the amount minus what someone paid you back. */
const yourShare = x => Math.max(0, num(x.amount) - num(x.back));
/**
 * Bills like water or electric change every time. Each time one comes in you enter what it actually was
 * (saved against that due date); until then it's budgeted at the average of the last three (or your guess).
 * Rent, insurance and subscriptions stay fixed. Loans live in debts and are always fixed.
 */
const VARIES_RE = /water|sewer|pseg|electric|power|energy|gas\b|utilit|heat|trash|internet|phone|cell/i;
const billPaid = b => (Array.isArray(b.paid) ? b.paid : []).filter(p => validDate(p.for) && num(p.amount) >= 0).sort((a, c) => a.for < c.for ? -1 : a.for > c.for ? 1 : 0);
function billEstimate(b) {
  if (!b.varies) return yourShare(b);
  const last = billPaid(b).slice(-3);
  return last.length ? r2(sum(last, p => num(p.amount)) / last.length) : yourShare(b);
}
const billActual = (b, due) => b && b.varies ? billPaid(b).find(p => p.for === due) || null : null;
/** Save what a changing bill actually was for one due date (replaces an earlier entry for the same date). */
function setBillActual(b, due, amount, today) {
  b.paid = billPaid(b).filter(p => p.for !== due).concat({ for: due, amount: r2(Math.max(0, num(amount))), at: today });
  b.paid.sort((a, c) => a.for < c.for ? -1 : 1);
  if (b.paid.length > 24) b.paid = b.paid.slice(-24);
  return b;
}
/** The due date a changing bill is waiting on: the most recent one (up to 10 days back) that has no amount yet, else the next. */
function billNeeds(b, today) {
  if (!b.varies) return null;
  const recent = repeats(b.freq, b.due, addDays(today, -10), addDays(today, 1)).filter(d => !billActual(b, d));
  if (recent.length) return recent[recent.length - 1];
  const next = repeats(b.freq, b.due, addDays(today, 1), addDays(today, 400))[0];
  return next && !billActual(b, next) ? next : null;
}
const goalDone = g => num(g.target) > 0 && num(g.saved) >= num(g.target);

/* ---------- the day-to-day number ---------- */
/**
 * Each paycheck: pay − bills − debt payments − investing − goals (all averaged per paycheck) = money to spend that period.
 * Averaging keeps the daily number steady between a rent-heavy paycheck and a light one.
 */
function budget(st, today) {
  const info = payInfo(st), pay = info.amount, checks = PAY_FREQ[info.freq]?.perYear || 26;
  const items = scheduled(st);
  const perCheck = type => sum(items.filter(i => i.type === type), perYear) / checks;
  const bills = perCheck('bill'), debt = perCheck('debt'), invest = perCheck('invest');
  const goals = sum(st.goals.filter(g => !goalDone(g)), g => num(g.perCheck));
  const spendable = pay - bills - debt - invest - goals;          // an average pay period
  const period = payPeriod(info, today);
  // This pay period: the paycheck you entered for it (nothing until you do), minus the bills, loan payments,
  // investing and goal transfers that actually fall between this payday and the next.
  const actual = info.list.filter(p => p.date >= addDays(period.start, -3) && p.date < period.next).pop();
  const payNow = actual ? num(actual.amount) : 0;
  const due = dueBetween(st, period.start, period.next);
  const spendableNow = payNow - due.total;
  const partial = 1, thisPeriod = spendableNow;
  // Started using the app mid-period with no paycheck for it yet: purchases before you started aren't in this budget.
  const counted = !actual && validDate(st.started) && st.started > period.start ? st.started : period.start;
  const spent = sum(st.spends.filter(s => s.date >= counted && s.date < period.next), yourShare);
  const spentToday = sum(st.spends.filter(s => s.date === today), yourShare);
  const extra = r2(sum(extraBetween(st, counted, period.next), i => num(i.amount)));   // extra income lands straight in this period
  const available = thisPeriod + extra;
  const left = available - spent;
  const allowanceToday = (left + spentToday) / Math.max(1, period.daysLeft);
  const m = x => x * checks / 12;
  return {
    pay, payNow, payIsActual: !!actual, payMissing: !actual, due, info, checks, perCheck: { bills, debt, invest, goals }, spendable, spendableNow, thisPeriod, extra, available, partial, period, spent, spentToday, left,
    allowanceToday, safeToday: allowanceToday - spentToday, perDay: spendable / Math.max(1, period.days),
    monthly: { income: m(pay), bills: m(bills), debt: m(debt), invest: m(invest), goals: m(goals), spending: m(spendable),
      payrollInvest: sum(st.investments.filter(i => i.payroll && i.id !== PENSION_ID), i => monthlyOf({ amount: i.contrib, freq: i.freq || 'monthly' })) + m(pension(st).usual) },
  };
}

/**
 * "Paid back" is replaced by extra income. A purchase that someone paid you back for becomes the full purchase
 * plus an extra-income entry from them on the same day, so what's left this pay period doesn't change.
 * A bill they paid part of each time keeps just your share. Ids are fixed so two devices that both upgrade agree.
 */
function foldPaidBack(st) {
  const who = String(st.payer || '').trim() || 'Paid back';
  for (const s of st.spends || []) {
    const back = Math.min(num(s.amount), num(s.back));
    if (back > 0 && !(st.incomes || []).some(i => i.id === 'back-' + s.id))
      st.incomes.push({ id: 'back-' + s.id, date: s.date, amount: r2(back), from: who, name: s.note || SPEND_CATS[s.cat] || 'Purchase' });
    delete s.back;
  }
  for (const b of st.bills || []) { if (num(b.back) > 0) b.amount = r2(yourShare(b)); delete b.back; }
}
/** Extra income logged in [from, to). */
const extraBetween = (st, from, to) => (st.incomes || []).filter(i => validDate(i.date) && i.date >= from && i.date < to && num(i.amount) > 0);

/**
 * What's scheduled to leave checking in [from, to), by its real due dates: bills (the amount you entered for that
 * bill if it varies, else its usual amount), loan payments, investing from checking and goal transfers on paydays.
 * Card due dates are left out because those purchases already count as spending.
 */
function dueBetween(st, from, to) {
  const ev = events(st, from, to), by = { bill: 0, debt: 0, invest: 0, goal: 0 }, list = [];
  for (const [date, l] of Object.entries(ev)) for (const e of l) if (!e.info && e.type in by) {
    by[e.type] += Math.abs(num(e.amount)); if (e.type !== 'goal') list.push({ ...e, date, amount: Math.abs(num(e.amount)) });
  }
  list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  return { bills: r2(by.bill), debt: r2(by.debt), invest: r2(by.invest), goals: r2(by.goal), total: r2(by.bill + by.debt + by.invest + by.goal), list };
}
/** Left to spend over [from, to) from real money: paychecks entered and extra income, minus what's due in it. */
function spendableBetween(st, from, to) {
  const info = payInfo(st), pay = sum(info.list.filter(p => p.date >= from && p.date < to), p => num(p.amount));
  const extra = sum(extraBetween(st, from, to), i => num(i.amount)), due = dueBetween(st, from, to);
  return { pay: r2(pay), extra: r2(extra), due, total: r2(pay + extra - due.total) };
}

/* ---------- checking, day by day ---------- */
/**
 * From when checking was last updated: paychecks in; bills, debt payments, investing and goal transfers out;
 * purchases logged since the update; and your daily amount from today on.
 * Returns the balance at the end of each day from today to today + horizon.
 */
function forecast(st, today, horizon = 60) {
  const b = budget(st, today);
  const checking = st.accounts.filter(a => a.kind === 'checking');
  const updatedAt = Math.max(0, ...checking.map(a => num(a.updatedAt)));
  const asOf = updatedAt ? iso(new Date(updatedAt)) : today;
  const start = asOf < today ? asOf : today;
  let bal = sum(checking, a => num(a.balance));
  if (updatedAt) bal -= sum(st.spends.filter(s => !s.via && num(s.at) > updatedAt && s.date <= today), yourShare);   // purchases with "paid with" already moved checking (or went on a card)
  const end = addDays(today, horizon);
  const ev = events(st, addDays(start, 1), end, b, today, true);
  const restPerDay = b.period.daysLeft > 1 ? Math.max(0, b.left - Math.max(0, b.safeToday)) / (b.period.daysLeft - 1) : 0;
  const byDay = {};
  let low = null;
  for (let d = start; d < end; d = addDays(d, 1)) {
    if (d > start) for (const e of ev[d] || []) if (!e.info) bal += e.amount;  // card payments cover purchases already counted as spending
    if (d === today) bal -= Math.max(0, b.safeToday);
    else if (d > today) bal -= d < b.period.next ? restPerDay : Math.max(0, b.perDay);
    if (d >= today) { byDay[d] = bal; if (!low || bal < low.bal) low = { bal, date: d }; }
  }
  return { byDay, low, asOf: start, updated: !!updatedAt, events: ev };
}

/** Everything scheduled per day in [from, to): paydays (+), goal transfers, bills, loan payments, investing (−), and each card's next due date (shown, not counted). */
function events(st, from, to, b = null, today = from, withExpected = false) {
  const out = {}, add = (d, e) => (out[d] = out[d] || []).push(e);
  const goals = b ? b.perCheck.goals : sum(st.goals.filter(g => !goalDone(g)), g => num(g.perCheck));
  const info = payInfo(st), payday = (d, e) => { add(d, e); if (goals > 0) add(d, { type: 'goal', name: 'To goals', amount: -goals }); };
  for (const p of info.list) if (p.date >= from && p.date < to) payday(p.date, { type: 'pay', name: p.note ? `Paycheck · ${p.note}` : 'Paycheck', amount: num(p.amount), actual: true, id: p.id });
  if (withExpected && isSetUp(st)) for (const d of paydays(info, from, to)) if (!info.last || d > info.last) payday(d, { type: 'pay', name: 'Expected paycheck', amount: info.amount, expected: true });
  for (const i of extraBetween(st, from, to)) add(i.date, { type: 'extra', name: [i.from, i.name].filter(Boolean).join(' · ') || 'Extra income', amount: num(i.amount), id: i.id });
  for (const item of scheduled(st)) for (const d of repeats(item.freq, item.due, from, to)) {
    const act = item.varies ? billActual(item.src, d) : null;
    add(d, { type: item.type, name: item.name, amount: -(act ? num(act.amount) : item.amount), id: item.id, est: !!item.varies && !act });
  }
  for (const c of cards(st)) {
    const due = num(c.owed) > 0 && repeats('monthly', c.due, today, addDays(today, 40))[0];
    if (due && due >= from && due < to) add(due, { type: 'card', name: `${c.name} due`, amount: -num(c.owed), id: c.id, info: true });
  }
  return out;
}

/** A calendar month: 6 weeks of days starting on Sunday, each with its scheduled items and logged spending. */
function calendarMonth(st, monthISO, today) {
  const first = monthStart(monthISO), d0 = parse(first);
  const gridStart = addDays(first, -d0.getDay());
  const gridEnd = addDays(gridStart, 42);
  const ev = events(st, gridStart, gridEnd, null, today), info = payInfo(st);
  const pays = new Set(isSetUp(st) ? [...info.list.map(p => p.date), ...paydays(info, gridStart, gridEnd)] : info.list.map(p => p.date));
  const days = [];
  for (let d = gridStart; d < gridEnd; d = addDays(d, 1)) {
    const spent = sum(st.spends.filter(s => s.date === d), yourShare);
    days.push({ date: d, inMonth: d.slice(0, 7) === first.slice(0, 7), isToday: d === today, payday: pays.has(d), events: ev[d] || [], spent });
  }
  const inMonth = days.filter(x => x.inMonth);
  const total = type => -sum(inMonth.flatMap(x => x.events.filter(e => e.type === type)), e => e.amount);
  return { first, days, totals: { pay: -total('pay'), bill: total('bill'), debt: total('debt'), invest: total('invest'), card: total('card'), spent: sum(inMonth, x => x.spent) } };
}

/* ---------- money in and out over a span (a pay period, or one day) ---------- */
const FLOW_OUT = { bill: 'Bills', debt: 'Loans', invest: 'Investing', goal: 'To goals' };
/**
 * What actually moved in [from, to): paychecks you logged and extra income in; bills, loans, investing,
 * goal transfers and your purchases by category out. Nothing is estimated: anything after `today` isn't counted.
 * Card due dates are left out because the purchases on the card already count as spending.
 */
function flowBetween(st, from, to, today) {
  const ev = events(st, from, to, null, today), inn = { pay: 0, extra: 0 }, out = {};
  for (const [d, list] of Object.entries(ev)) for (const e of list) {
    if (e.info || d > today) continue;
    if (e.type === 'pay' || e.type === 'extra') { inn[e.type] += num(e.amount); continue; }
    if (FLOW_OUT[e.type]) out[e.type] = (out[e.type] || 0) + Math.abs(num(e.amount));
  }
  const sp = spendingBetween(st, from, to);
  for (const [c, v] of Object.entries(sp.byCat)) out['spend:' + c] = (out['spend:' + c] || 0) + v;
  const label = k => k.startsWith('spend:') ? (SPEND_CATS[k.slice(6)] || 'Other') : FLOW_OUT[k];
  const rows = Object.entries(out).filter(([, v]) => v > 0.004).map(([key, amount]) => ({ key, label: label(key), amount: r2(amount), spend: key.startsWith('spend:') }))
    .sort((x, y) => y.amount - x.amount);
  const totalIn = r2(inn.pay + inn.extra), totalOut = r2(sum(rows, r => r.amount));
  return { from, to, in: { pay: r2(inn.pay), extra: r2(inn.extra), total: totalIn }, out: rows,
    totalOut, spent: r2(sp.total), left: r2(totalIn - totalOut), purchases: sp.list };
}
/** The pay period `back` periods before the one containing `today` (0 = this one). */
function periodBack(info, today, back = 0) {
  let p = payPeriod(info, today);
  for (let i = 0; i < back; i++) p = payPeriod(info, addDays(p.start, -1));
  return p;
}

/* ---------- spending ---------- */
function spendingBetween(st, from, to) {
  const list = st.spends.filter(s => s.date >= from && s.date < to);
  const byCat = {};
  for (const s of list) byCat[s.cat] = (byCat[s.cat] || 0) + yourShare(s);
  const total = sum(list, yourShare);
  return { list, byCat, total, perDay: total / Math.max(1, daysBetween(from, to)) };
}
function dailyTotals(st, today, days) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) { const d = addDays(today, -i); out.push({ date: d, total: sum(st.spends.filter(s => s.date === d), yourShare) }); }
  return out;
}

/* ---------- category guess for a purchase note: "chipotle" → Eating out ---------- */
const CAT_WORDS = {
  groceries: ['kroger', 'costco', 'aldi', 'shoprite', 'acme', 'wegmans', 'walmart', 'target', 'trader', 'whole foods', 'lidl', 'stop & shop', 'stop and shop', 'grocer', 'groceries', 'food lion', 'publix', 'sams', "sam's", 'bj', "bj's"],
  eating: ['chipotle', 'mcdonald', 'wendy', 'taco', 'pizza', 'starbucks', 'dunkin', 'coffee', 'sub', 'jersey mike', 'chick', 'panera', 'restaurant', 'lunch', 'dinner', 'breakfast', 'bar', 'beer', 'drinks', 'doordash', 'uber eats', 'grubhub', 'diner', 'bagel', 'sushi', 'wings', 'burger', 'cava', 'sweetgreen'],
  transport: ['wawa', 'sheetz', 'gas', 'fuel', 'shell', 'exxon', 'sunoco', 'bp', 'quickchek', 'uber', 'lyft', 'toll', 'ezpass', 'parking', 'train', 'njt', 'transit', 'oil change', 'car wash', 'mechanic'],
  shopping: ['amazon', 'clothes', 'shoes', 'nike', 'best buy', 'apple', 'mall', 'gift', 'tj maxx', 'marshalls', 'old navy', 'kohl'],
  fun: ['movie', 'movies', 'concert', 'tickets', 'game', 'golf', 'bowling', 'netflix', 'steam', 'xbox', 'playstation', 'trip', 'hotel', 'fanduel', 'draftkings'],
  health: ['cvs', 'walgreens', 'rite aid', 'pharmacy', 'doctor', 'dentist', 'gym', 'copay', 'medicine', 'vitamin'],
  home: ['home depot', 'lowes', "lowe's", 'ikea', 'furniture', 'cleaning', 'laundry', 'hardware', 'bed bath'],
};
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Category for a note: whatever you picked last time for the same place, else a keyword guess. */
function guessCat(note, spends) {
  const n = String(note || '').toLowerCase().trim(); if (!n) return null;
  const prev = (spends || []).filter(s => String(s.note || '').toLowerCase().trim() === n).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (prev && SPEND_CATS[prev.cat]) return prev.cat;
  for (const [c, words] of Object.entries(CAT_WORDS)) if (words.some(w => new RegExp('(^|[^a-z])' + escRe(w)).test(n))) return c;
  return null;
}
const titleCase = s => s.replace(/\b([a-z])/g, c => c.toUpperCase());
/** Places you buy from most (last 60 days): one tap logs them again. */
function regulars(spends, today, n = 6) {
  const by = new Map();
  for (const s of spends || []) {
    const key = String(s.note || '').toLowerCase().trim(); if (!key || s.date < addDays(today, -60)) continue;
    const g = by.get(key) || { note: s.note, count: 0, last: s };
    g.count++; if ((s.at || 0) >= (g.last.at || 0)) g.last = s; by.set(key, g);
  }
  return [...by.values()].sort((a, b) => b.count - a.count || (b.last.at || 0) - (a.last.at || 0)).slice(0, n)
    .map(g => ({ note: g.last.note, amount: num(g.last.amount), cat: g.last.cat, back: num(g.last.back), count: g.count }));
}

/* ---------- spending pace and money left after bills ---------- */
/**
 * What you really spend per day, from purchases logged over the last 90 days
 * (or since you started, if that's shorter, and at least 14 days so one big day doesn't skew it).
 */
function spendingPace(st, today) {
  const first = (st.spends || []).map(s => s.date).filter(validDate).sort()[0];
  const since = [addDays(today, -89), first || today].sort().pop();   // from your first logged purchase, up to 90 days back
  const days = Math.max(14, daysBetween(since, today) + 1), from = addDays(today, -(days - 1));
  const total = sum((st.spends || []).filter(s => s.date >= from && s.date <= today), yourShare);
  return { perDay: total / days, days, total, logged: (st.spends || []).length > 0 };
}
/**
 * Money you have left each paycheck after bills, loans, investing, fixed goal amounts and your real average spending.
 * Extra income adds its 90-day average too. `share` of it (0–1) is what goes to goals; the rest is cushion.
 */
function goalMoney(st, today) {
  const b = budget(st, today), pace = spendingPace(st, today), days = b.period.days || 14;
  const extra = sum(extraBetween(st, addDays(today, -89), addDays(today, 1)), i => num(i.amount)) / 90 * days;
  const leftover = b.spendable + extra - pace.perDay * days;
  const share = isFinite(parseFloat(st.goalShare)) ? Math.min(1, Math.max(0, parseFloat(st.goalShare))) : 0.75;
  return { leftover, share, toGoals: Math.max(0, leftover) * share, spendPerCheck: pace.perDay * days, extraPerCheck: extra, pace, budget: b };
}
/* ---------- investments: contributions on schedule, and where they're headed ---------- */
/**
 * Add each scheduled contribution since the last one counted, through today (like the pension adds each paycheck).
 * Contributions from your paycheck land on paydays; others on their own schedule from "next contribution".
 * Turn it off per investment with autoContrib = false. Returns true if anything changed.
 */
function applyContributions(st, today) {
  let changed = false;
  const info = payInfo(st);
  for (const i of st.investments || []) {
    if (i.id === PENSION_ID || !(num(i.contrib) > 0) || i.autoContrib === false) continue;
    const h = i.history || [], lastH = h.length ? h[h.length - 1].date : null;
    const start = i.contribThrough ? addDays(i.contribThrough, 1) : lastH ? addDays(lastH, 1) : addDays(today, 1);
    if (start > today) { if (!i.contribThrough) { i.contribThrough = today; changed = true; } continue; }
    const dates = i.payroll ? (isSetUp(st) ? paydays(info, start, addDays(today, 1)) : [])
      : validDate(i.due) ? repeats(i.freq || 'monthly', i.due, start, addDays(today, 1)) : [];
    for (const d of dates) addToBalance(i, num(i.contrib), d);
    i.contribThrough = today; changed = true;
  }
  return changed;
}
/** Expected yearly growth for projections: your number, else 6% for accounts you pay into and 0% for balance-only ones. */
const growthOf = i => isFinite(parseFloat(i.growth)) ? parseFloat(i.growth) : i.recurring === false || !(num(i.contrib) > 0) ? 0 : 6;   // balance-only accounts: no estimate unless you set one
/** Month-end balances for the next `months`, with contributions and expected growth. Pass several to add them up. */
function projectInvestments(list, today, months = 12) {
  const pts = [];
  let bals = list.map(i => num(i.balance));
  for (let m = 1; m <= months; m++) {
    bals = bals.map((v, k) => { const i = list[k], r = Math.pow(1 + growthOf(i) / 100, 1 / 12) - 1, c = num(i.contrib) > 0 && i.autoContrib !== false ? num(i.contrib) * (FREQ[i.freq || 'monthly']?.perYear || 12) / 12 : 0; return v * (1 + r) + c; });
    pts.push({ date: monthStart(today, m), total: r2(sum(bals, v => v)) });
  }
  return pts;
}
/** One investment's recorded balances through today. */
function invSeries(i, today) {
  const h = (i.history || []).filter(x => x.date <= today).map(x => ({ date: x.date, total: num(x.balance) }));
  if (h.length && h[h.length - 1].date !== today) h.push({ date: today, total: num(i.balance) });
  return h;
}

/* ---------- debt ---------- */
/** Months to pay off a balance with a monthly payment, and the interest paid on the way. */
function payoff(owed, aprPct, monthly) {
  const B = num(owed), P = num(monthly), r = num(aprPct) / 1200;
  if (B <= 0) return { months: 0, interest: 0 };
  if (P <= 0 || P <= B * r) return { months: Infinity, interest: Infinity };
  let bal = B, interest = 0, n = 0;
  while (bal > 0.005 && n < 1200) { const i = bal * r; interest += i; bal += i - P; n++; }
  return n >= 1200 ? { months: Infinity, interest: Infinity } : { months: n, interest };
}
const debtPayoff = d => payoff(d.owed, d.apr, monthlyOf({ amount: d.payment, freq: d.freq || 'monthly' }));
function debtSummary(st, today) {
  const open = loans(st).filter(d => num(d.owed) > 0), cs = cards(st).filter(c => num(c.owed) > 0);
  const plans = open.map(d => ({ d, p: debtPayoff(d) }));
  const months = plans.length ? Math.max(...plans.map(x => x.p.months)) : 0;
  return {
    owed: sum(open, d => num(d.owed)),
    monthly: sum(loans(st), d => monthlyOf({ amount: d.payment, freq: d.freq || 'monthly' })),
    cardsOwed: sum(cs, c => num(c.owed)),
    nextCard: today ? cs.map(c => ({ c, d: repeats('monthly', c.due, today, addDays(today, 40))[0] })).filter(x => x.d).sort((a, b) => a.d < b.d ? -1 : 1)[0] || null : null,
    interest: sum(plans, x => x.p.interest),
    months,                                   // until the last one is paid off (Infinity if one never is)
    highest: open.slice().sort((a, b) => num(b.apr) - num(a.apr))[0] || null,
  };
}

/* ---------- paying off a credit card ---------- */
/**
 * Places a card payment can come from: each account, or each bucket of an account that has buckets.
 * key is 'accountId' or 'accountId/bucketId'.
 */
const payPlaces = st => (st.accounts || []).flatMap(a => hasBuckets(a)
  ? a.buckets.map(b => ({ key: a.id + '/' + b.id, label: `${a.name} · ${b.name}`, balance: num(b.balance) }))
  : [{ key: a.id, label: a.name, balance: num(a.balance) }]);
/** Where a payment comes from unless you pick: the last place you used, else PNC Reserve, else the first. */
const defaultPayFrom = st => { const keys = payPlaces(st).map(p => p.key); return keys.includes(st.cardFrom) ? st.cardFrom : keys.includes('acct-pnc-reserve') ? 'acct-pnc-reserve' : keys[0] || ''; };
/**
 * Mark a card paid from an account (or one of its buckets): what's owed goes to $0 and that amount comes out of it.
 * Returns what's needed to undo. `now` is a timestamp (that balance counts as just updated).
 */
function payCard(st, id, now, from = defaultPayFrom(st)) {
  const c = cards(st).find(x => x.id === id);
  if (!c || !(num(c.owed) > 0)) return null;
  const [aid, bid] = String(from || '').split('/'), acct = st.accounts.find(a => a.id === aid) || null;
  const bucket = acct && bid ? (acct.buckets || []).find(b => b.id === bid) || null : null;
  if (acct && bid && !bucket) return null;
  const amount = r2(num(c.owed)), before = clone({ owed: c.owed, acct, bucket, cardFrom: st.cardFrom });
  c.owed = 0; c.paidAt = now; st.cardFrom = from;
  if (bucket) bucket.balance = r2(num(bucket.balance) - amount);
  if (acct) { if (bucket) syncBuckets(st); else acct.balance = r2(num(acct.balance) - amount); acct.updatedAt = now; }
  return { amount, card: c, account: acct, bucket, undo: () => {
    c.owed = before.owed; delete c.paidAt; st.cardFrom = before.cardFrom;
    if (bucket) bucket.balance = before.bucket.balance;
    if (acct) { acct.balance = before.acct.balance; acct.updatedAt = before.acct.updatedAt; }
  } };
}

/* ---------- what a purchase was paid with: a credit card (adds to what's owed) or PNC Checking (comes out of it) ---------- */
const CHECKING_ID = 'acct-pnc-checking', OTHER_VIA = 'other';
/** Choices for "Paid with": PNC Checking, each credit card, then cash/other (tracked as spending only). */
const spendPlaces = st => [
  ...(st.accounts || []).filter(a => a.id === CHECKING_ID || a.kind === 'checking').map(a => ({ key: a.id, label: a.name, kind: 'acct' })),
  ...cards(st).map(c => ({ key: c.id, label: c.name || 'Credit card', kind: 'card' })),
  { key: OTHER_VIA, label: 'Cash / other', kind: 'other' },
];
/** The last thing you paid with, else PNC Checking. */
const defaultVia = st => { const keys = spendPlaces(st).map(p => p.key); return keys.includes(st.lastVia) ? st.lastVia : keys.includes(CHECKING_ID) ? CHECKING_ID : keys[0]; };
/**
 * Put a purchase on (sign 1) or take it off (sign -1) what it was paid with: a card's owed goes up, checking goes down.
 * A card purchase from before the card was last marked Paid is settled: taking it off leaves the card alone.
 */
function applySpend(st, s, sign = 1) {
  if (!s || !s.via || s.via === OTHER_VIA) return;
  const a = r2(num(s.amount)) * sign, c = cards(st).find(x => x.id === s.via);
  if (c) { if (sign < 0 && num(c.paidAt) > num(s.at)) return; c.owed = r2(Math.max(0, num(c.owed) + a)); return; }
  const acct = (st.accounts || []).find(x => x.id === s.via);
  if (acct && !hasBuckets(acct)) { acct.balance = r2(num(acct.balance) - a); acct.updatedAt = Date.now(); }
}
/** Change a purchase (amount, what it was paid with, ...) and keep the card or account in step. */
function updateSpend(st, s, changes) {
  const settled = !!cards(st).find(x => x.id === s.via && num(x.paidAt) > num(s.at));
  const sameCard = settled && (changes.via === undefined || changes.via === s.via);
  if (!sameCard) applySpend(st, s, -1);
  Object.assign(s, changes);
  if (!sameCard) applySpend(st, s, 1);
}
/** Card purchases since it was last paid: what makes up "owed now". */
const cardPurchases = (st, c) => (st.spends || []).filter(s => s.via === c.id && !(num(c.paidAt) > num(s.at)));

/* ---------- investments over time ---------- */
/** Remember an investment's balance for the day (one point per day; the latest edit wins). */
function recordBalance(i, date) {
  const h = (i.history || []).filter(x => x.date !== date);
  h.push({ date, balance: r2(num(i.balance)) });
  i.history = h.sort((a, b) => a.date < b.date ? -1 : 1);
}
/**
 * Set what an investment was worth on a day. Today (or a day after every recorded one) changes the balance;
 * an earlier day only fills in the graph's past, and the balance now stays as it is.
 */
function setBalance(i, amount, date) {
  const later = (i.history || []).some(x => x.date > date);
  if (later) { const keep = i.balance; i.balance = r2(num(amount)); recordBalance(i, date); i.balance = keep; }
  else { i.balance = r2(num(amount)); recordBalance(i, date); }
  return !later;
}
/** Put money into an investment on a day: the balance and every later point on its history go up by that much. */
function addToBalance(i, amount, date) {
  const a = r2(num(amount));
  i.balance = r2(num(i.balance) + a);
  const h = i.history || [];
  const before = h.filter(x => x.date <= date).pop();
  i.history = h.filter(x => x.date !== date).map(x => x.date > date ? { ...x, balance: r2(num(x.balance) + a) } : x);
  i.history.push({ date, balance: r2((before ? num(before.balance) : 0) + a) });
  i.history.sort((x, y) => x.date < y.date ? -1 : 1);
}
/**
 * Your investments (not the pension) added up on every day any balance changed, through today.
 * Each investment counts at its latest recorded balance as of that day.
 */
function investHistory(st, today, withPension = false) {
  const invs = (st.investments || []).filter(i => i.id !== PENSION_ID);
  const pts = withPension ? pension(st).points : [];
  const dates = [...new Set([...invs.flatMap(i => (i.history || []).map(x => x.date)), ...pts.map(p => p.date)])].filter(d => d <= today).sort();
  if (!dates.length) return [];
  if (dates[dates.length - 1] !== today) dates.push(today);
  const before = withPension ? Math.max(0, num(st.pensionBefore)) : 0;
  const penAt = d => { const p = pts.filter(x => x.date <= d); return p.length ? p[p.length - 1].total : before; };
  return dates.map(d => ({ date: d, total: r2(sum(invs, i => { const h = (i.history || []).filter(x => x.date <= d); return h.length ? num(h[h.length - 1].balance) : 0; }) + (withPension ? penAt(d) : 0)) }));
}

/* ---------- net worth ---------- */
function worth(st) {
  const cash = sum(st.accounts, a => num(a.balance));
  const invested = sum(st.investments, i => invBalance(st, i));   // pension counted once, from paychecks
  const owe = sum(st.debts, d => num(d.owed));
  return { cash, invested, owe, have: cash + invested, net: cash + invested - owe };
}

/* ---------- pay history: none built in. Yours lives on your device and in your account, not in this public code ---------- */
// [date, hours, gross, take-home]
const BASE_PAYCHECKS = [];
/** Add the pay history once (skipping dates already logged). Deleting one later keeps it deleted. */
function seedPaychecks(st, list = BASE_PAYCHECKS) {
  if (st.seededPay) return false;
  for (const [date, hours, gross, amount] of list)
    if (!st.paychecks.some(p => p.date === date)) st.paychecks.push({ id: 'base-' + date, date, amount, gross, hours, deds: {}, note: '' });
  st.seededPay = true;
  return true;
}

/* ---------- pasting pay history ---------- */
/**
 * Read paychecks out of text copied from a payroll site's check history. Works whether the copy keeps
 * rows on one line or puts every cell on its own line. After each date (MM-DD-YYYY or MM/DD/YYYY) the
 * money-looking numbers are hours, gross, net (or just gross, net).
 */
function parsePayTable(text) {
  const out = [], re = /\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/g, hits = [...String(text || '').matchAll(re)];
  hits.forEach((m, i) => {
    const date = `${m[3]}-${pad(+m[1])}-${pad(+m[2])}`;
    if (!validDate(date)) return;
    const rest = text.slice(m.index + m[0].length, i + 1 < hits.length ? hits[i + 1].index : undefined);
    const nums = (rest.match(/\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2}/g) || []).map(x => +x.replace(/,/g, ''));
    const [units, gross, net] = nums.length >= 3 ? nums : [0, ...nums];
    if (net > 0 && gross >= net) out.push({ date, gross: r2(gross), amount: r2(net), ...(units ? { hours: units } : {}) });
  });
  return out.sort((a, b) => a.date < b.date ? -1 : 1);
}

/* ---------- merging two devices' copies ---------- */
const VIEW_KEYS = ['view', 'range', 'calMonth', 'calDay', 'flowBack', 'editLimits', 'updatedAt'];
const ID_LISTS = ['paychecks', 'bills', 'debts', 'investments', 'accounts', 'goals', 'spends', 'incomes', 'deductionTypes'];
/** JSON with sorted keys, so two copies of the same data always compare equal. */
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
}
const same = (a, b) => stable(a) === stable(b);
/** The data that syncs: everything except which page or month you're looking at. */
function syncable(st) { const o = { ...(st || {}) }; for (const k of VIEW_KEYS) delete o[k]; return o; }
function mergeList(base, loc, rem, key, localWins) {
  const m = a => new Map((a || []).map(x => [x[key], x]));
  const bm = m(base), lm = m(loc), rm = m(rem), out = [];
  const ids = [...rm.keys(), ...[...lm.keys()].filter(id => !rm.has(id))];
  for (const id of ids) {
    const b = bm.get(id), l = lm.get(id), r = rm.get(id);
    if (l && r) out.push(same(l, b) ? r : same(r, b) ? l : localWins ? l : r);
    else if (l) { if (!(b && same(l, b))) out.push(l); }   // gone on the other device: drop it unless edited here
    else if (!(b && same(r, b))) out.push(r);
  }
  return out;
}
/**
 * Three-way merge: `base` is the copy both devices last agreed on. Each item (purchase, paycheck, bill…)
 * takes whichever side changed it; if both changed the same item, the newer side wins.
 */
/* ---------- alerts: what you asked to hear about, worked out from your data ---------- */
const ALERT_DEFAULTS = { due: 2, bill: true, card: true, debt: true, invest: false, payday: true, pace: true, goals: true };
const ALERT_DUE = { 0: 'Off', 1: 'The day before', 2: '2 days before', 3: '3 days before', 7: 'A week before' };
/** Your alert choices with defaults filled in. Low balance starts with checking at your "keep in checking" amount. */
function alertPrefs(st) {
  const a = { ...ALERT_DEFAULTS, ...(st.alerts || {}) };
  a.low = { ...((st.alerts && st.alerts.low) || (num(st.buffer) > 0 ? { [CHECKING_ID]: num(st.buffer) } : {})) };
  return a;
}
/** Everything that should be flagged today. Each has a stable key, so a notification is only ever sent once for it. */
function alertsNow(st, today) {
  const a = alertPrefs(st), out = [];
  for (const acct of st.accounts || []) {
    const min = num(a.low[acct.id]);
    if (min > 0 && num(acct.balance) < min) out.push({ key: `low:${acct.id}:${today}`, kind: 'low', title: `${acct.name} is under ${money(min, 0)}`, body: `It has ${money(num(acct.balance))}. Move some money in or slow down.` });
  }
  if (num(a.due) > 0) {
    const ev = events(st, today, addDays(today, num(a.due) + 1), null, today);
    for (const [d, list] of Object.entries(ev)) for (const e of list) {
      if (!['bill', 'card', 'debt', 'invest'].includes(e.type) || !a[e.type]) continue;
      const n = daysBetween(today, d), when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
      out.push({ key: `due:${e.type}:${e.id}:${d}`, kind: e.type, date: d, title: `${String(e.name).replace(/ due$/, '')} is due ${when}`, body: `${e.est ? 'About ' : ''}${money(Math.abs(e.amount))}${e.type === 'card' ? ' on the card' : ''}${e.est ? '. Enter the real amount when the bill comes.' : ''}` });
    }
  }
  if (a.payday && isSetUp(st)) {
    const info = payInfo(st), next = paydays(info, today, addDays(today, 2)).find(d => !info.last || d > info.last);
    if (next) out.push({ key: `pay:${next}`, kind: 'pay', date: next, title: `Payday ${next === today ? 'today' : 'tomorrow'}`, body: 'Open CashOut and enter what landed.' });
  }
  if (a.pace && isSetUp(st)) {
    const b = budget(st, today);
    if (!b.payMissing && b.left < -0.5) out.push({ key: `pace:period:${b.period.start}`, kind: 'pace', title: `You're ${money(-b.left, 0)} over this pay period`, body: 'Anything more comes out of next paycheck.' });
    const m0 = today.slice(0, 8) + '01', mEnd = iso(new Date(+today.slice(0, 4), +today.slice(5, 7), 1));
    const mSpent = (st.spends || []).filter(x => x.date >= m0 && x.date < mEnd).reduce((t, x) => t + Math.max(0, num(x.amount) - num(x.back)), 0);
    const mTotal = spendableBetween(st, m0, mEnd).total;
    const waiting = paydays(b.info, m0, mEnd).some(d => !b.info.last || d > b.info.last);   // a payday this month still to come or to enter
    if (!waiting && mSpent - mTotal > 0.5) out.push({ key: `pace:month:${m0}`, kind: 'pace', title: `You're ${money(mSpent - mTotal, 0)} over this month`, body: `${money(mSpent, 0)} spent of ${money(mTotal, 0)}.` });
  }
  if (a.goals) for (const bk of allBuckets(st)) if (num(bk.target) > 0 && num(bk.balance) >= num(bk.target)) out.push({ key: `goal:${bk.acctId}:${bk.id}`, kind: 'goal', title: `Your ${bk.name} bucket hit its goal`, body: `${money(num(bk.balance), 0)} saved in ${bk.acct}.` });
  return out;
}

function mergeStates(base, loc, rem, localWins) {
  base = base || {};
  const out = {};
  for (const k of new Set([...Object.keys(rem), ...Object.keys(loc)])) {
    if (VIEW_KEYS.includes(k)) continue;
    if (ID_LISTS.includes(k)) out[k] = mergeList(base[k], loc[k], rem[k], 'id', localWins);
    else if (k === 'snapshots') out[k] = mergeList(base[k], loc[k], rem[k], 'date', localWins).sort((a, b) => a.date < b.date ? -1 : 1);
    else out[k] = same(loc[k], base[k]) ? rem[k] : same(rem[k], base[k]) ? loc[k] : localWins ? loc[k] : rem[k];
  }
  for (const k of VIEW_KEYS) if (k in loc) out[k] = loc[k];
  return out;
}

function money(n, dp) { const neg = n < 0; const v = Math.abs(n); const s = v.toLocaleString('en-US', { minimumFractionDigits: dp ?? (v % 1 && v < 10000 ? 2 : 0), maximumFractionDigits: dp ?? (v < 10000 ? 2 : 0) }); return (neg ? '−$' : '$') + s; }

if (typeof module !== 'undefined') module.exports = { dueBetween, spendableBetween, dedupePay, payOnSameDay, payDue, flowBetween, periodBack, FLOW_OUT, paidOn, billEstimate, billActual, billPaid, setBillActual, billNeeds, ALERT_DEFAULTS, ALERT_DUE, alertPrefs, alertsNow, starterAccounts, allBuckets, CHECKING_ID, OTHER_VIA, spendPlaces, defaultVia, applySpend, updateSpend, cardPurchases, INVESTMENTS, defaultInvestments, ensureInvestments, setBalance, spendingPace, goalMoney, applyContributions, growthOf, projectInvestments, invSeries, ACCOUNTS, defaultAccounts, upgradeAccounts, hasBuckets, syncBuckets, payPlaces, defaultPayFrom, addToBalance, payCard, recordBalance, investHistory, foldPaidBack, extraBetween, collapseDeductions, TAX_ID, PEN_ID, LEGACY_DEDUCTIONS, guessCat, regulars, seedPaychecks, BASE_PAYCHECKS, parsePayTable, mergeStates, syncable, same, stable, isCard, loans, cards, yourShare, usualDeds, pensionOf, pension, syncPension, usualPension, hasItemized, invBalance, PENSION_ID, deductionSummary, DED_GROUPS, DEFAULT_DEDUCTIONS, payInfo, detectFreq, PAY_FREQ, FREQ, BILL_CATS, DEBT_KINDS, INVEST_KINDS, CASH_KINDS, SPEND_CATS, num, r2, uid, clone, iso, parse, addDays, daysBetween, validDate, monthStart, repeats, paydays, payPeriod, defaultState, load, isSetUp, scheduled, monthlyOf, nextDate, budget, forecast, events, calendarMonth, spendingBetween, dailyTotals, payoff, debtPayoff, debtSummary, worth, money };
