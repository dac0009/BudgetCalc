/* ===== Household financial engine: pure functions, no DOM ===== */
const FREQ = { monthly: { label: 'Monthly', perMonth: 1 }, biweekly: { label: 'Every 2 weeks', perMonth: 26 / 12 }, weekly: { label: 'Weekly', perMonth: 52 / 12 }, quarterly: { label: 'Quarterly', perMonth: 1 / 3 }, annual: { label: 'Yearly', perMonth: 1 / 12 }, onetime: { label: 'One-time', perMonth: 0 } };
const CATS = {
  housing:    { label: 'Housing',     kind: 'spend' },
  utilities:  { label: 'Utilities & insurance', kind: 'spend' },
  living:     { label: 'Living costs', kind: 'spend' },
  debt:       { label: 'Debt payments', kind: 'spend' },
  savings:    { label: 'Cash savings', kind: 'save' },
  investment: { label: 'Investments',  kind: 'invest' },
};
const PEOPLE = ['dom', 'sid'];
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 9);

/* ---------- dates (all local, date-only) ---------- */
function parseD(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function fmtISO(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function addMonths(key, n) { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return monthKey(d); }
function monthDiff(fromKey, toKey) { const [a, b] = fromKey.split('-').map(Number), [c, d] = toKey.split('-').map(Number); return (c - a) * 12 + (d - b); }

/** All paydays (Date) for one person within calendar month `key`. Schedule anchored on any known payday, every 14 days. */
function paydaysInMonth(anchorISO, key) {
  const anchor = parseD(anchorISO);
  const [y, m] = key.split('-').map(Number);
  const start = new Date(y, m - 1, 1), end = new Date(y, m, 1);
  const DAY = 86400000;
  // days from anchor to start, rounded to calendar days (avoids DST drift)
  const diffDays = Math.round((start - anchor) / DAY);
  let k = Math.ceil(diffDays / 14);
  const out = [];
  for (;;) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + k * 14);
    if (d >= end) break;
    if (d >= start) out.push(d);
    k++;
  }
  return out;
}

/* ---------- default plan ---------- */
function defaultPlan() {
  const e = (name, amount, cat, domPct, shared, extra = {}) => ({ id: uid(), name, amount, freq: 'monthly', cat, domPct, shared, ...extra });
  return {
    version: 1,
    people: {
      dom: { name: 'Dom', net: 1593.29, payAnchor: '2026-11-06', raisePct: 0 },
      sid: { name: 'Sidney', net: 1406.58, payAnchor: '2026-11-13', raisePct: 0 },
    },
    expenses: [
      e('Rent', 2100, 'housing', 50, true, { start: '2026-11', note: 'Due the 15th' }),
      e('Electricity', 140, 'utilities', 50, true),
      e('Natural gas', 110, 'utilities', 50, true),
      e('Water', 45, 'utilities', 50, true),
      e('Sewer', 55, 'utilities', 50, true),
      e('Internet', 55, 'utilities', 50, true),
      e('Renters insurance', 15, 'utilities', 50, true),
      e('Groceries', 200, 'living', 50, true),
      e('Transportation', 100, 'living', 50, true),
      e('Miscellaneous spending', 200, 'living', 50, true),
      e('Dom student loans', 225, 'debt', 100, false),
      e('Dom mutual fund', 500, 'investment', 100, false),
      e('Dom HYSA', 400, 'savings', 100, false),
      e('Sidney HYSA', 500, 'savings', 0, false),
      { id: uid(), name: 'Security deposit (20 Kite Ct)', amount: 3150, freq: 'onetime', date: '2026-11-15', cat: 'housing', domPct: 50, shared: true, refundable: true, note: 'Refundable; held by landlord' },
    ],
    goals: [
      { id: uid(), name: 'Emergency fund', type: 'emergency', target: 15000, targetDate: '2028-11-01', saved: 0, dom: 0, sid: 0, domSrc: 'new', sidSrc: 'new', ratePct: 0 },
      { id: uid(), name: 'House down payment', type: 'house', target: 30000, targetDate: '2030-11-01', saved: 0, dom: 0, sid: 0, domSrc: 'new', sidSrc: 'new', ratePct: 0 },
    ],
    incomeEvents: [],
    settings: {
      start: '2026-11',
      leaseEnd: '2027-11-14',
      cash: { dom: 0, sid: 0 },
      savingsBal: 0, investBal: 0,
      inflationPct: 0, savingsRatePct: 0, investReturnPct: 0,
      horizon: 24,
    },
  };
}

