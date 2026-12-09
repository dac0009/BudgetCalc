const E = require('../src/engine.js');
const assert = require('assert');
const f = x => Math.round(x * 100) / 100, r = f;
// Made-up pay history for the tests: every 2 weeks, $2,400 gross and $1,700 take-home, a short last check on Dec 4.
// A filled-in starting point for the tests (made-up usual deductions; the four PNC/Ally accounts; the three investment blocks).
const fresh = () => { const st = E.defaultState(); st.deductionTypes = [{ id: E.TAX_ID, name: 'Taxes', group: 'tax', usual: 604.54 }, { id: E.PEN_ID, name: 'Pension', group: 'retirement', usual: 216.36 }]; st.accounts = E.defaultAccounts(); st.investments = E.defaultInvestments(); return st; };
const CHECKS = ['2026-07-02', '2026-07-17', '2026-07-31', '2026-08-14', '2026-08-28', '2026-09-11', '2026-09-25', '2026-10-09', '2026-10-23', '2026-11-06', '2026-11-20', '2026-12-04'].map((d, i) => [d, 72, i === 11 ? 2100 : 2400, i === 11 ? 1450 : 1700]);
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('paydays for every schedule', () => {
  assert.deepEqual(E.paydays({ freq: 'biweekly', anchor: '2026-11-06' }, '2026-12-01', '2027-01-01'), ['2026-12-04', '2026-12-18']);
  assert.deepEqual(E.paydays({ freq: 'biweekly', anchor: '2027-06-04' }, '2026-12-01', '2026-12-15'), ['2026-12-04']);
  assert.equal(E.paydays({ freq: 'weekly', anchor: '2026-12-04' }, '2026-12-01', '2027-01-01').length, 4);
  assert.deepEqual(E.paydays({ freq: 'semimonthly', anchor: '2026-01-15' }, '2027-02-01', '2027-03-01'), ['2027-02-15', '2027-02-28']);
  assert.deepEqual(E.paydays({ freq: 'monthly', anchor: '2026-01-31' }, '2027-02-01', '2027-04-01'), ['2027-02-28', '2027-03-31']);
});

