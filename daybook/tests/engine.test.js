const E = require('../src/engine.js');
const assert = require('assert');
const f = x => Math.round(x * 100) / 100;
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('paydays for every schedule', () => {
  assert.deepEqual(E.paydays({ freq: 'biweekly', anchor: '2026-11-06' }, '2026-12-01', '2027-01-01'), ['2026-12-04', '2026-12-18']);
  assert.deepEqual(E.paydays({ freq: 'biweekly', anchor: '2027-06-04' }, '2026-12-01', '2026-12-15'), ['2026-12-04']); // anchor in the future works too
  assert.equal(E.paydays({ freq: 'weekly', anchor: '2026-12-04' }, '2026-12-01', '2027-01-01').length, 4); // Dec 4, 11, 18, 25
  assert.deepEqual(E.paydays({ freq: 'semimonthly', anchor: '2026-01-15' }, '2027-02-01', '2027-03-01'), ['2027-02-15', '2027-02-28']);
  assert.deepEqual(E.paydays({ freq: 'monthly', anchor: '2026-01-31' }, '2027-02-01', '2027-04-01'), ['2027-02-28', '2027-03-31']);
  let total = 0; for (const fr of ['weekly', 'biweekly', 'semimonthly', 'monthly']) total += E.paydays({ freq: fr, anchor: '2026-01-02' }, '2027-01-01', '2028-01-01').length;
  assert.ok(total >= 52 + 26 + 24 + 12 && total <= 53 + 27 + 24 + 12);
});