const clone = o => JSON.parse(JSON.stringify(o));
const defaultLevers = () => ({ domIncomePct: 0, sidIncomePct: 0, utilitiesPct: 0, livingPct: 0, domPause: 0, sidPause: 0, pauseStart: 0 });

/** Plan with percentage levers baked in (income %, cost %). Pauses are applied only in the calendar forecast. */
function effectivePlan(plan, levers) {
  if (!levers) return plan;
  const p = clone(plan);
  p.people.dom.net = r2(p.people.dom.net * (1 + (+levers.domIncomePct || 0) / 100));
  p.people.sid.net = r2(p.people.sid.net * (1 + (+levers.sidIncomePct || 0) / 100));
  for (const e of p.expenses) {
    if (e.cat === 'utilities' && levers.utilitiesPct) e.amount = r2(e.amount * (1 + levers.utilitiesPct / 100));
    if (e.cat === 'living' && levers.livingPct) e.amount = r2(e.amount * (1 + levers.livingPct / 100));
  }
  return p;
}

const monthlyOf = e => (FREQ[e.freq] ? FREQ[e.freq].perMonth : 0) * (+e.amount || 0);
const shareOf = (e, who) => who === 'dom' ? (+e.domPct || 0) / 100 : 1 - (+e.domPct || 0) / 100;
function proportionalDomPct(plan) { const t = plan.people.dom.net + plan.people.sid.net; return t > 0 ? Math.round(plan.people.dom.net / t * 1000) / 10 : 50; }

/* ---------- goals ---------- */
function goalFV(saved, monthly, i, n) { return i === 0 ? saved + monthly * n : saved * Math.pow(1 + i, n) + monthly * (Math.pow(1 + i, n) - 1) / i; }
function goalMonthsToTarget(g) {
  const i = (+g.ratePct || 0) / 1200, c = (+g.dom || 0) + (+g.sid || 0);
  if (g.saved >= g.target) return 0;
  if (c <= 0 && i === 0) return Infinity;
  for (let n = 1; n <= 1200; n++) if (goalFV(+g.saved || 0, c, i, n) >= g.target - 0.005) return n;
  return Infinity;
}
function goalRequiredMonthly(g, fromKey) {
  const n = monthDiff(fromKey, monthKey(parseD(g.targetDate)));
  const rem = g.target - (+g.saved || 0);
  if (rem <= 0) return 0;
  if (n <= 0) return rem; // past due: everything now
  const i = (+g.ratePct || 0) / 1200;
  if (i === 0) return rem / n;
  return (g.target - g.saved * Math.pow(1 + i, n)) * i / (Math.pow(1 + i, n) - 1);
}
function goalStatus(g, fromKey) {
  const months = goalMonthsToTarget(g);
  const due = monthKey(parseD(g.targetDate));
  const monthsLeft = monthDiff(fromKey, due);
  return {
    combined: (+g.dom || 0) + (+g.sid || 0),
    remaining: Math.max(0, g.target - (+g.saved || 0)),
    pct: g.target > 0 ? Math.min(100, (+g.saved || 0) / g.target * 100) : 0,
    months,
    eta: months === Infinity ? null : addMonths(fromKey, months),
    monthsLeft,
    required: goalRequiredMonthly(g, fromKey),
    onTrack: months !== Infinity && months <= Math.max(monthsLeft, 0),
  };
}

