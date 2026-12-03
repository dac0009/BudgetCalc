const E = require('../src/engine.js');
const assert = require('assert');
const f = x => Math.round(x * 100) / 100;
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('starting budget adds up', () => {
  const s = E.summarize(E.defaultState());
  assert.equal(f(s.P.dom.income), f(1593.29 * 26 / 12));
  assert.equal(f(s.hh.bills + s.hh.save), 4645);
  assert.equal(f(s.hh.left), f(s.hh.income - 4645));
  assert.equal(f(s.P.dom.left + s.P.sid.left), f(s.hh.left));
});

test('splits move cost between people but never change the total', () => {
  const a = E.defaultState(), b = E.clone(a);
  b.expenses[0].domPct = 20; // rent 2100
  const sa = E.summarize(a), sb = E.summarize(b);
  assert.equal(f(sb.hh.bills), f(sa.hh.bills));
  assert.equal(f(sb.P.dom.bills), f(sa.P.dom.bills - 630));
});

test('goal money comes out of what is left', () => {
  const st = E.defaultState(), before = E.summarize(st).P.dom.left;
  st.goals[1].dom = 300;
  assert.equal(f(E.summarize(st).P.dom.left), f(before - 300));
});

test('even split leaves both people the same', () => {
  const st = E.defaultState();
  const x = E.evenSplitPct(st);
  st.expenses.filter(e => e.shared).forEach(e => e.domPct = x);
  const s = E.summarize(st);
  assert.ok(Math.abs(s.P.dom.left - s.P.sid.left) < 40, `${s.P.dom.left} vs ${s.P.sid.left}`); // rounded to whole %
});

test('goal status', () => {
  const g = { target: 30000, saved: 0, targetDate: '2030-11-01', dom: 0, sid: 0 };
  let st = E.goalStatus(g, '2026-11');
  assert.equal(f(st.needed), f(30000 / 48)); assert.equal(st.eta, null); assert.equal(st.onTrack, false);
  g.dom = 375; g.sid = 250; st = E.goalStatus(g, '2026-11');
  assert.equal(st.months, 48); assert.equal(st.eta, '2030-11'); assert.equal(st.onTrack, true);
  g.dom = 300; st = E.goalStatus(g, '2026-11');
  assert.equal(st.onTrack, false); assert.ok(st.monthsLate > 0);
  assert.equal(E.goalStatus({ target: 100, saved: 100, targetDate: '2027-01-01' }, '2026-11').done, true);
});

test('debt payoff', () => {
  assert.deepEqual(E.payoff(1000, 0, 100), { months: 10, interest: 0 });
  assert.equal(E.payoff(10000, 24, 150).months, Infinity); // payment below interest
  const p = E.payoff(18000, 5.5, 225);
  assert.ok(p.months > 90 && p.months < 105 && p.interest > 3000, JSON.stringify(p));
});

// The older format, filled in the way it was being used (from the old game-plan test)
function oldSave() {
  const e = (id, name, amount, cat, domPct, shared, extra = {}) => ({ id, name, amount, freq: 'monthly', cat, domPct, shared, ...extra });
  return {
    baseline: {
      version: 1,
      people: { dom: { name: 'Dom', net: 1593.29, payAnchor: '2026-11-06' }, sid: { name: 'Sidney', net: 1406.58, payAnchor: '2026-11-13' } },
      expenses: [
        e('rent', 'Rent', 2100, 'housing', 50, true), e('groc', 'Groceries', 500, 'living', 50, true),
        e('dsl', 'Dom student loans', 225, 'debt', 100, false), e('pl', 'Private Loans', 600, 'debt', 100, false),
        e('mf', 'Dom mutual fund', 500, 'investment', 100, false), e('dh', 'Dom HYSA', 400, 'savings', 100, false), e('sh', 'Sidney HYSA', 500, 'savings', 0, false),
        { id: 'dep', name: 'Security deposit', amount: 3150, freq: 'onetime', date: '2026-11-15', cat: 'housing', domPct: 50, shared: true },
      ],
      goals: [
        { id: 'r', name: 'Wedding Ring', target: 4500, targetDate: '2028-04-01', saved: 1300, dom: 180, sid: 0, domSrc: 'new', sidSrc: 'new' },
        { id: 'h', name: 'House down payment', target: 30000, targetDate: '2030-11-01', saved: 1200, dom: 180, sid: 200, domSrc: 'new', sidSrc: 'sh' },
      ],
      incomeEvents: [], settings: { start: '2026-11' },
    },
    scenarios: [{ id: 'x', name: 'What if #1' }],
    accounts: [
      { name: 'PNC', owner: 'joint', asOf: '2026-11-20', buckets: [{ id: 'b1', name: 'Checking', kind: 'checking', balance: 4000 }, { id: 'b2', name: 'Reserve', kind: 'reserve', balance: 3000 }, { id: 'b3', name: 'Savings', kind: 'savings', balance: 8000 }] },
      { name: 'Crypto', owner: 'dom', asOf: '', buckets: [{ id: 'b4', name: 'Wallet', kind: 'crypto', balance: 20000 }] },
    ],
    debts: [
      { id: 'cc', name: 'Credit card', type: 'credit', owner: 'joint', payInFull: false, balance: 2500, apr: 24, payment: 100 },
      { id: 'cc2', name: 'Visa', type: 'credit', owner: 'joint', payInFull: true, balance: 800, apr: 22, payment: 0 },
      { id: 'sl', name: 'Student loans', type: 'student', owner: 'dom', balance: 18000, apr: 5.5, payment: 225 },
      { id: 'pl2', name: 'Private loans', type: 'personal', owner: 'dom', balance: 30000, apr: 9, payment: 600 },
    ],
  };
}

