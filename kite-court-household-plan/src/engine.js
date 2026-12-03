/* ===== Kite Court engine: pure functions, no DOM ===== */
const FREQ = {
  monthly:   { label: 'Monthly',       perMonth: 1 },
  biweekly:  { label: 'Every 2 weeks', perMonth: 26 / 12 },
  weekly:    { label: 'Weekly',        perMonth: 52 / 12 },
  quarterly: { label: 'Quarterly',     perMonth: 1 / 3 },
  annual:    { label: 'Yearly',        perMonth: 1 / 12 },
};
// kind 'bill' is money spent; kind 'save' is money moved to savings or investments
const CATS = {
  housing:    { label: 'Housing',               kind: 'bill' },
  utilities:  { label: 'Utilities & insurance', kind: 'bill' },
  living:     { label: 'Living costs',          kind: 'bill' },
  debt:       { label: 'Debt payments',         kind: 'bill' },
  savings:    { label: 'Savings',               kind: 'save' },
  investment: { label: 'Investments',           kind: 'save' },
};
const ACCOUNT_KINDS = { checking: 'Checking', savings: 'Savings', investment: 'Investments', other: 'Other' };
const PEOPLE = ['dom', 'sid'];
const PAYCHECKS_PER_MONTH = 26 / 12; // paid every two weeks

const r2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };

/* ---------- months: 'YYYY-MM' keys ---------- */
const monthKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
function addMonths(key, n) { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); }
function monthDiff(from, to) { const [a, b] = from.split('-').map(Number), [c, d] = to.split('-').map(Number); return (c - a) * 12 + (d - b); }

/* ---------- starting data ---------- */
function defaultState() {
  const line = (name, amount, cat, domPct = 50, shared = true) => ({ id: uid(), name, amount, freq: 'monthly', cat, domPct, shared });
  const acct = (name, kind) => ({ id: uid(), name, kind, owner: 'joint', balance: 0 });
  return {
    version: 2,
    view: 'overview',
    people: { dom: { name: 'Dom', net: 1593.29 }, sid: { name: 'Sidney', net: 1406.58 } },
    expenses: [
      line('Rent', 2100, 'housing'),
      line('Electricity', 140, 'utilities'),
      line('Natural gas', 110, 'utilities'),
      line('Water', 45, 'utilities'),
      line('Sewer', 55, 'utilities'),
      line('Internet', 55, 'utilities'),
      line('Renters insurance', 15, 'utilities'),
      line('Groceries', 200, 'living'),
      line('Transportation', 100, 'living'),
      line('Miscellaneous spending', 200, 'living'),
      { ...line('Dom student loans', 225, 'debt', 100, false), owed: 0, apr: 0 },
      line('Dom mutual fund', 500, 'investment', 100, false),
      line('Dom HYSA', 400, 'savings', 100, false),
      line('Sidney HYSA', 500, 'savings', 0, false),
    ],
    goals: [
      { id: uid(), name: 'Emergency fund', target: 15000, saved: 0, targetDate: '2028-11-01', dom: 0, sid: 0 },
      { id: uid(), name: 'House down payment', target: 30000, saved: 0, targetDate: '2030-11-01', dom: 0, sid: 0 },
    ],
    accounts: [
      acct('PNC checking', 'checking'), acct('PNC reserve', 'savings'), acct('PNC savings', 'savings'),
      acct('Ally savings', 'savings'), acct('Stocks', 'investment'), acct('Crypto', 'investment'),
    ],
    balancesAsOf: '',
    notice: [],
  };
}

/* ---------- the monthly budget ---------- */
const monthlyOf = e => (FREQ[e.freq] ? FREQ[e.freq].perMonth : 0) * num(e.amount);
const shareOf = (e, who) => who === 'dom' ? num(e.domPct) / 100 : 1 - num(e.domPct) / 100;
const takeHome = (st, w) => num(st.people[w].net) * PAYCHECKS_PER_MONTH;
function proportionalDomPct(st) { const d = num(st.people.dom.net), t = d + num(st.people.sid.net); return t > 0 ? Math.round(d / t * 1000) / 10 : 50; }