/* ---------- monthly (average) summary ---------- */
function summarize(plan) {
  const P = {};
  for (const w of PEOPLE) P[w] = { income: plan.people[w].net * 26 / 12, spend: 0, debt: 0, save: 0, invest: 0, goalsNew: 0, goalsLinked: 0, byCat: {} };
  const hh = { byCat: {} };
  const lines = [];
  for (const e of plan.expenses) {
    const m = monthlyOf(e);
    const row = { id: e.id, name: e.name, cat: e.cat, monthly: m, dom: m * shareOf(e, 'dom'), sid: m * shareOf(e, 'sid'), shared: e.shared, freq: e.freq };
    lines.push(row);
    if (!m) continue;
    hh.byCat[e.cat] = (hh.byCat[e.cat] || 0) + m;
    for (const w of PEOPLE) {
      const v = row[w];
      P[w].byCat[e.cat] = (P[w].byCat[e.cat] || 0) + v;
      const k = CATS[e.cat].kind;
      if (k === 'spend') { P[w].spend += v; if (e.cat === 'debt') P[w].debt += v; }
      else if (k === 'save') P[w].save += v; else P[w].invest += v;
    }
  }
  // goals: 'new' money adds to the budget; money sourced from an existing savings line does not (it's already counted)
  const linkUse = {}; // expenseId -> {dom, sid}
  for (const g of plan.goals) for (const w of PEOPLE) {
    const amt = +g[w] || 0, src = g[w + 'Src'];
    if (!amt) continue;
    if (src && src !== 'new' && plan.expenses.some(e => e.id === src)) { P[w].goalsLinked += amt; (linkUse[src] = linkUse[src] || { dom: 0, sid: 0 })[w] += amt; }
    else P[w].goalsNew += amt;
  }
  for (const w of PEOPLE) {
    const p = P[w];
    p.operating = p.income - p.spend;                     // before any saving
    p.saveInv = p.save + p.invest;
    p.savingsTotal = p.save + p.invest + p.goalsNew;      // money moved to savings/investments
    p.remaining = p.operating - p.savingsTotal;           // unassigned cash left in checking
    p.obligations = p.spend + p.save + p.invest + p.goalsNew;
    p.twoCheck = plan.people[w].net * 2;
    p.threeCheck = plan.people[w].net * 3;
    p.annualIncome = plan.people[w].net * 26;
  }
  const H = {};
  for (const k of ['income', 'spend', 'debt', 'save', 'invest', 'saveInv', 'goalsNew', 'goalsLinked', 'operating', 'savingsTotal', 'remaining', 'obligations', 'annualIncome']) H[k] = P.dom[k] + P.sid[k];
  Object.assign(hh, H);
  // flags
  const flags = [];
  for (const w of PEOPLE) if (P[w].remaining < -0.005) flags.push({ level: 'bad', text: `${plan.people[w].name} is short ${money(-P[w].remaining)} a month on average.` });
  for (const id in linkUse) {
    const e = plan.expenses.find(x => x.id === id);
    for (const w of PEOPLE) {
      const avail = monthlyOf(e) * shareOf(e, w);
      if (linkUse[id][w] > avail + 0.005) flags.push({ level: 'bad', text: `Goals draw ${money(linkUse[id][w])}/mo of ${plan.people[w].name}'s money from “${e.name}”, which only gets ${money(avail)}/mo from them.` });
    }
  }
  const oneTime = plan.expenses.filter(e => e.freq === 'onetime').map(e => ({ ...e, domAmt: e.amount * shareOf(e, 'dom'), sidAmt: e.amount * shareOf(e, 'sid') }));
  return { P, hh, lines, flags, linkUse, oneTime };
}

