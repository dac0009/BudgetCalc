// node tests/money.test.js
const assert = require('assert');
const M = require('../money.js');
let n = 0; const t = (name, f) => { f(); n++; };

const base = () => {
  const s = M.blank();
  s.repeats.push({ id: 'rent', name: 'Rent', amt: 1050, type: 'out', day: 1, acct: 'pnc', start: '2026-01-01' });
  s.repeats.push({ id: 'ally', name: 'To Ally', amt: 200, type: 'move', day: 18, acct: 'pnc', to: 'ally', start: '2026-01-01' });
  s.repeats.push({ id: 'water', name: 'Water', amt: 40, type: 'out', day: 31, acct: 'pnc', start: '2026-01-01' });
  return s;
};

t('repeats land on their day, and day 31 falls back to the last day of a short month', () => {
  const ds = M.repeatDays(base(), '2027-02-01', '2027-02-28').map(e => e.d + ' ' + e.note);
  assert.deepStrictEqual(ds.sort(), ['2027-02-01 Rent', '2027-02-18 To Ally', '2027-02-28 Water']);
});

t('a payday transfer lands every payday, and one payday can be skipped', () => {
  const s = M.blank(); s.repeats.push({ id: 'a2', name: 'To Ally', amt: 200, type: 'move', freq: 'payday', acct: 'pnc', to: 'ally', start: '2026-12-01' });
  s.once['a2|2027-01-01'] = { skip: true };
  assert.deepStrictEqual(M.repeatDays(s, '2026-12-01', '2027-01-20').map(e => e.d), ['2026-12-04', '2026-12-18', '2027-01-15']);
  assert.strictEqual(M.period(s, '2026-12-17', '2026-12-17').movedOut, 200);
});

t('one month can change amount or be skipped', () => {
  const s = base(); s.once['water|2027-02'] = { amt: 55.5 }; s.once['rent|2027-02'] = { skip: true };
  const ds = M.repeatDays(s, '2027-02-01', '2027-02-28');
  assert.strictEqual(ds.find(e => e.repeat === 'water').amt, 55.5);
  assert.ok(!ds.some(e => e.repeat === 'rent'));
});

t('nothing before a repeat starts', () => {
  const s = base(); s.repeats[0].start = '2027-03-01';
  assert.ok(!M.repeatDays(s, '2027-02-01', '2027-02-28').some(e => e.repeat === 'rent'));
});

t('a pay period counts the paycheck, spending, bills still coming, and moves to Ally', () => {
  const s = base();
  s.entries.push({ id: 'p', d: '2026-12-17', type: 'in', amt: 1500, acct: 'pnc', pay: true });
  s.entries.push({ id: 'x', d: '2026-12-19', type: 'out', amt: 25.25, acct: 'pnc' });
  s.entries.push({ id: 'y', d: '2026-12-20', type: 'move', amt: 100, acct: 'ally', to: 'pnc' });
  const p = M.period(s, '2026-12-19', '2026-12-19');
  assert.strictEqual(p.in, 1500); assert.strictEqual(p.out, 25.25);
  assert.strictEqual(p.movedOut, 200); assert.strictEqual(p.movedIn, 100);
  assert.strictEqual(p.left, 1374.75);
  assert.strictEqual(p.coming.length, 1); // Ally back to PNC on the 20th; the $200 on the 18th has passed
});

t('Ally money and spending from Ally stay off PNC', () => {
  const s = M.blank();
  s.entries.push({ id: 'a', d: '2026-12-18', type: 'out', amt: 30, acct: 'ally' });
  assert.strictEqual(M.period(s, '2026-12-18', '2026-12-18').out, 0);
  assert.strictEqual(M.flow(s.entries, 'ally').net, -30);
});

t('payday asks for the paycheck until one is entered', () => {
  const s = M.blank();
  assert.strictEqual(M.payDue(s, '2026-12-19'), '2026-12-17');
  s.entries.push({ id: 'p', d: '2026-12-17', type: 'in', amt: 1500, acct: 'pnc', pay: true });
  assert.strictEqual(M.payDue(s, '2026-12-19'), null);
});

t('balances count from the day you set them', () => {
  const s = base(); s.bal.pnc = { amt: 1000, asOf: '2026-12-16' }; s.bal.ally = { amt: 5000, asOf: '2026-12-16' };
  assert.strictEqual(M.balance(s, 'pnc', '2026-12-16'), 1000);
  assert.strictEqual(M.balance(s, 'pnc', '2026-12-18'), 800);
  assert.strictEqual(M.balance(s, 'ally', '2026-12-18'), 5200);
  assert.strictEqual(M.balance(M.blank(), 'pnc', '2026-12-18'), null);
});