test('bill dates clamp to short months and repeat on schedule', () => {
  assert.deepEqual(E.billDates({ freq: 'monthly', due: '2026-10-31' }, '2027-01-01', '2027-04-01'), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(E.billDates({ freq: 'quarterly', due: '2026-03-10' }, '2026-12-01', '2027-07-01'), ['2026-12-10', '2027-03-10', '2027-06-10']);
  assert.deepEqual(E.billDates({ freq: 'yearly', due: '2026-08-01' }, '2026-12-01', '2028-12-01'), ['2027-08-01', '2028-08-01']);
  assert.equal(E.nextBillDate({ freq: 'monthly', due: '2026-11-15' }, '2026-12-03'), '2026-12-15');
});

test('pay period around today', () => {
  const p = E.payPeriod({ freq: 'biweekly', anchor: '2026-11-06' }, '2026-12-03');
  assert.deepEqual(p, { start: '2026-11-20', next: '2026-12-04', days: 14, daysLeft: 1 });
  const q = E.payPeriod({ freq: 'biweekly', anchor: '2026-11-06' }, '2026-12-04');
  assert.equal(q.start, '2026-12-04'); assert.equal(q.daysLeft, 14);
});

function sample() {
  const st = E.defaultState();
  st.pay = { amount: 1600, freq: 'biweekly', anchor: '2026-11-20' };
  st.bills = [
    { id: 'r', name: 'Rent', amount: 1050, freq: 'monthly', due: '2026-12-01', cat: 'housing' },
    { id: 'p', name: 'Phone', amount: 60, freq: 'monthly', due: '2026-12-10', cat: 'phone' },
    { id: 'c', name: 'Car insurance', amount: 600, freq: 'yearly', due: '2027-03-01', cat: 'insurance' },
    { id: 'l', name: 'Student loan', amount: 225, freq: 'monthly', due: '2026-12-20', cat: 'debt', owed: 18000, apr: 5.5 },
  ];
  st.goals = [{ id: 'g', name: 'Emergency fund', target: 5000, saved: 1000, date: '2027-12-31', perCheck: 100 }];
  st.spends = [
    { id: 1, date: '2026-11-25', amount: 80, cat: 'groceries', at: 1 },
    { id: 2, date: '2026-12-03', amount: 12.5, cat: 'eating', at: 2 },
    { id: 3, date: '2026-11-19', amount: 999, cat: 'fun', at: 0 }, // last period: not counted
  ];
  return st;
}

test('safe to spend: pay minus averaged bills and goals, spread over the days left', () => {
  const st = sample(), b = E.budget(st, '2026-12-01');
  const billsPerCheck = ((1050 + 60 + 225) * 12 + 600) / 26;
  assert.equal(f(b.billsPerCheck), f(billsPerCheck));
  assert.equal(f(b.spendable), f(1600 - billsPerCheck - 100));
  assert.equal(b.period.daysLeft, 3); // Dec 1, 2, 3; payday Dec 4
  assert.equal(f(b.spent), 92.5);
  assert.equal(f(b.left), f(b.spendable - 92.5));
  assert.equal(f(b.safeToday), f(b.left / 3));
  // spending today lowers today's number dollar for dollar
  const b2 = E.budget(st, '2026-12-03');
  assert.equal(f(b2.allowanceToday), f(b2.left + 12.5));
  assert.equal(f(b2.safeToday), f(b2.left));
});

test('the pay period you start in only counts from that day', () => {
  const st = sample(); st.started = '2026-12-01'; // period is Nov 20 – Dec 4 (14 days); started with 3 left
  const b = E.budget(st, '2026-12-03');
  assert.equal(f(b.thisPeriod), f(b.spendable * 3 / 14));
  assert.equal(f(E.budget(st, '2026-12-10').thisPeriod), f(E.budget(st, '2026-12-10').spendable)); // next period is whole
});

test('finished goals stop taking money', () => {
  const st = sample(); st.goals[0].saved = 5000;
  assert.equal(E.budget(st, '2026-12-01').goalsPerCheck, 0);
});

test('goal status counts paychecks to the date', () => {
  const st = sample(), g = E.goalStatus(st.goals[0], '2026-12-03', st.pay);
  assert.equal(g.checksLeft, 29); // Dec 4 2026 .. Dec 31 2027
  assert.equal(f(g.needed), f(4000 / 29));
  assert.equal(g.eta, E.paydays(st.pay, '2026-12-04', '2029-01-01')[39]); // 40 paychecks of $100
  assert.equal(g.onTrack, false);
  st.goals[0].perCheck = 160;
  assert.equal(E.goalStatus(st.goals[0], '2026-12-03', st.pay).onTrack, true);
});

test('checking forecast follows paydays, bills and the daily amount', () => {
  const st = sample();
  st.accounts[0].balance = 2000; st.accounts[0].updatedAt = new Date(2026, 11, 3, 9).getTime();
  st.spends.push({ id: 4, date: '2026-12-03', amount: 40, cat: 'fun', at: new Date(2026, 11, 3, 12).getTime() }); // logged after the update
  const fc = E.forecast(st, '2026-12-03', 30), b = E.budget(st, '2026-12-03');
  const first = fc.rows[0];
  assert.equal(first.date, '2026-12-04');
  assert.deepEqual(first.events.map(e => e.kind), ['pay', 'goal']);
  // today: 2000 − 40 logged after the update − what's still safe to spend today
  assert.equal(f(fc.todayBal), f(2000 - 40 - Math.max(0, b.safeToday)));
  assert.ok(fc.rows.some(r => r.events.some(e => e.name === 'Rent' && r.date === '2027-01-01')));
  assert.ok(fc.low && fc.low.bal <= fc.todayBal);
});

test('debt payoff and net worth', () => {
  assert.deepEqual(E.payoff(1000, 0, 100), { months: 10, interest: 0 });
  assert.equal(E.payoff(10000, 24, 150).months, Infinity);
  const st = sample(); st.accounts[0].balance = 2000; st.accounts[1].balance = 3000;
  assert.deepEqual(E.worth(st), { have: 5000, cash: 5000, owe: 18000, net: -13000 });
});

test('spending summaries', () => {
  const st = sample(), s = E.spendingBetween(st, '2026-11-20', '2026-12-04');
  assert.equal(s.total, 92.5); assert.equal(s.byCat.groceries, 80);
  const d = E.dailyTotals(st, '2026-12-03', 14);
  assert.equal(d.length, 14); assert.equal(d[13].total, 12.5);
});

test('loading saved data', () => {
  assert.equal(E.load(null), null);
  assert.equal(E.load({ pay: {}, spends: [] }).pay.freq, 'biweekly');
  assert.ok(Array.isArray(E.load({ pay: { freq: 'weekly' }, spends: [], bills: 'x' }).bills));
});

console.log(`\n${n} tests passed`);