/* ---------- calendar forecast ---------- */
function forecast(plan, levers, months) {
  levers = levers || defaultLevers();
  const s = plan.settings;
  const infl = (+s.inflationPct || 0) / 100;
  const sr = (+s.savingsRatePct || 0) / 1200, ir = (+s.investReturnPct || 0) / 1200;
  const cash = { dom: +s.cash.dom || 0, sid: +s.cash.sid || 0 };
  let savBal = +s.savingsBal || 0, invBal = +s.investBal || 0, goalNewBal = 0;
  const goals = plan.goals.map(g => ({ id: g.id, name: g.name, bal: +g.saved || 0, target: +g.target, i: (+g.ratePct || 0) / 1200, done: (+g.saved || 0) >= g.target ? s.start : null, g }));
  const rows = [];
  for (let m = 0; m < months; m++) {
    const key = addMonths(s.start, m), yrs = Math.floor(m / 12);
    const row = { key, m, dom: {}, sid: {}, events: [] };
    for (const w of PEOPLE) {
      const pp = plan.people[w];
      const pays = paydaysInMonth(pp.payAnchor, key);
      const paused = levers[w + 'Pause'] > 0 && m >= (+levers.pauseStart || 0) && m < (+levers.pauseStart || 0) + (+levers[w + 'Pause']);
      const perCheck = paused ? 0 : pp.net * Math.pow(1 + (+pp.raisePct || 0) / 100, yrs);
      row[w] = { checks: pays.length, paydays: pays.map(fmtISO), income: perCheck * pays.length, spend: 0, save: 0, invest: 0, goals: 0, oneTime: 0, extra: 0, paused };
    }
    for (const e of plan.expenses) {
      if (e.start && key < e.start) continue;
      if (e.end && key > e.end) continue;
      let amt;
      if (e.freq === 'onetime') { if (!e.date || monthKey(parseD(e.date)) !== key) continue; amt = +e.amount; row.events.push(e.name); }
      else amt = monthlyOf(e);
      const kind = CATS[e.cat].kind;
      if (kind === 'spend' && e.freq !== 'onetime') amt *= Math.pow(1 + infl, yrs);
      for (const w of PEOPLE) {
        const v = amt * shareOf(e, w);
        if (e.freq === 'onetime') { if (kind === 'spend') row[w].oneTime += v; else row[w][kind] += v; }
        else row[w][kind] += v;
      }
      if (kind === 'save') savBal += amt; else if (kind === 'invest') invBal += amt;
    }
    for (const ev of plan.incomeEvents) if (ev.date && monthKey(parseD(ev.date)) === key) { row[ev.who].extra += +ev.amount || 0; row.events.push(ev.name); }
    // goals: contribute until reached; new-money comes out of checking
    for (const G of goals) {
      G.bal *= 1 + G.i;
      if (G.bal >= G.target) { if (!G.done) G.done = key; continue; }
      for (const w of PEOPLE) {
        const amt = +G.g[w] || 0; if (!amt) continue;
        G.bal += amt;
        const src = G.g[w + 'Src'];
        if (!src || src === 'new' || !plan.expenses.some(e => e.id === src)) { row[w].goals += amt; goalNewBal += amt; }
      }
      if (G.bal >= G.target - 0.005 && !G.done) G.done = key;
    }
    savBal *= 1 + sr; invBal *= 1 + ir; goalNewBal *= 1 + sr;
    for (const w of PEOPLE) {
      const r = row[w];
      r.out = r.spend + r.oneTime + r.save + r.invest + r.goals;
      r.net = r.income + r.extra - r.out;
      cash[w] += r.net; r.cash = cash[w];
    }
    row.checking = cash.dom + cash.sid; row.savings = savBal; row.invest = invBal; row.goalFund = goalNewBal;
    row.total = row.checking + savBal + invBal + goalNewBal;
    row.goals = goals.map(G => ({ id: G.id, bal: G.bal }));
    rows.push(row);
  }
  const goalDone = {}; for (const G of goals) goalDone[G.id] = G.done;
  const firstNegative = { dom: rows.find(r => r.dom.cash < -0.005), sid: rows.find(r => r.sid.cash < -0.005) };
  return { rows, goalDone, firstNegative };
}

/* ---------- scenario comparison ---------- */
function compare(basePlan, scen) {
  const months = Math.max(basePlan.settings.horizon, 12);
  const bp = basePlan, sp = effectivePlan(scen.plan, scen.levers);
  const A = summarize(bp), B = summarize(sp);
  const fa = forecast(bp, null, months), fb = forecast(sp, scen.levers, months);
  const goals = sp.goals.map(g => {
    const bg = bp.goals.find(x => x.id === g.id);
    const a = bg ? goalStatus(bg, bp.settings.start).eta : null, b = goalStatus(g, sp.settings.start).eta;
    return { name: g.name, base: a, scen: b, diff: a && b ? monthDiff(a, b) : null, existsInBase: !!bg };
  });
  const yr = rows => rows.slice(0, 12).reduce((s, r) => s + r.dom.net + r.sid.net, 0);
  return {
    A, B, fa, fb, goals,
    monthlyDiff: B.hh.remaining - A.hh.remaining,
    annualDiff: (B.hh.remaining - A.hh.remaining) * 12,
    firstYearCalendar: { base: yr(fa.rows), scen: yr(fb.rows) },
    domDiff: B.P.dom.remaining - A.P.dom.remaining,
    sidDiff: B.P.sid.remaining - A.P.sid.remaining,
    endDiff: fb.rows[fb.rows.length - 1].total - fa.rows[fa.rows.length - 1].total,
  };
}


