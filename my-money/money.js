/* CashOut: the math. No screen code here, so tests can run it in Node.
 *
 * Two kinds of entry: money in and money out, each in one of your four accounts (PNC Checking, PNC Savings,
 * PNC Reserve, Ally). Bills are the plan: each shows up on its due day until you mark it paid, and you can pay one
 * early. Paychecks change, so you enter each one. Account balances are what you type in from time to time
 * (snaps): the app keeps each one, so you can see how an account changed, and counts what you enter since.
 *
 * Pay periods: you're paid every two weeks (or every week). payAnchor is any one payday. A pay period starts on the
 * Thursday on or before a payday (direct deposit lands the day before) and runs to the Wednesday before the next.
 */
const ACCTS = { checking: 'PNC Checking', savings: 'PNC Savings', reserve: 'PNC Reserve', ally: 'Ally' };
const CATS = { bills: 'Bills', groceries: 'Groceries', eating: 'Eating out', gas: 'Gas & car', shopping: 'Shopping', fun: 'Fun', health: 'Health', gifts: 'Gifts', subs: 'Subscriptions', other: 'Other' };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const BILL_COLORS = 8;

const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const mod = (a, n) => ((a % n) + n) % n;
/** Whole days from a to b. Counted on the calendar, so a clock change never moves a payday. */
const daysFrom = (a, b) => { const [y1, m1, d1] = String(a).split('-').map(Number), [y2, m2, d2] = String(b).split('-').map(Number); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(parse(s)) === s;
const addDays = (s, n) => { const [y, m, d] = String(s).split('-').map(Number); const x = new Date(Date.UTC(y, m - 1, d + n)); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); };
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
const monthKey = s => String(s).slice(0, 7);
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const monthEnd = key => key + '-' + pad(lastDay(+key.slice(0, 4), +key.slice(5, 7) - 1));
/** Older copies used 'pnc' for checking. Anything unknown counts as checking. */
const acctOf = a => ACCTS[a] ? a : 'checking';

function blank() {
  return {
    v: 1,
    payAnchor: '2026-12-04',   // any one payday; the others are a whole number of periods from it
    payEvery: 14,              // days between paydays: 14 or 7
    setT: 0,                   // when the pay schedule last changed
    bal: { pnc: null, ally: null },   // the old one-balance-per-account setting, read once into snaps
    snaps: [],                 // { id, acct, d, amt, t, del }: what an account had at the end of day d
    cats: {},                  // id -> { name, t, del }: renamed, removed or added categories
    entries: [],               // { id, d, type: 'in' | 'out', amt, acct, note, cat, pay, bill, t, del }
    repeats: [],               // bills: { id, name, amt, varies, type: 'out', freq, day, acct, color, start, t, del }
    once: {},                  // 'billId|YYYY-MM' (or '|YYYY-MM-DD' for payday bills) -> { amt, skip, t }
    imported: '',              // date the old CashOut's data came across
  };
}

/** Saved data, read safely. Unknown or broken parts are dropped, not guessed at. */
function load(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
  const s = { ...blank(), ...raw };
  s.entries = (Array.isArray(raw.entries) ? raw.entries : []).filter(e => e && e.id && isDate(e.d) && ['in', 'out', 'move'].includes(e.type));
  s.repeats = (Array.isArray(raw.repeats) ? raw.repeats : []).filter(r => r && r.id && ['in', 'out', 'move'].includes(r.type) && !r.pay);
  s.snaps = (Array.isArray(raw.snaps) ? raw.snaps : []).filter(x => x && x.id && isDate(x.d) && ACCTS[x.acct]);
  s.once = raw.once && typeof raw.once === 'object' ? raw.once : {};
  s.bal = { pnc: null, ally: null, ...(raw.bal || {}) };
  for (const [old, acct] of [['pnc', 'checking'], ['ally', 'ally']]) {   // the old balance setting becomes the first snap
    const b = s.bal[old], id = 'bal-' + old;
    if (b && isDate(b.asOf) && !s.snaps.some(x => x.id === id)) s.snaps.push({ id, acct, d: b.asOf, amt: r2(num(b.amt)), t: 1 });
  }
  s.cats = {};
  for (const [k, c] of Object.entries(raw.cats && typeof raw.cats === 'object' ? raw.cats : {})) if (/^[a-z0-9_-]{1,40}$/.test(k) && c && typeof c === 'object') s.cats[k] = { name: String(c.name || '').slice(0, 40), t: c.t || 0, del: !!c.del };
  delete s.payday;
  if (!isDate(s.payAnchor)) s.payAnchor = blank().payAnchor;
  if (![7, 14].includes(s.payEvery)) s.payEvery = 14;
  colorBills(s);
  return s;
}
/** Every bill keeps one colour. Ones without get the first free colour, in due-day order, the same on every device. */
function colorBills(s) {
  const bs = s.repeats.filter(r => r.type === 'out').sort((a, b) => (num(a.day) - num(b.day)) || (a.id < b.id ? -1 : 1));
  const used = new Set(bs.filter(r => Number.isInteger(r.color)).map(r => r.color));
  for (const r of bs) {
    if (Number.isInteger(r.color)) continue;
    let c = 0; while (used.has(c) && c < BILL_COLORS) c++;
    r.color = c < BILL_COLORS ? c : mod([...r.id].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7), BILL_COLORS);
    used.add(r.color);
  }
  return s;
}

