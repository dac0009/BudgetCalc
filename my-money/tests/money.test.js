// node tests/money.test.js
const assert = require('assert');
const M = require('../money.js');
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.error('FAIL ' + name); throw e; } };

const base = () => {
  const s = M.blank();
  s.repeats.push({ id: 'rent', name: 'Rent', amt: 1050, type: 'out', day: 1, acct: 'checking', start: '2026-01-01' });
  s.repeats.push({ id: 'pseg', name: 'PSE&G', amt: 90, varies: true, type: 'out', day: 5, acct: 'checking', start: '2026-01-01' });
  s.repeats.push({ id: 'water', name: 'Water', amt: 40, type: 'out', day: 31, acct: 'checking', start: '2026-01-01' });
  return M.load(s);
};

/* ---------- pay periods ---------- */
t('Dom’s pay periods: Thursday Dec 17 to Wednesday Dec 30, payday Friday Dec 18', () => {
  const s = M.blank();
  assert.deepStrictEqual(M.periodOf(s, '2026-12-18'), { start: '2026-12-17', end: '2026-12-30', payday: '2026-12-18' });
  assert.deepStrictEqual(M.periodOf(s, '2026-12-17'), { start: '2026-12-17', end: '2026-12-30', payday: '2026-12-18' });
  assert.deepStrictEqual(M.periodOf(s, '2026-12-16'), { start: '2026-12-03', end: '2026-12-16', payday: '2026-12-04' });
  assert.deepStrictEqual(M.periodOf(s, '2026-12-30'), { start: '2026-12-17', end: '2026-12-30', payday: '2026-12-18' });
  assert.deepStrictEqual(M.periodOf(s, '2026-12-31'), { start: '2026-12-31', end: '2027-01-13', payday: '2027-01-01' });
});

t('every pay period is 14 days with no gaps, across a year, both clock changes and leap day', () => {
  const s = M.blank();
  let p = M.periodOf(s, '2026-01-01');
  for (let i = 0; i < 80; i++) {
    assert.strictEqual(M.daysFrom(p.start, p.end), 13);
    assert.strictEqual(M.parse(p.start).getDay(), 4, 'starts on a Thursday: ' + p.start);
    assert.strictEqual(M.parse(p.payday).getDay(), 5, 'payday is a Friday: ' + p.payday);
    assert.ok(M.isPayday(s, p.payday));
    for (let d = p.start; d <= p.end; d = M.addDays(d, 1)) assert.deepStrictEqual(M.periodOf(s, d), p);
    const next = M.periodOf(s, M.addDays(p.end, 1));
    assert.strictEqual(next.start, M.addDays(p.end, 1));
    p = next;
  }
  assert.ok(p.start > '2029-01-01');
});

t('Dom’s real paydays all line up with the default schedule', () => {
  const s = M.blank();
  for (const d of ['2026-07-17', '2026-07-31', '2026-08-14', '2026-10-09', '2026-11-20', '2026-12-04', '2026-12-18', '2027-01-01']) assert.ok(M.isPayday(s, d), d);
  assert.ok(!M.isPayday(s, '2026-12-17'));
});

t('a payday on any weekday, or weekly, still makes Thursday-start periods', () => {
  for (const [anchor, every] of [['2026-12-01', 14], ['2026-12-03', 14], ['2026-12-05', 7], ['2027-03-12', 7]]) {
    const s = M.blank(); s.payAnchor = anchor; s.payEvery = every;
    const p = M.periodOf(s, '2027-06-15');
    assert.strictEqual(M.daysFrom(p.start, p.end), every - 1);
    assert.ok(p.start <= '2027-06-15' && '2027-06-15' <= p.end);
    assert.ok(M.isPayday(s, p.payday) && p.payday >= p.start && p.payday <= p.end);
    assert.ok(M.daysFrom(p.start, p.payday) < 7);
  }
});

t('date helpers ignore clock changes', () => {
  assert.strictEqual(M.addDays('2026-03-07', 1), '2026-03-08');
  assert.strictEqual(M.addDays('2026-03-08', 1), '2026-03-09');
  assert.strictEqual(M.addDays('2026-11-01', 1), '2026-11-02');
  assert.strictEqual(M.daysFrom('2026-03-01', '2026-04-01'), 31);
  assert.strictEqual(M.addDays('2028-02-28', 1), '2028-02-29');
  assert.ok(!M.isDate('2026-02-30'));
});

/* ---------- bills ---------- */
t('bills land on their day, and day 31 falls back to the end of a short month', () => {
  const ds = M.billDays(base(), '2027-02-01', '2027-02-28').map(e => e.d + ' ' + e.note);
  assert.deepStrictEqual(ds.sort(), ['2027-02-01 Rent', '2027-02-05 PSE&G', '2027-02-28 Water']);
});