/* ---------- game plan: month-by-month waterfall of spare money ---------- */
function gamePlan(plan, accounts, debts, opts) {
  opts = Object.assign({ efMonths: 3, buffer: 1000, hiApr: 8, midApr: 4, extra: 0, startKey: plan.settings.start, maxMonths: 180 }, opts || {});
  const s = summarize(plan);
  const essential = s.hh.spend;
  const sh = { dom: Math.max(0, s.P.dom.operating - s.P.dom.invest), sid: Math.max(0, s.P.sid.operating - s.P.sid.invest) };
  const domShare = sh.dom + sh.sid > 0 ? sh.dom / (sh.dom + sh.sid) : 0.5;
  const pool0 = s.hh.operating - s.hh.invest + (+opts.extra || 0);
  let liquid = 0;
  for (const a of accounts || []) for (const b of a.buckets) if (['checking', 'reserve', 'savings'].includes(b.kind)) liquid += +b.balance || 0;
  const cardsPIF = (debts || []).filter(d => d.type === 'credit' && d.payInFull).reduce((t, d) => t + (+d.balance || 0), 0);
  const G = plan.goals.map(g => ({ id: g.id, name: g.name, target: +g.target || 0, bal: Math.min(+g.saved || 0, +g.target || 0), due: monthKey(parseD(g.targetDate)), done: null }))
    .sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  const goalSaved = G.reduce((t, g) => t + g.bal, 0);
  const freeCash = liquid - cardsPIF - opts.buffer - goalSaved;
  const efTarget = essential * opts.efMonths, starter = Math.min(efTarget, essential);
  const D = (debts || []).filter(d => (+d.balance || 0) > 0.005 && !(d.type === 'credit' && d.payInFull))
    .map(d => ({ id: d.id, name: d.name, bal: +d.balance, apr: +d.apr || 0, pay: +d.payment || 0, done: null }))
    .sort((a, b) => b.apr - a.apr);
  const hi = d => d.apr >= opts.hiApr, mid = d => d.apr >= opts.midApr && d.apr < opts.hiApr;
  // lump sums from cash already on hand
  const lumps = [];
  let cash = Math.max(0, freeCash), ef = 0;
  const take = (amt, text, key) => { if (amt > 0.5) lumps.push({ amt, text, key }); };
  let x = Math.min(cash, starter); ef += x; cash -= x;
  for (const d of D.filter(hi)) { x = Math.min(cash, d.bal); d.bal -= x; cash -= x; take(x, `Pay down ${d.name}`, 'debt:' + d.id); }
  x = Math.min(cash, efTarget - ef); ef += x; cash -= x;
  for (const g of G) { x = Math.min(cash, g.target - g.bal); g.bal += x; cash -= x; take(x, `Move into ${g.name}`, 'goal:' + g.id); }
  const efStart = ef + cash; // anything beyond targets stays as extra cushion
  if (efStart > 0.5) lumps.unshift({ amt: efStart, text: 'Keep as your emergency fund', key: 'ef' });
  for (const g of G) if (g.bal >= g.target - 0.01) g.done = 'now';
  for (const d of D) if (d.bal <= 0.01) d.done = 'now';
  ef = efStart;
  let efStarterAt = ef >= starter - 0.01 ? 'now' : null, efFullAt = ef >= efTarget - 0.01 ? 'now' : null;
  // monthly loop
  const series = [], firstMonth = {};
  let freed = 0, m = 0, allDoneAt = null;
  const settled = () => G.every(g => g.done) && ef >= efTarget - 0.01 && D.filter(d => hi(d) || mid(d)).every(d => d.done);
  if (settled()) allDoneAt = 'now';
  for (; m < opts.maxMonths; m++) {
    const key = addMonths(opts.startKey, m);
    let avail = Math.max(0, pool0 + freed);
    const alloc = {};
    const give = (k, amt) => { if (amt > 0.005) { alloc[k] = (alloc[k] || 0) + amt; avail -= amt; } return amt; };
    // regular minimum payments (already in the budget) + interest
    for (const d of D) if (!d.done) {
      d.bal *= 1 + d.apr / 1200;
      const p = Math.min(d.pay, d.bal); d.bal -= p;
      if (d.bal <= 0.01) { d.done = key; freed += d.pay; avail += d.pay - p; }
    }
    if (ef < starter) ef += give('ef', Math.min(avail, starter - ef));
    for (const g of G) if (!g.done) { const n = Math.max(1, monthDiff(key, g.due)); g.bal += give('goal:' + g.id, Math.min(avail, (g.target - g.bal) / n)); }
    for (const d of D) if (!d.done && hi(d)) { d.bal -= give('debt:' + d.id, Math.min(avail, d.bal)); if (d.bal <= 0.01) { d.done = key; freed += d.pay; } }
    if (ef < efTarget) ef += give('ef', Math.min(avail, efTarget - ef));
    for (const d of D) if (!d.done && mid(d)) { d.bal -= give('debt:' + d.id, Math.min(avail, d.bal)); if (d.bal <= 0.01) { d.done = key; freed += d.pay; } }
    for (const g of G) if (!g.done) g.bal += give('goal:' + g.id, Math.min(avail, g.target - g.bal));
    give('free', avail);
    for (const g of G) if (!g.done && g.bal >= g.target - 0.01) g.done = key;
    if (!efStarterAt && ef >= starter - 0.01) efStarterAt = key;
    if (!efFullAt && ef >= efTarget - 0.01) efFullAt = key;
    if (m === 0) Object.assign(firstMonth, alloc);
    series.push({ key, alloc });
    if (!allDoneAt && settled()) { allDoneAt = key; if (m >= 23) { m++; break; } }
    if (allDoneAt && m >= 23) { m++; break; }
  }
  const goals = G.map(g => ({ id: g.id, name: g.name, target: g.target, due: g.due, done: g.done, onTime: !!g.done && (g.done === 'now' || g.done <= g.due), monthsLate: g.done && g.done !== 'now' && g.done > g.due ? monthDiff(g.due, g.done) : (g.done ? 0 : null) }));
  return { essential, pool: pool0, domShare, liquid, cardsPIF, goalSaved, freeCash, efTarget, starter, efStart, efStarterAt, efFullAt, lumps, firstMonth, series, goals, debts: D.map(d => ({ id: d.id, name: d.name, apr: d.apr, done: d.done, hi: hi(d), mid: mid(d) })), allDoneAt, months: m };
}
function extraNeededForGoals(plan, accounts, debts, opts) {
  const ok = x => gamePlan(plan, accounts, debts, Object.assign({}, opts, { extra: x })).goals.every(g => g.onTime);
  if (ok(0)) return 0;
  if (!ok(20000)) return Infinity;
  let lo = 0, hi = 20000;
  while (hi - lo > 5) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return Math.ceil(hi / 5) * 5;
}

function money(n, dp) { const neg = n < 0; const v = Math.abs(n); const s = v.toLocaleString('en-US', { minimumFractionDigits: dp ?? (v % 1 && v < 10000 ? 2 : 0), maximumFractionDigits: dp ?? (v < 10000 ? 2 : 0) }); return (neg ? '−$' : '$') + s; }

if (typeof module !== 'undefined') module.exports = { gamePlan, extraNeededForGoals, FREQ, CATS, defaultPlan, summarize, forecast, compare, goalStatus, goalRequiredMonthly, paydaysInMonth, effectivePlan, defaultLevers, proportionalDomPct, addMonths, monthDiff, money, clone };