/* ---------- pay periods ---------- */
function periodOf(s, date) {
  const n = s.payEvery, first = addDays(s.payAnchor, -mod(parse(s.payAnchor).getDay() - 4, 7));   // that payday's Thursday
  const start = addDays(date, -mod(daysFrom(first, date), n));
  return { start, end: addDays(start, n - 1), payday: nextPayday(s, start) };
}
const isPayday = (s, date) => mod(daysFrom(s.payAnchor, date), s.payEvery) === 0;
/** The first payday on or after a date. */
const nextPayday = (s, date) => addDays(date, mod(-daysFrom(s.payAnchor, date), s.payEvery));

/* ---------- bills ---------- */
const bills = s => s.repeats.filter(r => !r.del && r.type === 'out').sort((a, b) => (a.freq === 'payday' ? 0 : num(a.day)) - (b.freq === 'payday' ? 0 : num(b.day)) || String(a.name).localeCompare(b.name));
const billOf = (s, id) => s.repeats.find(r => r.id === String(id || '').split('|')[0] && r.type === 'out');
const keyOf = id => String(id).split('|')[1];
/** Payments you entered for a bill, newest first. */
const billPayments = (s, r) => s.entries.filter(e => !e.del && e.bill && e.bill.split('|')[0] === r.id).sort((a, b) => b.d.localeCompare(a.d));
/** What to plan for: the usual amount, or for a bill that changes (water, PSE&G), the average of the last 3 you paid. */
function billAmt(s, r) {
  if (!r.varies) return r2(num(r.amt));
  const last = billPayments(s, r).slice(0, 3);
  return last.length ? r2(last.reduce((t, e) => t + num(e.amt), 0) / last.length) : r2(num(r.amt));
}
/** The day one time of a bill is due. Key is YYYY-MM for monthly bills, the payday for payday bills. */
const dueOf = (r, k) => k.length === 10 ? k : k + '-' + pad(Math.min(num(r.day) || 1, lastDay(+k.slice(0, 4), +k.slice(5, 7) - 1)));
/** Keys of a bill's times due between from and to. */
function billKeys(s, r, from, to) {
  const out = [];
  if (r.freq === 'payday') { for (let d = nextPayday(s, from); d <= to; d = addDays(d, s.payEvery)) out.push(d); }
  else for (let k = monthKey(from); k <= monthKey(to); k = addMonths(k, 1)) { const d = dueOf(r, k); if (d >= from && d <= to) out.push(k); }
  return out.filter(k => !(isDate(r.start) && dueOf(r, k) < r.start));
}
/** Paid, skipped or due, for one time of a bill. */
function billState(s, r, k) {
  const id = r.id + '|' + k, by = s.entries.find(e => !e.del && e.bill === id), o = s.once[id] || {};
  if (by) return { id, key: k, state: 'paid', due: dueOf(r, k), d: by.d, amt: num(by.amt), entry: by.id };
  if (o.skip) return { id, key: k, state: 'skipped', due: dueOf(r, k) };
  return { id, key: k, state: 'due', due: dueOf(r, k), amt: o.amt != null ? num(o.amt) : billAmt(s, r) };
}
/** The next times of a bill not yet paid or skipped, starting with the one due in date's month (or pay period). */
function unpaid(s, r, date, n = 1) {
  const out = [], from = r.freq === 'payday' ? periodOf(s, date).start : monthKey(date) + '-01';
  const ks = billKeys(s, r, from, addDays(from, r.freq === 'payday' ? s.payEvery * 30 : 400));
  for (const k of ks) { const st = billState(s, r, k); if (st.state === 'due') out.push(st); if (out.length >= n) break; }
  return out;
}
/** What the Plan tab shows for a bill: when it was last paid and the next time to pay. You can pay early. */
function billStatus(s, r, today) {
  const last = billPayments(s, r)[0];
  return { last: last ? { d: last.d, amt: num(last.amt) } : null, next: unpaid(s, r, today)[0] || null, amt: billAmt(s, r) };
}
/** The bill a payment's note names, if one does ("Xfinity", "PSE&G bill"). */
function billNamed(s, note) {
  const n = String(note || '').toLowerCase().trim(); if (n.length < 3) return null;
  return bills(s).find(r => r.name && (n.includes(r.name.toLowerCase()) || r.name.toLowerCase().includes(n))) || null;
}
/** Each time a bill is due between from and to and not yet paid or skipped, as entries marked expected. */
function billDays(s, from, to) {
  const out = [];
  for (const r of bills(s)) {
    if (!(num(r.amt) > 0 || r.varies || Object.keys(s.once).some(k => k.startsWith(r.id + '|')))) continue;
    for (const k of billKeys(s, r, from, to)) {
      const st = billState(s, r, k);
      if (st.state === 'due' && st.amt > 0) out.push({ id: st.id, d: st.due, type: 'out', amt: st.amt, acct: acctOf(r.acct), note: r.name, repeat: r.id, key: k, expected: true });
    }
  }
  return out;
}