test('repeating dates clamp to short months', () => {
  assert.deepEqual(E.repeats('monthly', '2026-10-31', '2027-01-01', '2027-04-01'), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(E.repeats('quarterly', '2026-03-10', '2026-12-01', '2027-07-01'), ['2026-12-10', '2027-03-10', '2027-06-10']);
  assert.deepEqual(E.repeats('yearly', '2026-08-01', '2026-12-01', '2028-12-01'), ['2027-08-01', '2028-08-01']);
  assert.equal(E.nextDate({ freq: 'monthly', due: '2026-11-15' }, '2026-12-03'), '2026-12-15');
});

test('pay period around today', () => {
  assert.deepEqual(E.payPeriod({ freq: 'biweekly', anchor: '2026-11-06' }, '2026-12-03'), { start: '2026-11-20', next: '2026-12-04', days: 14, daysLeft: 1 });
});

function sample() {
  const st = fresh();
  st.pay = { amount: 1600, freq: 'biweekly', anchor: '2026-11-20' };
  st.bills = [
    { id: 'r', name: 'Rent', amount: 1050, freq: 'monthly', due: '2026-12-01', cat: 'housing' },
    { id: 'p', name: 'Phone', amount: 60, freq: 'monthly', due: '2026-12-10', cat: 'phone' },
    { id: 'c', name: 'Car insurance', amount: 600, freq: 'yearly', due: '2027-03-01', cat: 'insurance' },
  ];
  st.debts = [{ id: 'l', name: 'Student loan', kind: 'student', owed: 18000, apr: 5.5, payment: 225, freq: 'monthly', due: '2026-12-20' },
              { id: 'v', name: 'Visa', kind: 'card', owed: 2500, apr: 24, payment: 100, freq: 'monthly', due: '2026-12-12' }];
  st.investments = [{ id: 'k', name: '401(k)', kind: '401k', balance: 12000, contrib: 150, freq: 'biweekly', due: '2026-12-04', payroll: true },
                    { id: 'i', name: 'Roth IRA', kind: 'ira', balance: 4000, contrib: 200, freq: 'monthly', due: '2026-12-05', payroll: false }];
  st.goals = [{ id: 'g', name: 'Emergency fund', target: 5000, saved: 1000, date: '2027-12-31', perCheck: 100 }];
  st.spends = [
    { id: 1, date: '2026-11-25', amount: 80, cat: 'groceries', at: 1 },
    { id: 2, date: '2026-12-03', amount: 12.5, cat: 'eating', at: 2 },
    { id: 3, date: '2026-11-19', amount: 999, cat: 'fun', at: 0 },
  ];
  return st;
}

test('bills, debt and investing are separate and all come out before spending', () => {
  const st = sample(), b = E.budget(st, '2026-12-01');
  assert.equal(f(b.perCheck.bills), f(((1050 + 60) * 12 + 600) / 26));
  assert.equal(f(b.perCheck.debt), f(225 * 12 / 26)); // the Visa is paid in full, so only the loan counts
  assert.equal(f(b.perCheck.invest), f(200 * 12 / 26)); // the 401(k) comes out before payday, so it isn't counted
  assert.equal(f(b.spendable), f(1600 - b.perCheck.bills - b.perCheck.debt - b.perCheck.invest - 100));
  assert.equal(f(b.monthly.payrollInvest), f((150 + 216.36) * 26 / 12)); // 401(k) + usual pension
  assert.equal(f(b.safeToday), f(b.left / 3));
  const b2 = E.budget(st, '2026-12-03');
  assert.equal(f(b2.safeToday), f(b2.left)); // spending today comes straight off today's number
});

test('the pay period you start in only counts from that day', () => {
  const st = sample(); st.started = '2026-12-01';
  const b = E.budget(st, '2026-12-03');
  assert.equal(f(b.thisPeriod), f(b.spendable * 3 / 14));
  assert.equal(b.spent, 12.5); // the Nov 25 purchase was before you started, so it doesn't count against this budget
});

test('calendar month: Sunday grid with paydays, bills, debt and investing', () => {
  const cal = E.calendarMonth(sample(), '2026-12-17', '2026-12-03');
  assert.equal(cal.days.length, 42);
  assert.equal(cal.days[0].date, '2026-11-29'); // Dec 1 2026 is a Tuesday
  const day = d => cal.days.find(x => x.date === d);
  assert.deepEqual(day('2026-12-04').events.map(e => e.type), ['pay', 'goal']);
  assert.equal(day('2026-12-05').events[0].type, 'invest');
  assert.equal(day('2026-12-12').events[0].type, 'card');
  assert.equal(day('2026-12-20').events[0].type, 'debt');
  assert.ok(!day('2026-12-04').events.some(e => e.name === '401(k)')); // payroll deduction never touches checking
  assert.equal(day('2026-12-03').spent, 12.5);
  assert.equal(cal.totals.bill, 1050 + 60);
  assert.equal(cal.totals.debt, 225); assert.equal(cal.totals.card, 2500);
  assert.equal(cal.totals.pay, 3200);
});

test('checking forecast', () => {
  const st = sample();
  st.accounts[0].balance = 2000; st.accounts[0].updatedAt = new Date(2026, 11, 3, 9).getTime();
  st.spends.push({ id: 4, date: '2026-12-03', amount: 40, cat: 'fun', at: new Date(2026, 11, 3, 12).getTime() });
  const fc = E.forecast(st, '2026-12-03', 30), b = E.budget(st, '2026-12-03');
  assert.equal(f(fc.byDay['2026-12-03']), f(2000 - 40 - Math.max(0, b.safeToday)));
  assert.equal(f(fc.byDay['2026-12-04'] - fc.byDay['2026-12-03']), f(1600 - 100 - b.perDay)); // payday, goals, a day of the new period's spending
  assert.ok(fc.low.bal <= fc.byDay['2026-12-03']);
});

test('debt summary and payoff', () => {
  assert.deepEqual(E.payoff(1000, 0, 100), { months: 10, interest: 0 });
  assert.equal(E.payoff(10000, 24, 150).months, Infinity);
  const s = E.debtSummary(sample());
  assert.equal(s.owed, 18000); assert.equal(s.cardsOwed, 2500); assert.equal(s.monthly, 225); assert.equal(s.highest.name, 'Student loan');
  assert.ok(s.months > 90 && isFinite(s.months));
});

test('net worth counts cash and investments, minus debt', () => {
  const st = sample(); st.accounts[0].balance = 2000; st.accounts[1].balance = 3000;
  assert.deepEqual(E.worth(st), { cash: 5000, invested: 16000, owe: 20500, have: 21000, net: 500 });
});

test('spending by category', () => {
  const s = E.spendingBetween(sample(), '2026-11-20', '2026-12-04');
  assert.equal(s.total, 92.5); assert.equal(s.byCat.groceries, 80);
  assert.equal(E.dailyTotals(sample(), '2026-12-03', 14)[13].total, 12.5);
});

test('goal status counts paychecks to the date', () => {
  const st = sample(), g = E.goalStatus(st.goals[0], '2026-12-03', st.pay);
  assert.equal(g.checksLeft, 29); assert.equal(f(g.needed), f(4000 / 29)); assert.equal(g.onTrack, false);
});

test('Daybook data loads with debts and investments split out', () => {
  const old = { version: 1, pay: { amount: 1500, freq: 'biweekly', anchor: '2026-12-04' }, spends: [{ id: 1, date: '2026-12-03', amount: 5, cat: 'eating' }],
    bills: [{ id: 'r', name: 'Rent', amount: 1000, freq: 'monthly', due: '2026-12-01', cat: 'housing' }, { id: 'l', name: 'Loan', amount: 225, freq: 'monthly', due: '2026-12-20', cat: 'debt', owed: 9000, apr: 5 }],
    accounts: [{ id: 'a', name: 'Checking', kind: 'checking', balance: 900 }, { id: 'b', name: 'Brokerage', kind: 'investment', balance: 3000 }],
    snapshots: [{ date: '2026-12-01', have: 3900, owe: 9000, net: -5100 }] };
  const st = E.load(old);
  assert.equal(st.version, 2);
  assert.deepEqual(st.bills.map(b => b.name), ['Rent']);
  assert.deepEqual([st.debts[0].name, st.debts[0].owed, st.debts[0].payment], ['Loan', 9000, 225]);
  assert.deepEqual(st.accounts.map(a => [a.name, a.balance]), [['PNC Checking', 900], ['PNC Reserve', 0], ['PNC Savings', 0], ['Ally Savings', 0]]);
  assert.deepEqual(st.investments.filter(i => i.id !== E.PENSION_ID).map(i => [i.name, i.balance]), [['Robinhood', 0], ['NYL', 0], ['Crypto', 0], ['Brokerage', 3000]]);
  assert.equal(st.spends.length, 1);
  assert.equal(E.load(null), null);
  assert.equal(E.load(JSON.parse(JSON.stringify(st))).debts.length, 1); // current format passes through
});

test('how often you are paid, from paycheck dates', () => {
  assert.equal(E.detectFreq(['2026-11-20']), null); // one paycheck isn't enough to tell
  assert.equal(E.detectFreq(['2026-10-23', '2026-11-06', '2026-11-20']), 'biweekly');
  assert.equal(E.detectFreq(['2026-10-22', '2026-11-06', '2026-11-20']), 'biweekly'); // a holiday shift doesn't throw it off
  assert.equal(E.detectFreq(['2026-11-06', '2026-11-13', '2026-11-20', '2026-11-27']), 'weekly');
  assert.equal(E.detectFreq(['2026-09-30', '2026-10-15', '2026-10-31', '2026-11-13', '2026-11-30']), 'semimonthly');
  assert.equal(E.detectFreq(['2026-09-01', '2026-10-01', '2026-10-30', '2026-12-01']), 'monthly');
});

function logged() {
  const st = sample(); st.pay = { amount: 0, freq: 'biweekly', anchor: '' };
  st.paychecks = [
    { id: 'a', date: '2026-10-09', amount: 1480 }, { id: 'b', date: '2026-10-23', amount: 1612.4 },
    { id: 'c', date: '2026-11-06', amount: 1550 }, { id: 'd', date: '2026-11-20', amount: 1905.75, note: 'overtime' },
  ];
  return st;
}

test('average paycheck and schedule come from what you logged', () => {
  const st = logged(), info = E.payInfo(st);
  assert.equal(info.source, 'paychecks'); assert.equal(info.freq, 'biweekly'); assert.equal(info.anchor, '2026-11-20');
  assert.equal(f(info.amount), f((1480 + 1612.4 + 1550 + 1905.75) / 4));
  assert.deepEqual([info.min, info.max], [1480, 1905.75]);
  st.avgOver = 2; assert.equal(f(E.payInfo(st).amount), f((1550 + 1905.75) / 2));
  st.payFreq = 'weekly'; assert.equal(E.payInfo(st).freq, 'weekly'); // you can override the guess
  assert.equal(E.isSetUp({ ...fresh(), paychecks: [{ date: '2026-11-20', amount: 1500 }] }), false); // need a second paycheck (or a chosen schedule)
  assert.equal(E.isSetUp({ ...fresh(), paychecks: [{ date: '2026-11-20', amount: 1500 }], payFreq: 'biweekly' }), true);
});

test('this pay period uses the paycheck you actually got', () => {
  const st = logged(), b = E.budget(st, '2026-12-01');
  assert.equal(b.period.start, '2026-11-20'); assert.equal(b.period.next, '2026-12-04');
  assert.equal(b.payIsActual, true); assert.equal(b.payNow, 1905.75);
  const ded = b.perCheck.bills + b.perCheck.debt + b.perCheck.invest + b.perCheck.goals;
  assert.equal(f(b.spendableNow), f(1905.75 - ded));                         // the overtime check
  assert.equal(f(b.spendable), f(E.payInfo(st).amount - ded));                // an average period
  const later = E.budget(st, '2026-12-10');                                   // next period: not logged yet, so the average
  assert.equal(later.payIsActual, false); assert.equal(f(later.payNow), f(E.payInfo(st).amount));
});

test('calendar shows logged paychecks on their real dates and expected ones after', () => {
  const st = logged(), cal = E.calendarMonth(st, '2026-11-01', '2026-12-01'), day = d => cal.days.find(x => x.date === d);
  assert.deepEqual(day('2026-11-20').events.filter(e => e.type === 'pay').map(e => [e.name, e.amount]), [['Paycheck · overtime', 1905.75]]);
  assert.equal(day('2026-11-06').events[0].actual, true);
  const dec = E.calendarMonth(st, '2026-12-01', '2026-12-01').days.find(x => x.date === '2026-12-04');
  assert.equal(dec.events[0].name, 'Expected paycheck'); assert.equal(f(dec.events[0].amount), f(E.payInfo(st).amount));
});

test('deductions: just Taxes and Pension, averaged from paychecks with detail', () => {
  const st = logged();
  assert.deepEqual(st.deductionTypes.map(t => [t.id, t.name, t.group]), [[E.TAX_ID, 'Taxes', 'tax'], [E.PEN_ID, 'Pension', 'retirement']]);
  assert.equal(E.deductionSummary(st), null); // no gross or deductions entered yet
  const detail = (gross, tax, pens) => ({ gross, deds: { [E.TAX_ID]: tax, [E.PEN_ID]: pens } });
  Object.assign(st.paychecks[2], detail(2200, 400, 165)); st.paychecks[2].amount = 2200 - 400 - 165;
  Object.assign(st.paychecks[3], detail(2700, 500, 202.5)); st.paychecks[3].amount = 2700 - 500 - 202.5;
  const s = E.deductionSummary(st);
  assert.equal(s.count, 2); assert.equal(s.gross, 2450);
  assert.equal(f(s.byGroup.tax), 450); assert.equal(f(s.byGroup.retirement), f((165 + 202.5) / 2));
  assert.equal(f(s.total), f(s.byGroup.tax + s.byGroup.retirement));
  assert.equal(f(s.taxRate), f(450 / 2450));
  assert.equal(f(s.retirementMonthly), f(s.byGroup.retirement * 26 / 12));
  assert.equal(f(s.gross - s.total), f(s.net)); // gross − deductions = take-home
});

test('usual deductions: Taxes + Pension fill new paychecks', () => {
  const st = fresh(), u = E.usualDeds(st);
  assert.deepEqual(u, { [E.TAX_ID]: 604.54, [E.PEN_ID]: 216.36 });
  assert.equal(f(u[E.TAX_ID] + u[E.PEN_ID]), 820.90);           // same total as the old itemized stub
});

test('old itemized deductions fold into Taxes + Pension without losing a cent', () => {
  const types = [
    { id: 'fed', name: 'Federal W/T', group: 'tax' },            // no usual yet: $0 (nothing personal is built in)
    { id: 'hz', name: 'Horizon Direct Access 15', group: 'health', usual: 200 },
    { id: 'dues', name: 'Union dues', group: 'other', usual: 10 },
    { id: 'pc', name: 'Pension CI', group: 'retirement', usual: 15 }, { id: 'pp', name: 'Pension PERS', group: 'retirement', usual: 200 },
  ];
  const pc = { id: 'n', date: '2026-12-18', amount: 1500, gross: 2400, deds: { fed: 150, hz: 200, dues: 10, pc: 15, pp: 210 }, note: '' };
  const st = E.load({ version: 2, pay: {}, spends: [], paychecks: [pc], deductionTypes: types });
  assert.deepEqual(st.deductionTypes.map(t => [t.id, t.usual]), [[E.TAX_ID, 210], [E.PEN_ID, 215]]);
  assert.deepEqual(st.paychecks[0].deds, { [E.TAX_ID]: 360, [E.PEN_ID]: 225 });
  assert.equal(E.pension(st).total, 225);
  // loading again (or on a second device) changes nothing
  assert.deepEqual(E.load(E.clone(st)).deductionTypes, st.deductionTypes);
  assert.deepEqual(E.load(E.clone(st)).paychecks[0].deds, st.paychecks[0].deds);
});

test('pension: every paycheck counts, itemized or usual, never twice', () => {
  const st = fresh(), u = E.usualDeds(st);
  assert.equal(E.usualPension(st), 216.36);
  assert.equal(E.pensionOf(st, { deds: u }), 216.36);
  assert.equal(E.pensionOf(st, { deds: {} }), 216.36);                       // no itemized deductions: usual amounts
  E.seedPaychecks(st, CHECKS);                                                       // the 12 built-in checks
  let p = E.pension(st);
  assert.equal(p.count, 12); assert.equal(p.total, E.r2(216.36 * 12)); assert.equal(p.perCheck, 216.36);
  assert.equal(p.points[11].total, p.total); assert.equal(p.points[0].date, '2026-07-02');
  // an itemized check (say with a back deduction) uses its own amount
  st.paychecks.push({ id: 'n', date: '2026-12-18', amount: 1500, gross: 2400, deds: { [E.PEN_ID]: 268.52, [E.TAX_ID]: 631.48 }, note: '' });
  p = E.pension(st);
  assert.equal(p.perCheck, 268.52); assert.equal(p.total, E.r2(216.36 * 12 + 268.52));
  // the auto Pension investment always equals that total: adding or re-syncing never double-counts
  E.syncPension(st); E.syncPension(st);
  const inv = st.investments.filter(i => i.id === E.PENSION_ID);
  assert.equal(inv.length, 1); assert.deepEqual([inv[0].kind, inv[0].payroll, inv[0].balance], ['pension', true, p.total]);
  inv[0].balance = 999999;                                                   // a stale stored balance is ignored
  assert.equal(E.worth(st).invested, p.total);
  // contributions before the first logged check add on top
  st.pensionBefore = 1000; assert.equal(E.pension(st).total, E.r2(p.total + 1000));
  // deleting a paycheck takes its pension out
  st.pensionBefore = 0; st.paychecks = st.paychecks.filter(x => x.id !== 'n'); assert.equal(E.pension(st).total, E.r2(216.36 * 12));
});

test('extra income adds to money left this pay period and shows on the calendar', () => {
  const st = fresh(); E.seedPaychecks(st, CHECKS); st.started = '2026-11-01';
  const before = E.budget(st, '2026-12-08');
  st.incomes.push({ id: 'x1', date: '2026-12-06', amount: 150, name: 'Side job' }, { id: 'x2', date: '2026-11-01', amount: 999, name: 'Old' });
  const after = E.budget(st, '2026-12-08');
  assert.equal(after.extra, 150);                                            // only this period's income counts
  assert.equal(f(after.left), f(before.left + 150));
  assert.equal(f(after.available), f(after.thisPeriod + 150));
  assert.ok(after.safeToday > before.safeToday);
  assert.equal(E.burnDown(st, '2026-12-08').total, E.r2(Math.max(0, after.available)));
  const ev = E.events(st, '2026-12-01', '2026-12-10')['2026-12-06'];
  assert.deepEqual(ev.map(e => [e.type, e.amount]), [['extra', 150]]);
  assert.equal(E.load(E.clone(st)).incomes.length, 2);                       // kept on reload
  assert.deepEqual(E.load({ version: 2, pay: {}, spends: [] }).incomes, []); // older data starts with none
});

test('pension is already out of take-home: safe-to-spend is the same with or without it', () => {
  const a = fresh(); E.seedPaychecks(a, CHECKS);
  const b = E.clone(a); b.deductionTypes = b.deductionTypes.filter(t => t.group !== 'retirement'); E.syncPension(b);
  E.syncPension(a);
  const x = E.budget(a, '2026-12-07'), y = E.budget(b, '2026-12-07');
  assert.equal(x.perCheck.invest, 0); assert.equal(x.safeToday, y.safeToday); assert.equal(x.spendableNow, y.spendableNow);
  assert.equal(E.r2(x.monthly.payrollInvest), E.r2(216.36 * 26 / 12));
  assert.ok(!Object.values(E.events(a, '2026-12-01', '2027-01-01')).flat().some(e => e.type === 'invest')); // never on the checking calendar
});

test('old data: the old running pension balance is kept for reference and replaced by the real total', () => {
  const raw = { version: 2, pay: { amount: 0, freq: 'biweekly', anchor: '' }, spends: [{ id: 's', date: '2026-12-01', amount: 5, cat: 'eating', note: 'x', at: 1, extra: 'kept' }],
    seededPay: true, deductionTypes: fresh().deductionTypes, paychecks: [{ id: 'a', date: '2026-11-20', amount: 1700, deds: {}, note: '' }, { id: 'b', date: '2026-12-04', amount: 1500, deds: {}, note: '' }],
    investments: [{ id: 'pension-auto', name: 'Pension', kind: 'pension', balance: 50, contrib: 216.36, freq: 'biweekly', payroll: true, auto: true, myNote: 'hi' }], futureField: 42 };
  const st = E.load(JSON.parse(JSON.stringify(raw)));
  const inv = st.investments.find(i => i.id === E.PENSION_ID);
  assert.equal(inv.oldBalance, 50); assert.equal(inv.balance, E.r2(216.36 * 2)); assert.equal(inv.myNote, 'hi');
  assert.equal(st.futureField, 42); assert.equal(st.spends[0].extra, 'kept');                 // unknown fields survive
  assert.equal(E.load(JSON.parse(JSON.stringify(st))).investments.find(i => i.id === E.PENSION_ID).oldBalance, 50); // only migrated once
});

test('money paid back (e.g. Sidney\'s Zelle) only leaves your share', () => {
  const st = sample();
  st.spends.push({ id: 9, date: '2026-12-02', amount: 200, back: 100, cat: 'groceries', at: 3 });
  const s = E.spendingBetween(st, '2026-12-01', '2026-12-04');
  assert.equal(s.total, 12.5 + 100); assert.equal(s.byCat.groceries, 100);
  assert.equal(E.budget(st, '2026-12-03').spent, 80 + 12.5 + 100);
  assert.equal(E.yourShare({ amount: 50, back: 80 }), 0);              // paid back more than it cost: never negative
  st.bills[0].back = 525;                                               // rent $1,050, half paid back
  const rent = E.scheduled(st).find(x => x.id === 'r');
  assert.equal(rent.amount, 525);
  assert.equal(f(E.budget(st, '2026-12-03').perCheck.bills), f(((525 + 60) * 12 + 600) / 26));
});

test('credit cards: what you owe now, paid in full, no interest, never counted twice', () => {
  const st = sample();                                    // has a Visa card at 24% with a $100 payment from before
  const before = E.budget(st, '2026-12-03');
  assert.equal(f(before.perCheck.debt), f(225 * 12 / 26)); // only the student loan comes out of the budget
  st.debts.find(d => d.id === 'v').owed = 612.4;
  const s = E.debtSummary(st, '2026-12-03');
  assert.equal(s.cardsOwed, 612.4); assert.equal(s.owed, 18000);            // loans and cards kept apart
  assert.equal(s.nextCard.d, '2026-12-12');
  assert.ok(isFinite(s.interest) && s.interest > 0);                          // interest only from the loan
  const cal = E.calendarMonth(st, '2026-12-01', '2026-12-03');
  const due = cal.days.find(x => x.date === '2026-12-12').events.find(e => e.type === 'card');
  assert.deepEqual([due.name, due.amount, due.info], ['Visa due', -612.4, true]);
  assert.equal(E.calendarMonth(st, '2027-01-01', '2026-12-03').days.find(x => x.date === '2027-01-12').events.filter(e => e.type === 'card').length, 0); // next month's amount isn't known yet
  assert.equal(cal.totals.card, 612.4);
  st.accounts[0].balance = 2000; st.accounts[0].updatedAt = new Date(2026, 11, 3, 9).getTime();
  const fc = E.forecast(st, '2026-12-03', 20); st.debts.find(d => d.id === 'v').owed = 0;
  assert.equal(f(E.forecast(st, '2026-12-03', 20).byDay['2026-12-20']), f(fc.byDay['2026-12-20'])); // a card balance doesn't move the checking forecast
  st.debts.find(d => d.id === 'v').owed = 612.4;
  assert.equal(E.worth(st).owe, 18000 + 612.4);                                // but it is debt in net worth
});

test('merging two devices keeps both sides\' changes', () => {
  const sp = (id, amount, note) => ({ id, date: '2026-12-01', amount, cat: 'groceries', note, at: 1 });
  const base = { pay: { freq: 'biweekly' }, payer: 'Sidney', spends: [sp('a', 10, 'Wawa'), sp('b', 20, 'Sheetz'), sp('c', 30, 'Kroger')], snapshots: [{ date: '2026-12-01', net: 1 }] };
  const loc = { ...E.clone(base), view: 'calendar', spends: [sp('a', 12, 'Wawa'), sp('c', 30, 'Kroger'), sp('p', 5, 'phone')] };            // edited a, deleted b, added p
  const rem = { ...E.clone(base), view: 'settings', payer: 'Sid', spends: [sp('a', 10, 'Wawa'), sp('b', 20, 'Sheetz'), sp('c', 31, 'Kroger'), sp('q', 7, 'computer')], snapshots: [{ date: '2026-12-01', net: 1 }, { date: '2026-12-02', net: 2 }] };
  const m = E.mergeStates(base, loc, rem, true);
  assert.deepEqual(m.spends.map(s => s.id + ':' + s.amount), ['a:12', 'c:31', 'q:7', 'p:5']);
  assert.equal(m.payer, 'Sid'); assert.equal(m.view, 'calendar'); assert.equal(m.snapshots.length, 2);
  // both edited the same purchase: the newer side wins
  const both = { ...E.clone(base), spends: [sp('a', 99, 'Wawa')] }, both2 = { ...E.clone(base), spends: [sp('a', 77, 'Wawa')] };
  assert.equal(E.mergeStates(base, both, both2, false).spends[0].amount, 77);
  assert.equal(E.mergeStates(base, both, both2, true).spends[0].amount, 99);
  // deleted on one side but edited on the other: the edit survives
  assert.equal(E.mergeStates(base, { ...E.clone(base), spends: [] }, { ...E.clone(base), spends: [sp('a', 11, 'Wawa')] }, true).spends.length, 1);
  // no common copy yet: union
  assert.equal(E.mergeStates(null, { spends: [sp('x', 1)] }, { spends: [sp('y', 2)] }, true).spends.length, 2);
  assert.ok(E.same({ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 }));
});

test('pasted pay history, rows or one cell per line', () => {
  const rows = `Check	Check Date	Pay To	Units	Gross	Net	Direct Deposit	Check Amount
100002	12-04-2026	Alex Sample	60.00	2,100.00	1,450.00	1,450.00	0.00
100001	11-20-2026	Alex Sample	72.00	2,400.00	1,700.00	1,700.00	0.00
«
1
2
»Search:`;
  const a = E.parsePayTable(rows);
  assert.deepEqual(a, [{ date: '2026-11-20', gross: 2400, amount: 1700, hours: 72 }, { date: '2026-12-04', gross: 2100, amount: 1450, hours: 60 }]);
  const cells = '100004\n07-17-2026\nAlex Sample\n72.00\n2,400.00\n1,700.25\n1,700.25\n0.00\n100003\n07-02-2026\nAlex Sample\n72.00\n2,400.00\n1,699.50\n1,699.50\n0.00';
  assert.deepEqual(E.parsePayTable(cells).map(p => p.date + ' ' + p.amount), ['2026-07-02 1699.5', '2026-07-17 1700.25']);
  assert.equal(E.parsePayTable('nothing here').length, 0);
});

test('pay history loads once: 12 checks, every 2 weeks, $1,679.17 average', () => {
  const st = fresh(); st.avgOver = 'all';
  assert.ok(E.seedPaychecks(st, CHECKS));
  assert.equal(st.paychecks.length, 12);
  const info = E.payInfo(st);
  assert.equal(info.freq, 'biweekly'); assert.equal(r(info.amount), 1679.17); assert.equal(info.last, '2026-12-04');
  st.paychecks.pop(); assert.ok(!E.seedPaychecks(st, CHECKS)); assert.equal(st.paychecks.length, 11);   // a deleted one stays deleted
  const had = fresh(); had.paychecks.push({ id: 'x', date: '2026-12-04', amount: 1450 }); E.seedPaychecks(had, CHECKS); assert.equal(had.paychecks.length, 12);
});

test('typed purchases: amount, place, category, Sidney\'s part', () => {
  const q = (s, h = []) => E.parseQuick(s, h, 'Sidney');
  assert.deepEqual(q('23 chipotle'), { amount: 23, back: 0, note: 'Chipotle', cat: 'eating' });
  assert.deepEqual(q('200 costco half'), { amount: 200, back: 100, note: 'Costco', cat: 'groceries' });
  assert.deepEqual(q('$64.50 kroger sidney 30'), { amount: 64.5, back: 30, note: 'Kroger', cat: 'groceries' });
  assert.deepEqual(q('wawa 31.5'), { amount: 31.5, back: 0, note: 'Wawa', cat: 'transport' });
  assert.equal(q('90 dinner w sidney').back, 45);
  assert.equal(q('12 random shop').cat, 'other');
  assert.equal(q('12 random shop', [{ note: 'Random Shop', cat: 'fun', at: 5 }]).cat, 'fun');   // remembers your pick
  assert.equal(q('15 fun mini golf').cat, 'fun');
  assert.equal(q('kroger'), null);
  const sp = [{ note: 'Wawa', amount: 30, cat: 'transport', date: '2026-12-01', at: 1 }, { note: 'wawa', amount: 35, cat: 'transport', date: '2026-12-05', at: 2 }, { note: 'Kroger', amount: 80, cat: 'groceries', date: '2026-12-03', at: 3 }];
  assert.deepEqual(E.regulars(sp, '2026-12-07').map(r => r.note + r.amount), ['wawa35', 'Kroger80']);
});
test('over-budget alerts: the pay period and the month, nothing about daily pace', () => {
  const st = fresh(); st.avgOver = 'all';
  st.paychecks = [{ id: 'a', date: '2026-11-20', amount: 1400 }, { id: 'b', date: '2026-12-04', amount: 1400 }];
  st.spends = [{ id: 's', date: '2026-12-05', amount: 600, cat: 'other' }];
  st.alerts = { due: 0, low: {}, payday: false, pace: true, goals: false };
  assert.equal(E.alertsNow(st, '2026-12-07').filter(a => a.kind === 'pace').length, 0);
  st.spends.push({ id: 't', date: '2026-12-06', amount: 1000, cat: 'other' });
  const p = E.alertsNow(st, '2026-12-07').filter(a => a.kind === 'pace');
  assert.equal(p.length, 1); assert.match(p[0].title, /over this pay period/);
});
test('bills that change: budget on the last three real amounts, use the real one for its due date', () => {
  const st = E.load({ ...fresh(), billV2: undefined, bills: [{ id: 'w', name: 'PSEG', amount: 90, freq: 'monthly', due: '2026-12-15', cat: 'other' }, { id: 'r', name: 'Rent', amount: 1100, freq: 'monthly', due: '2027-01-01', cat: 'housing' }] });
  const pseg = st.bills.find(b => b.id === 'w'), rent = st.bills.find(b => b.id === 'r');
  assert.equal(pseg.varies, true); assert.equal(rent.varies, false);          // named like a utility: changes; rent stays fixed
  assert.equal(E.billEstimate(pseg), 90);                                     // the guess until real amounts come in
  E.setBillActual(pseg, '2026-09-15', 70, '2026-09-10'); E.setBillActual(pseg, '2026-10-15', 100, '2026-10-10'); E.setBillActual(pseg, '2026-11-15', 130, '2026-11-10');
  E.setBillActual(pseg, '2026-08-15', 999, '2026-08-10');                     // older than the last three: ignored
  assert.equal(E.billEstimate(pseg), 100);
  assert.equal(E.billNeeds(pseg, '2026-12-09'), '2026-12-15');
  let ev = E.events(st, '2026-12-01', '2027-01-01');
  assert.equal(ev['2026-12-15'][0].amount, -100); assert.equal(ev['2026-12-15'][0].est, true);
  E.setBillActual(pseg, '2026-12-15', 142.5, '2026-12-09');
  ev = E.events(st, '2026-12-01', '2027-01-01');
  assert.equal(ev['2026-12-15'][0].amount, -142.5); assert.equal(ev['2026-12-15'][0].est, false);
  assert.equal(E.billNeeds(pseg, '2026-12-09'), null);
  assert.equal(E.billEstimate(rent), 1100);
});
test('burn-down: spending vs an even pace through payday', () => {
  const st = fresh(); st.avgOver = 'all';
  st.paychecks = [{ id: 'a', date: '2026-11-20', amount: 1400 }, { id: 'b', date: '2026-12-04', amount: 1400 }];
  st.spends = [{ id: 's', date: '2026-12-05', amount: 100, cat: 'other' }, { id: 't', date: '2026-12-07', amount: 50, back: 20, cat: 'other' }];
  const bd = E.burnDown(st, '2026-12-07');
  assert.equal(bd.start, '2026-12-04'); assert.equal(bd.end, '2026-12-17'); assert.equal(bd.n, 14); assert.equal(bd.days.length, 4);
  assert.equal(bd.days[3].spent, 130); assert.equal(bd.days[3].pace, 400); assert.equal(bd.ahead, 270);
});

test('paid back becomes extra income from that person, and money left is unchanged', () => {
  const raw = { version: 2, dedV2: true, seededPay: true, started: '2026-11-01', payer: 'Sidney', pay: { amount: 0, freq: 'biweekly', anchor: '' },
    paychecks: [{ id: 'a', date: '2026-11-20', amount: 1700, deds: {}, note: '' }, { id: 'b', date: '2026-12-04', amount: 1500, deds: {}, note: '' }],
    spends: [{ id: 's1', date: '2026-12-05', amount: 100, back: 50, cat: 'groceries', note: 'Costco', at: 1 }, { id: 's2', date: '2026-12-06', amount: 20, cat: 'eating', note: 'Tacos', at: 2 }],
    bills: [{ id: 'r', name: 'Rent', amount: 2000, back: 1000, freq: 'monthly', due: '2026-12-01', cat: 'housing' }] };
  const oldLeft = (() => { const st = E.load({ ...E.clone(raw), noBack: true }); return E.budget(st, '2026-12-08').left; })();
  const st = E.load(E.clone(raw));
  assert.deepEqual(st.incomes, [{ id: 'back-s1', date: '2026-12-05', amount: 50, from: 'Sidney', name: 'Costco' }]);
  assert.ok(st.spends.every(s => !('back' in s))); assert.equal(st.spends[0].amount, 100);
  assert.equal(st.bills[0].amount, 1000); assert.ok(!('back' in st.bills[0]));
  assert.equal(f(E.budget(st, '2026-12-08').left), f(oldLeft));
  assert.deepEqual(E.load(E.clone(st)).incomes, st.incomes);                 // loading again adds nothing
});

test('a logged paycheck makes the whole pay period count, even if you started using the app mid-period', () => {
  const st = fresh(); E.seedPaychecks(st, CHECKS);
  st.started = '2026-12-08';                                                 // opened the app today, period began Dec 4
  st.spends.push({ id: 'x', date: '2026-12-05', amount: 40, cat: 'eating', note: 'Lunch', at: 1 });
  const b = E.budget(st, '2026-12-08');
  assert.equal(b.payIsActual, true); assert.equal(b.partial, 1);
  assert.equal(b.spent, 40);                                                 // purchases before today count
  assert.equal(f(b.left), f(b.spendableNow - 40));
});

test('the four accounts: PNC Checking, Reserve, Savings and Ally Savings (with buckets)', () => {
  assert.deepEqual(fresh().accounts.map(a => [a.id, a.name, a.kind]), E.ACCOUNTS);
  const old = E.load({ version: 2, pay: {}, spends: [], accounts: [{ id: 'c', name: 'Checking', kind: 'checking', balance: 900 }, { id: 's', name: 'Savings', kind: 'savings', balance: 4000 }, { id: 'x', name: 'Emergency', kind: 'savings', balance: 50 }] });
  assert.deepEqual(old.accounts.map(a => [a.id, a.name, a.balance]), [['c', 'PNC Checking', 900], ['acct-pnc-reserve', 'PNC Reserve', 0], ['s', 'PNC Savings', 4000], ['acct-ally', 'Ally Savings', 0], ['x', 'Emergency', 50]]);
  assert.deepEqual(E.load(E.clone(old)).accounts, old.accounts);              // loading again changes nothing
  const ally = old.accounts.find(a => a.id === 'acct-ally');
  ally.buckets.push({ id: 'v', name: 'Vacation', balance: 1200, target: 3000 }, { id: 'k', name: 'Car', balance: 800 });
  E.syncBuckets(old); assert.equal(ally.balance, 2000); assert.equal(E.worth(old).cash, 900 + 4000 + 50 + 2000);
});

test('paying a card from the account (or bucket) you pick, with undo', () => {
  const st = fresh(), acct = id => st.accounts.find(a => a.id === id);
  acct('acct-pnc-checking').balance = 1000; acct('acct-pnc-reserve').balance = 5000;
  const ally = acct('acct-ally'); ally.buckets.push({ id: 'v', name: 'Vacation', balance: 700 }); E.syncBuckets(st);
  st.debts.push({ id: 'c', name: 'Chase', kind: 'card', owed: 432.10, due: '2026-12-20' }, { id: 'l', name: 'Car', kind: 'car', owed: 9000, payment: 300 });
  assert.equal(E.defaultPayFrom(st), 'acct-pnc-reserve');                    // not checking unless you pick it
  assert.deepEqual(E.payPlaces(st).map(p => p.key), ['acct-pnc-checking', 'acct-pnc-reserve', 'acct-pnc-savings', 'acct-ally/v']);
  const r = E.payCard(st, 'c', 123);
  assert.equal(r.amount, 432.10); assert.equal(st.debts[0].owed, 0);
  assert.equal(acct('acct-pnc-reserve').balance, 4567.90); assert.equal(acct('acct-pnc-checking').balance, 1000);
  assert.equal(E.payCard(st, 'c', 124), null);                           // nothing owed: nothing happens
  assert.equal(E.payCard(st, 'l', 124), null);                           // loans aren't paid this way
  r.undo(); assert.equal(st.debts[0].owed, 432.10); assert.equal(acct('acct-pnc-reserve').balance, 5000);
  const r2 = E.payCard(st, 'c', 125, 'acct-ally/v');                     // from an Ally bucket
  assert.equal(ally.buckets[0].balance, 267.90); assert.equal(ally.balance, 267.90); assert.equal(st.cardFrom, 'acct-ally/v');
  assert.equal(E.defaultPayFrom(st), 'acct-ally/v');                     // remembers your last pick
  r2.undo(); assert.equal(ally.buckets[0].balance, 700); assert.equal(ally.balance, 700);
});

test('investments: a balance history, added up across accounts, through today', () => {
  const st = fresh();
  const a = { id: 'a', name: 'Roth', kind: 'ira', balance: 1000 }, b = { id: 'b', name: 'Brokerage', kind: 'brokerage', balance: 500 };
  st.investments.push(a, b);
  E.recordBalance(a, '2026-10-01'); E.recordBalance(b, '2026-11-01');
  a.balance = 1200; E.recordBalance(a, '2026-12-01'); a.balance = 1250; E.recordBalance(a, '2026-12-01');   // same day: latest wins
  assert.equal(a.history.length, 2);
  assert.deepEqual(E.investHistory(st, '2026-12-08').map(p => [p.date, p.total]),
    [['2026-10-01', 1000], ['2026-11-01', 1500], ['2026-12-01', 1750], ['2026-12-08', 1750]]);
  const old = E.load({ version: 2, pay: {}, spends: [], investments: [{ id: 'x', name: 'IRA', kind: 'ira', balance: 800, updatedAt: new Date(2026, 9, 5).getTime() }] });
  assert.deepEqual(old.investments.find(i => i.id === 'x').history, [{ date: '2026-10-05', balance: 800 }]);
});

test('adding money to an investment raises the balance and the graph from that day on', () => {
  const i = { id: 'a', name: 'Roth', kind: 'ira', balance: 1000, history: [{ date: '2026-10-01', balance: 1000 }, { date: '2026-12-01', balance: 1100 }] };
  i.balance = 1100;
  E.addToBalance(i, 200, '2026-11-15');                                  // backdated deposit
  assert.equal(i.balance, 1300);
  assert.deepEqual(i.history, [{ date: '2026-10-01', balance: 1000 }, { date: '2026-11-15', balance: 1200 }, { date: '2026-12-01', balance: 1300 }]);
  E.addToBalance(i, 50, '2026-12-01');                                   // same day as a point: adds to it
  assert.deepEqual(i.history.slice(-1), [{ date: '2026-12-01', balance: 1350 }]); assert.equal(i.balance, 1350);
});

test('goals: planned in order from real leftover money, with fixed amounts and target dates', () => {
  const st = fresh(); E.seedPaychecks(st, CHECKS); st.started = '2026-11-01'; st.goalShare = 1;
  st.bills.push({ id: 'r', name: 'Rent', amount: 1200, freq: 'monthly', due: '2026-12-01', cat: 'housing' });
  for (let d = 0; d < 28; d++) st.spends.push({ id: 's' + d, date: E.addDays('2026-12-08', -d), amount: 25, cat: 'eating', note: 'x', at: d });
  const pace = E.spendingPace(st, '2026-12-08');
  assert.equal(pace.days, 28); assert.equal(f(pace.perDay), 25);
  const m = E.goalMoney(st, '2026-12-08');
  assert.equal(f(m.leftover), f(m.budget.spendable - 25 * 14)); assert.equal(f(m.toGoals), f(m.leftover));
  st.goals.push({ id: 'a', name: 'Ring', cat: 'ring', target: 2000, saved: 0, date: '2027-01-01' }, { id: 'b', name: 'Trip', cat: 'vacation', target: 1000, saved: 0 });
  let p = E.planGoals(st, '2026-12-08');
  const [ring, trip] = p.goals;
  assert.ok(ring.eta < trip.eta);                                            // #1 first, then #2
  assert.equal(ring.checksLeft, 2); assert.equal(ring.needed, 1000);
  assert.equal(ring.status, ring.eta <= '2027-01-01' ? 'ontrack' : 'late');
  // a goal that follows an Ally bucket uses the bucket's balance
  const ally = st.accounts.find(a => a.id === 'acct-ally'); ally.buckets.push({ id: 'v', name: 'Trip', balance: 1000 }); E.syncBuckets(st);
  st.goals[1].bucket = 'acct-ally/v';
  p = E.planGoals(st, '2026-12-08');
  assert.equal(p.goals[1].saved, 1000); assert.equal(p.goals[1].status, 'done');
  // less leftover (half to goals) pushes the date out
  st.goalShare = 0.5; assert.ok(E.planGoals(st, '2026-12-08').goals[0].eta >= ring.eta);
  assert.ok(E.emergencyTarget(st, '2026-12-08') >= 3 * 1200);
});

test('investments: scheduled contributions are added on their dates, once, and projected forward', () => {
  const st = fresh();
  const i = { id: 'n', name: 'NYL', kind: 'brokerage', balance: 1000, contrib: 500, freq: 'monthly', due: '2026-12-22', history: [{ date: '2026-12-08', balance: 1000 }] };
  st.investments.push(i);
  E.applyContributions(st, '2026-12-21'); assert.equal(i.balance, 1000);
  E.applyContributions(st, '2027-01-22'); assert.equal(i.balance, 2000);
  E.applyContributions(st, '2027-01-22'); assert.equal(i.balance, 2000);        // never twice
  assert.deepEqual(i.history.map(x => [x.date, x.balance]), [['2026-12-08', 1000], ['2026-12-22', 1500], ['2027-01-22', 2000]]);
  i.autoContrib = false; E.applyContributions(st, '2027-03-01'); assert.equal(i.balance, 2000);
  const proj = E.projectInvestments([{ ...i, autoContrib: true, growth: 0 }], '2027-03-01', 12);
  assert.equal(proj.length, 12); assert.equal(proj[11].total, 2000 + 12 * 500);
  assert.ok(E.projectInvestments([{ ...i, contrib: 0, growth: 6 }], '2027-03-01', 12)[11].total > 2000 * 1.059);
});

test('Robinhood, NYL and Crypto blocks: existing ones kept, missing ones added, those three first', () => {
  const st = E.load({ ...fresh(), invV3: undefined, investments: [
    { id: 'mf', name: 'Mutual fund', kind: 'other', balance: 4000, contrib: 100, history: [] },
    { id: 'n', name: 'NYL Whole Life', kind: 'other', balance: 2500, contrib: 500, history: [] },
    { id: 'c', name: 'Coinbase', kind: 'crypto', balance: 900, history: [] }] });
  assert.deepEqual(st.investments.filter(i => i.id !== E.PENSION_ID).map(i => [i.name, i.balance]),
    [['Robinhood', 0], ['NYL Whole Life', 2500], ['Coinbase', 900], ['Mutual fund', 4000]]);
  const again = E.load(JSON.parse(JSON.stringify(st)));
  assert.equal(again.investments.length, st.investments.length);   // runs once, never duplicates
  assert.deepEqual(E.defaultInvestments().map(i => i.name), ['Robinhood', 'NYL', 'Crypto']);
});

test('a balance for an earlier day fills in the graph without changing the balance now', () => {
  const i = { balance: 0, history: [] };
  assert.equal(E.setBalance(i, 1200, '2026-12-08'), true); assert.equal(i.balance, 1200);
  assert.equal(E.setBalance(i, 800, '2026-06-01'), false); assert.equal(i.balance, 1200);
  assert.deepEqual(i.history.map(x => [x.date, x.balance]), [['2026-06-01', 800], ['2026-12-08', 1200]]);
  assert.deepEqual(E.invSeries(i, '2026-12-08').map(x => x.total), [800, 1200]);
});

test('total investments can include the pension', () => {
  const st = E.load({ ...fresh(), investments: [{ id: 'mf', name: 'MF', balance: 1000, history: [{ date: '2026-11-01', balance: 1000 }] }] });
  const without = E.investHistory(st, '2026-12-08'), withP = E.investHistory(st, '2026-12-08', true), pen = E.pension(st);
  assert.equal(without[without.length - 1].total, 1000);
  assert.equal(withP[withP.length - 1].total, E.r2(1000 + pen.total));
});

test('paid with: a card purchase adds to what it owes, checking comes down, Paid settles it', () => {
  const st = E.load({ ...fresh(), debts: [{ id: 'visa', name: 'Visa', kind: 'card', owed: 100 }] });
  st.accounts.find(a => a.id === E.CHECKING_ID).balance = 1000;
  assert.deepEqual(E.spendPlaces(st).map(p => p.key), [E.CHECKING_ID, 'visa', E.OTHER_VIA]);
  assert.equal(E.defaultVia(st), E.CHECKING_ID);
  const visa = st.debts[0], chk = st.accounts.find(a => a.id === E.CHECKING_ID);
  const g = { id: 'g', date: '2026-12-08', amount: 86, cat: 'groceries', via: 'visa', at: 1000 }; st.spends.push(g); E.applySpend(st, g);
  const w = { id: 'w', date: '2026-12-08', amount: 40, cat: 'transport', via: E.CHECKING_ID, at: 1001 }; st.spends.push(w); E.applySpend(st, w);
  const o = { id: 'o', date: '2026-12-08', amount: 5, cat: 'eating', via: E.OTHER_VIA, at: 1002 }; st.spends.push(o); E.applySpend(st, o);
  assert.equal(visa.owed, 186); assert.equal(chk.balance, 960);
  assert.deepEqual(E.cardPurchases(st, visa).map(s => s.id), ['g']);
  E.updateSpend(st, g, { amount: 90 }); assert.equal(visa.owed, 190);                 // edit the amount
  E.updateSpend(st, w, { via: 'visa' }); assert.equal(visa.owed, 230); assert.equal(chk.balance, 1000);   // switch what it was paid with
  E.applySpend(st, w, -1); st.spends = st.spends.filter(s => s !== w); assert.equal(visa.owed, 190);    // delete
  // pay the card from Reserve: owed goes to $0, and the purchases are settled (no double counting)
  st.accounts.find(a => a.id === 'acct-pnc-reserve').balance = 500;
  const r = E.payCard(st, 'visa', 2000, 'acct-pnc-reserve'); assert.equal(r.amount, 190); assert.equal(visa.owed, 0);
  assert.deepEqual(E.cardPurchases(st, visa), []);
  E.applySpend(st, g, -1); assert.equal(visa.owed, 0);       // deleting a paid-off purchase leaves the card alone
  E.updateSpend(st, g, { amount: 95 }); assert.equal(visa.owed, 0);
});

test('look ahead: buckets fill in order (dated first), growth pays loans off, recommendations from real numbers', () => {
  const st = E.load({ ...fresh() }); const T = '2026-12-08';
  st.accounts.find(a => a.id === 'acct-ally').buckets = [{ id: 'v', name: 'Vacation', balance: 500, target: 3000 }, { id: 'r', name: 'Ring', balance: 0, target: 6000, date: '2027-12-01' }, { id: 'n', name: 'No target', balance: 50 }];
  E.syncBuckets(st);
  st.debts.push({ id: 'l', name: 'Loan', kind: 'student', owed: 9000, apr: 5.5, payment: 225, freq: 'monthly', due: '2026-12-20' });
  const plan = E.bucketPlan(st, T, 500);
  assert.deepEqual(plan.map(x => [x.name, x.date, x.onTrack]), [['Ring', '2027-12-01', true], ['Vacation', '2028-05-01', null]]);
  assert.equal(plan[0].perMonthForDue, 500);
  assert.deepEqual(E.bucketPlan(st, T, 0).map(x => x.date), [null, null]);
  const g = E.growthPath(st, T, 10, { savePerMonth: 500, raise: 0 });
  assert.equal(g.pts.length, 121); assert.equal(g.pts[0].date, T);
  assert.equal(g.pts[12].cash, 550 + 12 * 500);   // cash now (both buckets) + a year of saving
  const off = g.pts.findIndex(p => p.debt === 0); assert.ok(off > 12 && off < 60);
  assert.ok(g.pts[120].cash > 550 + 120 * 500);                     // the loan's payment goes to savings once it's paid off
  assert.ok(E.growthPath(st, T, 10, { savePerMonth: 500, raise: 3 }).pts[120].cash > g.pts[120].cash);
  const recs = E.recommendations(st, T, { savePerMonth: 500 });
  assert.ok(recs.some(r => /\+\$50 a month on Loan/.test(r.title)));
});

test('someone new starts blank: no built-in pay, deductions, accounts or investments of anyone else', () => {
  const st = E.defaultState();
  assert.deepEqual(st.paychecks, []); assert.deepEqual(st.investments, []); assert.equal(st.payer, '');
  assert.deepEqual(st.deductionTypes.map(t => t.usual), [0, 0]);
  assert.deepEqual(st.accounts.map(a => a.name), ['Checking', 'Savings']);
  assert.equal(E.seedPaychecks(st), true); assert.deepEqual(st.paychecks, []);
  const again = E.load(JSON.parse(JSON.stringify(st)));                   // and loading it doesn't add anyone's accounts or investments
  assert.deepEqual([again.accounts.length, again.investments.length], [2, 0]);
});

test('alerts: low balance, bills coming due, payday, over budget, full buckets, each only what you picked', () => {
  const st = fresh(), T = '2026-12-08';
  E.seedPaychecks(st, CHECKS);
  st.accounts[0].balance = 150;                                             // checking, under the default $200 keep-in-checking
  st.bills = [{ id: 'ph', name: 'Phone', amount: 65, freq: 'monthly', due: '2026-12-10', cat: 'utilities' }, { id: 'rent', name: 'Rent', amount: 1100, freq: 'monthly', due: '2027-01-01', cat: 'housing' }];
  let keys = E.alertsNow(st, T).map(a => a.key);
  assert.ok(keys.includes('low:' + E.CHECKING_ID + ':' + T));
  assert.ok(keys.includes('due:bill:ph:2026-12-10'));                      // 2 days out, inside the default 2-day reminder
  assert.ok(!keys.some(k => k.startsWith('due:bill:rent')));               // weeks away
  st.alerts = { due: 0, low: {}, payday: false, pace: false, goals: false };
  assert.deepEqual(E.alertsNow(st, T), []);                                 // everything off means nothing
  st.alerts = { low: { [E.CHECKING_ID]: 100 } };
  assert.ok(!E.alertsNow(st, T).some(a => a.kind === 'low'));               // $150 isn't under $100
  st.accounts[1].buckets = [{ id: 'b1', name: 'Trip', balance: 500, target: 500 }];
  assert.ok(E.alertsNow(st, T).some(a => a.key === 'goal:' + st.accounts[1].id + ':b1'));
  assert.equal(E.alertsNow(st, '2026-12-17').filter(a => a.kind === 'pay').length, 1);   // the day before a payday
});

console.log(`\n${n} tests passed`);