t('CashOut data comes across: paychecks once each, purchases, income, monthly bills, loans, investing; cards stay behind', () => {
  const old = {
    paychecks: [{ id: 'a', date: '2026-12-04', amount: 1400 }, { id: 'b', date: '2026-12-04', amount: 1400 }, { id: 'c', date: '2026-12-11', amount: 1450 }],
    incomes: [{ id: 'i', date: '2026-12-05', amount: 40.2, from: 'Sam', name: 'Tickets' }],
    spends: [{ id: 's', date: '2026-12-06', amount: 20, back: 5, note: 'Lunch' }],
    bills: [{ id: 'r', name: 'Rent', amount: 1050, due: '2027-01-01', freq: 'monthly' }, { id: 'q', name: 'Gym', amount: 99, due: '2027-01-01', freq: 'yearly' }],
    debts: [{ id: 'l', name: 'Student loan', kind: 'student', payment: 223.42, due: '2027-01-08', freq: 'monthly' }, { id: 'k', name: 'Apple Card', kind: 'card', owed: 300 }],
    investments: [{ id: 'n', name: 'NYL', recurring: true, contrib: 500, due: '2026-12-18', freq: 'monthly' }, { id: 'p', name: 'Pension', payroll: true, contrib: 216, recurring: true, freq: 'biweekly' }],
  };
  const { s, left } = M.fromCashOut(old, '2026-12-16');
  assert.strictEqual(s.entries.filter(e => e.pay).length, 2);
  assert.strictEqual(s.entries.find(e => e.type === 'out').amt, 15);
  assert.strictEqual(s.entries.find(e => e.note === 'Tickets from Sam').amt, 40.2);
  assert.deepStrictEqual(s.repeats.map(r => r.name + ' ' + r.day).sort(), ['NYL 18', 'Rent 1', 'Student loan 8']);
  assert.ok(s.repeats.every(r => r.start === '2026-12-04'));
  assert.deepStrictEqual(left.sort(), ['Apple Card (card)', 'Gym (not monthly)']);
});

t('sync keeps the newer edit of each item, and deletes stick', () => {
  const a = M.blank(), b = M.blank();
  a.entries.push({ id: '1', d: '2026-12-01', type: 'out', amt: 5, t: 1 });
  b.entries.push({ id: '1', d: '2026-12-01', type: 'out', amt: 9, t: 2 });
  b.entries.push({ id: '2', d: '2026-12-02', type: 'out', amt: 3, t: 1, del: true });
  a.entries.push({ id: '3', d: '2026-12-03', type: 'in', amt: 7, t: 1 });
  b.payEvery = 7; b.payAnchor = '2026-12-04'; b.setT = 4;
  const m = M.merge(a, b);
  assert.strictEqual(m.entries.find(e => e.id === '1').amt, 9);
  assert.ok(m.entries.find(e => e.id === '2').del);
  assert.ok(m.entries.find(e => e.id === '3'));
  assert.strictEqual(m.payEvery, 7); assert.strictEqual(m.payAnchor, '2026-12-04');
});

t('load drops broken entries', () => {
  const s = M.load({ v: 1, entries: [{ id: 'a', d: 'nope', type: 'in' }, { id: 'b', d: '2026-12-01', type: 'out', amt: 2 }], payday: 9, payEvery: 3 });
  assert.strictEqual(s.entries.length, 1); assert.strictEqual(s.payEvery, 14); assert.strictEqual(s.payday, undefined);
  assert.strictEqual(M.load({ paychecks: [] }), null);
});

t('pay periods are two weeks, Thursday to Wednesday, and the Ally transfer goes every payday', () => {
  const s = M.blank();
  assert.deepStrictEqual(M.periodOf(s, '2026-12-16'), { start: '2026-12-03', end: '2026-12-16' });
  assert.deepStrictEqual(M.periodOf(s, '2026-12-17'), { start: '2026-12-17', end: '2026-12-30' });
  assert.deepStrictEqual(M.periodOf(s, '2026-11-20'), { start: '2026-11-19', end: '2026-12-02' });
  assert.ok(M.isPayday(s, '2026-12-04')); assert.ok(M.isPayday(s, '2026-12-18')); assert.ok(!M.isPayday(s, '2026-12-11'));
  s.repeats.push({ id: 'x', name: 'To Ally', amt: 200, type: 'move', freq: 'payday', acct: 'pnc', to: 'ally', t: 1 });
  const days = M.repeatDays(s, '2026-12-01', '2027-01-31').map(o => o.d);
  assert.deepStrictEqual(days, ['2026-12-04', '2026-12-18', '2027-01-01', '2027-01-15', '2027-01-29']);
});

const dom = () => {
  const s = M.blank();
  s.repeats.push({ id: 'xf', name: 'Xfinity', amt: 30.5, type: 'out', day: 10, acct: 'pnc', start: '2026-07-01' });
  s.repeats.push({ id: 'ally', name: 'To Ally', amt: 200, type: 'move', freq: 'payday', acct: 'pnc', to: 'ally', start: '2026-07-01' });
  return s;
};