/** Everything between from and to (inclusive): what you entered plus bills still to pay, oldest first. */
function itemsBetween(s, from, to) {
  const typed = s.entries.filter(e => !e.del && e.type !== 'move' && e.d >= from && e.d <= to);
  return typed.concat(billDays(s, from, to)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (b.t || 0) - (a.t || 0));
}

/* ---------- money in and out ---------- */
/** Money in and out of a list of items, all accounts or one. Old moves between accounts don't count. */
function flow(items, acct) {
  let i = 0, o = 0;
  for (const e of items) {
    if (acct && acctOf(e.acct) !== acct) continue;
    if (e.type === 'in') i += num(e.amt); else if (e.type === 'out') o += num(e.amt);
  }
  return { in: r2(i), out: r2(o), net: r2(i - o) };
}

/** One pay period: what came in, what went out (including bills still to pay), and what's left after bills. */
function period(s, date, today) {
  const p = periodOf(s, date), items = itemsBetween(s, p.start, p.end), f = flow(items);
  const coming = items.filter(e => e.expected);
  return { ...p, items, in: f.in, out: f.out, left: f.net, billsLeft: flow(coming).out, paid: items.some(e => e.pay), past: p.end < today, now: p.start <= today && today <= p.end };
}

/** What you saved (or didn't) each pay period: money in minus money out. Newest last. */
function savedPeriods(s, today, n = 8, back = 0) {
  const out = [], cur = periodOf(s, today).start;
  for (let i = n - 1 + back; i >= back; i--) {
    const p = period(s, addDays(cur, -i * s.payEvery), today);
    out.push({ start: p.start, end: p.end, payday: p.payday, in: p.in, out: p.out, saved: p.left, now: p.now, empty: !p.items.some(e => !e.expected) });
  }
  return out;
}
/** The first day you entered anything. */
const firstDay = s => s.entries.filter(e => !e.del).reduce((m, e) => !m || e.d < m ? e.d : m, '');

/* ---------- where money went ---------- */
const GUESS = [[/bill|rent|loan|xfinity|pse|electric|water|insurance/, 'bills'], [/grocer|shoprite|aldi|wegmans|costco|trader|whole foods|market/, 'groceries'],
  [/lunch|dinner|breakfast|restaurant|pizza|coffee|starbucks|dunkin|mcdonald|chipotle|takeout|doordash|uber eats|food|energy drink/, 'eating'],
  [/\bgas\b|fuel|shell|exxon|wawa|\bcar\b|toll|parking|\buber\b|lyft/, 'gas'], [/gift|christmas|birthday/, 'gifts'],
  [/doctor|pharmacy|cvs|walgreens|medic|dentist|refill/, 'health'], [/subscri|netflix|spotify|hulu|anthropic|claude|apple|google|patreon/, 'subs'],
  [/booze|beer|wine|liquor|\bbar\b|weed|vape|game|movie|ticket|concert|doomsday/, 'fun'], [/amazon|target|walmart|home depot|lowe|tools|clothes|shop/, 'shopping']];