/** Average month, per person and for the household. Splits only move cost between people. */
function summarize(st) {
  const P = {}, byCat = {};
  for (const w of PEOPLE) P[w] = { income: takeHome(st, w), bills: 0, save: 0, goals: 0 };
  for (const e of st.expenses) {
    const m = monthlyOf(e); if (!m) continue;
    byCat[e.cat] = (byCat[e.cat] || 0) + m;
    for (const w of PEOPLE) P[w][CATS[e.cat].kind === 'bill' ? 'bills' : 'save'] += m * shareOf(e, w);
  }
  for (const g of st.goals) for (const w of PEOPLE) P[w].goals += num(g[w]);
  for (const w of PEOPLE) P[w].left = P[w].income - P[w].bills - P[w].save - P[w].goals;
  const hh = { byCat };
  for (const k of ['income', 'bills', 'save', 'goals', 'left']) hh[k] = P.dom[k] + P.sid[k];
  return { P, hh };
}

/** Split for shared bills (Dom's %) that leaves both people the same amount each month. */
function evenSplitPct(st) {
  const shared = st.expenses.filter(e => e.shared && CATS[e.cat].kind === 'bill');
  const total = shared.reduce((t, e) => t + monthlyOf(e), 0);
  if (!total) return null;
  const { P } = summarize(st);
  const before = w => P[w].left + shared.reduce((t, e) => t + monthlyOf(e) * shareOf(e, w), 0);
  const x = (before('dom') - before('sid') + total) / (2 * total) * 100;
  return Math.max(0, Math.min(100, Math.round(x)));
}

/* ---------- goals ---------- */
function goalStatus(g, now) {
  const target = num(g.target), saved = num(g.saved), perMonth = num(g.dom) + num(g.sid);
  const remaining = Math.max(0, target - saved);
  const due = /^\d{4}-\d{2}/.test(g.targetDate || '') ? g.targetDate.slice(0, 7) : null;
  const monthsLeft = due ? monthDiff(now, due) : null;
  const months = remaining <= 0 ? 0 : perMonth > 0 ? Math.ceil(remaining / perMonth - 1e-9) : Infinity;
  const eta = months === Infinity ? null : addMonths(now, months);
  const needed = remaining <= 0 || !due ? 0 : monthsLeft > 0 ? remaining / monthsLeft : remaining;
  return {
    remaining, perMonth, due, eta, months, needed,
    pct: target > 0 ? Math.min(100, saved / target * 100) : 0,
    done: target > 0 && remaining <= 0,
    onTrack: remaining <= 0 || (eta !== null && (!due || eta <= due)),
    monthsLate: eta && due && eta > due ? monthDiff(due, eta) : 0,
  };
}

/* ---------- debts ---------- */
/** Months to pay off a balance and the interest paid on the way. Infinity if the payment doesn't cover interest. */
function payoff(owed, aprPct, payment) {
  const B = num(owed), P = num(payment), r = num(aprPct) / 1200;
  if (B <= 0) return { months: 0, interest: 0 };
  if (P <= 0 || P <= B * r) return { months: Infinity, interest: Infinity };
  let bal = B, interest = 0, n = 0;
  while (bal > 0.005 && n < 1200) { const i = bal * r; interest += i; bal += i - P; n++; }
  return n >= 1200 ? { months: Infinity, interest: Infinity } : { months: n, interest };
}

