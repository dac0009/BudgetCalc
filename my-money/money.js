/* CashOut: the math. No screen code here, so tests can run it in Node.
 *
 * Everything you enter is an entry: money in, money out, or a move between your accounts.
 * Your plan is repeats: your paycheck, bills and regular transfers. Each shows up on its day without being typed in
 * again, until you enter the real one: a paycheck you enter takes the place of that period's expected paycheck, and a
 * payment linked to a bill (entry.bill) takes the place of that bill. You're paid every two weeks (payAnchor is one payday). A pay period
 * starts on the Thursday on or before a payday and runs two weeks, to the Wednesday before the next one.
 */
const ACCTS = { pnc: 'PNC', ally: 'Ally' };
const CATS = { bills: 'Bills', groceries: 'Groceries', eating: 'Eating out', gas: 'Gas & car', shopping: 'Shopping', fun: 'Fun', health: 'Health', gifts: 'Gifts', subs: 'Subscriptions', other: 'Other' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const mod = (a, n) => ((a % n) + n) % n;
const daysFrom = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
const monthKey = s => String(s).slice(0, 7);
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };

function blank() {
  return {
    v: 1,
    payAnchor: '2026-12-04',         // any one payday; the others are a whole number of periods from it
    payEvery: 14,                    // days between paydays: 14 (every two weeks) or 7 (weekly)
    setT: 0,                         // when pay days or balances last changed
    bal: { pnc: null, ally: null },  // { amt, asOf }: what the account had at the end of that day; null = not set
    entries: [],                     // { id, d, type: 'in' | 'out' | 'move', amt, acct, to, note, cat, pay, bill, t, del }
    repeats: [],                     // { id, name, amt, type: 'in' | 'out' | 'move', freq, day, acct, to, pay, start, t, del }
    once: {},                        // 'repeatId|YYYY-MM' -> { amt, skip, t }: one month's change to a repeat
    imported: '',                    // date CashOut's data came across
  };
}

/** Saved data, read safely. Unknown or broken parts are dropped, not guessed at. */
function load(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
  const s = { ...blank(), ...raw };
  s.entries = (Array.isArray(raw.entries) ? raw.entries : []).filter(e => e && e.id && isDate(e.d) && ['in', 'out', 'move'].includes(e.type));
  s.repeats = (Array.isArray(raw.repeats) ? raw.repeats : []).filter(r => r && r.id && ['in', 'out', 'move'].includes(r.type));
  s.once = raw.once && typeof raw.once === 'object' ? raw.once : {};
  s.bal = { pnc: null, ally: null, ...(raw.bal || {}) };
  delete s.payday;   // an older weekly setting, replaced by payAnchor and payEvery
  if (!isDate(s.payAnchor)) s.payAnchor = blank().payAnchor;
  if (![7, 14].includes(s.payEvery)) s.payEvery = 14;
  return s;
}

/* ---------- pay periods ---------- */
function periodOf(s, date) {
  const n = s.payEvery, first = addDays(s.payAnchor, -((parse(s.payAnchor).getDay() - 4 + 7) % 7));   // that payday's Thursday
  const start = addDays(date, -mod(daysFrom(first, date), n));
  return { start, end: addDays(start, n - 1) };
}

/* ---------- repeats: bills and monthly transfers ---------- */
/**
 * Each time a repeat lands between from and to (inclusive), as entries. A repeat is monthly on its day (freq
 * 'monthly', the default) or every payday (freq 'payday'). One time can be changed or skipped: its key is the
 * month (YYYY-MM) for monthly ones and the date for payday ones.
 */