t('a bill that changes plans on the average of the last 3 you paid', () => {
  const s = base();
  assert.strictEqual(M.billAmt(s, s.repeats[1]), 90);
  [['2026-09', 120], ['2026-10', 60], ['2026-11', 75], ['2026-12', 105]].forEach(([k, a], i) => s.entries.push({ id: 'p' + i, d: k + '-04', type: 'out', amt: a, acct: 'checking', bill: 'pseg|' + k, t: i + 1 }));
  assert.strictEqual(M.billAmt(s, s.repeats[1]), 80);
  assert.strictEqual(M.billDays(s, '2027-01-01', '2027-01-31').find(e => e.repeat === 'pseg').amt, 80);
});

t('paying a bill takes its place; paying early pays the next one', () => {
  const s = base(), r = s.repeats[1];
  assert.strictEqual(M.unpaid(s, r, '2026-12-01')[0].key, '2026-12');
  s.entries.push({ id: 'a', d: '2026-12-02', type: 'out', amt: 88, acct: 'checking', bill: 'pseg|2026-12', t: 1 });
  assert.ok(!M.billDays(s, '2026-12-01', '2026-12-31').some(e => e.repeat === 'pseg'));
  const next = M.unpaid(s, r, '2026-12-20')[0];
  assert.strictEqual(next.key, '2027-01'); assert.strictEqual(next.due, '2027-01-05');
  // paid Dec 28 for January
  s.entries.push({ id: 'b', d: '2026-12-28', type: 'out', amt: 95, acct: 'checking', bill: 'pseg|2027-01', t: 2 });
  assert.ok(!M.billDays(s, '2027-01-01', '2027-01-31').some(e => e.repeat === 'pseg'));
  const st = M.billStatus(s, r, '2026-12-29');
  assert.strictEqual(st.last.d, '2026-12-28'); assert.strictEqual(st.next.key, '2027-02');
  // the early payment counts in the pay period it was paid, and the January bill is not counted twice
  const p = M.period(s, '2026-12-28', '2026-12-20');
  assert.ok(p.items.some(e => e.id === 'b'));
  assert.ok(!M.period(s, '2027-01-05', '2026-12-20').items.some(e => e.repeat === 'pseg'));
});

t('one time can change amount or be skipped, and nothing comes before a bill starts', () => {
  const s = base(); s.once['water|2027-02'] = { amt: 55.5 }; s.once['rent|2027-02'] = { skip: true };
  const ds = M.billDays(s, '2027-02-01', '2027-02-28');
  assert.strictEqual(ds.find(e => e.repeat === 'water').amt, 55.5);
  assert.ok(!ds.some(e => e.repeat === 'rent'));
  assert.strictEqual(M.unpaid(s, s.repeats[0], '2027-02-10')[0].key, '2027-03');
  s.repeats[0].start = '2027-04-01';
  assert.ok(!M.billDays(s, '2027-03-01', '2027-03-31').some(e => e.repeat === 'rent'));
});

t('every bill keeps its own colour, and a new one gets a free colour', () => {
  const s = base(); const cs = s.repeats.map(r => r.color);
  assert.deepStrictEqual(cs, [0, 1, 2]);
  s.repeats.push({ id: 'phone', name: 'Phone', amt: 60, type: 'out', day: 2 });
  M.colorBills(s);
  assert.deepStrictEqual(s.repeats.map(r => r.color), [0, 1, 2, 3]);
});

t('a bill named in a note is found', () => {
  assert.strictEqual(M.billNamed(base(), 'pse&g bill').id, 'pseg');
  assert.strictEqual(M.billNamed(base(), 'pizza'), null);
});

/* ---------- pay period money ---------- */
t('a pay period: money in, money out, and what’s left after bills still to pay', () => {
  const s = base();
  s.entries.push({ id: 'p', d: '2026-12-17', type: 'in', amt: 2000, acct: 'checking', pay: true });
  s.entries.push({ id: 'g', d: '2026-12-19', type: 'out', amt: 60, acct: 'checking', note: 'Shoprite' });
  s.entries.push({ id: 'x', d: '2026-12-20', type: 'out', amt: 25, acct: 'ally', note: 'pizza' });
  s.entries.push({ id: 'm', d: '2026-12-20', type: 'move', amt: 300, acct: 'pnc', to: 'ally' });   // old moves don't count
  const p = M.period(s, '2026-12-18', '2026-12-18');
  // Water Dec 31 is in the next period, Rent Jan 1 too, so no bills in this one
  assert.strictEqual(p.in, 2000); assert.strictEqual(p.out, 85); assert.strictEqual(p.left, 1915); assert.strictEqual(p.billsLeft, 0);
  const next = M.period(s, '2026-12-31', '2026-12-18');
  assert.strictEqual(next.out, 1180); assert.strictEqual(next.billsLeft, 1180);
  const w = M.whereItWent(s, p);
  assert.deepStrictEqual(w.parts.map(x => x.key), ['groceries', 'eating', 'left']);
  assert.strictEqual(w.total, 2000);
});

