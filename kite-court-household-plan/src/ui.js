/* ===== BudgetCalc v3 UI ===== */
const LS_KEY = 'budgetcalc-v2', LS_LOCK = 'budgetcalc-v2-locked', LS_V1 = 'kitect-household-plan-v1', LS_PAL = 'budgetcalc-pal', LS_THEME = 'budgetcalc-theme';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = n => money(n), M0 = n => money(Math.round(n), 0);
const TODAY = fmtISO(new Date()), START = monthKey(new Date());
const mName = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' }); };
const dName = iso => parseD(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const W2 = ['dom', 'sid'];
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };

/* ---------- vocab ---------- */
const KINDS = { spend: 'Spending', debt: 'Loan payment', save: 'Savings', invest: 'Investing' };
const K2CAT = { spend: 'living', debt: 'debt', save: 'savings', invest: 'investment' };
const COLORS = ['--c-housing', '--c-utilities', '--c-living', '--c-debt', '--c-savings', '--c-investment', '--c-goals', '--c8', '--c9', '--c10'];
const BUCKET_KINDS = { checking: 'Checking', reserve: 'Reserve', savings: 'Savings', investment: 'Stocks', crypto: 'Crypto', other: 'Other' };
const DEBT_KINDS = { 'card-pif': 'Card, paid off monthly', card: 'Card, carrying a balance', loan: 'Loan' };
const OWNERS = () => ({ dom: nm('dom'), sid: nm('sid'), joint: 'Joint' });
const GOALCOL = ['--c-goals', '--c-utilities', '--c-housing', '--c-living', '--c-investment', '--c-savings', '--c8', '--c9'];
const GOAL_TYPES = [['House down payment', 30000, 48], ['Engagement ring', 5000, 12], ['Wedding', 25000, 30], ['Car', 10000, 24], ['Vacation', 3000, 9], ['Furniture', 3000, 6], ['New goal', 1000, 12]];
const PALS = { french: ['The French Dispatch', '#6FA8BF', '#E5C46B'], budapest: ['The Grand Budapest Hotel', '#E79AAE', '#A88BC9'], moonrise: ['Moonrise Kingdom', '#E2B444', '#9AAE6A'], tenenbaums: ['The Royal Tenenbaums', '#D9574A', '#CDA77F'], aquatic: ['The Life Aquatic', '#6DB3D6', '#E1574A'], fox: ['Fantastic Mr. Fox', '#E08A32', '#E8C75A'], asteroid: ['Asteroid City', '#6CC1B5', '#EE9A5C'], darjeeling: ['The Darjeeling Limited', '#5B93C7', '#E8A53F'] };

/* ---------- data ---------- */
const DEFAULT_CATS = () => [
  { id: 'c-housing', name: 'Housing', kind: 'spend', col: 0 }, { id: 'c-utilities', name: 'Utilities', kind: 'spend', col: 1 },
  { id: 'c-everyday', name: 'Everyday', kind: 'spend', col: 2 }, { id: 'c-loans', name: 'Loans', kind: 'debt', col: 3 },
  { id: 'c-savings', name: 'Savings', kind: 'save', col: 4 }, { id: 'c-invest', name: 'Investing', kind: 'invest', col: 5 }];
function freshCore() {
  const i = (name, cat, dom, sid) => ({ id: uid(), name, cat, dom, sid });
  const k = (name, kind) => ({ id: uid(), name, kind, balance: 0 });
  const due = n => addMonths(START, n) + '-01';
  return {
    people: { dom: { name: 'Dom', net: 1593.29, payday: '2026-11-06' }, sid: { name: 'Sidney', net: 1406.58, payday: '2026-11-13' } },
    cats: DEFAULT_CATS(),
    items: [i('Rent', 'c-housing', 1050, 1050), i('Renters insurance', 'c-housing', 7.5, 7.5),
      i('Electricity', 'c-utilities', 70, 70), i('Natural gas', 'c-utilities', 55, 55), i('Water', 'c-utilities', 22.5, 22.5), i('Sewer', 'c-utilities', 27.5, 27.5), i('Internet', 'c-utilities', 27.5, 27.5),
      i('Groceries', 'c-everyday', 100, 100), i('Transportation', 'c-everyday', 50, 50), i('Fun money', 'c-everyday', 100, 100),
      i('Student loans', 'c-loans', 225, 0), i('HYSA', 'c-savings', 400, 500), i('Mutual fund', 'c-invest', 500, 0)],
    goals: [
      { id: uid(), name: 'Engagement ring', target: 5000, saved: 0, targetDate: due(12), dom: 0, sid: 0 },
      { id: uid(), name: 'Wedding', target: 25000, saved: 0, targetDate: due(30), dom: 0, sid: 0 },
      { id: uid(), name: 'House down payment', target: 30000, saved: 0, targetDate: due(48), dom: 0, sid: 0 }],
    accounts: [
      { id: uid(), owner: 'dom', name: 'PNC', buckets: [k('Checking', 'checking'), k('Reserve', 'reserve'), k('Savings', 'savings')] },
      { id: uid(), owner: 'dom', name: 'Ally', buckets: [k('Savings', 'savings')] },
      { id: uid(), owner: 'dom', name: 'Stocks', buckets: [k('Brokerage', 'investment')] },
      { id: uid(), owner: 'dom', name: 'Crypto', buckets: [k('Wallet', 'crypto')] }],
    debts: [{ id: uid(), owner: 'dom', name: 'Student loans', kind: 'loan', balance: 0, apr: 0, payment: 225 }],
    oneTimes: [], bonuses: [], gap: null,
  };
}
function freshState() { return { v: 3, core: freshCore(), pay: [], scenarios: [], scenId: null, view: 'overview', who: 'all', horizon: 24, planOpts: { efMonths: 3, buffer: 1000, hiApr: 8 } }; }

const cap = n => n.charAt(0).toUpperCase() + n.slice(1);
function v1toV2(o) { // old single-plan format -> v2 core
  const bp = o.baseline; if (!bp) return null;
  const core = { people: {}, bills: [], personal: [], goals: [], accounts: [], debts: [], oneTimes: [], bonuses: [], gap: null };
  for (const w of W2) core.people[w] = { name: bp.people[w].name, net: +bp.people[w].net, payday: bp.people[w].payAnchor };
  for (const e of bp.expenses) {
    if (e.freq === 'onetime') continue;
    const m = r2(monthlyOf(e));
    if (e.shared) core.bills.push({ id: e.id, name: e.name, amount: m, cat: ['housing', 'utilities'].includes(e.cat) ? e.cat : 'living', domPct: +e.domPct });
    else core.personal.push({ id: e.id, who: e.domPct >= 50 ? 'dom' : 'sid', name: cap(e.name.replace(/^(Dom|Sidney)\s+/, '')), amount: m, kind: { debt: 'debt', savings: 'savings', investment: 'invest' }[e.cat] || 'bill' });
  }
  core.goals = bp.goals.map(g => ({ id: g.id, name: g.name, target: +g.target, saved: +g.saved || 0, targetDate: g.targetDate, dom: +g.dom || 0, sid: +g.sid || 0 }));
  core.accounts = (o.accounts || []).map(a => ({ id: a.id, owner: a.owner || 'joint', name: a.name, buckets: a.buckets.map(b => ({ id: b.id, name: b.name, kind: b.kind, balance: +b.balance || 0 })) }));
  core.debts = (o.debts || []).map(d => ({ id: d.id, owner: d.owner || 'joint', name: d.name, kind: d.type === 'credit' ? (d.payInFull ? 'card-pif' : 'card') : 'loan', balance: +d.balance || 0, apr: +d.apr || 0, payment: +d.payment || 0 }));
  return { v: 2, core, scenarios: [], planOpts: o.planOpts };
}
function coreV2toV3(c) {
  if (c.items) return c;
  const map = { housing: 'c-housing', utilities: 'c-utilities', living: 'c-everyday' }, pk = { bill: 'c-everyday', debt: 'c-loans', savings: 'c-savings', invest: 'c-invest' };
  const out = { ...c, cats: DEFAULT_CATS(), items: [] };
  for (const b of c.bills || []) out.items.push({ id: b.id, name: b.name, cat: map[b.cat] || 'c-everyday', dom: r2(b.amount * b.domPct / 100), sid: r2(b.amount * (100 - b.domPct) / 100) });
  for (const p of c.personal || []) out.items.push({ id: p.id, name: p.name, cat: pk[p.kind] || 'c-everyday', dom: p.who === 'dom' ? +p.amount : 0, sid: p.who === 'sid' ? +p.amount : 0 });
  delete out.bills; delete out.personal;
  return out;
}
function normalize(d) {
  if (d && d.baseline) d = v1toV2(d);
  if (!d || !d.core) return freshState();
  const st = Object.assign(freshState(), d, { v: 3 });
  st.core = coreV2toV3(st.core);
  st.scenarios = (st.scenarios || []).map(s => ({ ...s, core: coreV2toV3(s.core) }));
  if (!st.who) st.who = 'all';
  if (!Array.isArray(st.pay)) st.pay = [];
  if (['together', 'dom', 'sid'].includes(st.view)) { st.who = st.view === 'together' ? 'all' : st.view; st.view = 'overview'; }
  st.planOpts = Object.assign({ efMonths: 3, buffer: 1000, hiApr: 8 }, st.planOpts || {});
  for (const c of [st.core, ...st.scenarios.map(s => s.core)]) { c.oneTimes = c.oneTimes || []; c.bonuses = c.bonuses || []; if (c.gap === undefined) c.gap = null; c.accounts = c.accounts || []; c.debts = c.debts || []; c.goals = c.goals || []; }
  return st;
}

/* core -> engine plan */
const catOf = (core, id) => core.cats.find(c => c.id === id) || core.cats[0] || { kind: 'spend', col: 0, name: '' };
function toPlan(core, horizon) {
  const ex = [];
  for (const it of core.items) { const d = +it.dom || 0, s = +it.sid || 0, t = d + s; ex.push({ id: it.id, name: it.name, amount: t, freq: 'monthly', cat: K2CAT[catOf(core, it.cat).kind] || 'living', domPct: t > 0 ? d / t * 100 : 50, shared: d > 0 && s > 0 }); }
  for (const o of core.oneTimes) ex.push({ id: o.id, name: o.name, amount: +o.amount || 0, freq: 'onetime', date: o.date, cat: 'living', domPct: +o.domPct || 0, shared: true });
  const cash = { dom: 0, sid: 0 }; let sav = 0, inv = 0;
  const toCash = (owner, v) => { if (owner === 'joint') { cash.dom += v / 2; cash.sid += v / 2; } else cash[owner] += v; };
  for (const a of core.accounts) for (const b of a.buckets) { const v = +b.balance || 0; if (b.kind === 'checking') toCash(a.owner, v); else if (b.kind === 'investment' || b.kind === 'crypto') inv += v; else sav += v; }
  for (const d of core.debts) if (d.kind === 'card-pif') toCash(d.owner, -(+d.balance || 0));
  return {
    people: Object.fromEntries(W2.map(w => [w, { name: core.people[w].name || (w === 'dom' ? 'Dom' : 'Sidney'), net: +core.people[w].net || 0, payAnchor: core.people[w].payday || START + '-01', raisePct: 0 }])),
    expenses: ex,
    goals: core.goals.map(g => ({ ...g, target: +g.target || 0, saved: +g.saved || 0, dom: +g.dom || 0, sid: +g.sid || 0, domSrc: 'new', sidSrc: 'new', ratePct: 0, type: 'custom' })),
    incomeEvents: core.bonuses.map(b => ({ ...b })),
    settings: { start: START, cash, savingsBal: sav, investBal: inv, inflationPct: 0, savingsRatePct: 0, investReturnPct: 0, horizon: horizon || 24 },
  };
}
const engineDebts = ds => ds.map(d => ({ id: d.id, name: d.name, type: d.kind === 'loan' ? 'loan' : 'credit', payInFull: d.kind === 'card-pif', balance: +d.balance || 0, apr: +d.apr || 0, payment: +d.payment || 0 }));
const leversOf = core => { const l = defaultLevers(); if (core.gap && core.gap.months > 0) { l[core.gap.who + 'Pause'] = +core.gap.months; l.pauseStart = Math.max(0, monthDiff(START, core.gap.start)); } return l; };
function payoff(d) {
  const B = +d.balance || 0, P = +d.payment || 0, r = (+d.apr || 0) / 1200;
  if (B <= 0) return 0;
  if (P <= 0 || P <= B * r) return Infinity;
  return r === 0 ? Math.ceil(B / P) : Math.ceil(-Math.log(1 - r * B / P) / Math.log(1 + r));
}
function totals(core) {
  const t = { have: 0, owe: 0, dom: { have: 0, owe: 0 }, sid: { have: 0, owe: 0 }, joint: { have: 0, owe: 0 } };
  for (const a of core.accounts) for (const b of a.buckets) { const v = +b.balance || 0; t.have += v; t[a.owner].have += v; }
  for (const d of core.debts) { const v = +d.balance || 0; t.owe += v; t[d.owner].owe += v; }
  return t;
}
/* per-category totals straight from items */
function byCat(core) {
  const out = {}; for (const c of core.cats) out[c.id] = { dom: 0, sid: 0 };
  for (const it of core.items) { const k = out[it.cat] ? it.cat : core.cats[0]?.id; if (!k) continue; out[k].dom += +it.dom || 0; out[k].sid += +it.sid || 0; }
  return out;
}