t('paychecks are never planned: an old planned paycheck is dropped on load, and each one is entered by hand', () => {
  const raw = M.blank(); raw.repeats.push({ id: 'pay', name: 'Paycheck', amt: 1600, type: 'in', freq: 'payday', acct: 'pnc', pay: true });
  const s = M.load(raw); assert.strictEqual(s.repeats.length, 0);
  assert.strictEqual(M.period(s, '2026-12-20', '2026-12-20').in, 0);
  assert.ok(!M.setupSteps(M.blank()).pay); s.setT = 5; assert.ok(M.setupSteps(s).pay);
});

t('categories can be renamed, removed and added; Bills and Other always stay; sync keeps the newer change', () => {
  const s = M.blank();
  s.cats.fun = { name: 'Going out', t: 2 }; s.cats.gifts = { del: true, t: 2 }; s.cats.pets = { name: 'Pets', t: 2 }; s.cats.other = { del: true, t: 2 };
  const c = M.cats(s);
  assert.strictEqual(c.fun, 'Going out'); assert.ok(!c.gifts); assert.strictEqual(c.pets, 'Pets'); assert.strictEqual(c.other, 'Other'); assert.ok(c.bills);
  assert.strictEqual(M.catOf({ type: 'out', note: 'Christmas gift' }, s), 'other');   // its category was removed
  assert.strictEqual(M.catOf({ type: 'out', note: 'x', cat: 'pets' }, s), 'pets');
  const b = M.blank(); b.cats.pets = { name: 'Dog', t: 3 }; b.cats.fun = { name: 'Fun', t: 1 };
  const m = M.merge(s, b); assert.strictEqual(m.cats.pets.name, 'Dog'); assert.strictEqual(m.cats.fun.name, 'Going out');
  assert.strictEqual(M.load(JSON.parse(JSON.stringify(m))).cats.pets.name, 'Dog');
});

t('a payment linked to a bill takes the bill\'s place, at the amount actually paid', () => {
  const s = dom();
  assert.strictEqual(M.billNamed(s, 'xfinity bill').id, 'xf'); assert.strictEqual(M.billNamed(s, 'Groceries'), null);
  const occ = M.occurrenceFor(s, s.repeats[0], '2026-12-09');
  assert.strictEqual(occ, 'xf|2026-12');
  assert.strictEqual(M.repeatStatus(s, s.repeats[0], '2026-12-09').state, 'due');
  s.entries.push({ id: 'x', d: '2026-12-09', type: 'out', amt: 35, acct: 'pnc', note: 'Xfinity', bill: occ });
  const items = M.itemsBetween(s, '2026-12-01', '2026-12-31').filter(e => e.note === 'Xfinity');
  assert.strictEqual(items.length, 1); assert.strictEqual(items[0].amt, 35);
  const st = M.repeatStatus(s, s.repeats[0], '2026-12-20'); assert.strictEqual(st.state, 'paid'); assert.strictEqual(st.amt, 35);
  assert.strictEqual(M.repeatStatus(s, s.repeats[0], '2027-01-03').state, 'due');
  assert.strictEqual(M.occurrenceFor(s, s.repeats[1], '2026-12-22'), 'ally|2026-12-18');
});

t('charts: categories, where a paycheck went, and past pay periods', () => {
  assert.strictEqual(M.guessCat('Groceries - ShopRite'), 'groceries'); assert.strictEqual(M.guessCat('Lunch - Mom'), 'eating');
  assert.strictEqual(M.guessCat('Sidney Christmas Gift'), 'gifts'); assert.strictEqual(M.guessCat('zzz'), 'other');
  const s = dom();
  s.entries.push({ id: 'p', d: '2026-12-04', type: 'in', amt: 1500, acct: 'pnc', pay: true });
  s.entries.push({ id: 'g', d: '2026-12-05', type: 'out', amt: 60, acct: 'pnc', note: 'ShopRite' });
  s.entries.push({ id: 'f', d: '2026-12-06', type: 'out', amt: 40, acct: 'pnc', note: 'something', cat: 'fun' });
  const w = M.whereItWent(s, M.period(s, '2026-12-16', '2026-12-16'));
  assert.deepStrictEqual(w.parts.map(x => x.key + ' ' + x.amt), ['groceries 60', 'fun 40', 'bills 30.5', 'ally 200', 'left 1169.5']);
  assert.strictEqual(w.total, 1500);
  const h = M.pastPeriods(s, '2026-12-16', 3, '2026-12-16');
  assert.deepStrictEqual(h.map(x => x.start), ['2026-11-05', '2026-11-19', '2026-12-03']);
  assert.ok(h[2].now); assert.strictEqual(h[2].left, 1169.5);
  const pt = M.planTotals(s); assert.strictEqual(pt.bills, 30.5); assert.ok(pt.moves > 400 && pt.moves < 440);
  assert.deepStrictEqual(M.setupSteps(M.blank()), { pay: false, bills: false, moves: false });
  assert.deepStrictEqual(M.setupSteps(s), { pay: true, bills: true, moves: true });   // a paycheck was entered
});

console.log(n + ' tests pass');