/* ---------- loading saved data (current or the older v1 format) ---------- */
function migrate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version === 2) return raw.people && Array.isArray(raw.expenses) ? { ...defaultState(), ...raw } : null;
  const old = raw.baseline;
  if (!old || !old.people || !Array.isArray(old.expenses)) return null;

  const st = defaultState(), notes = [];
  notes.push('Your budget, goals and balances carried over. The scenario lab, game plan, forecast and snapshots were removed.');
  for (const w of PEOPLE) st.people[w] = { name: String(old.people[w]?.name || st.people[w].name), net: num(old.people[w]?.net) };

  // Recurring lines only: one-time items only ever fed the forecast.
  const ex = old.expenses.filter(e => FREQ[e.freq] && CATS[e.cat]).map(e => {
    const x = { id: e.id || uid(), name: String(e.name ?? ''), amount: num(e.amount), freq: e.freq, cat: e.cat, domPct: Math.max(0, Math.min(100, num(e.domPct))), shared: !!e.shared };
    if (!x.shared && x.domPct > 0 && x.domPct < 100) x.shared = true;
    if (x.cat === 'debt') { x.owed = 0; x.apr = 0; }
    return x;
  });

  // Goals no longer draw from savings lines. Move linked money onto the goal and take it off the line, so totals stay the same.
  st.goals = (old.goals || []).map(g => ({ id: g.id || uid(), name: String(g.name ?? 'Goal'), target: num(g.target), saved: num(g.saved), targetDate: g.targetDate || '', dom: num(g.dom), sid: num(g.sid) }));
  for (const g of old.goals || []) for (const w of PEOPLE) {
    const src = g[w + 'Src'], amt = num(g[w]);
    const line = amt && src && src !== 'new' ? ex.find(e => e.id === src) : null;
    if (!line) continue;
    const m = monthlyOf(line), mine = m * shareOf(line, w), other = m - mine, mine2 = Math.max(0, mine - amt), m2 = mine2 + other;
    if (m2 > 0.005) {
      line.amount = r2(m2 / FREQ[line.freq].perMonth);
      line.domPct = Math.round((w === 'dom' ? mine2 : other) / m2 * 1000) / 10;
      if (line.domPct === 0 || line.domPct === 100) line.shared = false;
      notes.push(`${money(amt)} a month of ${line.name} was set aside for ${g.name}. That money now shows on the goal, and ${line.name} is ${money(m2)} a month.`);
    } else {
      line.drop = true;
      notes.push(`${line.name} was all set aside for ${g.name}, so that money now shows on the goal instead.`);
    }
  }
  st.expenses = ex.filter(e => !e.drop);

  // Debts used to live on the Accounts page too. Fold balances and rates into the matching budget line.
  const debtLines = st.expenses.filter(e => e.cat === 'debt'), used = new Set();
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  for (const d of raw.debts || []) {
    if (d.type === 'credit' && d.payInFull) continue;
    const bal = num(d.balance), pay = num(d.payment), n = norm(d.name), free = debtLines.filter(e => !used.has(e));
    const line = free.find(e => norm(e.name) === n)
      || free.find(e => n && (norm(e.name).includes(n) || n.includes(norm(e.name))))
      || free.find(e => pay > 0 && Math.abs(monthlyOf(e) - pay) < 0.5);
    if (line) { used.add(line); line.owed = bal; line.apr = num(d.apr); continue; }
    if (bal <= 0.005) continue;
    const owner = ['dom', 'sid'].includes(d.owner) ? d.owner : 'joint';
    const nl = { id: d.id || uid(), name: String(d.name || 'Debt'), amount: pay, freq: 'monthly', cat: 'debt', domPct: owner === 'dom' ? 100 : owner === 'sid' ? 0 : 50, shared: owner === 'joint', owed: bal, apr: num(d.apr) };
    st.expenses.push(nl); debtLines.push(nl); used.add(nl);
    notes.push(pay > 0 ? `${nl.name} (${money(pay)} a month) wasn't in the budget, so it's now under Debt payments.` : `${nl.name} is now under Debt payments. Add its monthly payment there.`);
  }

  // Accounts: one row per balance instead of accounts with buckets.
  if (Array.isArray(raw.accounts)) {
    const kind = { checking: 'checking', reserve: 'savings', savings: 'savings', investment: 'investment', crypto: 'investment' };
    st.accounts = [];
    for (const a of raw.accounts) for (const b of a.buckets || []) st.accounts.push({
      id: b.id || uid(),
      name: (a.buckets.length > 1 ? `${a.name} ${String(b.name || '').toLowerCase()}` : a.name || b.name || 'Account').trim(),
      kind: kind[b.kind] || 'other',
      owner: ['dom', 'sid'].includes(a.owner) ? a.owner : 'joint',
      balance: num(b.balance),
    });
    st.balancesAsOf = raw.accounts.map(a => a.asOf || '').sort().pop() || '';
  }
  st.view = 'overview';
  st.notice = notes;
  return st;
}

function money(n, dp) { const neg = n < 0; const v = Math.abs(n); const s = v.toLocaleString('en-US', { minimumFractionDigits: dp ?? (v % 1 && v < 10000 ? 2 : 0), maximumFractionDigits: dp ?? (v < 10000 ? 2 : 0) }); return (neg ? '−$' : '$') + s; }

if (typeof module !== 'undefined') module.exports = { FREQ, CATS, ACCOUNT_KINDS, PEOPLE, defaultState, summarize, evenSplitPct, goalStatus, payoff, migrate, monthlyOf, shareOf, proportionalDomPct, addMonths, monthDiff, monthKey, money, clone, uid, r2 };
