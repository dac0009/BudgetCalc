const E=require('../src/engine.js');
const p=E.defaultPlan();
// approximate the user's screenshot state
p.expenses.find(e=>e.name==='Dom student loans').amount=225;
p.expenses.push({id:'pl',name:'Private Loans',amount:600,freq:'monthly',cat:'debt',domPct:100,shared:false});
p.expenses.find(e=>e.name==='Groceries').amount=500;
p.goals=[{id:'r',name:'Wedding Ring',target:4500,targetDate:'2028-04-01',saved:1300,dom:180,sid:0},{id:'h',name:'House down payment',target:30000,targetDate:'2030-11-01',saved:1200,dom:180,sid:0},{id:'v',name:'Vacation',target:1500,targetDate:'2029-10-01',saved:100,dom:40,sid:0},{id:'w',name:'Wedding',target:25000,targetDate:'2029-06-01',saved:0,dom:0,sid:0}];
const acc=[{buckets:[{kind:'checking',balance:4000},{kind:'reserve',balance:3000},{kind:'savings',balance:8000}]},{buckets:[{kind:'investment',balance:20000}]}];
const debts=[{id:'cc',name:'Credit card',type:'credit',payInFull:false,balance:2500,apr:24,payment:100},{id:'sl',name:'Student loans',type:'student',balance:18000,apr:5.5,payment:225},{id:'pl',name:'Private loans',type:'personal',balance:30000,apr:9,payment:600}];
const r=E.gamePlan(p,acc,debts,{startKey:'2026-11'});
console.log('pool',r.pool.toFixed(2),'ess',r.essential,'free',r.freeCash,'ef',r.efStart.toFixed(0),'efTarget',r.efTarget);
console.log('lumps',r.lumps.map(l=>l.text+' '+Math.round(l.amt)));
console.log('first',Object.fromEntries(Object.entries(r.firstMonth).map(([k,v])=>[k,Math.round(v)])));
console.log('goals',r.goals); console.log('debts',r.debts); console.log('ef',r.efStarterAt,r.efFullAt,'all',r.allDoneAt,r.months);
console.log('extra needed',E.extraNeededForGoals(p,acc,debts,{startKey:'2026-11'}));