function repeatDays(s, from, to) {
  const out = [], linked = new Set(s.entries.filter(e => !e.del && e.bill).map(e => e.bill));
  const paid = s.entries.filter(e => !e.del && e.pay).map(e => e.d);
  const add = (r, d, k) => {
    if (d < from || d > to || (isDate(r.start) && d < r.start)) return;
    const o = s.once[r.id + '|' + k] || {};
    if (o.skip || linked.has(r.id + '|' + k)) return;
    if (r.pay) { const p = periodOf(s, d); if (paid.some(x => x >= p.start && x <= p.end)) return; }
    out.push({ id: r.id + '|' + k, d, type: r.type, amt: o.amt != null ? num(o.amt) : num(r.amt), acct: r.acct || 'pnc', to: r.to, note: r.name, repeat: r.id, key: k, pay: r.pay || undefined, expected: true });
  };
  for (const r of s.repeats) {
    if (r.del || !(num(r.amt) > 0 || hasOnce(s, r.id))) continue;
    if (r.freq === 'payday') {
      let d = addDays(from, mod(-daysFrom(s.payAnchor, from), s.payEvery));   // first payday on or after from
      for (; d <= to; d = addDays(d, s.payEvery)) add(r, d, d);
      continue;
    }
    for (let k = monthKey(from); k <= monthKey(to); k = addMonths(k, 1)) {
      const [y, m] = k.split('-').map(Number);
      add(r, y + '-' + pad(m) + '-' + pad(Math.min(r.day, lastDay(y, m - 1))), k);
    }
  }
  return out;
}
/** The time of a repeat that a payment on this date would pay: that month's, or that pay period's. */
function occurrenceFor(s, r, date) {
  if (r.freq === 'payday') { const p = periodOf(s, date); return r.id + '|' + addDays(p.start, mod(-daysFrom(s.payAnchor, p.start), s.payEvery)); }
  return r.id + '|' + monthKey(date);
}
/** The bill a payment's note names, if one does ("Xfinity", "PSE&G bill"). */
function billNamed(s, note) {
  const n = String(note || '').toLowerCase().trim(); if (n.length < 3) return null;
  return s.repeats.find(r => !r.del && r.type === 'out' && r.name && (n.includes(r.name.toLowerCase()) || r.name.toLowerCase().includes(n))) || null;
}
/** Whether this month's (or this pay period's) time of a repeat is paid, skipped or still to come. */
function repeatStatus(s, r, date) {
  const id = occurrenceFor(s, r, date), [, k] = id.split('|');
  const by = s.entries.find(e => !e.del && e.bill === id);
  if (by) return { id, state: 'paid', d: by.d, amt: num(by.amt) };
  if ((s.once[id] || {}).skip) return { id, state: 'skipped' };
  const d = r.freq === 'payday' ? k : k + '-' + pad(Math.min(r.day, lastDay(+k.slice(0, 4), +k.slice(5) - 1)));
  const o = s.once[id] || {};
  return { id, state: 'due', d, amt: o.amt != null ? num(o.amt) : num(r.amt) };
}
const hasOnce = (s, id) => Object.keys(s.once).some(k => k.startsWith(id + '|') && s.once[k].amt != null);

/** Everything between from and to (inclusive): what you entered plus repeats, oldest first. */
function itemsBetween(s, from, to) {
  const typed = s.entries.filter(e => !e.del && e.d >= from && e.d <= to);
  return typed.concat(repeatDays(s, from, to)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (b.t || 0) - (a.t || 0));
}

/* ---------- money in and out ---------- */
/** How a list of items moves one account: money in, money out, moved in from your other account, moved out to it. */
function flow(items, acct = 'pnc') {
  const f = { in: 0, out: 0, movedIn: 0, movedOut: 0 };
  for (const e of items) {
    const a = num(e.amt);
    if (e.type === 'in' && (e.acct || 'pnc') === acct) f.in += a;
    else if (e.type === 'out' && (e.acct || 'pnc') === acct) f.out += a;
    else if (e.type === 'move') { if (e.to === acct) f.movedIn += a; if ((e.acct || 'pnc') === acct) f.movedOut += a; }
  }
  for (const k in f) f[k] = r2(f[k]);
  f.net = r2(f.in + f.movedIn - f.out - f.movedOut);
  return f;
}
const netOf = (e, acct = 'pnc') => flow([e], acct).net;

/** This pay period for PNC: what came in, what went out (spending and bills, including ones still coming), moves, and what's left. */
function period(s, date, today) {
  const p = periodOf(s, date), items = itemsBetween(s, p.start, p.end);
  const f = flow(items, 'pnc');
  const paid = items.some(e => e.pay);
  return { ...p, items, ...f, left: f.net, paid, coming: items.filter(e => e.d > today), past: p.end < today };
}