t('saved each pay period is money in minus money out, oldest first', () => {
  const s = base();
  s.entries.push({ id: 'a', d: '2026-12-04', type: 'in', amt: 2000, acct: 'checking', pay: true });
  s.entries.push({ id: 'b', d: '2026-12-10', type: 'out', amt: 2300, acct: 'checking' });
  s.entries.push({ id: 'c', d: '2026-12-18', type: 'in', amt: 2000, acct: 'checking', pay: true });
  const h = M.savedPeriods(s, '2026-12-20', 3);
  assert.deepStrictEqual(h.map(x => x.start), ['2026-11-19', '2026-12-03', '2026-12-17']);
  assert.strictEqual(h[1].saved, 2000 - 2300 - 90);   // PSE&G on Dec 5 isn't marked paid, so it counts at its planned amount
  assert.strictEqual(h[2].saved, 2000); assert.ok(h[2].now); assert.ok(h[0].empty);
});

/* ---------- accounts ---------- */
t('an account counts from the last balance you typed in, and back from the first', () => {
  const s = base();
  s.snaps.push({ id: 's1', acct: 'checking', d: '2026-12-10', amt: 1000, t: 1 });
  s.entries.push({ id: 'a', d: '2026-12-12', type: 'out', amt: 100, acct: 'checking' });
  s.entries.push({ id: 'b', d: '2026-12-05', type: 'in', amt: 500, acct: 'pnc' });   // old 'pnc' is checking
  s.entries.push({ id: 'c', d: '2026-12-12', type: 'out', amt: 999, acct: 'ally' });   // other account
  assert.strictEqual(M.balanceOn(s, 'checking', '2026-12-10', '2026-12-20'), 1000);
  assert.strictEqual(M.balanceOn(s, 'checking', '2026-12-15', '2026-12-20'), 900);
  assert.strictEqual(M.balanceOn(s, 'checking', '2026-12-04', '2026-12-20'), 500);
  s.snaps.push({ id: 's2', acct: 'checking', d: '2026-12-14', amt: 950, t: 2 });
  assert.strictEqual(M.balanceOn(s, 'checking', '2026-12-15', '2026-12-20'), 950);
  assert.strictEqual(M.balanceOn(s, 'savings', '2026-12-15', '2026-12-20'), null);
});

t('future days count bills still to pay', () => {
  const s = base();
  s.snaps.push({ id: 's1', acct: 'checking', d: '2026-12-20', amt: 3000, t: 1 });
  assert.strictEqual(M.balanceOn(s, 'checking', '2027-01-02', '2026-12-20'), 3000 - 40 - 1050);
});

t('total cash adds every account with a balance; an update shows the change since the one before', () => {
  const s = base();
  s.snaps.push({ id: '1', acct: 'checking', d: '2026-12-01', amt: 1200, t: 1 }, { id: '2', acct: 'ally', d: '2026-12-01', amt: 5000, t: 1 },
    { id: '3', acct: 'ally', d: '2026-12-15', amt: 5400, t: 2 }, { id: '4', acct: 'reserve', d: '2026-12-15', amt: 0, t: 2 });
  assert.strictEqual(M.totalCash(s, '2026-12-02', '2026-12-20'), 6200);
  assert.strictEqual(M.totalCash(s, '2026-12-16', '2026-12-20'), 6600);
  const a = M.account(s, 'ally', '2026-12-20');
  assert.strictEqual(a.bal, 5400); assert.strictEqual(a.last.d, '2026-12-15');
  assert.deepStrictEqual(a.hist.map(h => h.change), [400, null]);
  const h = M.cashHistory(s, '2026-12-20');
  assert.strictEqual(h[0].d, '2026-12-01'); assert.strictEqual(h[h.length - 1].amt, 6600); assert.strictEqual(h.length, 20);
  s.snaps[2].del = true;
  assert.strictEqual(M.account(s, 'ally', '2026-12-20').bal, 5000);
});

