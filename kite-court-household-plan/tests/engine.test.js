const E = require('../src/engine.js'); const assert = require('assert');
const p = E.defaultPlan(); const s = E.summarize(p);
const f = x => Math.round(x*100)/100;
console.log('Dom', f(s.P.dom.income), f(s.P.dom.spend), f(s.P.dom.savingsTotal), f(s.P.dom.remaining));
console.log('Sid', f(s.P.sid.income), f(s.P.sid.spend), f(s.P.sid.savingsTotal), f(s.P.sid.remaining));
console.log('HH', f(s.hh.income), f(s.hh.spend), f(s.hh.operating), f(s.hh.savingsTotal), f(s.hh.remaining));
assert.equal(f(s.P.dom.income), f(1593.29*26/12));
assert.equal(f(s.hh.spend + s.hh.savingsTotal), 4645);
// split invariance
const p2 = E.clone(p); p2.expenses[0].domPct = 20; const s2 = E.summarize(p2);
assert.equal(f(s2.hh.spend), f(s.hh.spend)); assert.equal(f(s2.P.dom.spend), f(s.P.dom.spend - 630));
// paydays
console.log(E.paydaysInMonth('2026-11-06','2026-11').map(d=>d.toDateString()), E.paydaysInMonth('2026-11-06','2027-01').length);
let threes=[]; for(let m=0;m<24;m++){const k=E.addMonths('2026-11',m); if(E.paydaysInMonth('2026-11-06',k).length===3) threes.push(k);} console.log('Dom 3-check months', threes);
// total paychecks in 12 months == 26ish
let n=0; for(let m=0;m<12;m++) n+=E.paydaysInMonth('2026-11-06',E.addMonths('2026-11',m)).length; console.log('checks in 12 mo', n);
// goal math
const g = {target:30000, saved:0, targetDate:'2030-11-01', dom:0, sid:0, ratePct:0};
console.log('req', E.goalRequiredMonthly(g,'2026-11')); g.dom=375; g.sid=250; console.log(E.goalStatus(g,'2026-11'));
// forecast
const fc = E.forecast(p, null, 13); console.log(fc.rows.map(r=>[r.key, r.dom.checks, r.sid.checks, Math.round(r.checking), Math.round(r.savings), Math.round(r.invest), r.events.join('|')].join(' ')).join('\n'));
// linked goal: no budget impact
const p3=E.clone(p); const hysa=p3.expenses.find(e=>e.name==='Sidney HYSA'); p3.goals[0].sid=500; p3.goals[0].sidSrc=hysa.id; const s3=E.summarize(p3);
assert.equal(f(s3.hh.remaining), f(s.hh.remaining)); p3.goals[0].sid=600; console.log(E.summarize(p3).flags);
// new money goal reduces remaining
const p4=E.clone(p); p4.goals[1].dom=300; assert.equal(f(E.summarize(p4).P.dom.remaining), f(s.P.dom.remaining-300));
// scenario
const sc={plan:E.clone(p), levers:{...E.defaultLevers(), domIncomePct:5, sidPause:3}}; sc.plan.expenses[0].amount=2400;
const c=E.compare(p, sc); console.log('diff', f(c.monthlyDiff), f(c.domDiff), f(c.sidDiff), Math.round(c.endDiff));
console.log('ok');