/** Your categories: the starting ones as you renamed them, minus any you removed, plus your own. Bills and Other always stay. */
function cats(s) {
  const out = {}, c = (s && s.cats) || {};
  for (const [k, l] of Object.entries(CATS)) if (!(c[k] && c[k].del) || k === 'bills' || k === 'other') out[k] = (c[k] && c[k].name) || l;
  for (const [k, o] of Object.entries(c)) if (!CATS[k] && !o.del && o.name) out[k] = o.name;
  return out;
}
const guessCat = note => { const n = String(note || '').toLowerCase(); const g = GUESS.find(([re]) => re.test(n)); return g ? g[1] : 'other'; };
const catOf = (e, s) => { if (e.repeat || e.bill) return 'bills'; const c = cats(s); if (c[e.cat]) return e.cat; const g = guessCat(e.note); return c[g] ? g : 'other'; };

/** Money out by category, biggest first. */
function byCat(s, items) {
  const m = {};
  for (const e of items) if (e.type === 'out') { const k = catOf(e, s); m[k] = r2((m[k] || 0) + num(e.amt)); }
  return Object.entries(m).map(([cat, amt]) => ({ cat, amt })).sort((a, b) => b.amt - a.amt);
}
/** Where a pay period's money went: each category, then what's left. Short is how far out went past in. */
function whereItWent(s, p) {
  const c = cats(s), parts = byCat(s, p.items).map(x => ({ key: x.cat, label: c[x.cat], amt: x.amt }));
  if (p.left > 0) parts.push({ key: 'left', label: 'Left', amt: p.left });
  return { parts, total: r2(parts.reduce((t, x) => t + x.amt, 0)), short: p.left < 0 ? -p.left : 0 };
}

/* ---------- accounts ---------- */
const snapsOf = (s, acct) => s.snaps.filter(x => !x.del && x.acct === acct).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || 0) - (b.t || 0));
/** What you entered for an account between from and to, plus bills still to pay after today. */
function netBetween(s, acct, from, to, today) {
  if (from > to) return 0;
  const typed = s.entries.filter(e => !e.del && e.d >= from && e.d <= to && acctOf(e.acct) === acct);
  const coming = from <= to && to > today ? billDays(s, from > today ? from : addDays(today, 1), to).filter(e => e.acct === acct) : [];
  return flow(typed.concat(coming)).net;
}
/**
 * What an account had at the end of a day: the last balance you typed in on or before it, plus what you entered
 * since. Before the first one, counted back from it. Null if you never typed one in.
 */
function balanceOn(s, acct, date, today) {
  const hs = snapsOf(s, acct); if (!hs.length) return null;
  let base = null; for (const h of hs) if (h.d <= date) base = h;
  if (base) return r2(num(base.amt) + netBetween(s, acct, addDays(base.d, 1), date, today));
  return r2(num(hs[0].amt) - netBetween(s, acct, addDays(date, 1), hs[0].d, today));
}
/** All your cash, across the accounts you've given a balance. Null if none. */
function totalCash(s, date, today) {
  let t = null;
  for (const a of Object.keys(ACCTS)) { const b = balanceOn(s, a, date, today); if (b != null) t = r2((t || 0) + b); }
  return t;
}
/** One account for the Accounts tab: balance now, when you last updated it, and each update with the change since the one before. */
function account(s, acct, today) {
  const hs = snapsOf(s, acct), last = hs.filter(h => h.d <= today).pop() || null;
  const hist = hs.map((h, i) => ({ ...h, change: i ? r2(num(h.amt) - num(hs[i - 1].amt)) : null })).reverse();
  return { acct, name: ACCTS[acct], bal: balanceOn(s, acct, today, today), last, since: last ? netBetween(s, acct, addDays(last.d, 1), today, today) : 0, hist };
}
/** Your total cash each day from the first balance you typed in to today, for the line on the Accounts tab. */
function cashHistory(s, today, maxDays = 366) {
  const first = s.snaps.filter(x => !x.del).reduce((m, x) => !m || x.d < m ? x.d : m, '');
  if (!first) return [];
  const out = []; let d = daysFrom(first, today) > maxDays ? addDays(today, -maxDays) : first;
  for (; d <= today; d = addDays(d, 1)) out.push({ d, amt: totalCash(s, d, today) });
  return out;
}

/* ---------- bringing the old CashOut's data across ---------- */
/**
 * From the old CashOut: paychecks, extra income, purchases, monthly bills and loan payments, all in PNC Checking.
 * Credit cards, savings buckets, investments, goals and paycheck deductions stay behind. Returns the new data and
 * a list of what was left out.
 */