/* ---------- saved data ---------- */
t('older saved data still loads: the old balance becomes the first update, moves and in-repeats stay but don’t count', () => {
  const old = { v: 1, payAnchor: '2026-12-04', payEvery: 14, bal: { pnc: { amt: 812.5, asOf: '2026-12-10' }, ally: null },
    entries: [{ id: 'a', d: '2026-12-11', type: 'out', amt: 12.5, acct: 'pnc' }, { id: 'm', d: '2026-12-11', type: 'move', amt: 200, acct: 'pnc', to: 'ally' }],
    repeats: [{ id: 'r', name: 'Rent', amt: 1050, type: 'out', day: 1, acct: 'pnc' }, { id: 'al', name: 'To Ally', amt: 200, type: 'move', freq: 'payday', acct: 'pnc', to: 'ally' }], once: {} };
  const s = M.load(JSON.parse(JSON.stringify(old)));
  assert.deepStrictEqual(s.snaps.map(x => [x.id, x.acct, x.amt]), [['bal-pnc', 'checking', 812.5]]);
  assert.strictEqual(M.balanceOn(s, 'checking', '2026-12-11', '2026-12-11'), 800);
  assert.strictEqual(s.entries.length, 2); assert.strictEqual(s.repeats.length, 2);
  assert.deepStrictEqual(M.bills(s).map(r => r.id), ['r']);
  assert.ok(!M.itemsBetween(s, '2026-12-01', '2026-12-31').some(e => e.type === 'move'));
  assert.strictEqual(M.load(JSON.parse(JSON.stringify(old))).snaps.length, 1, 'same id on every device');
  assert.strictEqual(M.load({ v: 2 }), null); assert.strictEqual(M.load(null), null);
});

t('merging two copies keeps the last edit of everything, balances included', () => {
  const a = base(), b = base();
  a.entries.push({ id: 'x', d: '2026-12-01', type: 'out', amt: 5, t: 1 });
  b.entries.push({ id: 'x', d: '2026-12-01', type: 'out', amt: 7, t: 2 });
  a.snaps.push({ id: 's', acct: 'ally', d: '2026-12-01', amt: 10, t: 5 });
  b.snaps.push({ id: 's', acct: 'ally', d: '2026-12-01', amt: 10, t: 6, del: true }, { id: 's2', acct: 'savings', d: '2026-12-02', amt: 3, t: 1 });
  b.payAnchor = '2026-12-11'; b.setT = 9;
  const m = M.merge(a, b);
  assert.strictEqual(m.entries.find(e => e.id === 'x').amt, 7);
  assert.ok(m.snaps.find(x => x.id === 's').del);
  assert.ok(m.snaps.some(x => x.id === 's2'));
  assert.strictEqual(m.payAnchor, '2026-12-11');
  assert.deepStrictEqual(M.merge(m, m), m);
  assert.deepStrictEqual(M.load(JSON.parse(JSON.stringify(m))), m);
});

t('the old CashOut’s data comes across into PNC Checking', () => {
  const r = M.fromCashOut({ paychecks: [{ id: 'p', date: '2026-12-04', amount: 1800 }, { id: 'p2', date: '2026-12-04', amount: 1800 }], spends: [{ id: 's', date: '2026-12-05', amount: 30, cat: 'transport' }],
    bills: [{ id: 'b', name: 'Phone', amount: 60, due: '2026-12-09' }], debts: [{ id: 'c', name: 'Visa', kind: 'card' }] }, '2026-12-18');
  assert.strictEqual(r.s.entries.length, 2);
  assert.ok(r.s.entries.every(e => e.acct === 'checking'));
  assert.strictEqual(r.s.entries[1].cat, 'gas');
  assert.strictEqual(r.s.repeats[0].day, 9); assert.strictEqual(r.s.repeats[0].color, 0);
  assert.deepStrictEqual(r.left, ['Visa (card)']);
});

t('categories: guessed from the note, renamed, removed ones fall to Other', () => {
  const s = M.blank();
  assert.strictEqual(M.catOf({ note: 'Shoprite run' }, s), 'groceries');
  s.cats.eating = { name: 'Food out', t: 1 }; s.cats.fun = { del: true, t: 1 };
  assert.strictEqual(M.cats(s).eating, 'Food out');
  assert.strictEqual(M.catOf({ cat: 'fun', note: 'movie' }, s), 'other');
  assert.strictEqual(M.catOf({ bill: 'x|2026-12' }, s), 'bills');
});

t('setup steps', () => {
  const s = M.blank();
  assert.deepStrictEqual(M.setupSteps(s), { pay: false, bills: false, accts: false });
  assert.deepStrictEqual(M.setupSteps(base()), { pay: false, bills: true, accts: false });
});

console.log(n + ' tests passed');