let S = null, KEY = null, SALT = null;
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pw, salt) {
  const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, KEY, te.encode(JSON.stringify(obj)));
  return { app: 'budgetcalc', locked: 1, salt: b64(SALT), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
async function unseal(blob, pw) {
  const salt = unb64(blob.salt), key = await deriveKey(pw, salt);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, key, unb64(blob.ct));
  return { data: JSON.parse(td.decode(pt)), key, salt };
}
let saveT, storageOK = true;
function persist(now) {
  clearTimeout(saveT);
  const run = async () => {
    if (KEY) { const blob = await seal(S); storageOK = lsSet(LS_LOCK, JSON.stringify(blob)); if (storageOK) lsDel(LS_KEY); }
    else { storageOK = lsSet(LS_KEY, JSON.stringify(S)); if (storageOK) lsDel(LS_LOCK); }
    if (storageOK) lsDel(LS_V1);
  };
  if (now) return run();
  saveT = setTimeout(run, 300);
}

/* ---------- bindings ---------- */
function resolve(path, root) {
  const parts = path.split('.'); let o = root || S.core;
  for (let i = 0; i < parts.length - 1; i++) { const k = parts[i]; o = Array.isArray(o) ? o.find(x => x.id === k) : o?.[k]; if (o == null) return [null, null]; }
  return [o, parts[parts.length - 1]];
}
function getB(path) {
  const [o, k] = resolve(path); if (!o) return '';
  if (k === 'domAmt') return (+o.amount || 0) * (+o.domPct || 0) / 100;
  if (k === 'sidAmt') return (+o.amount || 0) * (100 - (+o.domPct || 0)) / 100;
  return o[k];
}
function setB(path, v) {
  const [o, k] = resolve(path); if (!o) return;
  const amt = +o.amount || 0, clampP = x => Math.max(0, Math.min(100, x));
  if (k === 'domAmt') { if (amt > 0) o.domPct = clampP(v / amt * 100); return; }
  if (k === 'sidAmt') { if (amt > 0) o.domPct = clampP(100 - v / amt * 100); return; }
  o[k] = v;
}
const fmtIn = v => v === '' || v == null || !isFinite(v) ? '' : String(Math.round(v * 100) / 100);
function mIn(path, cls = '', aria = '') { return `<span class="mwrap"><input class="m num ${cls}" type="number" inputmode="decimal" step="any" data-b="${path}" data-k="n" aria-label="${esc(aria)}" value="${fmtIn(getB(path))}"></span>`; }
function tIn(path, cls = '', aria = '') { return `<input class="t ${cls}" type="text" data-b="${path}" data-k="t" aria-label="${esc(aria)}" value="${esc(getB(path))}">`; }
function dIn(path, aria = '') { return `<input type="date" data-b="${path}" data-k="t" aria-label="${esc(aria)}" value="${esc(getB(path))}">`; }
function sel(path, opts, aria = '') { const cur = getB(path); return `<span class="sel"><select data-b="${path}" data-k="t" aria-label="${esc(aria)}">${Object.entries(opts).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></span>`; }
function plainSel(id, opts, cur) { return `<span class="sel"><select id="${id}">${opts.map(([k, l]) => `<option value="${esc(k)}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></span>`; }
function syncInputs() {
  for (const el of $$('input[data-b]')) {
    if (el === document.activeElement || el.type === 'date') continue;
    const v = getB(el.dataset.b);
    el.value = el.dataset.k === 'n' ? fmtIn(v) : (v ?? '');
  }
}

/* ---------- context ---------- */
let X = null;
const nm = w => S.core.people[w].name || (w === 'dom' ? 'Dom' : 'Sidney');
const WHO = () => S.who === 'all' ? W2 : [S.who];
function compute() {
  const plan = toPlan(S.core, S.horizon);
  const sum = summarize(plan);
  const fc = forecast(plan, null, 60);
  const gp = gamePlan(plan, S.core.accounts, engineDebts(S.core.debts), { ...S.planOpts, startKey: START });
  X = { plan, sum, fc, gp, tot: totals(S.core), cat: byCat(S.core) };
  return X;
}
const v = n => `var(${n})`;
const ccol = c => v(COLORS[(c.col || 0) % COLORS.length]);

/* ---------- flow chart (user categories) ---------- */
function sankey() {
  const narrow = innerWidth < 640, W = narrow ? 400 : 820, nodeW = 12, lx = narrow ? 84 : 170, rx = W - (narrow ? 124 : 210);
  const core = S.core, P = X.sum.P;
  const right = core.cats.map(c => ({ k: c.id, label: c.name, col: ccol(c), per: X.cat[c.id] })).concat([
    { k: 'goals', label: 'Goals', col: v('--c-goals'), per: { dom: P.dom.goalsNew, sid: P.sid.goalsNew } },
    { k: 'left', label: 'Left over', col: v('--c-free'), per: { dom: Math.max(0, P.dom.remaining), sid: Math.max(0, P.sid.remaining) } }])
    .map(r => ({ ...r, v: r.per.dom + r.per.sid })).filter(r => r.v > 0.5);
  const left = W2.map(w => { const out = right.reduce((a, r) => a + r.per[w], 0); return { w, income: P[w].income, total: Math.max(out, P[w].income), short: Math.max(0, -P[w].remaining) }; });
  const total = left.reduce((a, l) => a + l.total, 0) || 1, H0 = narrow ? 300 : 380, sc = (H0 - 24) / total;
  let y = 0; for (const l of left) { l.y = y; l.h = l.total * sc; y += l.h + 24; }
  let ry = 0; for (const r of right) { r.y = ry; r.h = r.v * sc; ry += Math.max(r.h, narrow ? 26 : 30) + 6; }
  const H = Math.max(y - 24, ry - 6), lOff = Object.fromEntries(left.map(l => [l.w, l.y])), rOff = Object.fromEntries(right.map(r => [r.k, r.y])), mx = (lx + nodeW + rx) / 2;
  let g = '';
  for (const r of right) for (const w of W2) {
    const val = r.per[w]; if (!(val > 0.5)) continue;
    const h = val * sc, sy = lOff[w], ty = rOff[r.k]; lOff[w] += h; rOff[r.k] += h;
    g += `<path class="ribbon" d="M${lx + nodeW},${sy} C${mx},${sy} ${mx},${ty} ${rx},${ty} L${rx},${ty + h} C${mx},${ty + h} ${mx},${sy + h} ${lx + nodeW},${sy + h}Z" style="fill:${v('--' + w)};opacity:.5" data-tip="${esc(nm(w))} → ${esc(r.label)}: ${M(val)}/mo"/>`;
  }
  for (const l of left) {
    const ih = l.income * sc, cy = l.y + Math.min(l.h, ih) / 2;
    g += `<rect x="${lx}" y="${l.y}" width="${nodeW}" height="${ih}" rx="2" style="fill:${v('--' + l.w)}" data-tip="${esc(nm(l.w))} takes home ${M(l.income)}/mo"/>`;
    if (l.short > 0.5) g += `<rect x="${lx}" y="${l.y + ih}" width="${nodeW}" height="${l.short * sc}" rx="2" style="fill:var(--bad)" data-tip="${esc(nm(l.w))} is short ${M(l.short)}/mo"/><text x="${lx - 12}" y="${l.y + ih + l.short * sc / 2 + 4}" text-anchor="end" class="amt" style="fill:var(--bad)">short ${M0(l.short)}</text>`;
    g += `<text x="${lx - 12}" y="${cy - 2}" text-anchor="end" style="font-family:var(--font-head);font-size:${narrow ? 17 : 22}px;font-weight:600">${esc(nm(l.w))}</text><text x="${lx - 12}" y="${cy + (narrow ? 14 : 17)}" text-anchor="end" class="amt">${M0(l.income)}/mo</text>`;
  }
  for (const r of right) { const cy = r.y + Math.max(r.h, 1) / 2; g += `<rect x="${rx}" y="${r.y}" width="${nodeW}" height="${Math.max(r.h, 1.5)}" rx="2" style="fill:${r.col}" data-tip="${esc(r.label)}: ${M(r.v)}/mo"/><text x="${rx + nodeW + 10}" y="${cy - 2}" class="lab">${esc(r.label)}</text><text x="${rx + nodeW + 10}" y="${cy + 13}" class="amt">${M0(r.v)}</text>`; }
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 4}" role="img" aria-label="Where each paycheck goes each month">${g}</svg>`;
}
function waffle(w) {
  const P = X.sum.P[w];
  const parts = S.core.cats.map(c => [ccol(c), c.name, X.cat[c.id][w]]).concat([[v('--c-goals'), 'Goals', P.goalsNew], [v('--c-free'), 'Left over', Math.max(0, P.remaining)]]).filter(p => p[2] > 0.5);
  if (P.remaining < -0.5) parts.push([v('--bad'), 'Short', -P.remaining]);
  const base = Math.max(P.income, parts.reduce((a, p) => a + p[2], 0)) || 1, raw = parts.map(p => p[2] / base * 100), cells = raw.map(Math.floor);
  let rem = 100 - cells.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rem > 0) { cells[i]++; rem--; } });
  let sq = ''; parts.forEach((p, i) => { for (let j = 0; j < cells[i]; j++) sq += `<i style="background:${p[0]}" data-tip="${esc(p[1])}: ${M(p[2])}/mo"></i>`; });
  return `<div class="waffle-row"><div class="waffle" role="img" aria-label="Each square is one dollar of every hundred">${sq}</div><div class="key">${parts.map((p, i) => `<div><i style="background:${p[0]}"></i>${esc(p[1])}<b class="num">$${cells[i]} <span class="muted small">· ${M0(p[2])}/mo</span></b></div>`).join('')}</div></div>`;
}