function fromCashOut(old, today) {
  const s = blank(), left = [], t = 1;
  if (!old || typeof old !== 'object') return { s, left };
  const seen = new Set();
  for (const p of old.paychecks || []) {
    if (!isDate(p.date) || !(num(p.amount) > 0)) continue;
    const key = p.date + '|' + r2(num(p.amount)); if (seen.has(key)) continue; seen.add(key);
    s.entries.push({ id: 'co-' + (p.id || uid()), d: p.date, type: 'in', amt: r2(num(p.amount)), acct: 'checking', note: 'Paycheck', pay: true, t });
  }
  for (const i of old.incomes || []) {
    if (!isDate(i.date) || !(num(i.amount) > 0)) continue;
    s.entries.push({ id: 'co-' + (i.id || uid()), d: i.date, type: 'in', amt: r2(num(i.amount)), acct: 'checking', note: [i.name, i.from && 'from ' + i.from].filter(Boolean).join(' ') || 'Extra income', t });
  }
  for (const x of old.spends || []) {
    const a = r2(num(x.amount) - num(x.back));
    if (!isDate(x.date) || !(a > 0)) continue;
    const cat = { transport: 'gas', home: 'shopping' }[x.cat] || (CATS[x.cat] ? x.cat : undefined);
    s.entries.push({ id: 'co-' + (x.id || uid()), d: x.date, type: 'out', amt: a, acct: 'checking', note: x.note || x.cat || 'Purchase', cat, t });
  }
  const first = s.entries.reduce((m, e) => e.d < m ? e.d : m, today);
  const addBill = (id, name, amt, due, freq) => {
    if (!(num(amt) > 0)) return;
    if ((freq || 'monthly') !== 'monthly' || !isDate(due)) { left.push(name + ' (not monthly)'); return; }
    s.repeats.push({ id: 'co-' + id, name, amt: r2(num(amt)), type: 'out', day: parse(due).getDate(), acct: 'checking', start: first, t });
  };
  for (const b of old.bills || []) addBill(b.id || uid(), b.name, num(b.amount) - num(b.back), b.due, b.freq);
  for (const d of old.debts || []) { if (d.kind === 'card') { left.push(d.name + ' (card)'); continue; } addBill(d.id || uid(), d.name, d.payment, d.due, d.freq); }
  s.imported = today;
  colorBills(s);
  return { s, left };
}
const isEmpty = s => !s.entries.length && !s.repeats.length && !s.snaps.length && !s.imported;
/** First-time setup: which steps are done. */
const setupSteps = s => ({ pay: (s.setT || 0) > 0 || s.entries.some(e => !e.del && e.pay), bills: bills(s).length > 0, accts: s.snaps.some(x => !x.del) });

/* ---------- sync: put two copies together ---------- */
/** Each entry, bill, balance and one-time change keeps whichever copy was edited last. Deleted ones stay deleted. */
function merge(a, b) {
  if (!b) return a; if (!a) return b;
  const byId = (x, y) => { const m = new Map(); for (const i of (x || []).concat(y || [])) { const o = m.get(i.id); if (!o || (i.t || 0) > (o.t || 0)) m.set(i.id, i); } return [...m.values()]; };
  const newer = (x, y) => { const o = { ...(x || {}) }; for (const [k, v] of Object.entries(y || {})) if (!o[k] || (v.t || 0) > (o[k].t || 0)) o[k] = v; return o; };
  const set = (b.setT || 0) > (a.setT || 0) ? b : a;
  return colorBills({ ...blank(), cats: newer(a.cats, b.cats), payAnchor: set.payAnchor || blank().payAnchor, payEvery: set.payEvery || 14, bal: set.bal || blank().bal, setT: set.setT || 0,
    entries: byId(a.entries, b.entries), repeats: byId(a.repeats, b.repeats), snaps: byId(a.snaps, b.snaps), once: newer(a.once, b.once), imported: a.imported || b.imported || '' });
}

if (typeof module !== 'undefined') module.exports = { ACCTS, CATS, DAYS, BILL_COLORS, num, r2, uid, iso, parse, mod, daysFrom, isDate, addDays, lastDay, monthKey, addMonths, monthEnd, acctOf,
  blank, load, colorBills, periodOf, isPayday, nextPayday, bills, billOf, keyOf, billPayments, billAmt, dueOf, billKeys, billState, unpaid, billStatus, billNamed, billDays, itemsBetween,
  flow, period, savedPeriods, firstDay, cats, guessCat, catOf, byCat, whereItWent, snapsOf, netBetween, balanceOn, totalCash, account, cashHistory, fromCashOut, isEmpty, setupSteps, merge };