test('old saves load, keep their totals, and stop entering things twice', () => {
  const raw = oldSave();
  const st = E.migrate(raw);
  assert.equal(st.version, 2);
  // one-time items dropped; they were never in the monthly totals
  assert.ok(!st.expenses.some(e => e.name === 'Security deposit'));
  // linked goal money is now on the goal, and Sidney's HYSA shrank by the same amount
  assert.equal(st.expenses.find(e => e.name === 'Sidney HYSA').amount, 300);
  const s = E.summarize(st);
  // monthly totals unchanged except the card payment that was only on the Accounts page (+$100)
  const oldBills = 2100 + 500 + 225 + 600, oldSaving = 500 + 400 + 500 + 180 + 180; // linked $200 was inside the HYSA
  assert.equal(f(s.hh.bills), oldBills + 100);
  assert.equal(f(s.hh.save + s.hh.goals), oldSaving);
  // debts matched by name, including "Student loans" -> "Dom student loans"
  const d = name => st.expenses.find(e => e.name === name);
  assert.equal(d('Dom student loans').owed, 18000); assert.equal(d('Dom student loans').apr, 5.5);
  assert.equal(d('Private Loans').owed, 30000);
  assert.equal(d('Credit card').owed, 2500); assert.equal(d('Credit card').amount, 100); assert.equal(d('Credit card').domPct, 50);
  assert.equal(st.expenses.filter(e => e.cat === 'debt').length, 3); // paid-in-full Visa not added
  // accounts flattened
  assert.deepEqual(st.accounts.map(a => [a.name, a.kind, a.balance]), [['PNC checking', 'checking', 4000], ['PNC reserve', 'savings', 3000], ['PNC savings', 'savings', 8000], ['Crypto', 'investment', 20000]]);
  assert.equal(st.accounts[3].owner, 'dom');
  assert.equal(st.balancesAsOf, '2026-11-20');
  assert.ok(st.notice.length >= 3);
  console.log('    ' + st.notice.join('\n    '));
  // already-migrated data passes straight through
  assert.equal(E.migrate(JSON.parse(JSON.stringify(st))).expenses.length, st.expenses.length);
  assert.equal(E.migrate({ nope: 1 }), null);
});

test('fresh v1 default save migrates without duplicating student loans', () => {
  const raw = oldSave();
  raw.debts = [{ id: 'a', name: 'Credit card', type: 'credit', payInFull: true, balance: 0 }, { id: 'b', name: 'Dom student loans', type: 'student', owner: 'dom', balance: 0, payment: 225 }];
  raw.baseline.goals.forEach(g => { g.domSrc = g.sidSrc = 'new'; });
  const st = E.migrate(raw);
  assert.equal(st.expenses.filter(e => e.cat === 'debt').length, 2);
  assert.equal(st.notice.length, 1);
});

console.log(`\n${n} tests passed`);