function jar(pct, col, label) {
  const p = Math.max(0, Math.min(1, pct)), top = 122 - 98 * p, id = 'j' + uid();
  return `<svg viewBox="0 0 100 130" aria-hidden="true"><defs><clipPath id="${id}"><rect x="12" y="24" width="76" height="98" rx="16"/></clipPath></defs>
    <rect x="28" y="6" width="44" height="14" rx="3" style="fill:var(--surface2);stroke:var(--line)"/>
    <g clip-path="url(#${id})"><rect x="0" y="0" width="100" height="130" style="fill:var(--surface2)"/>
    <path d="M0 ${top} q12.5 -5 25 0 t25 0 t25 0 t25 0 V130 H0Z" style="fill:${v(col)};opacity:.85"/></g>
    <rect x="12" y="24" width="76" height="98" rx="16" style="fill:none;stroke:var(--muted);stroke-width:1.5"/>
    <rect x="20" y="34" width="5" height="40" rx="2.5" style="fill:var(--ink);opacity:.12"/>
    <text x="50" y="${p > .55 ? 80 : 70}" text-anchor="middle" style="font-size:19px;font-weight:500;fill:var(--ink)">${label}</text></svg>`;
}
function timeline(items) {
  if (!items.length) return '<p class="muted">Nothing to plot yet.</p>';
  const narrow = innerWidth < 640, W = narrow ? 440 : 820, lw = narrow ? 120 : 200, rowH = 34, top = 26;
  let last = START; for (const it of items) for (const k of [it.end, it.due]) if (k && k !== 'now' && k > last) last = k;
  const span = Math.max(12, Math.min(180, monthDiff(START, last) + 3)), xw = W - lw - 70, x = k => lw + (k === 'now' ? 0 : Math.min(span, monthDiff(START, k))) / span * xw;
  let g = '';
  const y0 = monthKey(new Date(+START.slice(0, 4) + 1, 0, 1));
  for (let k = y0; monthDiff(START, k) <= span; k = addMonths(k, 12)) g += `<line x1="${x(k)}" x2="${x(k)}" y1="${top - 6}" y2="${top + items.length * rowH}" style="stroke:var(--line)"/><text x="${x(k)}" y="${top - 12}" text-anchor="middle" class="amt">${k.slice(0, 4)}</text>`;
  items.forEach((it, i) => {
    const y = top + i * rowH + rowH / 2;
    g += `<text x="${lw - 12}" y="${y + 4}" text-anchor="end" class="lab">${esc(it.label)}</text>`;
    g += `<line x1="${lw}" x2="${lw + xw}" y1="${y}" y2="${y}" style="stroke:var(--line);stroke-dasharray:2 4"/>`;
    if (it.end) { const xe = Math.max(x(it.end), lw + 6); g += `<rect x="${lw}" y="${y - 7}" width="${xe - lw}" height="14" rx="7" style="fill:${v(it.col)};opacity:.85" data-tip="${esc(it.label)}: ${it.end === 'now' ? 'done now' : mName(it.end)}"/><text x="${xe + 8}" y="${y + 4}" class="amt" style="fill:${it.late ? 'var(--bad)' : 'var(--ink)'}">${it.end === 'now' ? 'now' : mName(it.end)}</text>`; }
    else g += `<text x="${lw + 6}" y="${y + 4}" class="amt" style="fill:var(--bad)">not reached in 15 years</text>`;
    if (it.due) g += `<path d="M${x(it.due)} ${y - 11} l6 6 l-6 6 l-6 -6z" style="fill:var(--bg);stroke:var(--ink);stroke-width:1.5" data-tip="Wanted by ${mName(it.due)}"/>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${top + items.length * rowH + 6}" role="img" aria-label="When each goal and debt finishes">${g}</svg>`;
}
const CHARTS = {};
function lineChart(id, labels, series) {
  const narrow = innerWidth < 640, W = narrow ? 440 : 820, H = narrow ? 230 : 280, l = 56, r = 14, t = 14, b = 28;
  const all = series.flatMap(s => s.values); let lo = Math.min(0, ...all), hi = Math.max(1, ...all);
  const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 4 || 1))) * ([1, 2, 2.5, 5, 10].find(m => (hi - lo) / 4 <= Math.pow(10, Math.floor(Math.log10((hi - lo) / 4 || 1))) * m) || 10);
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const X0 = i => l + i / Math.max(1, labels.length - 1) * (W - l - r), Y = val => t + (hi - val) / (hi - lo || 1) * (H - t - b);
  let g = '';
  for (let y = lo; y <= hi + 1e-6; y += step) g += `<line x1="${l}" x2="${W - r}" y1="${Y(y)}" y2="${Y(y)}" style="stroke:var(--line);${y === 0 ? '' : 'stroke-dasharray:2 4'}"/><text x="${l - 8}" y="${Y(y) + 4}" text-anchor="end" class="amt">${Math.abs(y) >= 1000 ? (y < 0 ? '−' : '') + '$' + Math.round(Math.abs(y) / 100) / 10 + 'k' : M0(y)}</text>`;
  const every = Math.ceil(labels.length / (narrow ? 4 : 7));
  labels.forEach((k, i) => { if (i % every === 0) g += `<text x="${X0(i)}" y="${H - 8}" text-anchor="middle" class="amt">${mName(k)}</text>`; });
  for (const s of series) {
    const pts = s.values.map((val, i) => `${X0(i)},${Y(val)}`).join(' L');
    if (s.fill) g += `<path d="M${X0(0)},${Y(0)} L${pts} L${X0(s.values.length - 1)},${Y(0)}Z" style="fill:${v(s.col)};opacity:.12"/>`;
    g += `<path d="M${pts}" style="fill:none;stroke:${v(s.col)};stroke-width:${s.w || 2.2};${s.dash ? 'stroke-dasharray:6 5' : ''}"/>`;
  }
  g += `<line class="cross" x1="0" x2="0" y1="${t}" y2="${H - b}" style="stroke:var(--muted);opacity:0"/>`;
  g += series.map((s, j) => `<circle class="dot dot${j}" r="4" cx="-10" cy="-10" opacity="0" style="fill:${v(s.col)}"/>`).join('');
  CHARTS[id] = { labels, series, X0, Y, l, r, W };
  const legend = series.map(s => `<span class="small" style="display:inline-flex;align-items:center;gap:6px;margin-right:16px"><i style="width:14px;height:${s.dash ? 0 : 3}px;border-top:${s.dash ? '2px dashed' : '0'} ${v(s.col)};background:${s.dash ? 'none' : v(s.col)};display:inline-block"></i>${esc(s.label)}</span>`).join('');
  return `<svg class="chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance over time">${g}<rect x="${l}" y="0" width="${W - l - r}" height="${H}" style="fill:transparent" class="hit"/></svg><div style="margin-top:8px">${legend}</div>`;
}
function wireLine(id) {
  const el = document.getElementById(id), c = CHARTS[id]; if (!el || !c) return;
  const move = ev => {
    const box = el.getBoundingClientRect(), px = (ev.clientX - box.left) / box.width * c.W;
    const i = Math.max(0, Math.min(c.labels.length - 1, Math.round((px - c.l) / (c.W - c.l - c.r) * (c.labels.length - 1))));
    const cx = c.X0(i); el.querySelector('.cross').setAttribute('x1', cx); el.querySelector('.cross').setAttribute('x2', cx); el.querySelector('.cross').style.opacity = 1;
    c.series.forEach((s, j) => { const d = el.querySelector('.dot' + j); d.setAttribute('cx', cx); d.setAttribute('cy', c.Y(s.values[i])); d.setAttribute('opacity', 1); });
    tip(`<b>${mName(c.labels[i])}</b><br>${c.series.map(s => `${esc(s.label)}: ${M0(s.values[i])}`).join('<br>')}`, ev);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerleave', () => { el.querySelector('.cross').style.opacity = 0; c.series.forEach((s, j) => el.querySelector('.dot' + j).setAttribute('opacity', 0)); tipOff(); });
}
function tip(html, ev) { const t = $('#tip'); if (!t) return; t.innerHTML = html; t.classList.add('on'); const x = Math.min(ev.clientX + 14, innerWidth - t.offsetWidth - 8); t.style.left = x + 'px'; t.style.top = Math.max(8, ev.clientY - t.offsetHeight - 12) + 'px'; }
function tipOff() { $('#tip')?.classList.remove('on'); }
document.addEventListener('pointermove', ev => { const el = ev.target.closest?.('[data-tip]'); if (el) tip(esc(el.dataset.tip), ev); else if (!ev.target.closest?.('svg[id]')) tipOff(); });


/* ---------- paychecks ---------- */
function paydayNear(w, dir) { // dir: 'last' (<= today) or 'next' (> today)
  const a = parseD(S.core.people[w].payday || TODAY), t = parseD(TODAY), diff = Math.round((t - a) / 864e5);
  const k = dir === 'last' ? Math.floor(diff / 14) : Math.floor(diff / 14) + 1;
  return fmtISO(new Date(a.getFullYear(), a.getMonth(), a.getDate() + k * 14));
}
function payStats(w) {
  const list = S.pay.filter(p => p.who === w && +p.amount > 0).sort((a, b) => a.date < b.date ? -1 : 1);
  const last6 = list.slice(-6), yr = TODAY.slice(0, 4);
  return { n: list.length, last: list[list.length - 1], avg: last6.length ? last6.reduce((a, p) => a + +p.amount, 0) / last6.length : 0, ytd: list.filter(p => p.date.slice(0, 4) === yr).reduce((a, p) => a + +p.amount, 0), ytdN: list.filter(p => p.date.slice(0, 4) === yr).length };
}
function payChart(ws) {
  const dated = S.pay.filter(p => p.date && ws.includes(p.who));
  if (!dated.length) return '<p class="muted">Log a paycheck and this starts filling in, month by month.</p>';
  let first = dated.reduce((m, p) => p.date.slice(0, 7) < m ? p.date.slice(0, 7) : m, START);
  if (monthDiff(first, START) > 17) first = addMonths(START, -17);
  const since = Object.fromEntries(ws.map(w => [w, S.pay.filter(p => p.who === w && p.date).reduce((m, p) => p.date.slice(0, 7) < m ? p.date.slice(0, 7) : m, '9999')]));
  const months = []; for (let k = first; k <= START; k = addMonths(k, 1)) months.push(k);
  const narrow = innerWidth < 640, W = narrow ? 420 : 820, H = 240, l = 56, b = 30, t = 12;
  const data = months.map(k => Object.fromEntries(ws.map(w => [w, {
    got: S.pay.filter(p => p.who === w && p.date && p.date.slice(0, 7) === k).reduce((a, p) => a + (+p.amount || 0), 0),
    exp: k >= since[w] ? paydaysInMonth(S.core.people[w].payday || TODAY, k).length * (+S.core.people[w].net || 0) : 0 }])));
  const hi = Math.max(1, ...data.flatMap(d => ws.flatMap(w => [d[w].got, d[w].exp]))) * 1.12;
  const gw = (W - l - 10) / Math.max(months.length, 4), bw = Math.min(30, (gw - 10) / ws.length), Y = x => t + (1 - x / hi) * (H - t - b);
  let g = '';
  for (let i = 0; i <= 4; i++) { const val = hi * i / 4; g += `<line x1="${l}" x2="${W - 10}" y1="${Y(val)}" y2="${Y(val)}" style="stroke:var(--line);${i ? 'stroke-dasharray:2 4' : ''}"/><text x="${l - 8}" y="${Y(val) + 4}" text-anchor="end" class="amt">${val >= 1000 ? '$' + Math.round(val / 100) / 10 + 'k' : M0(val)}</text>`; }
  months.forEach((k, i) => {
    const gx = l + i * gw + (gw - bw * ws.length) / 2;
    ws.forEach((w, j) => {
      const d = data[i][w], x = gx + j * bw;
      if (d.got > 0) g += `<rect x="${x + 1}" y="${Y(d.got)}" width="${bw - 2}" height="${Y(0) - Y(d.got)}" rx="2" style="fill:${v('--' + w)}" data-tip="${esc(nm(w))}, ${mName(k)}: got ${M(d.got)} · planned ${M(d.exp)}"/>`;
      if (d.exp > 0) g += `<line x1="${x - 1}" x2="${x + bw + 1}" y1="${Y(d.exp)}" y2="${Y(d.exp)}" style="stroke:var(--ink);stroke-width:2;stroke-dasharray:3 2" data-tip="${esc(nm(w))}, ${mName(k)}: planned ${M(d.exp)}"/>`;
    });
    if (!narrow || i % 2 === 0) g += `<text x="${l + i * gw + gw / 2}" y="${H - 9}" text-anchor="middle" class="amt">${mName(k).replace(' 20', " '")}${k === START ? ' (so far)' : ''}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Paychecks by month">${g}</svg><p class="small muted" style="margin-top:6px">Bars = what actually came in. Dashed line = what the budget expects (2 or 3 paychecks that month).</p>`;
}

/* ---------- shared bits ---------- */
function notesFor(ws) {
  const out = [], P = X.sum.P;
  for (const w of ws) {
    if (P[w].remaining < -0.5) out.push(['bad', `${esc(nm(w))} is short <b>${M(-P[w].remaining)}</b> a month.`]);
    const n = X.fc.firstNegative[w]; if (n) out.push(['bad', `${esc(nm(w))}'s checking would drop below $0 in ${mName(n.key)}.`]);
  }
  return out;
}
const notesHTML = arr => arr.length ? `<div class="notes">${arr.map(([c, t]) => `<div class="note ${c}">${t}</div>`).join('')}</div>` : '';
function acctCard(a) {
  return `<div class="acct"><div class="acct-h">${tIn(`accounts.${a.id}.name`, '', 'Account name')}<span style="width:110px;flex:none">${sel(`accounts.${a.id}.owner`, OWNERS(), 'Whose')}</span><button class="x-btn" data-a="delAcct" data-id="${a.id}" aria-label="Remove account">×</button></div>
    <table class="ledger"><tbody>${a.buckets.map(b => `<tr><td>${tIn(`accounts.${a.id}.buckets.${b.id}.name`, '', 'Bucket name')}</td><td style="width:32%">${sel(`accounts.${a.id}.buckets.${b.id}.kind`, BUCKET_KINDS, 'Kind')}</td><td style="width:32%">${mIn(`accounts.${a.id}.buckets.${b.id}.balance`, '', 'Balance')}</td><td class="x"><button class="x-btn" data-a="delBucket" data-id="${a.id}" data-v="${b.id}" aria-label="Remove">×</button></td></tr>`).join('')}</tbody>
    <tfoot><tr><td>${a.buckets.length < 6 ? `<button class="btn ghost" data-a="addBucket" data-id="${a.id}">+ bucket</button>` : '<span class="small muted">6 of 6</span>'}</td><td></td><td class="r num" data-out="acct:${a.id}"></td><td></td></tr></tfoot></table></div>`;
}
function debtRows(list) {
  return list.map(d => `<tr><td style="min-width:120px">${tIn(`debts.${d.id}.name`, '', 'Debt name')}</td><td style="min-width:100px">${sel(`debts.${d.id}.owner`, OWNERS(), 'Whose')}</td><td style="min-width:150px">${sel(`debts.${d.id}.kind`, DEBT_KINDS, 'Type')}</td><td style="min-width:95px">${mIn(`debts.${d.id}.balance`, '', 'Owed')}</td><td style="min-width:64px"><span class="mwrap pct"><input class="m num" type="number" step="any" data-b="debts.${d.id}.apr" data-k="n" aria-label="Interest rate" value="${fmtIn(d.apr)}"></span></td><td style="min-width:85px">${mIn(`debts.${d.id}.payment`, '', 'Monthly payment')}</td><td class="r small" data-out="debt:${d.id}"></td><td class="x"><button class="x-btn" data-a="delDebt" data-id="${d.id}" aria-label="Remove">×</button></td></tr>`).join('');
}
function fillAccounts() {
  for (const a of S.core.accounts) { const el = $(`[data-out="acct:${a.id}"]`); if (el) el.textContent = M(a.buckets.reduce((t, b) => t + (+b.balance || 0), 0)); }
  for (const d of S.core.debts) {
    const el = $(`[data-out="debt:${d.id}"]`); if (!el) continue;
    if (!(+d.balance > 0)) { el.innerHTML = '<span class="pos">—</span>'; continue; }
    if (d.kind === 'card-pif') { el.textContent = 'this month'; continue; }
    const n = payoff(d); el.innerHTML = n === Infinity ? `<span class="neg">${+d.payment ? 'payment < interest' : 'add a payment'}</span>` : mName(addMonths(START, n));
  }
}
function threeChecks(w) { const out = []; for (let m = 0; m < 24 && out.length < 2; m++) { const k = addMonths(START, m); if (paydaysInMonth(S.core.people[w].payday || START + '-01', k).length === 3) out.push(mName(k)); } return out.join(', ') || '—'; }
const seg = (act, opts, cur) => `<div class="seg">${opts.map(([val, l]) => `<button data-a="${act}" data-v="${val}" aria-pressed="${String(cur) === String(val)}">${esc(l)}</button>`).join('')}</div>`;

/* =================== VIEWS =================== */
const VIEWS = {};

/* ---- Overview ---- */
VIEWS.overview = {
  html() {
    const all = S.who === 'all', w = S.who;
    return `<div class="stack">
    <section class="card"><p class="lede" id="oLede"></p><div class="figs" id="oFigs"></div><div id="oNotes" style="margin-top:16px"></div></section>
    ${all ? `<section class="card"><div class="card-h"><h2>Where the money goes</h2><span class="small muted">a typical month · hover for amounts</span></div><div id="oFlow"></div>
      <details style="margin-top:14px"><summary>Monthly and yearly table</summary><div class="ledger-wrap" id="oTable" style="margin-top:10px"></div></details></section>`
      : `<section class="card"><div class="card-h"><h2>Every $100 ${esc(nm(w))} earns</h2><span class="small muted">one square = $1</span></div><div id="oWaffle"></div></section>`}
    <section class="card"><div class="card-h"><h2>The plan</h2><span class="small" id="pVerdict"></span></div>
      <div class="grid" style="gap:28px"><div><h3 style="margin-bottom:8px">Every month</h3><div id="pMonth"></div></div>${all ? '<div><h3 style="margin-bottom:8px">Right now, with cash you have</h3><div id="pNow"></div></div>' : ''}</div>
      ${all ? `<h3 style="margin:22px 0 6px">When you get there</h3><div id="pTimeline"></div>
      <details style="margin-top:12px"><summary>How the plan decides</summary><p class="small muted" style="margin-top:8px;max-width:75ch">Spare money each month goes, in order, to: one month of spending saved → each goal's on-time amount → debts above ${S.planOpts.hiApr}% → a ${S.planOpts.efMonths}-month emergency fund → debts above 4% → getting ahead on goals. Paid-off loan payments roll into the next item. No raises or investment growth assumed. Rule-of-thumb guide, not financial advice. Rules are in Settings.</p></details>` : ''}</section>
    <section class="card"><div class="card-h"><h2>Over time</h2>${seg('horizon', [[12, '1 yr'], [24, '2 yr'], [60, '5 yr']], S.horizon)}</div><div id="oLine"></div></section></div>`;
  },
  fill() {
    const { sum, gp, fc, tot } = X, all = S.who === 'all', w = S.who;
    if (all) {
      const H = sum.hh;
      $('#oLede').innerHTML = `Together you take home <b>${M0(H.income)}</b> a month. After everything in the budget, <b class="${H.remaining < 0 ? 'neg' : ''}">${M0(H.remaining)}</b> is left.`;
      $('#oFigs').innerHTML = [['Net worth', tot.have - tot.owe], ['Spending / mo', H.spend], ['Saving & investing / mo', H.savingsTotal], ['Take-home / yr', H.annualIncome]].map(([l, n]) => `<div class="fig"><span>${l}</span><b class="num ${n < 0 ? 'neg' : ''}">${M0(n)}</b></div>`).join('');
      $('#oFlow').innerHTML = sankey();
      const P = sum.P, row = (l, d, s) => `<tr><td>${l}</td><td class="r num">${M0(d)}</td><td class="r num">${M0(s)}</td><td class="r num">${M0(d + s)}</td><td class="r num">${M0((d + s) * 12)}</td></tr>`;
      $('#oTable').innerHTML = `<table class="ledger"><thead><tr><th></th><th>${esc(nm('dom'))}</th><th>${esc(nm('sid'))}</th><th>Month</th><th>Year</th></tr></thead><tbody>${row('Take-home', P.dom.income, P.sid.income)}${S.core.cats.map(c => row(esc(c.name), X.cat[c.id].dom, X.cat[c.id].sid)).join('')}${row('Goals', P.dom.goalsNew, P.sid.goalsNew)}${row('<b>Left over</b>', P.dom.remaining, P.sid.remaining)}</tbody></table>`;
    } else {
      const P = sum.P[w], ps = payStats(w);
      $('#oLede').innerHTML = `<span class="${w}">${esc(nm(w))}</span> takes home <b>${M0(P.income)}</b> a month. After everything, <b class="${P.remaining < 0 ? 'neg' : ''}">${M0(P.remaining)}</b> is left.`;
      $('#oFigs').innerHTML = [['2-paycheck month', P.twoCheck], ['3-paycheck month', P.threeCheck], ['Year (26 checks)', P.annualIncome], ['Net worth', tot[w].have - tot[w].owe]].map(([l, n]) => `<div class="fig"><span>${l}</span><b class="num">${M0(n)}</b></div>`).join('') + `<div class="fig"><span>Next 3-paycheck months</span><b style="font-size:1rem">${threeChecks(w)}</b></div>${ps.n ? `<div class="fig"><span>Avg of last ${Math.min(6, ps.n)} logged checks</span><b class="num">${M(ps.avg)}</b></div>` : ''}`;
      $('#oWaffle').innerHTML = waffle(w);
    }
    $('#oNotes').innerHTML = notesHTML(notesFor(WHO()));
    const need = all ? extraNeededForGoals(X.plan, S.core.accounts, engineDebts(S.core.debts), { ...S.planOpts, startKey: START }) : 0;
    $('#pVerdict').innerHTML = !all ? '<span class="muted">your share</span>' : need === 0 ? '<span class="pos">Every goal lands on time</span>' : need === Infinity ? '<span class="neg">Some goal dates can’t be reached</span>' : `<span class="neg">${M0(need)}/mo short of every goal on time</span>`;
    const fm = Object.entries(gp.firstMonth).filter(([, a]) => a > 0.5);
    const name = k => k === 'ef' ? 'Emergency fund' : k === 'free' ? 'Free to spend' : k.startsWith('debt:') ? 'Extra on ' + (S.core.debts.find(d => d.id === k.slice(5))?.name || 'debt') : (S.core.goals.find(g => g.id === k.slice(5))?.name || 'Goal');
    const share = all ? null : (w === 'dom' ? gp.domShare : 1 - gp.domShare);
    $('#pMonth').innerHTML = fm.length ? (all
      ? `<table class="ledger"><thead><tr><th></th><th>Total</th><th style="color:var(--dom)">${esc(nm('dom'))}</th><th style="color:var(--sid)">${esc(nm('sid'))}</th></tr></thead><tbody>${fm.map(([k, a]) => `<tr><td>${esc(name(k))}</td><td class="r num">${M0(a)}</td><td class="r num">${M0(a * gp.domShare)}</td><td class="r num">${M0(a * (1 - gp.domShare))}</td></tr>`).join('')}</tbody></table><p class="small muted" style="margin-top:8px">Out of ${M0(gp.pool)} a month free after spending and loan payments (instead of the savings lines in the budget).</p>`
      : `<table class="ledger"><tbody>${fm.map(([k, a]) => `<tr><td>${esc(name(k))}</td><td class="r num">${M0(a * share)}</td></tr>`).join('')}</tbody></table>`) : '<p class="neg">Nothing is free each month yet.</p>';
    if (all) {
      $('#pNow').innerHTML = gp.liquid === 0 ? '<p class="muted">Add balances on the Accounts tab and this fills in.</p>' : (gp.lumps.length ? `<table class="ledger"><tbody>${gp.lumps.map(l => `<tr><td>${esc(l.text)}</td><td class="r num">${M0(l.amt)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing to move.</p>') + `<p class="small muted" style="margin-top:8px">Keeps ${M0(S.planOpts.buffer)} in checking. Stocks and crypto aren’t touched.</p>`;
      const items = [{ label: 'Emergency fund', end: gp.efFullAt, col: '--c-savings' }];
      for (const d of gp.debts) items.push({ label: d.name, end: d.done, col: '--c-debt' });
      gp.goals.forEach((g, i) => items.push({ label: g.name, end: g.done, due: g.due, late: !g.onTime, col: GOALCOL[i % GOALCOL.length] }));
      items.sort((a, b) => (a.end === 'now' ? '0' : a.end || '9') < (b.end === 'now' ? '0' : b.end || '9') ? -1 : 1);
      $('#pTimeline').innerHTML = timeline(items) + '<p class="small muted">◆ = the date you want it by</p>';
    }
    const rows = fc.rows.slice(0, S.horizon);
    const series = all ? [{ label: 'Everything you have', col: '--acc', values: rows.map(r => r.total), fill: true, w: 2.6 }, { label: nm('dom') + ' checking', col: '--dom', values: rows.map(r => r.dom.cash), w: 1.5 }, { label: nm('sid') + ' checking', col: '--sid', values: rows.map(r => r.sid.cash), w: 1.5 }]
      : [{ label: nm(w) + ' checking', col: '--' + w, values: rows.map(r => r[w].cash), fill: true, w: 2.6 }];
    $('#oLine').innerHTML = lineChart('lnO', rows.map(r => r.key), series) + '<p class="small muted" style="margin-top:6px">Starts from your account balances and lands each real payday. No growth assumed.</p>';
    wireLine('lnO');
  },
};

/* ---- Budget ---- */
VIEWS.budget = {
  html() {
    const c = S.core, all = S.who === 'all', ws = WHO();
    const catOpts = Object.fromEntries(c.cats.map(x => [x.id, x.name]));
    const visible = it => all || (+it[S.who] > 0) || (!(+it.dom) && !(+it.sid));
    const cols = all ? 6 : 5;
    const pay = `<section class="card"><div class="card-h"><h2>Pay</h2><span class="small muted">every two weeks, after tax</span></div><div class="fields">${ws.map(w => `
      <label class="field"><span style="color:var(--${w})">${esc(nm(w))} · name</span>${tIn(`people.${w}.name`, '', 'Name')}</label>
      <label class="field"><span>${esc(nm(w))} · each paycheck</span>${mIn(`people.${w}.net`, w, 'Paycheck')}</label>
      <label class="field"><span>${esc(nm(w))} · a recent payday</span>${dIn(`people.${w}.payday`, 'Payday')}</label>`).join('')}</div></section>`;
    const body = c.cats.map(cat => `
      <tr class="cat-row"><td colspan="${cols}"><div class="cat-h">
        <button class="cdot" style="background:${ccol(cat)}" data-a="catColor" data-id="${cat.id}" aria-label="Change color" title="Change color"></button>
        ${tIn(`cats.${cat.id}.name`, 'cat-name', 'Category name')}
        <span class="cat-kind">${sel(`cats.${cat.id}.kind`, KINDS, 'Counts as')}</span>
        <span class="num cat-tot" data-out="cat:${cat.id}"></span>
        <button class="x-btn" data-a="delCat" data-id="${cat.id}" aria-label="Delete category">×</button></div></td></tr>
      ${c.items.filter(it => it.cat === cat.id && visible(it)).map(it => `<tr>
        <td style="min-width:130px">${tIn(`items.${it.id}.name`, '', 'Name')}</td>
        <td class="move-col" style="width:120px">${sel(`items.${it.id}.cat`, catOpts, 'Category')}</td>
        ${ws.map(w => `<td style="width:110px;min-width:84px">${mIn(`items.${it.id}.${w}`, w, nm(w) + ' pays')}</td>`).join('')}
        ${all ? `<td class="r num tot-col" data-out="it:${it.id}" style="width:90px"></td>` : ''}
        <td class="x"><button class="x-btn" data-a="delItem" data-id="${it.id}" aria-label="Remove">×</button></td></tr>`).join('')}
      <tr class="add-row"><td colspan="${cols}"><button class="btn ghost" data-a="addItem" data-id="${cat.id}">+ add to ${esc(cat.name)}</button></td></tr>`).join('');
    return `<div class="stack">${pay}
    <section class="card"><div class="card-h"><h2>${all ? 'The budget' : esc(nm(S.who)) + '’s budget'}</h2><div class="row">${all ? '<button class="btn" data-a="resplit" data-v="50">Re-split shared items evenly</button><button class="btn" data-a="resplit" data-v="inc">…by income</button>' : ''}<button class="btn" data-a="addCat">+ Category</button></div></div>
      <div class="ledger-wrap"><table class="ledger budget"><thead><tr><th>What</th><th class="move-col" style="text-align:left">Category</th>${ws.map(w => `<th style="color:var(--${w})">${esc(nm(w))}</th>`).join('')}${all ? '<th class="tot-col">Total</th>' : ''}<th></th></tr></thead>
      <tbody>${body}</tbody>
      <tfoot>
        <tr><td>Goals <button class="btn ghost small" data-a="nav" data-v="goals">edit</button></td><td class="move-col"></td>${ws.map(w => `<td class="r num" data-out="goals:${w}"></td>`).join('')}${all ? '<td class="r num tot-col" data-out="goals:all"></td>' : ''}<td></td></tr>
        <tr><td>Take-home</td><td class="move-col"></td>${ws.map(w => `<td class="r num" data-out="inc:${w}"></td>`).join('')}${all ? '<td class="r num tot-col" data-out="inc:all"></td>' : ''}<td></td></tr>
        <tr class="left-row"><td><b>Left over</b></td><td class="move-col"></td>${ws.map(w => `<td class="r num" data-out="left:${w}"></td>`).join('')}${all ? '<td class="r num tot-col" data-out="left:all"></td>' : ''}<td></td></tr>
      </tfoot></table></div>
      <p class="small muted" style="margin-top:12px">Type what each person pays. “Counts as” decides how the plan treats a category: spending, loan payments, savings, or investing.</p>
      <div id="bNotes" style="margin-top:12px"></div></section></div>`;
  },
  fill() {
    const P = X.sum.P, set = (k, n, bold) => { const el = $(`[data-out="${k}"]`); if (el) el.innerHTML = `<span class="${n < -0.5 ? 'neg' : ''}">${bold ? '<b>' : ''}${M(n)}${bold ? '</b>' : ''}</span>`; };
    for (const it of S.core.items) set('it:' + it.id, (+it.dom || 0) + (+it.sid || 0));
    for (const c of S.core.cats) { const t = X.cat[c.id], el = $(`[data-out="cat:${c.id}"]`); if (el) el.textContent = M(S.who === 'all' ? t.dom + t.sid : t[S.who]) + '/mo'; }
    for (const w of W2) { set('goals:' + w, P[w].goalsNew); set('inc:' + w, P[w].income); set('left:' + w, P[w].remaining, true); }
    set('goals:all', P.dom.goalsNew + P.sid.goalsNew); set('inc:all', X.sum.hh.income); set('left:all', X.sum.hh.remaining, true);
    $('#bNotes').innerHTML = notesHTML(notesFor(WHO()).slice(0, 2));
  },
};

/* ---- Paychecks ---- */
VIEWS.pay = {
  html() {
    const ws = WHO(), list = S.pay.filter(p => ws.includes(p.who)).sort((a, b) => a.date < b.date ? 1 : -1);
    return `<div class="stack">
    <section class="card"><div class="card-h"><h2>Paychecks</h2><span class="small muted">log what actually hit your account</span></div>
      <div class="grid" style="gap:16px">${ws.map(w => `<div class="paybox" style="border-top-color:var(--${w})" id="pb-${w}"></div>`).join('')}</div></section>
    <section class="card"><div class="card-h"><h2>By month</h2></div><div id="payChart"></div></section>
    <section class="card"><div class="card-h"><h2>Log</h2><button class="btn" data-a="addPay">+ Add a paycheck</button></div>
      <div class="ledger-wrap"><table class="ledger"><thead><tr><th>Date</th>${S.who === 'all' ? '<th style="text-align:left">Who</th>' : ''}<th>Amount</th><th style="text-align:left">Note</th><th></th></tr></thead><tbody>
      ${list.map(p => `<tr><td style="width:160px"><input type="date" data-pay="${p.id}" data-f="date" value="${esc(p.date)}" aria-label="Date"></td>${S.who === 'all' ? `<td style="width:120px"><span class="sel"><select data-pay="${p.id}" data-f="who" aria-label="Who">${W2.map(w => `<option value="${w}" ${p.who === w ? 'selected' : ''}>${esc(nm(w))}</option>`).join('')}</select></span></td>` : ''}<td style="width:130px"><span class="mwrap"><input class="m num ${p.who}" type="number" step="any" data-pay="${p.id}" data-f="amount" value="${fmtIn(p.amount)}" aria-label="Amount"></span></td><td><input class="t" data-pay="${p.id}" data-f="note" value="${esc(p.note || '')}" placeholder="overtime, bonus…" aria-label="Note"></td><td class="x"><button class="x-btn" data-a="delPay" data-id="${p.id}" aria-label="Remove">×</button></td></tr>`).join('') || `<tr><td colspan="5" class="muted small">Nothing logged yet. Use “Log it” above after each payday.</td></tr>`}
      </tbody></table></div></section></div>`;
  },
  fill() {
    for (const w of WHO()) {
      const el = $('#pb-' + w); if (!el) continue;
      const st = payStats(w), last = paydayNear(w, 'last'), next = paydayNear(w, 'next'), net = +S.core.people[w].net || 0;
      const logged = S.pay.some(p => p.who === w && p.date === last);
      const diff = st.n ? st.avg - net : 0;
      el.innerHTML = `<h3 style="color:var(--${w})">${esc(nm(w))}</h3>
        <div class="figs" style="margin-top:10px">
          <div class="fig"><span>Budget assumes</span><b class="num">${M(net)}</b></div>
          <div class="fig"><span>Avg of last ${Math.min(6, st.n) || 0}</span><b class="num">${st.n ? M(st.avg) : '—'}</b>${st.n ? `<span class="${diff < -0.5 ? 'neg' : diff > 0.5 ? 'pos' : 'muted'}">${Math.abs(diff) < 0.5 ? 'on target' : (diff > 0 ? '+' : '−') + M(Math.abs(diff)).replace('−', '') + ' vs budget'}</span>` : ''}</div>
          <div class="fig"><span>${TODAY.slice(0, 4)} so far</span><b class="num">${M0(st.ytd)}</b><span class="muted">${st.ytdN} check${st.ytdN === 1 ? '' : 's'}</span></div></div>
        <div class="row" style="margin-top:14px">${logged ? `<span class="small muted">Next payday ${dName(next)}</span>` : `<button class="btn acc" data-a="logPay" data-v="${w}" data-id="${last}">Log ${dName(last).replace(/, \d{4}$/, '')} · ${M(net)}</button>`}
        ${st.n && Math.abs(diff) >= 0.5 ? `<button class="btn" data-a="useAvg" data-v="${w}">Use ${M(st.avg)} in the budget</button>` : ''}</div>`;
    }
    $('#payChart').innerHTML = payChart(WHO());
  },
};

/* ---- Goals ---- */
VIEWS.goals = {
  html() {
    const gs = S.core.goals;
    return `<div class="stack">
    <section class="card"><div class="card-h"><h2>Goals</h2><div class="row" style="flex-wrap:nowrap"><span style="width:200px">${plainSel('newGoal', GOAL_TYPES.map((g, i) => [String(i), g[0]]), '0')}</span><button class="btn acc" data-a="addGoal">Add</button></div></div><div class="jars" id="gJars"></div></section>
    ${gs.map(g => `<section class="card"><div class="row" style="flex-wrap:nowrap">${tIn(`goals.${g.id}.name`, 'goal-name', 'Goal name')}<button class="x-btn" data-a="delGoal" data-id="${g.id}" aria-label="Delete goal">×</button></div>
      <div class="fields" style="margin-top:10px">
        <label class="field"><span>Goal</span>${mIn(`goals.${g.id}.target`, '', 'Goal amount')}</label>
        <label class="field"><span>Saved so far</span>${mIn(`goals.${g.id}.saved`, '', 'Saved so far')}</label>
        <label class="field"><span>Want it by</span>${dIn(`goals.${g.id}.targetDate`, 'Want it by')}</label>
        ${WHO().map(w => `<label class="field"><span style="color:var(--${w})">${esc(nm(w))} / month</span>${mIn(`goals.${g.id}.${w}`, w, nm(w) + ' per month')}</label>`).join('')}</div>
      <p class="status" data-status="${g.id}"></p>
      <div class="row" style="margin-top:10px"><button class="btn" data-a="fund" data-id="${g.id}" data-v="50">Fund on time, split evenly</button><button class="btn" data-a="fund" data-id="${g.id}" data-v="inc">Fund on time, by income</button></div></section>`).join('')}</div>`;
  },
  fill() {
    $('#gJars').innerHTML = X.plan.goals.length ? X.plan.goals.map((g, i) => { const st = goalStatus(g, START); return `<div class="jar">${jar(st.pct / 100, GOALCOL[i % GOALCOL.length], Math.round(st.pct) + '%')}<b>${esc(g.name)}</b><span>${M0(g.saved)} of ${M0(g.target)}<br>${st.months === 0 ? 'done' : st.eta ? 'full ' + mName(st.eta) : 'no money going in'}</span></div>`; }).join('') : '<p class="muted">Add your first goal.</p>';
    for (const g of X.plan.goals) {
      const el = $(`[data-status="${g.id}"]`); if (!el) continue;
      const st = goalStatus(g, START), due = monthKey(parseD(g.targetDate));
      if (st.remaining <= 0) { el.innerHTML = '<span class="pos">Fully funded.</span>'; continue; }
      const need = `To have it by ${mName(due)}: <b>${M(st.required)}</b>/mo together.`;
      if (!st.combined) { el.innerHTML = `${M0(st.remaining)} to go. ${need}`; continue; }
      const late = monthDiff(due, st.eta);
      el.innerHTML = `${M(st.combined)}/mo gets you there in <b>${mName(st.eta)}</b>${late > 0 ? ` — <span class="neg">${late} mo late</span>. ${need}` : late < 0 ? `, ${-late} mo early.` : ', right on time.'}`;
    }
  },
};

/* ---- Accounts ---- */
VIEWS.accounts = {
  html() {
    const owners = S.who === 'all' ? ['dom', 'sid', 'joint'] : [S.who];
    const ds = S.core.debts.filter(d => owners.includes(d.owner)), as = S.core.accounts.filter(a => owners.includes(a.owner));
    return `<div class="stack">
    <section class="card"><div class="figs" id="aFigs" style="margin-top:0"></div></section>
    <section class="card"><div class="card-h"><h2>Accounts</h2><button class="btn" data-a="addAcct">+ Account</button></div>
      ${owners.map(o => { const list = as.filter(a => a.owner === o); return list.length ? `${S.who === 'all' ? `<h3 style="margin:6px 0 10px;color:${o === 'joint' ? 'var(--ink)' : `var(--${o})`}">${esc(OWNERS()[o])}</h3>` : ''}<div class="accts" style="margin-bottom:18px">${list.map(acctCard).join('')}</div>` : ''; }).join('') || '<p class="muted">No accounts yet.</p>'}</section>
    <section class="card"><div class="card-h"><h2>Cards & loans</h2><button class="btn" data-a="addDebt">+ Card or loan</button></div>
      <div class="ledger-wrap"><table class="ledger"><thead><tr><th>What</th><th style="text-align:left">Whose</th><th style="text-align:left">Type</th><th>Owed</th><th>Rate</th><th>Monthly</th><th>Paid off</th><th></th></tr></thead><tbody>${debtRows(ds) || '<tr><td colspan="8" class="muted small">Nothing owed.</td></tr>'}</tbody></table></div>
      <p class="small muted" style="margin-top:10px">Monthly payments here are for payoff dates. The budget’s loan lines are what count against your month.</p></section></div>`;
  },
  fill() {
    const t = X.tot, k = S.who === 'all' ? t : t[S.who], have = S.who === 'all' ? t.have : k.have, owe = S.who === 'all' ? t.owe : k.owe;
    $('#aFigs').innerHTML = `<div class="fig"><span>What ${S.who === 'all' ? 'you have' : esc(nm(S.who)) + ' has'}</span><b class="num">${M(have)}</b></div><div class="fig"><span>Owed</span><b class="num ${owe > 0 ? 'neg' : ''}">${M(owe)}</b></div><div class="fig"><span>Net worth</span><b class="num ${have - owe < 0 ? 'neg' : 'pos'}">${M(have - owe)}</b></div>`;
    fillAccounts();
  },
};

/* ---- What if ---- */
const CHANGES = [['amount', 'Change what something costs'], ['add', 'Add something new'], ['remove', 'Drop something'], ['pct', 'A whole category goes up or down'], ['pay', 'A paycheck changes'], ['gap', 'Someone goes without pay'], ['goal', 'Change goal contributions'], ['onetime', 'A one-time expense'], ['bonus', 'A bonus or extra check']];
function changeFields(t, core) {
  const P = core.people, items = core.items.map(i => [i.id, `${i.name} (${M0((+i.dom || 0) + (+i.sid || 0))})`]);
  const who = () => `<label class="field"><span>Who</span>${plainSel('c_who', [['dom', P.dom.name], ['sid', P.sid.name]], 'dom')}</label>`;
  const m = (id, l, val = '') => `<label class="field"><span>${esc(l)}</span><span class="mwrap"><input class="m num" type="number" step="any" id="${id}" value="${val}"></span></label>`;
  const nx = addMonths(START, 1);
  return {
    amount: `<label class="field"><span>Which</span>${plainSel('c_item', items)}</label>${m('c_dom', P.dom.name + ' pays')}${m('c_sid', P.sid.name + ' pays')}`,
    add: `<label class="field"><span>Category</span>${plainSel('c_cat', core.cats.map(c => [c.id, c.name]))}</label><label class="field"><span>Name</span><input class="t" id="c_name" value="New"></label>${m('c_dom', P.dom.name + ' pays')}${m('c_sid', P.sid.name + ' pays')}`,
    remove: `<label class="field"><span>Which</span>${plainSel('c_item', items)}</label>`,
    pct: `<label class="field"><span>Category</span>${plainSel('c_cat', core.cats.map(c => [c.id, c.name]))}</label><label class="field"><span>Change</span><span class="mwrap pct"><input class="m num" type="number" id="c_pct" value="10"></span></label>`,
    pay: `${who()}${m('c_amt', 'New paycheck')}`,
    gap: `${who()}<label class="field"><span>Starting</span><input type="month" id="c_month" value="${nx}"></label><label class="field"><span>Months</span><input class="m num" type="number" id="c_n" value="3"></label>`,
    goal: `<label class="field"><span>Goal</span>${plainSel('c_goal', core.goals.map(g => [g.id, g.name]))}</label>${m('c_dom', P.dom.name + ' / mo', 200)}${m('c_sid', P.sid.name + ' / mo', 200)}`,
    onetime: `<label class="field"><span>What</span><input class="t" id="c_name" value="Trip"></label>${m('c_dom', P.dom.name + ' pays', 750)}${m('c_sid', P.sid.name + ' pays', 750)}<label class="field"><span>When</span><input type="date" id="c_date" value="${nx}-15"></label>`,
    bonus: `${who()}${m('c_amt', 'After tax', 1000)}<label class="field"><span>When</span><input type="date" id="c_date" value="${nx}-15"></label>`,
  }[t] || '';
}
function applyChange(core) {
  const t = $('#c_type').value, val = id => $('#' + id)?.value ?? '', num = id => { const x = parseFloat(val(id)); return isFinite(x) ? x : NaN; };
  const item = () => core.items.find(x => x.id === val('c_item'));
  switch (t) {
    case 'amount': { const it = item(); if (!it) return 'Pick something.'; if (isNaN(num('c_dom')) && isNaN(num('c_sid'))) return 'Type at least one amount.'; if (!isNaN(num('c_dom'))) it.dom = num('c_dom'); if (!isNaN(num('c_sid'))) it.sid = num('c_sid'); return; }
    case 'add': core.items.push({ id: uid(), name: val('c_name') || 'New', cat: val('c_cat'), dom: num('c_dom') || 0, sid: num('c_sid') || 0 }); return;
    case 'remove': { const id = val('c_item'); core.items = core.items.filter(x => x.id !== id); return; }
    case 'pct': { const p = num('c_pct'); if (isNaN(p)) return 'Type a percent.'; core.items.filter(i => i.cat === val('c_cat')).forEach(i => { i.dom = r2(i.dom * (1 + p / 100)); i.sid = r2(i.sid * (1 + p / 100)); }); return; }
    case 'pay': { if (!(num('c_amt') >= 0)) return 'Type the new paycheck.'; core.people[val('c_who')].net = num('c_amt'); return; }
    case 'gap': { const n = Math.round(num('c_n')); if (!(n > 0) || !val('c_month')) return 'Pick a month and how long.'; core.gap = { who: val('c_who'), start: val('c_month'), months: n }; return; }
    case 'goal': { const g = core.goals.find(x => x.id === val('c_goal')); if (!g) return 'Add a goal first.'; g.dom = num('c_dom') || 0; g.sid = num('c_sid') || 0; return; }
    case 'onetime': { const d = num('c_dom') || 0, s = num('c_sid') || 0; if (!val('c_date') || d + s <= 0) return 'Type amounts and a date.'; core.oneTimes.push({ id: uid(), name: val('c_name') || 'One-time', amount: d + s, date: val('c_date'), domPct: d / (d + s) * 100 }); return; }
    case 'bonus': { if (isNaN(num('c_amt')) || !val('c_date')) return 'Type an amount and date.'; core.bonuses.push({ id: uid(), name: 'Bonus', who: val('c_who'), amount: num('c_amt'), date: val('c_date') }); return; }
  }
}
function coreDiff(sc) {
  const b = S.core, s = sc.core, out = [], add = (t, u) => out.push({ t, u });
  for (const w of W2) if (+s.people[w].net !== +b.people[w].net) add(`${nm(w)}’s paycheck ${M(b.people[w].net)} → ${M(s.people[w].net)}`, c => c.people[w].net = b.people[w].net);
  for (const x of s.items) {
    const y = b.items.find(z => z.id === x.id);
    if (!y) { add(`Added ${x.name}: ${M((+x.dom || 0) + (+x.sid || 0))}/mo`, c => c.items = c.items.filter(z => z.id !== x.id)); continue; }
    const parts = W2.filter(w => Math.abs((+x[w] || 0) - (+y[w] || 0)) > 0.005).map(w => `${nm(w)} ${M(+y[w] || 0)} → ${M(+x[w] || 0)}`);
    if (parts.length) add(`${x.name}: ${parts.join(', ')}`, c => { const z = c.items.find(q => q.id === x.id); z.dom = y.dom; z.sid = y.sid; });
  }
  for (const y of b.items) if (!s.items.some(z => z.id === y.id)) add(`Dropped ${y.name}`, c => c.items.push(clone(y)));
  for (const g of s.goals) { const y = b.goals.find(z => z.id === g.id); if (!y) continue; for (const w of W2) if (+g[w] !== +y[w]) add(`${nm(w)} → ${g.name}: ${M(y[w])} → ${M(g[w])}/mo`, c => c.goals.find(z => z.id === g.id)[w] = y[w]); }
  for (const o of s.oneTimes) add(`${o.name}: ${M(o.amount)} in ${mName(o.date.slice(0, 7))}`, c => c.oneTimes = c.oneTimes.filter(z => z.id !== o.id));
  for (const o of s.bonuses) add(`Bonus for ${nm(o.who)}: ${M(o.amount)} in ${mName(o.date.slice(0, 7))}`, c => c.bonuses = c.bonuses.filter(z => z.id !== o.id));
  if (s.gap) add(`${nm(s.gap.who)} without pay for ${s.gap.months} mo from ${mName(s.gap.start)}`, c => c.gap = null);
  return out;
}
let DIFF = [];
VIEWS.whatif = {
  html() {
    const sc = S.scenarios.find(x => x.id === S.scenId);
    return `<div class="stack">
    <section class="card"><div class="card-h"><h2>What if…</h2></div>
      <div class="pills">${S.scenarios.map(x => `<button class="pill" data-a="pickScen" data-id="${x.id}" aria-pressed="${x.id === S.scenId}">${esc(x.name)}</button>`).join('')}<button class="btn acc" data-a="newScen">+ New</button></div>
      ${sc ? `<div class="row" style="margin-top:18px;flex-wrap:nowrap"><input class="t goal-name" data-scen-name="${sc.id}" value="${esc(sc.name)}" aria-label="Scenario name"><button class="btn" data-a="adoptScen" data-id="${sc.id}">Make this our budget</button><button class="btn danger" data-a="delScen" data-id="${sc.id}">Delete</button></div>
      <div class="fields" style="margin-top:16px;align-items:end"><label class="field"><span>Change</span>${plainSel('c_type', CHANGES, 'amount')}</label><span id="c_fields" style="display:contents">${changeFields('amount', sc.core)}</span><button class="btn acc" data-a="apply" style="justify-self:start">Apply</button></div>
      <div id="sDiff" style="margin-top:18px"></div>` : '<p class="muted" style="margin-top:14px">A what-if is a copy of your budget. Change it freely; your real numbers stay put.</p>'}</section>
    ${sc ? `<section class="card"><div class="card-h"><h2>Before → after</h2>${seg('horizon', [[12, '1 yr'], [24, '2 yr'], [60, '5 yr']], S.horizon)}</div><div class="cmp" id="sCmp"></div><div id="sLine" style="margin-top:20px"></div><div id="sGoals" style="margin-top:16px"></div><div id="sNotes" style="margin-top:14px"></div></section>` : ''}</div>`;
  },
  fill() {
    const sc = S.scenarios.find(x => x.id === S.scenId); if (!sc) return;
    DIFF = coreDiff(sc);
    $('#sDiff').innerHTML = DIFF.length ? `<table class="ledger"><tbody>${DIFF.map((d, i) => `<tr><td>${esc(d.t)}</td><td class="x" style="width:70px"><button class="btn ghost" data-a="undo" data-v="${i}">undo</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">No changes yet.</p>';
    const c = compare(toPlan(S.core, S.horizon), { plan: toPlan(sc.core, S.horizon), levers: leversOf(sc.core) });
    const n = Math.min(S.horizon, c.fa.rows.length);
    const cell = (l, x, y) => { const d = y - x; return `<div><span>${l}</span><b class="num">${M0(y)}</b><em class="${d < -0.5 ? 'neg' : d > 0.5 ? 'pos' : 'muted'}">${Math.abs(d) < 0.5 ? 'same' : (d > 0 ? '+' : '−') + M0(Math.abs(d))}</em></div>`; };
    $('#sCmp').innerHTML = cell('Left over / month', c.A.hh.remaining, c.B.hh.remaining) + cell(nm('dom') + ' left / month', c.A.P.dom.remaining, c.B.P.dom.remaining) + cell(nm('sid') + ' left / month', c.A.P.sid.remaining, c.B.P.sid.remaining) + cell('Left over / year', c.A.hh.remaining * 12, c.B.hh.remaining * 12) + cell(`Everything you have in ${n / 12} yr`, c.fa.rows[n - 1].total, c.fb.rows[n - 1].total);
    const rows = c.fa.rows.slice(0, n);
    $('#sLine').innerHTML = lineChart('lnS', rows.map(r => r.key), [{ label: 'Now', col: '--muted', values: rows.map(r => r.total), dash: true }, { label: sc.name, col: '--acc', values: c.fb.rows.slice(0, n).map(r => r.total), fill: true, w: 2.6 }]);
    wireLine('lnS');
    const gl = c.goals.filter(g => g.existsInBase);
    $('#sGoals').innerHTML = gl.length ? `<table class="ledger"><thead><tr><th>Goal done</th><th>Now</th><th>What if</th><th></th></tr></thead><tbody>${gl.map(g => `<tr><td>${esc(g.name)}</td><td class="r">${g.base ? mName(g.base) : '—'}</td><td class="r">${g.scen ? mName(g.scen) : '—'}</td><td class="r ${g.diff > 0 ? 'neg' : g.diff < 0 ? 'pos' : 'muted'}">${g.diff == null ? '' : g.diff === 0 ? 'same' : g.diff > 0 ? g.diff + ' mo later' : -g.diff + ' mo sooner'}</td></tr>`).join('')}</tbody></table>` : '';
    const nt = []; for (const w of W2) { if (c.B.P[w].remaining < -0.5) nt.push(['bad', `${esc(nm(w))} would be short ${M(-c.B.P[w].remaining)}/mo.`]); const f = c.fb.firstNegative[w]; if (f) nt.push(['bad', `${esc(nm(w))}'s checking drops below $0 in ${mName(f.key)}.`]); }
    $('#sNotes').innerHTML = notesHTML(nt);
  },
};

VIEWS.settings = {
  html() {
    const pal = lsGet(LS_PAL) || 'french', th = lsGet(LS_THEME) || 'dark';
    return `<div class="stack">
    <section class="card"><div class="card-h"><h2>Password</h2><span class="small ${KEY ? 'pos' : 'muted'}">${KEY ? 'On' : 'Off'}</span></div>
      ${KEY ? `<p class="small muted" style="max-width:70ch">Your numbers are encrypted on this device. Locks after 15 minutes idle.</p><div class="row" style="margin-top:12px"><button class="btn" data-a="lock">Lock now</button><button class="btn" data-a="setPw">Change password</button><button class="btn danger" data-a="rmPw">Turn off</button></div>`
        : `<p class="small muted" style="max-width:70ch">Encrypts your numbers on this device so only someone with the password can open them. If you forget it, the data can’t be recovered — keep a backup.</p><div class="row" style="margin-top:12px"><button class="btn acc" data-a="setPw">Set a password</button></div>`}</section>
    <section class="card"><div class="card-h"><h2>Look</h2><div class="seg"><button data-a="theme" data-v="dark" aria-pressed="${th === 'dark'}">Night</button><button data-a="theme" data-v="light" aria-pressed="${th === 'light'}">Day</button></div></div>
      <div class="swatches">${Object.entries(PALS).map(([k, [n, a, b]]) => `<button class="sw" data-a="pal" data-v="${k}" aria-pressed="${pal === k}"><i style="background:${a}"></i><i style="background:${b};margin-left:-8px"></i>${n}</button>`).join('')}</div></section>
    <section class="card"><div class="card-h"><h2>Plan rules</h2></div><div class="fields" style="max-width:640px">
      <label class="field"><span>Emergency fund</span>${plainSel('o_ef', [3, 4, 6].map(n => [String(n), n + ' months of bills']), String(S.planOpts.efMonths))}</label>
      <label class="field"><span>Always keep in checking</span>${plainSel('o_buf', [500, 1000, 2000, 3000].map(n => [String(n), M0(n)]), String(S.planOpts.buffer))}</label>
      <label class="field"><span>Pay extra first on debt above</span>${plainSel('o_hi', [6, 8, 10].map(n => [String(n), n + '%']), String(S.planOpts.hiApr))}</label></div></section>
    <section class="card"><div class="card-h"><h2>Backup & export</h2></div>
      <div class="row"><button class="btn acc" data-a="backup">Download backup</button><button class="btn" data-a="xlsx">Download spreadsheet</button><label class="btn" style="cursor:pointer">Import backup<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
      <p class="small muted" style="margin-top:10px">${KEY ? 'Backups are encrypted with your password.' : 'Backups are plain files — keep them somewhere private.'} Your data never leaves this browser otherwise.</p></section>
    <section class="card"><div class="card-h"><h2>Start over</h2></div><button class="btn danger" data-a="wipe">Erase everything</button></section>
    </div>`;
  },
  fill() {},
};



/* =================== SHELL =================== */
const TABS = [['overview', 'Overview'], ['budget', 'Budget'], ['pay', 'Paychecks'], ['goals', 'Goals'], ['accounts', 'Accounts'], ['whatif', 'What if'], ['settings', 'Settings']];
function shell() {
  document.body.innerHTML = `<header class="top"><div class="top-in">
    <div class="mast"><svg viewBox="0 0 34 34" aria-hidden="true"><path d="M17 2 31 17 17 32 3 17z" style="fill:var(--dom)"/><path d="M17 2 31 17 17 32z" style="fill:var(--sid)"/></svg>Kite Court</div>
    <div class="who" id="who" role="group" aria-label="Whose numbers"></div>${KEY ? '<button class="lockbtn" data-a="lock">Lock</button>' : ''}</div>
    <div class="top-in tabs-row"><nav class="tabs" id="tabs" aria-label="Sections"></nav></div></header>
    <main id="view"></main><div class="tip" id="tip"></div><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}
function renderTabs() {
  $('#who').innerHTML = [['all', 'Together'], ['dom', nm('dom')], ['sid', nm('sid')]].map(([k, l]) => `<button class="w-${k}" data-a="who" data-v="${k}" aria-pressed="${S.who === k}">${esc(l)}</button>`).join('');
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-a="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${l}</button>`).join('');
}
function render() { if (!VIEWS[S.view]) S.view = 'overview'; shell(); renderTabs(); compute(); $('#view').innerHTML = VIEWS[S.view].html(); VIEWS[S.view].fill(); }
function refresh() { compute(); renderTabs(); VIEWS[S.view].fill(); syncInputs(); persist(); }

function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }
function modal(html, focusSel) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'modal-bg'; o.innerHTML = `<form class="modal">${html}</form>`;
    const done = v => { o.remove(); res(v); };
    o.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); done(Object.fromEntries(new FormData(ev.target))); });
    o.addEventListener('click', ev => { if (ev.target === o || ev.target.dataset.cancel != null) done(null); });
    document.body.appendChild(o); (o.querySelector(focusSel || 'button[type=submit]'))?.focus();
  });
}
const confirmBox = msg => modal(`<p>${esc(msg)}</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn acc" type="submit">Continue</button></div>`).then(r => r !== null);
const pwBox = (title, two) => modal(`<h3>${esc(title)}</h3><div class="stack" style="gap:12px;margin-top:14px"><label class="field"><span>Password</span><input class="t" type="password" name="pw" autocomplete="new-password" required minlength="4"></label>${two ? '<label class="field"><span>Type it again</span><input class="t" type="password" name="pw2" required></label>' : ''}</div><div class="row" style="justify-content:flex-end;margin-top:16px"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn acc" type="submit">OK</button></div>`, 'input');