/* ---------- where money went: categories and charts ---------- */
const GUESS = [[/bill|rent|loan|xfinity|pse|electric|water|insurance/, 'bills'], [/grocer|shoprite|aldi|wegmans|costco|trader|whole foods|market/, 'groceries'],
  [/lunch|dinner|breakfast|restaurant|pizza|coffee|starbucks|dunkin|mcdonald|chipotle|takeout|doordash|uber eats|food|energy drink/, 'eating'],
  [/\bgas\b|fuel|shell|exxon|wawa|\bcar\b|toll|parking|\buber\b|lyft/, 'gas'], [/gift|christmas|birthday/, 'gifts'],
  [/doctor|pharmacy|cvs|walgreens|medic|dentist|refill/, 'health'], [/subscri|netflix|spotify|hulu|anthropic|claude|apple|google|patreon/, 'subs'],
  [/booze|beer|wine|liquor|\bbar\b|weed|vape|game|movie|ticket|concert|doomsday/, 'fun'], [/amazon|target|walmart|home depot|lowe|tools|clothes|shop/, 'shopping']];
const guessCat = note => { const n = String(note || '').toLowerCase(); const g = GUESS.find(([re]) => re.test(n)); return g ? g[1] : 'other'; };
const catOf = e => (e.repeat || e.bill) ? 'bills' : CATS[e.cat] ? e.cat : guessCat(e.note);

/** Money out of an account in a list of items, by category, biggest first. */
function byCat(items, acct = 'pnc') {
  const m = {};
  for (const e of items) if (e.type === 'out' && (e.acct || 'pnc') === acct) m[catOf(e)] = r2((m[catOf(e)] || 0) + num(e.amt));
  return Object.entries(m).map(([cat, amt]) => ({ cat, amt })).sort((a, b) => b.amt - a.amt);
}

/** Where a pay period's money went: each category, what moved to Ally, and what's left. */
function whereItWent(p) {
  const parts = byCat(p.items).map(x => ({ key: x.cat, label: CATS[x.cat], amt: x.amt }));
  const saved = r2(p.movedOut - p.movedIn);
  if (saved > 0) parts.push({ key: 'ally', label: 'To Ally', amt: saved });
  if (p.left > 0) parts.push({ key: 'left', label: 'Left', amt: p.left });
  return { parts, total: r2(parts.reduce((t, x) => t + x.amt, 0)), short: p.left < 0 ? -p.left : 0 };
}

/** The last n pay periods up to the one holding date, oldest first: in, out, to Ally and left over. */
function pastPeriods(s, date, n, today) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const p = period(s, addDays(periodOf(s, date).start, -i * s.payEvery), today); out.push({ start: p.start, end: p.end, in: r2(p.in + Math.max(0, p.movedIn - p.movedOut)), out: p.out, saved: r2(Math.max(0, p.movedOut - p.movedIn)), left: p.left, now: p.start <= today && today <= p.end }); }
  return out;
}

/** What a month of your plan costs: bills and transfers a month, and per paycheck. */
function planTotals(s) {
  const per = 365.25 / 12 / s.payEvery;   // paydays in an average month
  let bills = 0, moves = 0, pay = 0;
  for (const r of s.repeats) {
    if (r.del) continue;
    const m = num(r.amt) * (r.freq === 'payday' ? per : 1);
    if (r.type === 'out') bills += m; else if (r.type === 'move') moves += m; else if (r.pay) pay += m;
  }
  return { bills: r2(bills), moves: r2(moves), pay: r2(pay), perCheck: r2((bills + moves) / per) };
}

/** Your usual paycheck: the average of the last three you entered. */
function usualPay(s) {
  const p = s.entries.filter(e => !e.del && e.pay).sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 3);
  return p.length ? r2(p.reduce((t, e) => t + num(e.amt), 0) / p.length) : 0;
}

const isPayday = (s, date) => mod(daysFrom(s.payAnchor, date), s.payEvery) === 0;

/** On or after payday, until the paycheck for this period is entered. */
function payDue(s, today) {
  const p = periodOf(s, today);
  return !s.entries.some(e => !e.del && e.pay && e.d >= p.start && e.d <= p.end) ? p.start : null;
}

/** An account's balance at the end of a day, counting from the balance you set. Null until you set one. */
function balance(s, acct, date) {
  const b = s.bal[acct];
  if (!b || !isDate(b.asOf)) return null;
  if (date <= b.asOf) return r2(num(b.amt));
  return r2(num(b.amt) + flow(itemsBetween(s, addDays(b.asOf, 1), date), acct).net);
}

/* ---------- bringing CashOut's data across ---------- */

/**
 * From CashOut's saved data: paychecks, extra income, purchases, monthly bills, loan payments and monthly
 * investing that came out of checking. Credit cards, balances, savings buckets, investments' balances, goals and
 * paycheck deductions stay behind. Returns the new data and a list of what was left out.
 */