/* =================== EVENTS =================== */
document.addEventListener('input', ev => {
  const el = ev.target;
  if (el.dataset.scenName) { const sc = S.scenarios.find(x => x.id === el.dataset.scenName); if (sc) { sc.name = el.value; persist(); } return; }
  if (el.dataset.pay && el.tagName !== 'SELECT') { const p = S.pay.find(x => x.id === el.dataset.pay); if (!p) return; if (el.dataset.f === 'date' && !el.value) return; p[el.dataset.f] = el.dataset.f === 'amount' ? (parseFloat(el.value) || 0) : el.value; VIEWS[S.view].fill(); persist(); return; }
  if (!el.dataset.b || el.tagName === 'SELECT') return;
  if (el.type === 'date' && !el.value) return;
  const raw = el.value;
  setB(el.dataset.b, el.dataset.k === 'n' ? (isFinite(parseFloat(raw)) ? parseFloat(raw) : 0) : raw);
  refresh();
});
document.addEventListener('change', async ev => {
  const el = ev.target;
  if (el.dataset.pay && el.tagName === 'SELECT') { const p = S.pay.find(x => x.id === el.dataset.pay); if (p) { p.who = el.value; persist(); render(); } return; }
  if (el.dataset.b && el.tagName === 'SELECT') { setB(el.dataset.b, el.value); persist(); if (/^(items\..+\.cat|accounts\..+\.owner|debts\..+\.owner)$/.test(el.dataset.b)) render(); else refresh(); return; }
  if (el.dataset.b && el.dataset.b.startsWith('cats.') && el.dataset.b.endsWith('.name')) { render(); return; }
  if (el.dataset.scenName) { render(); return; }
  if (el.id === 'c_type') { const sc = S.scenarios.find(x => x.id === S.scenId); $('#c_fields').innerHTML = changeFields(el.value, sc.core); return; }
  if (['o_ef', 'o_buf', 'o_hi'].includes(el.id)) { S.planOpts[{ o_ef: 'efMonths', o_buf: 'buffer', o_hi: 'hiApr' }[el.id]] = +el.value; persist(); toast('Saved'); return; }
  if (el.id === 'imp') { const f = el.files[0]; if (f) importBackup(await f.text()); el.value = ''; }
});
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, id = el.dataset.id, val = el.dataset.v, c = S.core;
  const done = msg => { persist(); render(); if (msg) toast(msg); };
  const ownerNew = () => S.who === 'all' ? 'joint' : S.who;
  switch (a) {
    case 'nav': S.view = val; done(); scrollTo(0, 0); break;
    case 'who': S.who = val; done(); break;
    case 'horizon': S.horizon = +val; done(); break;
    case 'addItem': { const it = { id: uid(), name: '', cat: id, dom: 0, sid: 0 }; c.items.push(it); done(); $(`input[data-b="items.${it.id}.name"]`)?.focus(); break; }
    case 'delItem': c.items = c.items.filter(x => x.id !== id); done(); break;
    case 'addCat': { const cat = { id: uid(), name: 'New category', kind: 'spend', col: c.cats.length % COLORS.length }; c.cats.push(cat); done(); const inp = $(`input[data-b="cats.${cat.id}.name"]`); inp?.focus(); inp?.select(); break; }
    case 'catColor': { const cat = c.cats.find(x => x.id === id); cat.col = ((cat.col || 0) + 1) % COLORS.length; done(); break; }
    case 'delCat': {
      const cat = c.cats.find(x => x.id === id), n = c.items.filter(i => i.cat === id).length;
      if (c.cats.length === 1) { toast('Keep at least one category'); return; }
      const dest = c.cats.find(x => x.id !== id);
      if (!await confirmBox(n ? `Delete “${cat.name}”? Its ${n} item${n > 1 ? 's' : ''} move to “${dest.name}”.` : `Delete “${cat.name}”?`)) return;
      c.items.forEach(i => { if (i.cat === id) i.cat = dest.id; }); c.cats = c.cats.filter(x => x.id !== id); done(); break;
    }
    case 'resplit': { const p = val === 'inc' ? proportionalDomPct(X.plan) / 100 : .5; let n = 0; c.items.forEach(i => { if (+i.dom > 0 && +i.sid > 0) { const t = +i.dom + +i.sid; i.dom = r2(t * p); i.sid = r2(t - i.dom); n++; } }); done(`Re-split ${n} shared item${n === 1 ? '' : 's'}`); break; }
    case 'addPay': { const w = S.who === 'all' ? 'dom' : S.who; S.pay.push({ id: uid(), who: w, date: TODAY, amount: +c.people[w].net || 0, note: '' }); done(); break; }
    case 'logPay': S.pay.push({ id: uid(), who: val, date: id, amount: +c.people[val].net || 0, note: '' }); done('Logged — edit the amount if it was different'); break;
    case 'delPay': S.pay = S.pay.filter(x => x.id !== id); done(); break;
    case 'useAvg': c.people[val].net = r2(payStats(val).avg); done(`Budget now uses ${M(c.people[val].net)}`); break;
    case 'addAcct': c.accounts.push({ id: uid(), owner: ownerNew(), name: 'New account', buckets: [{ id: uid(), name: 'Checking', kind: 'checking', balance: 0 }] }); done(); break;
    case 'delAcct': { const ac = c.accounts.find(x => x.id === id); if (!await confirmBox(`Remove ${ac.name}?`)) return; c.accounts = c.accounts.filter(x => x.id !== id); done(); break; }
    case 'addBucket': { const ac = c.accounts.find(x => x.id === id); if (ac.buckets.length < 6) ac.buckets.push({ id: uid(), name: 'Bucket', kind: 'savings', balance: 0 }); done(); break; }
    case 'delBucket': { const ac = c.accounts.find(x => x.id === id); ac.buckets = ac.buckets.filter(x => x.id !== val); done(); break; }
    case 'addDebt': c.debts.push({ id: uid(), owner: ownerNew(), name: 'New card', kind: 'card-pif', balance: 0, apr: 0, payment: 0 }); done(); break;
    case 'delDebt': c.debts = c.debts.filter(x => x.id !== id); done(); break;
    case 'addGoal': { const [name, target, mo] = GOAL_TYPES[+$('#newGoal').value]; c.goals.push({ id: uid(), name, target, saved: 0, targetDate: addMonths(START, mo) + '-01', dom: 0, sid: 0 }); done(); break; }
    case 'delGoal': { const g = c.goals.find(x => x.id === id); if (!await confirmBox(`Delete ${g.name}?`)) return; c.goals = c.goals.filter(x => x.id !== id); done(); break; }
    case 'fund': { const g = X.plan.goals.find(x => x.id === id), req = goalStatus(g, START).required, s = val === 'inc' ? proportionalDomPct(X.plan) / 100 : .5, cg = c.goals.find(x => x.id === id); cg.dom = Math.ceil(req * s); cg.sid = Math.ceil(req * (1 - s)); done(); break; }
    case 'newScen': { const sc = { id: uid(), name: `What if #${S.scenarios.length + 1}`, core: clone(c) }; S.scenarios.push(sc); S.scenId = sc.id; done(); break; }
    case 'pickScen': S.scenId = id; done(); break;
    case 'delScen': S.scenarios = S.scenarios.filter(x => x.id !== id); S.scenId = S.scenarios[0]?.id || null; done(); break;
    case 'adoptScen': { const sc = S.scenarios.find(x => x.id === id); if (!await confirmBox(`Replace your real budget with “${sc.name}”?`)) return; S.core = clone(sc.core); S.core.oneTimes = []; S.core.bonuses = []; S.core.gap = null; done('Budget updated'); break; }
    case 'apply': { const sc = S.scenarios.find(x => x.id === S.scenId); const err = applyChange(sc.core); if (err) { toast(err); return; } const t = $('#c_type').value; persist(); render(); $('#c_type').value = t; $('#c_fields').innerHTML = changeFields(t, sc.core); toast('Applied'); break; }
    case 'undo': { const sc = S.scenarios.find(x => x.id === S.scenId); DIFF[+val]?.u(sc.core); done(); break; }
    case 'pal': lsSet(LS_PAL, val); applyLook(); render(); break;
    case 'theme': lsSet(LS_THEME, val); applyLook(); render(); break;
    case 'setPw': { const r = await pwBox(KEY ? 'New password' : 'Set a password', true); if (!r) return; if (r.pw !== r.pw2) { toast('Those didn’t match'); return; } SALT = crypto.getRandomValues(new Uint8Array(16)); KEY = await deriveKey(r.pw, SALT); await persist(true); startIdle(); render(); toast('Password on'); break; }
    case 'rmPw': if (!await confirmBox('Turn off the password? Your numbers will be stored unencrypted on this device.')) return; KEY = null; SALT = null; await persist(true); render(); toast('Password off'); break;
    case 'lock': await persist(true); location.reload(); break;
    case 'backup': await doBackup(); break;
    case 'xlsx': await doXlsx(); break;
    case 'wipe': if (!await confirmBox('Erase every number, goal, paycheck and what-if on this device?')) return; KEY = null; lsDel(LS_LOCK); S = freshState(); S.view = 'settings'; done('Erased'); break;
  }
});
async function importBackup(txt) {
  let d = parse(txt); if (!d) { toast('Not a backup file'); return; }
  if (d.ct) { const r = await pwBox('Password for this backup'); if (!r) return; try { d = (await unseal(d, r.pw)).data; } catch (e) { toast('Wrong password'); return; } }
  if (!d.baseline && !d.core) { toast('Not a backup from this app'); return; }
  if (!await confirmBox('Replace everything here with this backup?')) return;
  S = normalize(d); S.view = 'overview'; persist(); render(); toast('Backup loaded');
}
async function doXlsx() {
  if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }).catch(() => {});
  if (!window.XLSX) { toast('Spreadsheet export couldn’t load'); return; }
  const { sum, fc } = X, P = sum.P, c = S.core, wb = XLSX.utils.book_new(), add = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  add('Summary', [['', nm('dom'), nm('sid'), 'Together / mo', 'Together / yr'], ...[['Take-home', 'income'], ['Spending & loans', 'spend'], ['Savings', 'save'], ['Investing', 'invest'], ['Goals', 'goalsNew'], ['Left over', 'remaining']].map(([l, k]) => [l, r2(P.dom[k]), r2(P.sid[k]), r2(sum.hh[k]), r2(sum.hh[k] * 12)])]);
  add('Budget', [['Category', 'Counts as', 'Item', nm('dom'), nm('sid'), 'Total'], ...c.items.map(i => { const cat = catOf(c, i.cat); return [cat.name, KINDS[cat.kind], i.name, +i.dom || 0, +i.sid || 0, r2((+i.dom || 0) + (+i.sid || 0))]; })]);
  add('Paychecks', [['Date', 'Who', 'Amount', 'Note'], ...S.pay.slice().sort((a, b) => a.date < b.date ? -1 : 1).map(p => [p.date, nm(p.who), +p.amount, p.note || ''])]);
  add('Goals', [['Goal', 'Target', 'Saved', 'By', nm('dom') + '/mo', nm('sid') + '/mo'], ...c.goals.map(g => [g.name, +g.target, +g.saved, g.targetDate, +g.dom, +g.sid])]);
  add('Accounts', [['Owner', 'Account', 'Bucket', 'Kind', 'Balance'], ...c.accounts.flatMap(a => a.buckets.map(b => [OWNERS()[a.owner], a.name, b.name, BUCKET_KINDS[b.kind], +b.balance]))]);
  add('Debts', [['Owner', 'Name', 'Type', 'Owed', 'Rate %', 'Monthly'], ...c.debts.map(d => [OWNERS()[d.owner], d.name, DEBT_KINDS[d.kind], +d.balance, +d.apr, +d.payment])]);
  add('Forecast', [['Month', nm('dom') + ' paychecks', nm('dom') + ' checking', nm('sid') + ' paychecks', nm('sid') + ' checking', 'Everything'], ...fc.rows.map(r => [r.key, r.dom.checks, r2(r.dom.cash), r.sid.checks, r2(r.sid.cash), r2(r.total)])]);
  await saveFile(`budgetcalc-${stamp()}.xlsx`, new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

/* ---------- files ---------- */
let dl;
async function saveFile(filename, data, mime) {
  if (dl === undefined) { try { dl = window.claude?.use ? await window.claude.use('downloads') : null; } catch (e) { dl = null; } }
  if (dl) { try { await dl.save({ filename, data }); return; } catch (e) { if (e?.code === 'declined') return; } }
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime }), u = URL.createObjectURL(blob), x = document.createElement('a');
  x.href = u; x.download = filename; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(u); x.remove(); }, 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);