function fromCashOut(old, today) {
  const s = blank(), left = [], t = 1;
  if (!old || typeof old !== 'object') return { s, left };
  const seen = new Set();
  for (const p of old.paychecks || []) {
    if (!isDate(p.date) || !(num(p.amount) > 0)) continue;
    const key = p.date + '|' + r2(num(p.amount)); if (seen.has(key)) continue; seen.add(key);
    s.entries.push({ id: 'co-' + (p.id || uid()), d: p.date, type: 'in', amt: r2(num(p.amount)), acct: 'pnc', note: 'Paycheck', pay: true, t });
  }
  for (const i of old.incomes || []) {
    if (!isDate(i.date) || !(num(i.amount) > 0)) continue;
    s.entries.push({ id: 'co-' + (i.id || uid()), d: i.date, type: 'in', amt: r2(num(i.amount)), acct: 'pnc', note: [i.name, i.from && 'from ' + i.from].filter(Boolean).join(' ') || 'Extra income', t });
  }
  for (const x of old.spends || []) {
    const a = r2(num(x.amount) - num(x.back));
    if (!isDate(x.date) || !(a > 0)) continue;
    const cat = { transport: 'gas', home: 'shopping' }[x.cat] || (CATS[x.cat] ? x.cat : undefined);
    s.entries.push({ id: 'co-' + (x.id || uid()), d: x.date, type: 'out', amt: a, acct: 'pnc', note: x.note || x.cat || 'Purchase', cat, t });
  }
  const first = s.entries.reduce((m, e) => e.d < m ? e.d : m, today);
  const addRepeat = (id, name, amt, due, freq) => {
    if (!(num(amt) > 0)) return;
    if ((freq || 'monthly') !== 'monthly' || !isDate(due)) { left.push(name + ' (not monthly)'); return; }
    s.repeats.push({ id: 'co-' + id, name, amt: r2(num(amt)), type: 'out', day: parse(due).getDate(), acct: 'pnc', start: first, t });
  };
  for (const b of old.bills || []) addRepeat(b.id || uid(), b.name, num(b.amount) - num(b.back), b.due, b.freq);
  for (const d of old.debts || []) {
    if (d.kind === 'card') { left.push(d.name + ' (card)'); continue; }
    addRepeat(d.id || uid(), d.name, d.payment, d.due, d.freq);
  }
  for (const i of old.investments || []) if (i.recurring && !i.payroll) addRepeat(i.id || uid(), i.name, i.contrib, i.due, i.freq);
  s.imported = today;
  return { s, left };
}
const isEmpty = s => !s.entries.length && !s.repeats.length && !s.imported;
/** First-time setup: which steps are done. */
const setupSteps = s => ({ pay: s.repeats.some(r => !r.del && r.pay) || s.entries.some(e => !e.del && e.pay), bills: s.repeats.some(r => !r.del && r.type === 'out'), moves: s.repeats.some(r => !r.del && r.type === 'move') });

/* ---------- sync: put two copies together ---------- */
/** Each entry, repeat and one-month change keeps whichever copy was edited last. Deleted ones stay as deleted. */
function merge(a, b) {
  if (!b) return a; if (!a) return b;
  const byId = (x, y) => { const m = new Map(); for (const i of x.concat(y)) { const o = m.get(i.id); if (!o || (i.t || 0) > (o.t || 0)) m.set(i.id, i); } return [...m.values()]; };
  const once = { ...a.once };
  for (const [k, v] of Object.entries(b.once || {})) if (!once[k] || (v.t || 0) > (once[k].t || 0)) once[k] = v;
  const set = (b.setT || 0) > (a.setT || 0) ? b : a;
  return { ...blank(), payAnchor: set.payAnchor || blank().payAnchor, payEvery: set.payEvery || 14, bal: set.bal, setT: set.setT, entries: byId(a.entries, b.entries), repeats: byId(a.repeats, b.repeats), once, imported: a.imported || b.imported };
}

if (typeof module !== 'undefined') module.exports = { CATS, guessCat, catOf, byCat, whereItWent, pastPeriods, planTotals, usualPay, occurrenceFor, billNamed, repeatStatus, setupSteps, ACCTS, DAYS, num, r2, uid, iso, parse, isDate, addDays, monthKey, addMonths, lastDay, blank, load, periodOf, isPayday, repeatDays, itemsBetween, flow, netOf, period, payDue, balance, fromCashOut, isEmpty, merge };