async function doBackup() { const body = KEY ? await seal(S) : { app: 'budgetcalc', ...S }; await saveFile(`budgetcalc-backup-${stamp()}.json`, JSON.stringify(body, null, 1), 'application/json'); }

/* ---------- look, lock, idle, boot ---------- */
function applyLook() { const r = document.documentElement; r.setAttribute('data-pal', PALS[lsGet(LS_PAL)] ? lsGet(LS_PAL) : 'french'); r.setAttribute('data-theme', lsGet(LS_THEME) === 'light' ? 'light' : 'dark'); }
let idleT;
function startIdle() { const reset = () => { clearTimeout(idleT); if (KEY) idleT = setTimeout(async () => { await persist(true); location.reload(); }, 15 * 60 * 1000); }; ['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, reset, { passive: true })); reset(); }
function lockScreen(blob) {
  document.body.innerHTML = `<div class="lock"><form id="unlock"><div class="mast" style="justify-content:center;font-size:1.8rem">Kite Court</div><p class="muted" style="font-family:var(--font-head);font-style:italic;font-size:1.2rem">This ledger is locked.</p>
    <input type="password" id="pw" placeholder="Password" autocomplete="current-password" aria-label="Password" autofocus><button class="btn acc" style="justify-content:center">Unlock</button><p id="err" class="small neg" role="alert"></p>
    <button type="button" class="btn ghost small" id="forgot" style="justify-content:center">Forgot it?</button></form></div><div class="toast" id="toast"></div>`;
  $('#unlock').addEventListener('submit', async ev => {
    ev.preventDefault(); $('#err').textContent = 'Unlocking…';
    try { const r = await unseal(blob, $('#pw').value); KEY = r.key; SALT = r.salt; S = normalize(r.data); render(); startIdle(); }
    catch (e) { $('#err').textContent = 'That password didn’t work.'; $('#pw').select(); }
  });
  $('#forgot').addEventListener('click', async () => {
    if (!await confirmBox('Without the password the saved numbers can’t be opened. Start fresh? You can import a backup afterward.')) return;
    lsDel(LS_LOCK); S = freshState(); S.view = 'settings'; persist(); render();
  });
}
function boot() {
  applyLook();
  const locked = parse(lsGet(LS_LOCK));
  if (locked && locked.ct) { lockScreen(locked); return; }
  const cur = parse(lsGet(LS_KEY)), v1 = parse(lsGet(LS_V1));
  S = cur && cur.core ? normalize(cur) : v1 ? normalize(v1) : freshState();
  render(); persist();
}

addEventListener('resize', () => { clearTimeout(boot.r); boot.r = setTimeout(() => { if (S && $('#view')) VIEWS[S.view].fill(); }, 200); });
boot();
