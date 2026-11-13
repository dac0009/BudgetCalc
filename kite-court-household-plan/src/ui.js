/* ===== UI layer ===== */
const LS_KEY = 'kitect-household-plan-v1', LS_THEME = 'kitect-theme';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = (n, dp) => money(n, dp);
const M0 = n => money(Math.round(n), 0);
const pct = n => (Math.round(n * 10) / 10) + '%';
const monthName = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' }); };
const monthLong = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }); };

let S = null;
try { S = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { S = null; }
if (!S || !S.baseline) S = freshState();
if (!Array.isArray(S.accounts)) S.accounts = defaultAccounts();
if (!Array.isArray(S.debts)) S.debts = defaultDebts();
if (!Array.isArray(S.snapshots)) S.snapshots = [];
[S.baseline, ...S.scenarios.map(s => s.plan)].forEach(p => p.goals.forEach(g => { g.ratePct = 0; }));
function freshState() { return { baseline: defaultPlan(), scenarios: [], active: 'base', compareId: null, view: 'dashboard', horizon: 24, accounts: defaultAccounts(), debts: defaultDebts(), snapshots: [] }; }
const ACCT_TYPES = { bank: 'Bank', stocks: 'Stocks', crypto: 'Crypto', retirement: 'Retirement', other: 'Other' };
const BUCKET_KINDS = { checking: 'Checking', reserve: 'Reserve', savings: 'Savings', investment: 'Stocks & funds', crypto: 'Crypto', other: 'Other' };
const MAX_BUCKETS = 6;
const DEBT_TYPES = { credit: 'Credit card', student: 'Student loan', car: 'Car loan', personal: 'Personal loan', other: 'Other' };
function defaultDebts() { return [
  { id: uid(), name: 'Credit card', type: 'credit', owner: 'joint', balance: 0, limit: 0, apr: 0, payment: 0, dueDay: '', payInFull: true },
  { id: uid(), name: 'Dom student loans', type: 'student', owner: 'dom', balance: 0, limit: 0, apr: 0, payment: 225, dueDay: '', payInFull: false },
]; }
function payoff(d) {
  const B = +d.balance || 0, P = +d.payment || 0, r = (+d.apr || 0) / 1200;
  if (B <= 0) return { months: 0, interest: 0 };
  if (P <= 0 || P <= B * r) return { months: Infinity, interest: Infinity };
  const n = r === 0 ? Math.ceil(B / P) : Math.ceil(-Math.log(1 - r * B / P) / Math.log(1 + r));
  let bal = B, interest = 0; for (let i = 0; i < n && bal > 0; i++) { const it = bal * r; interest += it; bal = bal + it - P; }
  return { months: n, interest };
}
function debtTotals() { const t = { all: 0, cards: 0, loans: 0, dom: 0, sid: 0, joint: 0, minPay: 0, limit: 0 }; for (const d of S.debts) { const v = +d.balance || 0; t.all += v; t[d.owner] += v; if (d.type === 'credit') { t.cards += v; t.limit += +d.limit || 0; } else t.loans += v; t.minPay += +d.payment || 0; } return t; }
function defaultAccounts() {
  const b = (name, kind) => ({ id: uid(), name, kind, balance: 0 });
  return [
    { id: uid(), name: 'PNC', type: 'bank', owner: 'joint', asOf: '', buckets: [b('Checking', 'checking'), b('Reserve', 'reserve'), b('Savings', 'savings')] },
    { id: uid(), name: 'Stocks', type: 'stocks', owner: 'joint', asOf: '', buckets: [b('Brokerage', 'investment')] },
    { id: uid(), name: 'Crypto', type: 'crypto', owner: 'joint', asOf: '', buckets: [b('Wallet', 'crypto')] },
    { id: uid(), name: 'Ally Bank', type: 'bank', owner: 'joint', asOf: '', buckets: [b('Savings', 'savings')] },
  ];
}
function acctTotals() {
  const t = { all: 0, checking: 0, saved: 0, investment: 0, crypto: 0, other: 0, dom: 0, sid: 0, joint: 0 };
  for (const a of S.accounts) for (const b of a.buckets) {
    const v = +b.balance || 0; t.all += v; t[a.owner] += v;
    if (b.kind === 'checking') t.checking += v; else if (b.kind === 'reserve' || b.kind === 'savings') t.saved += v; else t[b.kind] += v;
  }
  return t;
}
let storageOK = true;

const W = () => S.active === 'base' ? null : S.scenarios.find(s => s.id === S.active) || null;
const plan = () => W() ? W().plan : S.baseline;
const levers = () => W() ? W().levers : null;
const eplan = () => effectivePlan(plan(), levers());
const nm = w => plan().people[w].name || (w === 'dom' ? 'Dom' : 'Sidney');
let C = null, F = null;
function recalc() { const p = eplan(); C = summarize(p); F = forecast(p, levers(), Math.max(S.horizon, 12)); }

let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S)); storageOK = true; flashSaved('Saved on this device'); }
    catch (e) { storageOK = false; flashSaved('Not saved: browser storage is blocked. Export a backup.'); }
  }, 250);
}
function flashSaved(t) { const el = $('#saved'); if (el) { el.textContent = t; el.style.opacity = 1; } }
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 2400); }

/* ---------- icons ---------- */
const IC = {
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  plan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>',
  accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>',
  budget: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h10"/><circle cx="17" cy="17" r="3"/></svg>',
  goals: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/></svg>',
  scenarios: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3v6a6 6 0 0 0 6 6h6M18 15l-3-3M18 15l-3 3M6 21v-6"/></svg>',
  forecast: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 20h18M5 16l4-5 4 3 6-8"/></svg>',
  data: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
const VIEWS = [['dashboard', 'Overview'], ['plan', 'Game plan'], ['accounts', 'Accounts'], ['budget', 'Budget & splits'], ['goals', 'Goals'], ['scenarios', 'Scenario lab'], ['forecast', 'Forecast'], ['data', 'Save & export']];

/* ---------- shell ---------- */
function renderShell() {
  $('#nav').innerHTML = VIEWS.map(([k, l]) => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${l}</span></button>`).join('');
  $('#bnav').innerHTML = VIEWS.map(([k, l]) => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${l.split(' ')[0]}</span></button>`).join('');
  const opts = `<option value="base" ${S.active === 'base' ? 'selected' : ''}>Baseline budget</option>` + S.scenarios.map(s => `<option value="${s.id}" ${S.active === s.id ? 'selected' : ''}>Scenario: ${esc(s.name)}</option>`).join('');
  $('#topbar').innerHTML = `<h1>${{ dashboard: 'Household overview', plan: 'Game plan', accounts: 'Accounts & debts', budget: 'Budget & cost sharing', goals: 'Savings goals', scenarios: 'Scenario lab', forecast: 'Forecast', data: 'Save & export' }[S.view]}</h1>
    <div class="ws"><label class="small muted" for="wsSel">Working on</label><select id="wsSel" data-act-change="ws">${opts}</select>
    <select id="lookSel" aria-label="Color palette">${Object.entries(PALETTES).map(([k, l]) => `<option value="${k}" ${look === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn sm" data-act="theme" aria-label="Switch light or dark">${themeLabel()}</button></div>`;
  const w = W();
  $('#banner').innerHTML = w ? `<div class="banner"><span>You’re editing the scenario <b>${esc(w.name)}</b>. Changes here don’t touch your baseline budget.</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="nav" data-v="scenarios">Compare with baseline</button><button class="btn sm" data-act="ws" data-v="base">Back to baseline</button></span></div>` : '';
}

function render() {
  renderShell();
  destroyCharts();
  recalc();
  $('#view').innerHTML = ({ dashboard: vDash, plan: vPlan, accounts: vAccounts, budget: vBudget, goals: vGoals, scenarios: vScen, forecast: vForecast, data: vData }[S.view] || vDash)();
  mountCharts();
  update();
}

/* ---------- outputs: elements with data-k are refreshed on every change ---------- */
function outVal(k) {
  const [t, a, b] = k.split('.');
  if (t === 'P') return C.P[a][b];
  if (t === 'H') return C.hh[a];
  if (t === 'HA') return C.hh[a] * 12;
  if (t === 'PA') return C.P[a][b] * 12;
  if (t === 'E') { const l = C.lines.find(x => x.id === a); if (!l) return 0; if (b === 'domOne') { const e = eplan().expenses.find(x => x.id === a); return e.amount * e.domPct / 100; } if (b === 'sidOne') { const e = eplan().expenses.find(x => x.id === a); return e.amount * (100 - e.domPct) / 100; } return l[b]; }
  if (t === 'CAT') return a === 'all' ? 0 : (C.hh.byCat[a] || 0);
  if (t === 'CATP') return C.P[b].byCat[a] || 0;
  return 0;
}
function update() {
  recalc();
  document.querySelectorAll('[data-k]').forEach(el => {
    const v = outVal(el.dataset.k);
    el.textContent = el.dataset.f === 'pct' ? pct(v) : M(v);
    if (el.hasAttribute('data-sign')) { el.classList.toggle('neg', v < -0.005); el.classList.toggle('pos', v > 0.005); }
  });
  const fn = { dashboard: updDash, plan: () => {}, accounts: updAccounts, budget: updBudget, goals: updGoals, scenarios: updScen, forecast: updForecast, data: () => {} }[S.view];
  fn && fn();
  refreshCharts();
}

/* ---------- charts ---------- */
let charts = {}, chartDefs = {};
let _probe;
const cssv = n => { // resolve any CSS color (incl. color-mix) to rgb() so Chart.js can use it
  if (!_probe) { _probe = document.createElement('span'); _probe.style.display = 'none'; document.body.appendChild(_probe); }
  if (n === '--font-body') return getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  _probe.style.color = ''; _probe.style.color = `var(${n})`; return getComputedStyle(_probe).color;
};
const withAlpha = (c, a) => c.replace(/^rgb\(([^)]+)\)$/, `rgba($1, ${a})`).replace(/^color\(srgb ([^ ]+) ([^ ]+) ([^ )]+)\)$/, (m, r, g, b) => `rgba(${r * 255}, ${g * 255}, ${b * 255}, ${a})`);
function chartBase() {
  if (!window.Chart) return null;
  Chart.defaults.font.family = cssv('--font-body') || 'sans-serif';
  Chart.defaults.color = cssv('--muted');
  Chart.defaults.borderColor = cssv('--line');
  return true;
}
const moneyTick = v => (Math.abs(v) >= 1000 ? (v < 0 ? '−$' : '$') + Math.round(Math.abs(v) / 100) / 10 + 'k' : M0(v));
const ttMoney = { callbacks: { label: c => `${c.dataset.label}: ${M(c.parsed[c.chart.options.indexAxis === 'y' ? 'x' : 'y'])}` } };
function defChart(id, fn) { chartDefs[id] = fn; }
function mountCharts() {
  if (!chartBase()) { document.querySelectorAll('.chart-box').forEach(b => b.innerHTML = '<p class="empty">Charts couldn’t load. Numbers above are still live.</p>'); return; }
  for (const id in chartDefs) { const cv = document.getElementById(id); if (cv) charts[id] = new Chart(cv, chartDefs[id]()); }
}
function refreshCharts() {
  for (const id in charts) {
    const ch = charts[id], cfg = chartDefs[id]();
    ch.data.labels = cfg.data.labels;
    cfg.data.datasets.forEach((d, i) => { if (ch.data.datasets[i]) Object.assign(ch.data.datasets[i], d); else ch.data.datasets.push(d); });
    ch.data.datasets.length = cfg.data.datasets.length;
    ch.update('none');
  }
}
function destroyCharts() { for (const id in charts) charts[id].destroy(); charts = {}; chartDefs = {}; }
const catColor = c => cssv('--c-' + c);

/* ---------- shared bits ---------- */
function flagsHTML(extra = []) {
  const items = [...C.flags, ...extra];
  const neg = F.firstNegative;
  for (const w of ['dom', 'sid']) if (neg[w]) items.push({ level: 'bad', text: `${nm(w)}’s checking dips to ${M0(neg[w][w].cash)} in ${monthLong(neg[w].key)} in the forecast${neg[w].m === 0 ? ', mostly from move-in costs' : ''}. Enter your current checking balances on the Forecast page, or rebalance the split.` });
  if (!items.length) items.push({ level: 'ok', text: 'Both of you cover your share every month, with nothing overcommitted.' });
  return items.map(f => `<div class="flag ${f.level}">${IC[f.level === 'bad' ? 'warn' : f.level === 'ok' ? 'ok' : 'info']}<span>${esc(f.text)}</span></div>`).join('');
}
function allocParts() {
  const h = C.hh, bc = h.byCat;
  const parts = [
    ['housing', 'Housing', bc.housing || 0], ['utilities', 'Utilities & insurance', bc.utilities || 0], ['living', 'Living costs', bc.living || 0], ['debt', 'Debt payments', bc.debt || 0],
    ['savings', 'Cash savings', bc.savings || 0], ['investment', 'Investments', bc.investment || 0], ['goals', 'Goal contributions', h.goalsNew],
    ['free', 'Unassigned', Math.max(0, h.remaining)],
  ];
  return parts;
}

/* =========================================================
   VIEW: Dashboard
   ========================================================= */
function vDash() {
  const p = plan();
  defChart('chPeople', () => {
    const L = ['dom', 'sid'].map(nm);
    const ds = (label, key, color) => ({ label, data: ['dom', 'sid'].map(w => Math.max(0, C.P[w][key])), backgroundColor: color, borderRadius: 4, stack: 's' });
    return { type: 'bar', data: { labels: L, datasets: [ds('Bills & living', 'spend', catColor('housing')), ds('Savings & investments', 'saveInv', catColor('savings')), ds('Goals', 'goalsNew', catColor('goals')), ds('Left over', 'remaining', catColor('free')), { label: 'Short by', data: ['dom', 'sid'].map(w => Math.max(0, -C.P[w].remaining)), backgroundColor: cssv('--bad'), borderRadius: 4, stack: 's' }] }, options: { maintainAspectRatio: false, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { y: { stacked: true, ticks: { callback: moneyTick } }, x: { stacked: true } } } };
  });
  defChart('chShare', () => {
    const rows = C.lines.filter(l => l.monthly && CATS[l.cat].kind === 'spend' && eplan().expenses.find(e => e.id === l.id)?.shared);
    return { type: 'bar', data: { labels: rows.map(r => r.name), datasets: [{ label: nm('dom'), data: rows.map(r => r.dom), backgroundColor: cssv('--dom'), borderRadius: 3 }, { label: nm('sid'), data: rows.map(r => r.sid), backgroundColor: cssv('--sid'), borderRadius: 3 }] }, options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { stacked: true, ticks: { callback: moneyTick } }, y: { stacked: true } } } };
  });
  defChart('chCash', () => cashChartCfg(F.rows.slice(0, S.horizon)));
  return `
  <section class="hero">
    <div class="panel">
      <p class="hero-lead">In a typical month you bring home <b data-k="H.income"></b> together and have <b data-k="H.remaining" data-sign></b> left once bills, savings and goals are paid.</p>
      <div class="alloc" id="alloc" role="img" aria-label="Where household income goes"></div>
      <div class="legend" id="allocLegend"></div>
      <div class="stats">
        <div class="stat"><span>Operating surplus</span><b data-k="H.operating" data-sign></b><small>after bills, before saving</small></div>
        <div class="stat"><span>Saving & investing</span><b data-k="H.savingsTotal"></b><small>moved to accounts, not spent</small></div>
        <div class="stat"><span>Left over each year</span><b data-k="HA.remaining" data-sign></b><small>average month × 12</small></div>
        <div class="stat"><span>Yearly take-home</span><b data-k="H.annualIncome"></b><small>26 paychecks each</small></div>
        <div class="stat"><span>Net worth now</span><b id="onHand"></b><small><button class="btn sm" data-act="nav" data-v="accounts" style="margin-top:2px">See accounts</button></small></div>
      </div>
    </div>
    <div class="panel stack">
      <div class="panel-head" style="margin:0"><h2>Things to look at</h2><button class="btn sm" data-act="nav" data-v="plan">See your game plan</button></div>
      <div class="flags" id="flags"></div>
      <div id="moveIn"></div>
    </div>
  </section>
  <div class="grid g2">
    <div class="panel"><div class="panel-head"><h2>Dom and Sidney</h2><p>Average month per person</p></div>
      <div class="chart-box"><canvas id="chPeople" aria-label="Per-person income use"></canvas></div>
      <div class="people" style="margin-top:14px">${['dom', 'sid'].map(personCard).join('')}</div></div>
    <div class="panel"><div class="panel-head"><h2>Who pays for what</h2><p>Shared bills, monthly dollars</p></div>
      <div class="chart-box tall"><canvas id="chShare" aria-label="Cost sharing by expense"></canvas></div>
      <p class="small muted" style="margin-top:8px">Change any split on the <button class="btn sm" data-act="nav" data-v="budget">Budget & splits</button> page.</p></div>
    <div class="panel"><div class="panel-head"><h2>Cash over time</h2>${horizonSeg()}</div>
      <div class="chart-box tall"><canvas id="chCash" aria-label="Projected balances"></canvas></div></div>
    <div class="panel"><div class="panel-head"><h2>Goals</h2><button class="btn sm" data-act="nav" data-v="goals">Edit goals</button></div><div id="goalBars" class="stack"></div></div>
  </div>`;
}
function personCard(w) {
  return `<div class="person ${w}"><h3>${esc(nm(w))}</h3>
    <div class="kv"><span>Take-home (avg month)</span><b data-k="P.${w}.income"></b></div>
    <div class="kv"><span>Bills & living</span><span data-k="P.${w}.spend"></span></div>
    <div class="kv"><span>Savings & investing</span><span data-k="P.${w}.saveInv"></span></div>
    <div class="kv"><span>Goals (new money)</span><span data-k="P.${w}.goalsNew"></span></div>
    <div class="kv total"><span>Left over</span><b data-k="P.${w}.remaining" data-sign></b></div></div>`;
}
function horizonSeg() { return `<div class="seg" role="group" aria-label="Forecast length">${[12, 24, 36, 60].map(n => `<button data-act="horizon" data-v="${n}" aria-pressed="${S.horizon === n}">${n / 12 >= 1 && n % 12 === 0 ? n / 12 + ' yr' : n + ' mo'}</button>`).join('')}</div>`; }
function cashChartCfg(rows) {
  const line = (label, key, color, fill) => ({ label, data: rows.map(key), borderColor: color, backgroundColor: withAlpha(color, .13), borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: .25, fill });
  return { type: 'line', data: { labels: rows.map(r => monthName(r.key)), datasets: [
    line('Total (checking + savings + investments)', r => r.total, cssv('--ink'), false),
    line(nm('dom') + ' checking', r => r.dom.cash, cssv('--dom')),
    line(nm('sid') + ' checking', r => r.sid.cash, cssv('--sid')),
    line('Savings & goal funds', r => r.savings + r.goalFund, cssv('--c-savings')),
    line('Investments (contributions' + ((+plan().settings.investReturnPct) ? ' + return)' : ', no return)'), r => r.invest, cssv('--c-investment')),
  ] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { y: { ticks: { callback: moneyTick } }, x: { ticks: { maxTicksLimit: 8 } } } } };
}
function goalBarsHTML(goals) {
  if (!goals.length) return '<div class="empty">No goals yet. Add one on the Goals page.</div>';
  const start = plan().settings.start;
  return goals.map(g => { const st = goalStatus(g, start); return `<div><div style="display:flex;justify-content:space-between;gap:8px;font-size:.9rem"><b>${esc(g.name)}</b><span class="muted">${M0(g.saved)} of ${M0(g.target)}</span></div>
    <div class="progress" style="margin:6px 0 4px"><div style="width:${st.pct}%;background:var(--c-goals)"></div></div>
    <div class="small ${st.onTrack ? 'muted' : 'neg'}">${st.eta ? `At ${M0(st.combined)}/mo: done ${monthName(st.eta)}` : 'No monthly contribution yet'}${st.onTrack ? '' : ` · needs ${M0(st.required)}/mo to finish by ${monthName(monthKey(parseD(g.targetDate)))}`}</div></div>`; }).join('');
}
function updDash() {
  { const el = $('#onHand'); if (el) { const v = acctTotals().all - debtTotals().all; el.textContent = M(v); el.classList.toggle('neg', v < 0); } }
  const parts = allocParts(), tot = Math.max(C.hh.income, parts.reduce((s, p) => s + p[2], 0));
  $('#alloc').innerHTML = parts.map(([c, l, v]) => v > 0 ? `<div style="flex-grow:${v};background:var(--c-${c})" title="${l}: ${M(v)}"></div>` : '').join('');
  $('#allocLegend').innerHTML = parts.map(([c, l, v]) => `<div><i style="background:var(--c-${c})"></i>${l}<b>${M0(v)}</b></div>`).join('') + (C.hh.remaining < 0 ? `<div><i style="background:var(--bad)"></i>Overcommitted<b class="neg">${M0(C.hh.remaining)}</b></div>` : '');
  $('#flags').innerHTML = flagsHTML();
  $('#goalBars').innerHTML = goalBarsHTML(eplan().goals);
  // move-in cash
  const p = eplan(), dep = p.expenses.filter(e => e.freq === 'onetime' && e.date && monthKey(parseD(e.date)) === p.settings.start);
  const rent = p.expenses.find(e => /rent/i.test(e.name) && e.freq === 'monthly');
  const items = [...dep.map(e => ({ n: e.name, a: +e.amount, d: e.domPct })), ...(rent ? [{ n: 'First month’s ' + rent.name.toLowerCase(), a: +rent.amount, d: rent.domPct }] : [])];
  if (items.length) {
    const tot2 = items.reduce((s, i) => s + i.a, 0), dd = items.reduce((s, i) => s + i.a * i.d / 100, 0);
    $('#moveIn').innerHTML = `<div class="flag info">${IC.info}<span><b>Move-in cash for ${monthLong(p.settings.start)}: ${M(tot2)}</b><br>${items.map(i => `${esc(i.n)} ${M(i.a)}`).join(', ')}. With your current splits, ${esc(nm('dom'))} covers ${M(dd)} and ${esc(nm('sid'))} covers ${M(tot2 - dd)}. The deposit is refundable, so it isn’t counted as a monthly cost.</span></div>`;
  } else $('#moveIn').innerHTML = '';
}

/* =========================================================
   VIEW: Game plan
   ========================================================= */
function planOpts() { S.planOpts = Object.assign({ efMonths: 3, buffer: 1000, hiApr: 8 }, S.planOpts || {}); return S.planOpts; }
function bucketName(k) {
  if (k === 'ef') return 'Emergency fund';
  if (k === 'free') return 'Free to spend or invest';
  const [t, id] = k.split(':');
  if (t === 'debt') return 'Extra on ' + (S.debts.find(d => d.id === id)?.name || 'debt');
  return eplan().goals.find(g => g.id === id)?.name || 'Goal';
}
const whenTxt = k => k === 'now' ? 'Right away' : monthName(k);
function vPlan() {
  const o = planOpts(), p = eplan();
  const startKey = monthKey(new Date()) > p.settings.start ? monthKey(new Date()) : p.settings.start;
  const gp = gamePlan(p, S.accounts, S.debts, { ...o, startKey });
  const need = extraNeededForGoals(p, S.accounts, S.debts, { ...o, startKey });
  const keys = [...new Set(gp.series.flatMap(r => Object.keys(r.alloc)))];
  const order = k => k === 'ef' ? 0 : k.startsWith('debt') ? 1 : k.startsWith('goal') ? 2 : 3;
  keys.sort((a, b) => order(a) - order(b));
  const goalCols = ['--c-goals', '--c-housing', '--c-utilities', '--c-living', '--c-investment', '--dom', '--sid'];
  let gi = 0; const colorOf = {}; for (const k of keys) colorOf[k] = k === 'ef' ? '--c-savings' : k === 'free' ? '--c-free' : k.startsWith('debt') ? '--c-debt' : goalCols[gi++ % goalCols.length];
  const rows = gp.series.slice(0, 60);
  defChart('chPlan', () => ({ type: 'bar', data: { labels: rows.map(r => monthName(r.key)), datasets: keys.map(k => ({ label: bucketName(k), data: rows.map(r => r.alloc[k] || 0), backgroundColor: cssv(colorOf[k]), stack: 's' })) },
    options: { maintainAspectRatio: false, plugins: { tooltip: { ...ttMoney, filter: c => c.parsed.y > 0.5 }, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { x: { stacked: true, ticks: { maxTicksLimit: 10 } }, y: { stacked: true, ticks: { callback: moneyTick } } } } }));
  const noData = gp.liquid === 0 && !S.debts.some(d => +d.balance > 0);
  const ds = gp.domShare;
  // milestones
  const ms = [];
  if (gp.efStarterAt) ms.push([gp.efStarterAt, `One month of bills saved (${M0(gp.starter)})`, '']);
  for (const d of gp.debts) if (d.done) ms.push([d.done, `${d.name} paid off`, d.apr ? `${d.apr}% interest` : '']);
  if (gp.efFullAt) ms.push([gp.efFullAt, `Full emergency fund: ${o.efMonths} months of bills (${M0(gp.efTarget)})`, '']);
  for (const g of gp.goals) ms.push([g.done || '9999-99', `${g.name}: ${M0(g.target)}`, g.done ? (g.onTime ? `<span class="pill good">on time for ${monthName(g.due)}</span>` : `<span class="pill bad">${g.monthsLate} mo after ${monthName(g.due)}</span>`) : '<span class="pill bad">not reached in 15 years</span>']);
  ms.sort((a, b) => (a[0] === 'now' ? '0' : a[0]) < (b[0] === 'now' ? '0' : b[0]) ? -1 : 1);
  const fm = Object.entries(gp.firstMonth).sort((a, b) => order(a[0]) - order(b[0]));
  return `<div class="stack">
    ${noData ? `<div class="flag bad">${IC.warn}<span>Your Accounts page is empty, so this plan assumes you have $0 saved and owe nothing. <button class="btn sm" data-act="nav" data-v="accounts">Fill in your accounts</button> for a real plan.</span></div>` : ''}
    <div class="panel stack">
      <p class="hero-lead" style="max-width:34ch">Each month you have about <b class="${gp.pool < 0 ? 'neg' : ''}">${M0(gp.pool)}</b> to put toward the future.</p>
      <p class="small muted" style="max-width:80ch">That’s take-home pay minus bills, living costs, and loan payments, and minus the ${M0(C.hh.invest)} a month you already invest (left alone here). The plan decides where that money should go instead of your current savings and goal amounts. ${esc(nm('dom'))} covers about ${pct(ds * 100)} of it and ${esc(nm('sid'))} ${pct((1 - ds) * 100)}, based on what each of you has left after bills.</p>
      <div class="fields" style="max-width:720px">
        <label class="field">Emergency fund size<select id="planEF">${[3, 4, 6].map(n => `<option value="${n}" ${o.efMonths === n ? 'selected' : ''}>${n} months of bills (${M0(gp.essential * n)})</option>`).join('')}</select></label>
        <label class="field">Always keep in checking<select id="planBuf">${[500, 1000, 2000, 3000].map(n => `<option value="${n}" ${o.buffer === n ? 'selected' : ''}>${M0(n)}</option>`).join('')}</select></label>
        <label class="field">Pay extra first on debts above<select id="planHi">${[6, 8, 10].map(n => `<option value="${n}" ${o.hiApr === n ? 'selected' : ''}>${n}% interest</option>`).join('')}</select></label>
      </div>
    </div>
    <div class="flag ${need === 0 ? 'ok' : 'bad'}">${IC[need === 0 ? 'ok' : 'warn']}<span>${need === 0 ? `<b>You can hit every goal on its date</b> and still pay off your higher-interest debt${gp.allDoneAt && gp.allDoneAt !== 'now' ? `. Everything on this list is done by ${monthName(gp.allDoneAt)}` : ''}.` : need === Infinity ? '<b>Not every goal date is reachable</b>, even with a lot more money each month. Push back the earliest dates on the Goals page.' : `<b>To hit every goal date you’d need about ${M0(need)} more a month.</b> Otherwise, the late goals below show how far they slip. You could also push their dates back on the Goals page.`}</span></div>
    <div class="grid g2">
      <div class="panel"><div class="panel-head"><h2>Do this now</h2><p>With money you already have</p></div>
        ${gp.lumps.length ? gp.lumps.map(l => `<div class="kv"><span>${esc(l.text)}</span><b>${M0(l.amt)}</b></div>`).join('') : '<p class="small muted">Nothing to move yet. Your free cash goes to the emergency fund as it builds.</p>'}
        <p class="small muted" style="margin-top:10px">Counts ${M0(gp.liquid)} in checking, reserve and savings, minus ${M0(o.buffer)} kept in checking${gp.cardsPIF ? `, ${M0(gp.cardsPIF)} of card balances you pay in full` : ''}${gp.goalSaved ? `, and ${M0(gp.goalSaved)} already set aside for goals` : ''}. Stocks and crypto aren’t touched.</p>
        ${gp.freeCash < 0 && !noData ? `<p class="small neg" style="margin-top:6px">Your goals say ${M0(gp.goalSaved)} is already saved, but your accounts don’t have that much free. Check the “saved so far” amounts on the Goals page.</p>` : ''}</div>
      <div class="panel"><div class="panel-head"><h2>Every month, starting ${monthName(startKey)}</h2></div>
        ${fm.length ? `<div class="tbl-wrap"><table><thead><tr><th>Put toward</th><th>Total</th><th>${esc(nm('dom'))}</th><th>${esc(nm('sid'))}</th></tr></thead><tbody>${fm.map(([k, v]) => `<tr><td>${esc(bucketName(k))}</td><td><b>${M0(v)}</b></td><td>${M0(v * ds)}</td><td>${M0(v * (1 - ds))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small neg">There’s nothing left over each month yet. See the fixes below.</p>'}
        <p class="small muted" style="margin-top:10px">The mix changes as goals finish and debts are paid off. The chart shows each month.</p></div>
    </div>
    <div class="panel"><div class="panel-head"><h2>When you get there</h2></div>
      ${ms.map(([k, t, tag]) => `<div class="kv"><span>${esc(t)} ${tag}</span><b>${k === '9999-99' ? '' : whenTxt(k)}</b></div>`).join('')}</div>
    <div class="panel"><div class="panel-head"><h2>Where the money goes, month by month</h2><p>Next ${rows.length} months</p></div><div class="chart-box tall"><canvas id="chPlan" aria-label="Monthly plan by bucket"></canvas></div></div>
    <div class="panel stack"><h2>Things to fix or think about</h2><div class="flags">${planChecks(gp).map(c => `<div class="flag ${c[0]}">${IC[c[0] === 'bad' ? 'warn' : c[0] === 'ok' ? 'ok' : 'info']}<span>${c[1]}</span></div>`).join('')}</div></div>
    <details class="panel"><summary>How this plan decides</summary>
      <p style="max-width:80ch;margin-top:8px">Every month, your spare money goes down this list until it runs out:</p>
      <ol style="max-width:80ch;line-height:1.7">
        <li>Save one month of bills as a starter emergency fund.</li>
        <li>Give each goal exactly what it needs to finish on its date, soonest date first.</li>
        <li>Put the rest toward debts above ${o.hiApr}% interest, highest rate first.</li>
        <li>Grow the emergency fund to ${o.efMonths} months of bills.</li>
        <li>Pay extra on debts between 4% and ${o.hiApr}%.</li>
        <li>Get ahead on goals, then anything left is free to spend or invest.</li>
      </ol>
      <p class="small muted" style="max-width:80ch">When a loan is paid off, its old payment joins the spare money. Debts under 4% only get their regular payment. No investment growth or raises are assumed. This is a planning aid built on common rules of thumb, not financial advice. For big decisions, a fee-only financial planner can check it against your full situation.</p>
    </details>
  </div>`;
}
function planChecks(gp) {
  const out = [], c = C, P = c.P;
  for (const w of ['dom', 'sid']) if (P[w].remaining < -0.5) {
    // find the shared-bill split that evens out what each person has left
    const shared = C.lines.filter(l => CATS[l.cat].kind === 'spend' && eplan().expenses.find(e => e.id === l.id)?.shared);
    const Sh = shared.reduce((t, l) => t + l.monthly, 0);
    const baseD = P.dom.remaining + shared.reduce((t, l) => t + l.dom, 0), baseS = P.sid.remaining + shared.reduce((t, l) => t + l.sid, 0);
    let msg = `<b>${esc(nm(w))} comes up ${M(-P[w].remaining)} short each month</b> with the current splits and savings amounts.`;
    if (Sh > 0) {
      const x = Math.max(0, Math.min(100, Math.round((baseD - baseS + Sh) / (2 * Sh) * 100)));
      const rd = baseD - Sh * x / 100, rs = baseS - Sh * (100 - x) / 100;
      if (Math.min(rd, rs) > P[w].remaining) msg += ` Since ${esc(nm(w))} also pays personal costs, splitting shared bills <b>${x} / ${100 - x}</b> would even it out: ${esc(nm('dom'))} ${M(rd)} and ${esc(nm('sid'))} ${M(rs)} left. <button class="btn sm" data-act="splitEven" data-v="${x}">Use ${x} / ${100 - x}</button>`;
    }
    msg += ` Lowering ${esc(nm(w))}’s goal or savings amounts also works, since this plan reassigns that money anyway.`;
    out.push(['bad', msg]);
  }
  if (gp.pool <= 0) out.push(['bad', '<b>There’s no spare money each month.</b> Bills and investments use up all take-home pay. Look at the biggest bills on the Budget page or pause investing for a while in a scenario.']);
  const cushion = gp.efStart, months = gp.essential ? cushion / gp.essential : 0;
  out.push([months >= planOpts().efMonths ? 'ok' : months >= 1 ? 'info' : 'bad', `<b>Emergency cushion: ${months.toFixed(1)} months of bills</b> (${M0(cushion)} after this plan’s first moves). The target is ${planOpts().efMonths} months.`]);
  const carried = S.debts.filter(d => d.type === 'credit' && !d.payInFull && +d.balance > 0);
  for (const d of carried) out.push(['bad', `<b>${esc(d.name)} carries a ${M0(d.balance)} balance${+d.apr ? ` at ${d.apr}%` : ''}.</b> Card interest is usually the most expensive money you owe, so the plan pays it first.`]);
  const missing = S.debts.filter(d => +d.balance > 0 && (!+d.apr || !+d.payment));
  if (missing.length) out.push(['bad', `<b>Missing details:</b> ${missing.map(d => esc(d.name)).join(', ')} need${missing.length === 1 ? 's' : ''} an interest rate and a monthly payment on the Accounts page. Without them, payoff dates are guesses.`]);
  const budDebt = c.hh.debt, listDebt = S.debts.filter(d => +d.balance > 0 && !(d.type === 'credit' && d.payInFull)).reduce((t, d) => t + (+d.payment || 0), 0);
  if (listDebt > 0 && Math.abs(budDebt - listDebt) > 1) out.push(['info', `<b>Your budget has ${M(budDebt)}/mo for debt payments, but your debts list adds up to ${M(listDebt)}.</b> Make them match (Budget page, Debt payments) so the plan uses the right numbers.`]);
  const hiDebt = gp.debts.filter(d => d.hi && d.done !== 'now');
  if (hiDebt.length && c.hh.invest > 0) out.push(['info', `<b>You invest ${M0(c.hh.invest)}/mo while carrying debt above ${planOpts().hiApr}%.</b> Paying off ${esc(hiDebt[0].name)} (${hiDebt[0].apr}%) is a guaranteed return, while investment returns aren’t. Some people pause extra investing until high-interest debt is gone, though keeping any employer 401(k) match is usually worth it. Try it as a scenario to see the difference.`]);
  for (const g of eplan().goals) if (!(+g.target > 0)) out.push(['info', `<b>${esc(g.name)}</b> has no goal amount yet.`]);
  const noAsOf = S.accounts.filter(a => a.buckets.some(b => +b.balance) && !a.asOf);
  if (noAsOf.length) out.push(['info', `Add a “balances as of” date to ${noAsOf.map(a => esc(a.name)).join(', ')} so you know when the plan’s numbers were last updated.`]);
  return out;
}

/* =========================================================
   VIEW: Accounts
   ========================================================= */
const ACCT_COLORS = ['--dom', '--sid', '--c-savings', '--c-investment', '--c-housing', '--c-goals', '--c-utilities', '--c-living'];
function vAccounts() {
  defChart('chAccts', () => {
    const a = S.accounts.filter(x => x.buckets.some(b => +b.balance > 0));
    return { type: 'doughnut', data: { labels: a.map(x => x.name), datasets: [{ label: 'Balance', data: a.map(x => x.buckets.reduce((s, b) => s + (+b.balance || 0), 0)), backgroundColor: a.map((_, i) => cssv(ACCT_COLORS[i % ACCT_COLORS.length])), borderColor: cssv('--surface'), borderWidth: 2 }] }, options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } }, tooltip: { callbacks: { label: c => `${c.label}: ${M(c.parsed)}` } } } } };
  });
  const ownerOpts = cur => [['dom', nm('dom')], ['sid', nm('sid')], ['joint', 'Joint']].map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const card = a => `<div class="panel stack" style="gap:12px">
    <div class="goal-head"><input type="text" aria-label="Account name" data-bind="A.${a.id}.name" value="${esc(a.name)}"><button class="icon-btn" data-act="delAcct" data-id="${a.id}" aria-label="Remove ${esc(a.name)}">${IC.x}</button></div>
    <div class="fields">
      <label class="field">Type<select data-bind="A.${a.id}.type">${Object.entries(ACCT_TYPES).map(([k, l]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Whose<select data-bind="A.${a.id}.owner">${ownerOpts(a.owner)}</select></label>
      <label class="field">Balances as of<input type="date" data-bind="A.${a.id}.asOf" value="${a.asOf || ''}"></label>
    </div>
    <div>${a.buckets.map(b => `<div class="bucket">
      <input type="text" aria-label="Bucket name" data-bind="B.${a.id}.${b.id}.name" value="${esc(b.name)}">
      <select aria-label="Kind of money" data-bind="B.${a.id}.${b.id}.kind">${Object.entries(BUCKET_KINDS).map(([k, l]) => `<option value="${k}" ${b.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" aria-label="${esc(b.name)} balance" data-bind="B.${a.id}.${b.id}.balance" data-t="num" value="${b.balance}"></span>
      <button class="icon-btn" data-act="delBucket" data-id="${a.id}" data-v="${b.id}" aria-label="Remove ${esc(b.name)}">${IC.x}</button></div>`).join('') || '<p class="small muted">No buckets yet.</p>'}</div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <button class="btn sm" data-act="addBucket" data-id="${a.id}" ${a.buckets.length >= MAX_BUCKETS ? 'disabled' : ''}>+ Add bucket</button>
      <span class="small muted">${a.buckets.length} of ${MAX_BUCKETS} buckets</span>
      <span>Total <b data-acct-total="${a.id}"></b></span></div>
  </div>`;
  defChart('chSnap', () => ({ type: 'line', data: { labels: S.snapshots.map(s => s.date), datasets: [
      { label: 'Net worth', data: S.snapshots.map(s => s.net), borderColor: cssv('--ink'), borderWidth: 2, pointRadius: 3, tension: .2 },
      { label: 'What you have', data: S.snapshots.map(s => s.assets), borderColor: cssv('--c-savings'), borderWidth: 2, pointRadius: 2, tension: .2 },
      { label: 'What you owe', data: S.snapshots.map(s => s.debts), borderColor: cssv('--bad'), borderWidth: 2, pointRadius: 2, tension: .2 }] },
    options: { maintainAspectRatio: false, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { y: { ticks: { callback: moneyTick } } } } }));
  const debtCard = d => { const card = d.type === 'credit'; return `<div class="panel stack debt" style="gap:12px">
    <div class="goal-head"><input type="text" aria-label="Debt name" data-bind="D.${d.id}.name" value="${esc(d.name)}"><button class="icon-btn" data-act="delDebt" data-id="${d.id}" aria-label="Remove ${esc(d.name)}">${IC.x}</button></div>
    <div class="fields">
      <label class="field">Type<select data-bind="D.${d.id}.type" data-rr="1">${Object.entries(DEBT_TYPES).map(([k, l]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Whose<select data-bind="D.${d.id}.owner">${ownerOpts(d.owner)}</select></label>
      <label class="field">Amount owed<span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" data-bind="D.${d.id}.balance" data-t="num" value="${d.balance}"></span></label>
      ${card ? `<label class="field">Credit limit<span class="money-in"><span>$</span><input type="number" step="1" data-bind="D.${d.id}.limit" data-t="num" value="${d.limit}"></span></label>` : ''}
      <label class="field">Interest rate (APR %)<input type="number" step="0.01" data-bind="D.${d.id}.apr" data-t="num" value="${d.apr}"></label>
      <label class="field">${card ? 'Planned payment' : 'Monthly payment'}<span class="money-in"><span>$</span><input type="number" step="1" data-bind="D.${d.id}.payment" data-t="num" value="${d.payment}"></span></label>
      <label class="field">Due day of month<input type="number" min="1" max="31" data-bind="D.${d.id}.dueDay" value="${d.dueDay}"></label>
    </div>
    ${card ? `<label class="chk"><input type="checkbox" data-bind="D.${d.id}.payInFull" ${d.payInFull ? 'checked' : ''}>Paid in full every month (no interest)</label>` : ''}
    <div class="eta" data-debt-out="${d.id}"></div></div>`; };
  return `<div class="stack">
    <div class="panel"><div class="panel-head"><h2>Net worth</h2><button class="btn sm" data-act="snap">Save today’s snapshot</button></div>
      <div class="stats" id="nwStats" style="margin-top:0"></div>
      ${S.snapshots.length > 1 ? '<div class="chart-box" style="margin-top:14px"><canvas id="chSnap" aria-label="Net worth over time"></canvas></div>' : `<p class="small muted" style="margin-top:10px">Save a snapshot whenever you update balances (once a month works well). After two, you’ll see a chart of your net worth over time.</p>`}
      ${S.snapshots.length ? `<details><summary>Saved snapshots (${S.snapshots.length})</summary><div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Have</th><th>Owe</th><th>Net worth</th><th></th></tr></thead><tbody>${S.snapshots.slice().reverse().map(s => `<tr><td>${s.date}</td><td>${M(s.assets)}</td><td>${M(s.debts)}</td><td><b>${M(s.net)}</b></td><td><button class="btn sm danger" data-act="delSnap" data-v="${s.date}">Remove</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}
    </div>
    <div class="grid g2">
      <div class="panel"><div class="panel-head"><h2>What you have right now</h2><p>Type in today’s balances</p></div>
        <div class="stats" id="acctStats" style="margin-top:0"></div>
        <div class="people" id="acctOwners" style="margin-top:14px"></div></div>
      <div class="panel"><div class="panel-head"><h2>By account</h2></div><div class="chart-box"><canvas id="chAccts" aria-label="Balances by account"></canvas></div></div>
    </div>
    <div class="panel" style="display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap">
      <p class="small" style="max-width:70ch">Start the forecast from these balances: checking goes to each owner’s checking (joint checking split evenly), minus credit cards you pay in full, reserve and savings go to savings, and stocks and crypto go to investments. Crypto gets no assumed growth.</p>
      <button class="btn primary" data-act="useBalances">Use as forecast starting balances</button></div>
    <div class="grid g2">${S.accounts.map(card).join('')}
      <button class="panel empty" data-act="addAcct" style="cursor:pointer;font:inherit">+ Add an account</button></div>
    <div class="panel"><div class="panel-head"><div><h2>What you owe</h2><p>Payments here are for payoff estimates. Your monthly budget still uses the debt lines on the Budget page, so nothing is counted twice.</p></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="addDebt" data-v="credit">+ Credit card</button><button class="btn sm" data-act="addDebt" data-v="student">+ Loan</button></div></div>
      <div class="stats" id="debtStats" style="margin-top:0"></div></div>
    <div class="grid g2">${S.debts.map(debtCard).join('') || '<div class="empty">Nothing owed. Add a card or loan if that changes.</div>'}</div>
  </div>`;
}
function updAccounts() {
  const t = acctTotals(), dt = debtTotals();
  const bills = C.hh.spend;
  const cushion = t.checking + t.saved;
  const nw = t.all - dt.all;
  $('#nwStats').innerHTML = `<div class="stat"><span>What you have</span><b>${M(t.all)}</b></div><div class="stat"><span>What you owe</span><b class="${dt.all > 0 ? 'neg' : ''}">${M(dt.all)}</b></div><div class="stat"><span>Net worth</span><b class="${nw < 0 ? 'neg' : 'pos'}">${M(nw)}</b></div><div class="stat"><span>Cash cushion</span><b>${bills > 0 ? (Math.floor(cushion / bills * 10) / 10) + ' months' : '—'}</b><small>checking + savings ÷ monthly bills (${M0(bills)})</small></div>`;
  const util = dt.limit > 0 ? dt.cards / dt.limit * 100 : null;
  $('#debtStats').innerHTML = `<div class="stat"><span>Credit cards</span><b>${M(dt.cards)}</b>${util !== null ? `<small class="${util > 30 ? 'neg' : ''}">${pct(util)} of limits used${util > 30 ? ' (over 30% can lower credit scores)' : ''}</small>` : ''}</div><div class="stat"><span>Loans</span><b>${M(dt.loans)}</b></div><div class="stat"><span>Monthly payments</span><b>${M(dt.minPay)}</b></div>`;
  for (const d of S.debts) {
    const el = document.querySelector(`[data-debt-out="${d.id}"]`); if (!el) continue;
    const B = +d.balance || 0, card = d.type === 'credit';
    let html = '';
    if (card && +d.limit > 0) { const u = B / d.limit * 100; html += `<div><span>Limit used</span><b class="${u > 30 ? 'neg' : ''}">${pct(u)}</b></div>`; }
    if (B <= 0) html += `<div><span>Status</span><b class="pos">Nothing owed</b></div>`;
    else if (card && d.payInFull) html += `<div><span>Pay this statement</span><b>${M(B)}</b></div><div><span>Interest</span><b class="pos">None if paid in full</b></div>`;
    else { const p = payoff(d); html += p.months === Infinity ? `<div><span>Payoff</span><b class="neg">${+d.payment > 0 ? 'Payment doesn’t cover interest' : 'Add a payment'}</b></div>` : `<div><span>Paid off</span><b>${monthName(addMonths(monthKey(new Date()), p.months))}</b></div><div><span>Months</span><b>${p.months}</b></div><div><span>Interest you’ll pay</span><b class="${p.interest > 0 ? 'neg' : ''}">${M(p.interest)}</b></div>`; }
    if (d.dueDay) html += `<div><span>Due</span><b>Day ${esc(d.dueDay)}</b></div>`;
    el.innerHTML = html;
  }
  const st = (l, v, s) => `<div class="stat"><span>${l}</span><b>${M(v)}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  $('#acctStats').innerHTML = st('Total', t.all, 'every account') + st('Checking', t.checking) + st('Reserve & savings', t.saved) + st('Stocks & funds', t.investment) + st('Crypto', t.crypto, 'value moves daily') + (t.other ? st('Other', t.other) : '');
  $('#acctOwners').innerHTML = [['dom', nm('dom')], ['sid', nm('sid')], ['joint', 'Joint']].map(([k, l]) => `<div class="kv"><span>${esc(l)}</span><b>${M(t[k])}${dt[k] ? ` <span class="small neg">− ${M(dt[k])} owed</span>` : ''}</b></div>`).join('');
  for (const a of S.accounts) { const el = document.querySelector(`[data-acct-total="${a.id}"]`); if (el) el.textContent = M(a.buckets.reduce((s, b) => s + (+b.balance || 0), 0)); }
}

/* =========================================================
   VIEW: Budget
   ========================================================= */
function vBudget() {
  const p = plan(), prop = proportionalDomPct(eplan());
  const groups = Object.keys(CATS).map(cat => {
    const list = p.expenses.filter(e => e.cat === cat);
    return `<div class="cat-head"><h3><i style="background:var(--c-${cat})"></i>${CATS[cat].label}</h3><span class="small muted"><b data-k="CAT.${cat}"></b>/mo</span></div>
      ${list.map(expRow).join('') || '<p class="small muted" style="padding:10px 0">Nothing here yet.</p>'}
      <div style="padding:10px 0 14px"><button class="btn sm" data-act="addExp" data-v="${cat}">+ Add ${CATS[cat].label.toLowerCase()} item</button></div>`;
  }).join('');
  return `<div class="layout-side"><div class="stack">
    <div class="panel"><div class="panel-head"><h2>Take-home pay</h2><p>Net pay per paycheck, every two weeks</p></div>
      <div class="grid g2">${['dom', 'sid'].map(incomeCard).join('')}</div></div>
    <div class="panel"><div class="panel-head"><div><h2>Expenses and who pays them</h2><p>Drag a bar to change one split. Splits only move money between you; the household total stays the same.</p></div></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;background:var(--surface2);border-radius:var(--radius-m);margin-bottom:6px">
        <span class="small"><b>Set every shared bill to</b></span>
        <button class="btn sm" data-act="splitAll" data-v="50">50 / 50</button>
        <button class="btn sm" data-act="splitAll" data-v="prop">By take-home (${prop} / ${Math.round((100 - prop) * 10) / 10})</button>
        <button class="btn sm" data-act="splitAll" data-v="100">${esc(nm('dom'))} pays all</button>
        <button class="btn sm" data-act="splitAll" data-v="0">${esc(nm('sid'))} pays all</button>
      </div>
      ${groups}
      <details><summary>Monthly and yearly breakdown</summary><div class="tbl-wrap" id="breakdown"></div></details>
    </div></div>
    <aside class="panel sticky stack" aria-label="Live totals"><h2>Live totals</h2>
      ${['dom', 'sid'].map(w => `<div><h3><span class="dot ${w}"></span>${esc(nm(w))}</h3>
        <div class="kv"><span>Take-home</span><span data-k="P.${w}.income"></span></div>
        <div class="kv"><span>Pays toward bills</span><span data-k="P.${w}.spend"></span></div>
        <div class="kv"><span>Saving & investing</span><span data-k="P.${w}.saveInv"></span></div>
        <div class="kv"><span>Goals (new money)</span><span data-k="P.${w}.goalsNew"></span></div>
        <div class="kv total"><span>Left over</span><b data-k="P.${w}.remaining" data-sign></b></div></div>`).join('')}
      <div><h3>Household</h3>
        <div class="kv"><span>Bills & living</span><span data-k="H.spend"></span></div>
        <div class="kv"><span>Operating surplus</span><span data-k="H.operating" data-sign></span></div>
        <div class="kv"><span>Total saving</span><span data-k="H.savingsTotal"></span></div>
        <div class="kv total"><span>Net monthly</span><b data-k="H.remaining" data-sign></b></div>
        <div class="kv"><span>Net yearly</span><b data-k="HA.remaining" data-sign></b></div></div>
      <div class="flags" id="flags"></div>
    </aside></div>`;
}
function incomeCard(w) {
  const pp = plan().people[w];
  return `<div class="person ${w} stack" style="gap:12px">
    <div class="fields">
      <label class="field">Name<input type="text" data-bind="P.${w}.name" data-rr="blur" value="${esc(pp.name)}"></label>
      <label class="field">Net per paycheck<span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" data-bind="P.${w}.net" data-t="num" value="${pp.net}"></span></label>
      <label class="field">Any payday (date)<input type="date" data-bind="P.${w}.payAnchor" value="${pp.payAnchor}"></label>
    </div>
    <div>
      <div class="kv"><span>Two-paycheck month</span><b data-k="P.${w}.twoCheck"></b></div>
      <div class="kv"><span>Three-paycheck month</span><b data-k="P.${w}.threeCheck"></b></div>
      <div class="kv"><span>Average month (×26÷12)</span><b data-k="P.${w}.income"></b></div>
      <div class="kv"><span>Year (26 paychecks)</span><b data-k="P.${w}.annualIncome"></b></div>
    </div>
    <p class="small muted" id="three-${w}"></p></div>`;
}
function expRow(e) {
  const freqOpts = Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${e.freq === k ? 'selected' : ''}>${v.label}</option>`).join('');
  const catOpts = Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${e.cat === k ? 'selected' : ''}>${v.label}</option>`).join('');
  const one = e.freq === 'onetime';
  const k1 = one ? 'domOne' : 'dom', k2 = one ? 'sidOne' : 'sid';
  return `<div class="exp" data-id="${e.id}">
    <div class="exp-top ${one ? 'has-date' : ''}">
      <input type="text" class="exp-name" aria-label="Expense name" data-bind="E.${e.id}.name" value="${esc(e.name)}">
      <span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" aria-label="Amount" data-bind="E.${e.id}.amount" data-t="num" value="${e.amount}"></span>
      <select aria-label="How often" data-bind="E.${e.id}.freq" data-rr="1">${freqOpts}</select>
      ${one ? `<input type="date" aria-label="Date" data-bind="E.${e.id}.date" value="${e.date || ''}">` : ''}
      <select aria-label="Category" data-bind="E.${e.id}.cat" data-rr="1">${catOpts}</select>
      <label class="chk"><input type="checkbox" data-bind="E.${e.id}.shared" ${e.shared ? 'checked' : ''}>Shared</label>
      <button class="icon-btn" data-act="delExp" data-id="${e.id}" aria-label="Delete ${esc(e.name)}">${IC.x}</button>
    </div>
    <div class="exp-split">
      <span class="who dom"><b data-k="E.${e.id}.${k1}"></b><small>${esc(nm('dom'))} · <span data-pct-dom="${e.id}">${pct(e.domPct)}</span></small></span>
      <input type="range" class="split" min="0" max="100" step="1" value="${e.domPct}" style="--p:${e.domPct}" aria-label="Share paid by ${esc(nm('dom'))} for ${esc(e.name)}" data-bind="E.${e.id}.domPct" data-t="num">
      <span class="who sid"><b data-k="E.${e.id}.${k2}"></b><small>${esc(nm('sid'))} · <span data-pct-sid="${e.id}">${pct(100 - e.domPct)}</span></small></span>
      <div class="chips"><button data-act="split" data-id="${e.id}" data-v="50">50/50</button><button data-act="split" data-id="${e.id}" data-v="prop">By income</button><button data-act="split" data-id="${e.id}" data-v="100">${esc(nm('dom'))}</button><button data-act="split" data-id="${e.id}" data-v="0">${esc(nm('sid'))}</button></div>
    </div>
    ${one ? `<p class="split-note">One-time cost${e.refundable ? ' (refundable)' : ''}: shows up in the forecast for its month, not in monthly totals.</p>` : (e.freq !== 'monthly' ? `<p class="split-note">Works out to <b data-k="E.${e.id}.monthly"></b> a month on average.</p>` : '')}
  </div>`;
}
function updBudget() {
  $('#flags').innerHTML = flagsHTML();
  for (const w of ['dom', 'sid']) {
    const el = $('#three-' + w); if (!el) continue;
    const anchor = plan().people[w].payAnchor, out = [];
    for (let m = 0; m < 24 && out.length < 4; m++) { const k = addMonths(plan().settings.start, m); if (paydaysInMonth(anchor, k).length === 3) out.push(monthName(k)); }
    el.textContent = out.length ? `Next three-paycheck months: ${out.join(', ')}.` : '';
  }
  const rows = Object.keys(CATS).map(c => [CATS[c].label, C.P.dom.byCat[c] || 0, C.P.sid.byCat[c] || 0]);
  rows.push(['Goals (new money)', C.P.dom.goalsNew, C.P.sid.goalsNew]);
  const r = (l, d, s, cls = '') => `<tr class="${cls}"><td>${l}</td><td>${M(d)}</td><td>${M(s)}</td><td>${M(d + s)}</td><td>${M(d * 12)}</td><td>${M(s * 12)}</td><td>${M((d + s) * 12)}</td></tr>`;
  $('#breakdown').innerHTML = `<table><thead><tr><th></th><th>${esc(nm('dom'))}/mo</th><th>${esc(nm('sid'))}/mo</th><th>Household/mo</th><th>${esc(nm('dom'))}/yr</th><th>${esc(nm('sid'))}/yr</th><th>Household/yr</th></tr></thead><tbody>
    ${r('Take-home', C.P.dom.income, C.P.sid.income, 'sub')}${rows.map(x => r(...x)).join('')}
    ${r('Operating surplus', C.P.dom.operating, C.P.sid.operating, 'sub')}${r('Total saving', C.P.dom.savingsTotal, C.P.sid.savingsTotal)}${r('Left over', C.P.dom.remaining, C.P.sid.remaining, 'sub')}</tbody></table>`;
}

/* =========================================================
   VIEW: Goals
   ========================================================= */
const GOAL_TYPES = { house: ['House down payment', 30000, 48], car: ['Car purchase', 8000, 24], travel: ['Vacation', 3000, 9], ring: ['Engagement ring', 5000, 12], wedding: ['Wedding', 25000, 30], emergency: ['Emergency fund', 15000, 24], furniture: ['Furniture & moving', 3000, 6], custom: ['New goal', 1000, 12] };
function newGoal(type) { const [name, target, months] = GOAL_TYPES[type]; const d = parseD(addMonths(plan().settings.start, months) + '-01'); return { id: uid(), name, type, target, targetDate: fmtISO(d), saved: 0, dom: 0, sid: 0, domSrc: 'new', sidSrc: 'new', ratePct: 0 }; }
function vGoals() {
  const goals = plan().goals;
  const opts = (sel) => goals.map(g => `<option value="${g.id}" ${sel === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  return `<div class="stack">
    <div class="panel stack">
      <div class="panel-head" style="margin:0"><h2>Goals and your budget</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><select id="newGoalType" aria-label="Goal to add">${Object.entries(GOAL_TYPES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select><button class="btn primary" data-act="addGoal">Add goal</button></div></div>
      <p id="goalSummary" style="max-width:75ch"></p>
      <div class="flags" id="flags"></div>
      ${goals.length > 1 ? `<details><summary>Move monthly money from one goal to another</summary>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:end">
          <span class="money-in" style="width:110px"><span>$</span><input type="number" id="mvAmt" value="100" aria-label="Amount per month"></span>
          <label class="field">of<select id="mvWho"><option value="dom">${esc(nm('dom'))}’s</option><option value="sid">${esc(nm('sid'))}’s</option><option value="both">both (half each)</option></select></label>
          <label class="field">from<select id="mvFrom">${opts(goals[0].id)}</select></label>
          <label class="field">to<select id="mvTo">${opts(goals[1].id)}</select></label>
          <button class="btn" data-act="moveGoal">Move</button></div></details>` : ''}
    </div>
    <div class="grid g3">${goals.map(goalCard).join('') || '<div class="empty">Pick a goal above and add it.</div>'}</div></div>`;
}
function srcOptions(w, cur) {
  const lines = plan().expenses.filter(e => CATS[e.cat].kind !== 'spend' && e.freq !== 'onetime' && (w === 'dom' ? e.domPct > 0 : e.domPct < 100));
  return `<option value="new" ${cur === 'new' ? 'selected' : ''}>Out of leftover cash</option>` + lines.map(e => `<option value="${e.id}" ${cur === e.id ? 'selected' : ''}>Part of ${esc(e.name)}</option>`).join('');
}
function goalCard(g) {
  return `<div class="panel goal" data-goal="${g.id}">
    <div class="goal-head"><input type="text" aria-label="Goal name" data-bind="G.${g.id}.name" value="${esc(g.name)}"><button class="icon-btn" data-act="delGoal" data-id="${g.id}" aria-label="Delete goal">${IC.x}</button></div>
    <div class="fields">
      <label class="field">Goal amount<span class="money-in"><span>$</span><input type="number" step="1" data-bind="G.${g.id}.target" data-t="num" value="${g.target}"></span></label>
      <label class="field">Saved so far<span class="money-in"><span>$</span><input type="number" step="1" data-bind="G.${g.id}.saved" data-t="num" value="${g.saved}"></span></label>
      <label class="field">Want it by<input type="date" data-bind="G.${g.id}.targetDate" value="${g.targetDate}"></label>
    </div>
    <div class="progress" aria-hidden="true"><div data-gbar="${g.id}" style="background:var(--c-goals)"></div></div>
    <div class="contrib">${['dom', 'sid'].map(w => `<div class="field ${w}"><span>${esc(nm(w))} puts in each month</span>
      <span class="money-in"><span>$</span><input type="number" step="1" min="0" data-bind="G.${g.id}.${w}" data-t="num" value="${g[w]}"></span>
      <select aria-label="Where ${esc(nm(w))}'s money comes from" data-bind="G.${g.id}.${w}Src">${srcOptions(w, g[w + 'Src'] || 'new')}</select></div>`).join('')}</div>
    <p class="small" data-greq="${g.id}"></p>
    <div class="chips"><button data-act="goalFund" data-id="${g.id}" data-v="50">Split what’s needed 50/50</button><button data-act="goalFund" data-id="${g.id}" data-v="prop">Split what’s needed by income</button></div>
  </div>`;
}
function updGoals() {
  $('#flags').innerHTML = flagsHTML();
  const P = C.P, linked = P.dom.goalsLinked + P.sid.goalsLinked;
  $('#goalSummary').innerHTML = (P.dom.goalsNew + P.sid.goalsNew + linked) === 0 ? 'No monthly money is going to goals yet. Use the buttons on a goal to see what it takes, or type amounts in.' :
    `Goals take <b>${M(P.dom.goalsNew)}</b> a month from ${esc(nm('dom'))}’s leftover cash and <b>${M(P.sid.goalsNew)}</b> from ${esc(nm('sid'))}’s. After that, ${esc(nm('dom'))} has <b class="${P.dom.remaining < 0 ? 'neg' : ''}">${M(P.dom.remaining)}</b> left and ${esc(nm('sid'))} has <b class="${P.sid.remaining < 0 ? 'neg' : ''}">${M(P.sid.remaining)}</b>.${linked ? ` Another ${M(linked)} a month is set aside from savings you already budget (like an HYSA), so it isn’t counted twice.` : ''}`;
  const start = plan().settings.start;
  for (const g of eplan().goals) {
    const st = goalStatus(g, start), due = monthKey(parseD(g.targetDate));
    const bar = document.querySelector(`[data-gbar="${g.id}"]`); if (!bar) continue;
    bar.style.width = st.pct + '%';
    let s = `<b>${pct(st.pct)}</b> saved, <b>${M0(st.remaining)}</b> to go. `;
    if (st.remaining <= 0) s = '<b class="pos">Fully funded.</b>';
    else if (st.combined > 0) {
      const late = st.eta ? monthDiff(due, st.eta) : 0;
      s += `At ${M(st.combined)} a month you’ll get there in <b>${monthName(st.eta)}</b>${late > 0 ? `, <span class="neg">${late} month${late > 1 ? 's' : ''} after</span> your ${monthName(due)} target. To be on time you’d need <b>${M(st.required)}</b> a month.` : late < 0 ? `, ${-late} month${late < -1 ? 's' : ''} early.` : ', right on time.'}`;
    } else s += `To get there by ${monthName(due)}: <b>${M(st.required)}</b> a month together.`;
    document.querySelector(`[data-greq="${g.id}"]`).innerHTML = s;
  }
}

/* =========================================================
   VIEW: Scenarios
   ========================================================= */
const CHANGE_TYPES = [
  ['amount', 'Change what a bill costs'], ['category', 'Raise or cut a whole category (%)'], ['split', 'Change who pays a bill'],
  ['add', 'Add a new monthly cost'], ['remove', 'Drop a bill or savings line'], ['pay', 'Change someone’s paycheck'],
  ['gap', 'Someone goes without pay for a while'], ['goal', 'Put money toward a goal'], ['onetime', 'A one-time cost'], ['bonus', 'A bonus or extra paycheck'],
];
function chgFields(type, sc) {
  const p = sc.plan, ex = p.expenses.filter(e => e.freq !== 'onetime');
  const exOpts = ex.map(e => `<option value="${e.id}">${esc(e.name)} (${M(monthlyOf(e))}/mo)</option>`).join('');
  const who = (both) => `<label class="field">Who<select id="c_who"><option value="dom">${esc(nm('dom'))}</option><option value="sid">${esc(nm('sid'))}</option>${both ? '<option value="both">Both, split by income</option>' : ''}</select></label>`;
  const money = (label, v = '') => `<label class="field">${label}<span class="money-in"><span>$</span><input type="number" id="c_amt" value="${v}"></span></label>`;
  const nextMonth = addMonths(p.settings.start, 1);
  switch (type) {
    case 'amount': return `<label class="field">Bill<select id="c_exp">${exOpts}</select></label>${money('New amount per month')}`;
    case 'category': return `<label class="field">Category<select id="c_cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label><label class="field">Change by (%)<input type="number" id="c_pct" value="10"></label>`;
    case 'split': return `<label class="field">Bill<select id="c_exp">${exOpts}</select></label><label class="field">${esc(nm('dom'))} pays (%)<input type="number" id="c_pct" min="0" max="100" value="50"></label>`;
    case 'add': return `<label class="field">Name<input type="text" id="c_name" value="New cost"></label>${money('Per month')}<label class="field">Category<select id="c_cat">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select></label><label class="field">${esc(nm('dom'))} pays (%)<input type="number" id="c_pct" value="50"></label>`;
    case 'remove': return `<label class="field">Bill or savings line<select id="c_exp">${exOpts}</select></label>`;
    case 'pay': return `${who(false)}${money('New take-home per paycheck')}`;
    case 'gap': return `${who(false)}<label class="field">Starting<input type="month" id="c_month" value="${nextMonth}"></label><label class="field">For how many months<input type="number" id="c_n" value="3" min="1"></label>`;
    case 'goal': return `<label class="field">Goal<select id="c_goal">${p.goals.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label>${who(true)}${money('Per month', 200)}`;
    case 'onetime': return `<label class="field">What<input type="text" id="c_name" value="Trip"></label>${money('Cost', 1500)}<label class="field">When<input type="date" id="c_date" value="${nextMonth}-15"></label><label class="field">${esc(nm('dom'))} pays (%)<input type="number" id="c_pct" value="50"></label>`;
    case 'bonus': return `${who(false)}${money('Amount after tax', 1000)}<label class="field">When<input type="date" id="c_date" value="${nextMonth}-15"></label>`;
  }
  return '';
}
function applyChange(sc) {
  const p = sc.plan, t = $('#chgType').value, v = id => { const el = document.getElementById(id); return el ? el.value : ''; };
  const num = id => parseFloat(v(id));
  const exp = () => p.expenses.find(e => e.id === v('c_exp'));
  const clampPct = x => Math.max(0, Math.min(100, isFinite(x) ? x : 50));
  switch (t) {
    case 'amount': { const e = exp(); if (!e || !isFinite(num('c_amt'))) return 'Pick a bill and enter an amount.'; e.amount = num('c_amt') / FREQ[e.freq].perMonth * (e.freq === 'monthly' ? 1 : 1); if (e.freq !== 'monthly') { e.freq = 'monthly'; e.amount = num('c_amt'); } return; }
    case 'category': { const pc = num('c_pct'); if (!isFinite(pc)) return 'Enter a percent.'; p.expenses.filter(e => e.cat === v('c_cat') && e.freq !== 'onetime').forEach(e => e.amount = r2(e.amount * (1 + pc / 100))); return; }
    case 'split': { const e = exp(); if (!e) return 'Pick a bill.'; e.domPct = clampPct(num('c_pct')); return; }
    case 'add': { if (!isFinite(num('c_amt'))) return 'Enter an amount.'; const cat = v('c_cat'); p.expenses.push({ id: uid(), name: v('c_name') || 'New cost', amount: num('c_amt'), freq: 'monthly', cat, domPct: clampPct(num('c_pct')), shared: CATS[cat].kind === 'spend' }); return; }
    case 'remove': { const e = exp(); if (!e) return 'Pick a line.'; p.expenses = p.expenses.filter(x => x !== e); p.goals.forEach(g => { if (g.domSrc === e.id) g.domSrc = 'new'; if (g.sidSrc === e.id) g.sidSrc = 'new'; }); return; }
    case 'pay': { if (!(num('c_amt') >= 0)) return 'Enter the new paycheck amount.'; p.people[v('c_who')].net = num('c_amt'); return; }
    case 'gap': { const n = Math.max(1, Math.round(num('c_n') || 1)), m = v('c_month'); if (!m) return 'Pick a starting month.'; sc.levers[v('c_who') + 'Pause'] = n; sc.levers.pauseStart = Math.max(0, monthDiff(p.settings.start, m)); return; }
    case 'goal': { const g = p.goals.find(x => x.id === v('c_goal')); if (!g) return 'Add a goal first.'; const a = num('c_amt') || 0, w = v('c_who'); if (w === 'both') { const s = proportionalDomPct(p) / 100; g.dom = Math.round(a * s); g.sid = Math.round(a * (1 - s)); g.domSrc = g.sidSrc = 'new'; } else { g[w] = a; g[w + 'Src'] = 'new'; } return; }
    case 'onetime': { if (!isFinite(num('c_amt')) || !v('c_date')) return 'Enter a cost and a date.'; p.expenses.push({ id: uid(), name: v('c_name') || 'One-time cost', amount: num('c_amt'), freq: 'onetime', date: v('c_date'), cat: 'living', domPct: clampPct(num('c_pct')), shared: true }); return; }
    case 'bonus': { if (!isFinite(num('c_amt')) || !v('c_date')) return 'Enter an amount and a date.'; p.incomeEvents.push({ id: uid(), name: 'Bonus', who: v('c_who'), amount: num('c_amt'), date: v('c_date') }); return; }
  }
}
let diffItems = [];
function planDiff(sc) {
  const b = S.baseline, s = sc.plan, L = sc.levers || {}, out = [];
  const add = (text, undo) => out.push({ text, undo });
  for (const w of ['dom', 'sid']) if (r2(s.people[w].net) !== r2(b.people[w].net)) add(`${nm(w)}’s paycheck: ${M(b.people[w].net)} → ${M(s.people[w].net)}`, x => x.plan.people[w].net = b.people[w].net);
  for (const e of s.expenses) {
    const be = b.expenses.find(x => x.id === e.id);
    if (!be) { add(`Added ${e.name}: ${M(e.amount)}${e.freq === 'onetime' ? ' one-time' + (e.date ? ', ' + monthName(monthKey(parseD(e.date))) : '') : '/mo'}`, x => x.plan.expenses = x.plan.expenses.filter(y => y.id !== e.id)); continue; }
    if (r2(monthlyOf(e)) !== r2(monthlyOf(be)) || (e.freq === 'onetime' && +e.amount !== +be.amount)) add(`${e.name}: ${M(e.freq === 'onetime' ? be.amount : monthlyOf(be))} → ${M(e.freq === 'onetime' ? e.amount : monthlyOf(e))}${e.freq === 'onetime' ? '' : '/mo'}`, x => { const y = x.plan.expenses.find(z => z.id === e.id); y.amount = be.amount; y.freq = be.freq; });
    if (+e.domPct !== +be.domPct) add(`Who pays ${e.name}: ${nm('dom')} ${pct(be.domPct)} → ${pct(e.domPct)}`, x => x.plan.expenses.find(z => z.id === e.id).domPct = be.domPct);
  }
  for (const be of b.expenses) if (!s.expenses.some(x => x.id === be.id)) add(`Dropped ${be.name} (${M(monthlyOf(be) || be.amount)})`, x => x.plan.expenses.push(clone(be)));
  for (const g of s.goals) {
    const bg = b.goals.find(x => x.id === g.id);
    if (!bg) { add(`Added goal: ${g.name}`, x => x.plan.goals = x.plan.goals.filter(y => y.id !== g.id)); continue; }
    for (const w of ['dom', 'sid']) if (+g[w] !== +bg[w]) add(`${nm(w)} toward ${g.name}: ${M(bg[w])} → ${M(g[w])}/mo`, x => { const y = x.plan.goals.find(z => z.id === g.id); y[w] = bg[w]; y[w + 'Src'] = bg[w + 'Src']; });
    if (+g.target !== +bg.target) add(`${g.name} goal: ${M0(bg.target)} → ${M0(g.target)}`, x => x.plan.goals.find(z => z.id === g.id).target = bg.target);
    if (g.targetDate !== bg.targetDate) add(`${g.name} wanted by: ${monthName(monthKey(parseD(bg.targetDate)))} → ${monthName(monthKey(parseD(g.targetDate)))}`, x => x.plan.goals.find(z => z.id === g.id).targetDate = bg.targetDate);
  }
  for (const bg of b.goals) if (!s.goals.some(x => x.id === bg.id)) add(`Dropped goal: ${bg.name}`, x => x.plan.goals.push(clone(bg)));
  for (const ev of s.incomeEvents) if (!b.incomeEvents.some(x => x.id === ev.id)) add(`${ev.name} for ${nm(ev.who)}: ${M(ev.amount)} in ${monthName(monthKey(parseD(ev.date)))}`, x => x.plan.incomeEvents = x.plan.incomeEvents.filter(y => y.id !== ev.id));
  for (const w of ['dom', 'sid']) if (+L[w + 'Pause'] > 0) add(`${nm(w)} has no pay for ${L[w + 'Pause']} month${L[w + 'Pause'] > 1 ? 's' : ''} from ${monthName(addMonths(s.settings.start, +L.pauseStart || 0))}`, x => x.levers[w + 'Pause'] = 0);
  for (const [k, l] of [['domIncomePct', nm('dom') + ' pay'], ['sidIncomePct', nm('sid') + ' pay'], ['utilitiesPct', 'Utilities'], ['livingPct', 'Living costs']]) if (+L[k]) add(`${l} ${L[k] > 0 ? '+' : ''}${L[k]}%`, x => x.levers[k] = 0);
  return out;
}
function vScen() {
  if (!S.compareId || !S.scenarios.find(s => s.id === S.compareId)) S.compareId = S.scenarios[0]?.id || null;
  const sc = S.scenarios.find(s => s.id === S.compareId);
  if (sc) {
    defChart('chScenBar', () => {
      const c = cmp();
      const keys = [['Household left over', c.A.hh.remaining, c.B.hh.remaining], [nm('dom') + ' left over', c.A.P.dom.remaining, c.B.P.dom.remaining], [nm('sid') + ' left over', c.A.P.sid.remaining, c.B.P.sid.remaining], ['Total saving', c.A.hh.savingsTotal, c.B.hh.savingsTotal], ['Bills & living', c.A.hh.spend, c.B.hh.spend]];
      return { type: 'bar', data: { labels: keys.map(k => k[0]), datasets: [{ label: 'Baseline', data: keys.map(k => k[1]), backgroundColor: cssv('--c-free'), borderRadius: 2 }, { label: sc.name, data: keys.map(k => k[2]), backgroundColor: cssv('--accent'), borderRadius: 2 }] }, options: { maintainAspectRatio: false, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { y: { ticks: { callback: moneyTick } } } } };
    });
    defChart('chScenLine', () => {
      const c = cmp(), n = S.horizon;
      const ln = (label, rows, color, dash) => ({ label, data: rows.slice(0, n).map(r => r.total), borderColor: color, borderDash: dash, borderWidth: 2, pointRadius: 0, tension: .25 });
      return { type: 'line', data: { labels: c.fa.rows.slice(0, n).map(r => monthName(r.key)), datasets: [ln('Baseline total', c.fa.rows, cssv('--muted'), [5, 4]), ln(sc.name + ' total', c.fb.rows, cssv('--accent'))] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { tooltip: ttMoney, legend: { position: 'bottom', labels: { boxWidth: 10 } } }, scales: { y: { ticks: { callback: moneyTick } }, x: { ticks: { maxTicksLimit: 8 } } } } };
    });
  }
  return `<div class="layout-side" style="grid-template-columns:300px minmax(0,1fr)">
    <div class="stack">
      <div class="panel stack"><h2>Your scenarios</h2>
        <div class="scen-list">${S.scenarios.map(s => `<div class="scen" role="button" tabindex="0" data-act="pickScen" data-id="${s.id}" aria-selected="${s.id === S.compareId}"><div class="scen-name"><b>${esc(s.name)}</b><span class="small muted">${planDiff(s).length} change${planDiff(s).length === 1 ? '' : 's'} from baseline</span></div></div>`).join('') || '<p class="small muted">A scenario is a copy of your budget you can change without touching the real one.</p>'}</div>
        <button class="btn primary" data-act="newScen">+ New scenario</button>
      </div>
    </div>
    <div class="stack">${sc ? `
      <div class="panel stack">
        <div class="panel-head" style="margin:0"><input type="text" aria-label="Scenario name" data-bind="N.${sc.id}" data-rr="blur" value="${esc(sc.name)}" style="font-family:var(--font-head);font-size:1.4rem;font-weight:600;flex:1;min-width:200px">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn sm" data-act="dupScen" data-id="${sc.id}">Duplicate</button>
            <button class="btn sm" data-act="resetScen" data-id="${sc.id}">Undo all changes</button>
            <button class="btn sm" data-act="promoteScen" data-id="${sc.id}">Make this my real budget</button>
            <button class="btn sm danger" data-act="delScen" data-id="${sc.id}">Delete</button></div></div>
        <div><h3 style="margin-bottom:8px">What if…</h3>
          <div class="fields" style="align-items:end"><label class="field">Change<select id="chgType">${CHANGE_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><span id="chgFields" style="display:contents">${chgFields('amount', sc)}</span><button class="btn primary" data-act="applyChange" data-id="${sc.id}" style="align-self:end">Apply</button></div></div>
        <div><h3 style="margin-bottom:6px">Changes in this scenario</h3><div id="diffList"></div>
          <p class="small muted" style="margin-top:8px">For anything else, <button class="btn sm" data-act="ws" data-v="${S.active === sc.id ? 'base' : sc.id}">${S.active === sc.id ? 'stop editing this scenario' : 'open this scenario in the full budget editor'}</button></p></div>
      </div>
      <div class="panel"><div class="panel-head"><h2>Compared with the baseline</h2>${horizonSeg()}</div>
        <div class="diff-grid" id="diffs"></div>
        <div class="grid g2" style="margin-top:14px"><div class="chart-box"><canvas id="chScenBar" aria-label="Baseline vs scenario"></canvas></div><div class="chart-box"><canvas id="chScenLine" aria-label="Totals baseline vs scenario"></canvas></div></div>
        <div class="tbl-wrap" id="goalDiff" style="margin-top:14px"></div>
        <div class="flags" id="scenFlags" style="margin-top:12px"></div>
      </div>` : '<div class="panel empty">Make a new scenario, then try changes like a rent increase, a new job, or putting more toward a goal. Your real budget stays as it is.</div>'}
    </div></div>`;
}
function cmp() { const sc = S.scenarios.find(s => s.id === S.compareId); return sc ? compare(S.baseline, sc) : null; }
function updScen() {
  const c = cmp(); if (!c || !$('#diffs')) return;
  const sc = S.scenarios.find(s => s.id === S.compareId);
  diffItems = planDiff(sc);
  $('#diffList').innerHTML = diffItems.length ? diffItems.map((d, i) => `<div class="kv"><span>${esc(d.text)}</span><button class="btn sm" data-act="undoDiff" data-v="${i}">Undo</button></div>`).join('') : '<p class="small muted">No changes yet. Same as your baseline.</p>';
  const d = (label, v, sub) => `<div class="diff"><span>${label}</span><b class="${v < -0.5 ? 'neg' : v > 0.5 ? 'pos' : ''}">${v > 0.5 ? '+' : ''}${M(v)}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const last = c.fb.rows[Math.min(S.horizon, c.fb.rows.length) - 1], lastA = c.fa.rows[Math.min(S.horizon, c.fa.rows.length) - 1];
  $('#diffs').innerHTML = d('Each month', c.monthlyDiff, `${M(c.B.hh.remaining)} left vs ${M(c.A.hh.remaining)}`) + d('Each year', c.annualDiff) +
    d(nm('dom') + ' each month', c.domDiff, `${M(c.B.P.dom.remaining)} left`) + d(nm('sid') + ' each month', c.sidDiff, `${M(c.B.P.sid.remaining)} left`) +
    d('Next 12 months, actual calendar', c.firstYearCalendar.scen - c.firstYearCalendar.base, 'counts pay gaps & one-time costs') +
    d(`Total after ${S.horizon} months`, last.total - lastA.total, `${M0(last.total)} vs ${M0(lastA.total)}`);
  $('#goalDiff').innerHTML = c.goals.length ? `<table><thead><tr><th>Goal</th><th>Baseline finish</th><th>Scenario finish</th><th>Change</th></tr></thead><tbody>${c.goals.map(g => `<tr><td>${esc(g.name)}</td><td>${g.existsInBase ? (g.base ? monthName(g.base) : 'No money going in') : 'Not in baseline'}</td><td>${g.scen ? monthName(g.scen) : 'No money going in'}</td><td class="${g.diff > 0 ? 'neg' : g.diff < 0 ? 'pos' : ''}">${g.diff === null ? '' : g.diff === 0 ? 'Same' : (g.diff > 0 ? g.diff + ' mo later' : -g.diff + ' mo sooner')}</td></tr>`).join('')}</tbody></table>` : '';
  const fl = [...c.B.flags]; for (const w of ['dom', 'sid']) if (c.fb.firstNegative[w]) fl.push({ level: 'bad', text: `In this scenario ${nm(w)}’s checking goes negative in ${monthLong(c.fb.firstNegative[w].key)} (${M0(c.fb.firstNegative[w][w].cash)}).` });
  $('#scenFlags').innerHTML = (fl.length ? fl : [{ level: 'ok', text: 'Nobody runs short in this scenario.' }]).map(f => `<div class="flag ${f.level}">${IC[f.level === 'bad' ? 'warn' : 'ok']}<span>${esc(f.text)}</span></div>`).join('');
}

/* =========================================================
   VIEW: Forecast
   ========================================================= */
function vForecast() {
  const s = plan().settings;
  defChart('chFc', () => cashChartCfg(F.rows.slice(0, S.horizon)));
  const set = (k, label, step = 1, money = true) => `<label class="field">${label}${money ? `<span class="money-in"><span>$</span><input type="number" step="${step}" data-bind="S.${k}" data-t="num" value="${k.split('.').reduce((o, x) => o[x], s)}"></span>` : `<input type="number" step="${step}" data-bind="S.${k}" data-t="num" value="${k.split('.').reduce((o, x) => o[x], s)}">`}</label>`;
  return `<div class="stack">
    <div class="panel"><div class="panel-head"><div><h2>Starting point and assumptions</h2><p>Balances on the first day of ${monthLong(s.start)}. Use the Accounts page to fill these in for you.</p></div></div>
      <div class="fields">
        <label class="field">Forecast starts<input type="month" data-bind="S.start" data-rr="1" value="${s.start}"></label>
        ${set('cash.dom', nm('dom') + ' checking', 1)}${set('cash.sid', nm('sid') + ' checking', 1)}${set('savingsBal', 'Savings accounts', 1)}${set('investBal', 'Investments', 1)}
      </div>
      <details><summary>Optional growth guesses (leave at 0 if you’re not sure)</summary>
        <p class="small muted" style="margin-bottom:10px">Nobody can predict these. At 0, the forecast only counts money you actually put in. If you do fill one in, treat the result as a rough maybe, not a plan.</p>
        <div class="fields">
          <label class="field">${esc(nm('dom'))} raise per year (%)<input type="number" step="0.1" data-bind="P.dom.raisePct" data-t="num" value="${plan().people.dom.raisePct}"></label>
          <label class="field">${esc(nm('sid'))} raise per year (%)<input type="number" step="0.1" data-bind="P.sid.raisePct" data-t="num" value="${plan().people.sid.raisePct}"></label>
          ${set('inflationPct', 'Bills go up per year (%)', .1, false)}${set('savingsRatePct', 'Savings account interest (%)', .05, false)}${set('investReturnPct', 'Investment growth (%)', .1, false)}
        </div></details>
      <p class="small muted" style="margin-top:10px">Paychecks land on real dates from each person’s payday, so three-paycheck months show up where they happen. Yearly and quarterly bills are spread evenly, like a sinking fund; one-time items hit their own month. Goal “already saved” amounts are part of the balances above, so they aren’t added again.</p></div>
    <div class="panel"><div class="panel-head"><h2>Projected balances</h2>${horizonSeg()}</div><div class="chart-box tall"><canvas id="chFc" aria-label="Projected balances"></canvas></div></div>
    <div class="grid g2">
      <div class="panel stack"><div class="panel-head" style="margin:0"><h2>Extra income</h2><button class="btn sm" data-act="addInc">+ Add bonus or extra pay</button></div>
        ${plan().incomeEvents.map(ev => `<div class="fields" style="align-items:end"><label class="field">What<input type="text" data-bind="I.${ev.id}.name" value="${esc(ev.name)}"></label><label class="field">Who<select data-bind="I.${ev.id}.who"><option value="dom" ${ev.who === 'dom' ? 'selected' : ''}>${esc(nm('dom'))}</option><option value="sid" ${ev.who === 'sid' ? 'selected' : ''}>${esc(nm('sid'))}</option></select></label><label class="field">Amount (after tax)<span class="money-in"><span>$</span><input type="number" data-bind="I.${ev.id}.amount" data-t="num" value="${ev.amount}"></span></label><label class="field">Date<input type="date" data-bind="I.${ev.id}.date" value="${ev.date}"></label><button class="btn sm danger" data-act="delInc" data-id="${ev.id}">Remove</button></div>`).join('') || '<p class="small muted">Add overtime, a bonus or a tax refund to see it in the forecast.</p>'}</div>
      <div class="panel stack"><h2>How much could we spend on a trip?</h2>
        <div class="fields"><label class="field">In which month<input type="month" id="roomMonth" value="${addMonths(s.start, 8)}"></label><label class="field">Keep at least this in checking<span class="money-in"><span>$</span><input type="number" id="roomBuf" value="1000"></span></label></div>
        <p id="roomOut"></p></div>
    </div>
    <div class="panel"><details open><summary>Month by month</summary><div class="tbl-wrap" id="fcTable" style="max-height:520px;overflow-y:auto"></div></details>
      <details><summary>Year by year</summary><div class="tbl-wrap" id="fcYear"></div></details></div></div>`;
}
function updForecast() {
  const rows = F.rows.slice(0, S.horizon);
  $('#fcTable').innerHTML = `<table><thead><tr><th>Month</th><th>${esc(nm('dom'))} in</th><th>${esc(nm('dom'))} out</th><th>${esc(nm('dom'))} checking</th><th>${esc(nm('sid'))} in</th><th>${esc(nm('sid'))} out</th><th>${esc(nm('sid'))} checking</th><th>Savings + goals</th><th>Investments</th><th>Total</th><th>Notes</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.dom.checks === 3 || r.sid.checks === 3 ? 'three' : ''}"><td>${monthName(r.key)}</td><td>${M0(r.dom.income + r.dom.extra)}</td><td>${M0(r.dom.out)}</td><td class="${r.dom.cash < 0 ? 'neg' : ''}">${M0(r.dom.cash)}</td><td>${M0(r.sid.income + r.sid.extra)}</td><td>${M0(r.sid.out)}</td><td class="${r.sid.cash < 0 ? 'neg' : ''}">${M0(r.sid.cash)}</td><td>${M0(r.savings + r.goalFund)}</td><td>${M0(r.invest)}</td><td><b>${M0(r.total)}</b></td><td style="text-align:left" class="muted">${[r.dom.checks === 3 ? '3 paychecks: ' + esc(nm('dom')) : '', r.sid.checks === 3 ? '3 paychecks: ' + esc(nm('sid')) : '', r.dom.paused ? esc(nm('dom')) + ' unpaid' : '', r.sid.paused ? esc(nm('sid')) + ' unpaid' : '', ...r.events.map(esc)].filter(Boolean).join('; ')}</td></tr>`).join('')}</tbody></table><p class="small muted" style="margin-top:6px">Months marked ·3 include a third paycheck.</p>`;
  const yrs = [];
  for (let i = 0; i < rows.length; i += 12) { const ch = rows.slice(i, i + 12); yrs.push({ label: `${monthName(ch[0].key)} – ${monthName(ch[ch.length - 1].key)}`, inc: ch.reduce((s, r) => s + r.dom.income + r.sid.income + r.dom.extra + r.sid.extra, 0), spend: ch.reduce((s, r) => s + r.dom.spend + r.sid.spend + r.dom.oneTime + r.sid.oneTime, 0), save: ch.reduce((s, r) => s + r.dom.save + r.sid.save + r.dom.invest + r.sid.invest + r.dom.goals + r.sid.goals, 0), end: ch[ch.length - 1].total }); }
  $('#fcYear').innerHTML = `<table><thead><tr><th>Period</th><th>Take-home</th><th>Bills & one-time costs</th><th>Saved & invested</th><th>Left in checking</th><th>Total at end</th></tr></thead><tbody>${yrs.map(y => `<tr><td>${y.label}</td><td>${M0(y.inc)}</td><td>${M0(y.spend)}</td><td>${M0(y.save)}</td><td>${M0(y.inc - y.spend - y.save)}</td><td><b>${M0(y.end)}</b></td></tr>`).join('')}</tbody></table>`;
  roomCalc();
}
function roomCalc() {
  const el = $('#roomOut'); if (!el) return;
  const mk = $('#roomMonth').value, buf = +$('#roomBuf').value || 0;
  const idx = F.rows.findIndex(r => r.key === mk);
  if (idx < 0) { el.innerHTML = `<span class="muted">Pick a month inside the forecast (through ${monthName(F.rows[F.rows.length - 1].key)}). Lengthen the forecast to look further out.</span>`; return; }
  const after = F.rows.slice(idx);
  const minHH = Math.min(...after.map(r => r.checking));
  const room = Math.max(0, minHH - buf);
  el.innerHTML = `You could spend about <b>${M0(room)}</b> in ${monthLong(mk)} without your combined checking dropping below ${M0(buf)} at any point afterward in the forecast, and without touching savings, investments or goal money.${room > 0 ? ` That’s roughly ${M0(Math.max(0, after[0].dom.cash - buf / 2))} from ${esc(nm('dom'))} and ${M0(Math.max(0, after[0].sid.cash - buf / 2))} from ${esc(nm('sid'))} going by that month’s balances.` : ' Add starting balances above if you already have cash set aside.'}`;
}

/* =========================================================
   VIEW: Save & export
   ========================================================= */
function vData() {
  return `<div class="grid g2">
    <div class="panel stack"><h2>Where your data lives</h2>
      <p>Everything is saved in this browser on this device and nowhere else. Nothing is sent to an outside service. To use the plan on another device, or share it between ${esc(nm('dom'))} and ${esc(nm('sid'))}, export a backup and import it there.</p>
      <p class="small ${storageOK ? 'muted' : 'neg'}">${storageOK ? 'Saving automatically as you edit.' : 'This browser is blocking storage, so changes will be lost when you close the page. Export a backup now.'}</p></div>
    <div class="panel stack"><h2>Export</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="exportXlsx">Download Excel workbook</button><button class="btn" data-act="exportCsv">Download budget CSV</button><button class="btn" data-act="exportJson">Download full backup</button><button class="btn" data-act="copyJson">Copy backup to clipboard</button></div>
      <p class="small muted">The workbook has sheets for the budget lines, per-person summary, goals, the month-by-month forecast and each scenario. It reflects whichever budget you’re working on right now.</p></div>
    <div class="panel stack"><h2>Import a backup</h2>
      <input type="file" id="impFile" accept=".json,application/json">
      <textarea id="impText" placeholder="Or paste backup text here"></textarea>
      <div><button class="btn" data-act="importText">Import pasted backup</button></div>
      <p class="small muted">Importing replaces the baseline and every scenario on this device.</p></div>
    <div class="panel stack"><h2>Start over</h2>
      <p>Put the baseline back to the original numbers from the brief (pay, rent, utilities, savings and the 50/50 shared splits). Scenarios are kept.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn danger" data-act="restore">Restore original baseline</button><button class="btn danger" data-act="wipe">Delete everything</button></div></div>
  </div>`;
}
function buildSheets() {
  const p = eplan(), c = summarize(p), f = forecast(p, levers(), Math.max(S.horizon, 12));
  const budget = [['Expense', 'Category', 'Type', 'Frequency', 'Amount', 'Date (one-time)', 'Shared', `${nm('dom')} %`, `${nm('sid')} %`, 'Monthly equivalent', `${nm('dom')} monthly`, `${nm('sid')} monthly`]];
  for (const e of p.expenses) { const m = monthlyOf(e); budget.push([e.name, CATS[e.cat].label, CATS[e.cat].kind === 'spend' ? 'Expense' : 'Savings transfer', FREQ[e.freq].label, +e.amount, e.date || '', e.shared ? 'Yes' : 'No', +e.domPct, 100 - e.domPct, r2(m), r2(m * e.domPct / 100), r2(m * (100 - e.domPct) / 100)]); }
  const sum = [['Line', nm('dom') + ' monthly', nm('sid') + ' monthly', 'Household monthly', 'Household yearly']];
  const add = (l, k) => sum.push([l, r2(c.P.dom[k]), r2(c.P.sid[k]), r2(c.hh[k]), r2(c.hh[k] * 12)]);
  add('Take-home (avg month)', 'income'); add('Bills & living', 'spend'); add('Operating surplus', 'operating'); add('Cash savings', 'save'); add('Investments', 'invest'); add('Goals (new money)', 'goalsNew'); add('Total saving', 'savingsTotal'); add('Left over', 'remaining');
  sum.push([]); sum.push(['Net per paycheck', p.people.dom.net, p.people.sid.net, r2(p.people.dom.net + p.people.sid.net)]); sum.push(['Two-paycheck month', r2(c.P.dom.twoCheck), r2(c.P.sid.twoCheck), r2(c.P.dom.twoCheck + c.P.sid.twoCheck)]); sum.push(['Three-paycheck month', r2(c.P.dom.threeCheck), r2(c.P.sid.threeCheck), r2(c.P.dom.threeCheck + c.P.sid.threeCheck)]);
  const goals = [['Goal', 'Target', 'Target date', 'Already saved', nm('dom') + '/mo', nm('dom') + ' source', nm('sid') + '/mo', nm('sid') + ' source', 'Growth %/yr', 'Remaining', '% complete', 'Required/mo for target date', 'Estimated finish']];
  for (const g of p.goals) { const st = goalStatus(g, p.settings.start); const src = id => id === 'new' || !id ? 'New money' : (p.expenses.find(e => e.id === id)?.name || 'New money'); goals.push([g.name, g.target, g.targetDate, g.saved, g.dom, src(g.domSrc), g.sid, src(g.sidSrc), g.ratePct, r2(st.remaining), r2(st.pct), r2(st.required), st.eta || 'n/a']); }
  const fc = [['Month', nm('dom') + ' paychecks', nm('dom') + ' income', nm('dom') + ' out', nm('dom') + ' checking', nm('sid') + ' paychecks', nm('sid') + ' income', nm('sid') + ' out', nm('sid') + ' checking', 'Savings + goals', 'Investments', 'Total', 'Notes']];
  for (const r of f.rows) fc.push([r.key, r.dom.checks, r2(r.dom.income + r.dom.extra), r2(r.dom.out), r2(r.dom.cash), r.sid.checks, r2(r.sid.income + r.sid.extra), r2(r.sid.out), r2(r.sid.cash), r2(r.savings + r.goalFund), r2(r.invest), r2(r.total), r.events.join('; ')]);
  const accts = [['Account', 'Type', 'Owner', 'Bucket', 'Kind', 'Balance', 'As of']];
  for (const a of S.accounts) for (const b of a.buckets) accts.push([a.name, ACCT_TYPES[a.type], a.owner === 'joint' ? 'Joint' : nm(a.owner), b.name, BUCKET_KINDS[b.kind], +b.balance || 0, a.asOf || '']);
  const debts = [['Debt', 'Type', 'Owner', 'Owed', 'Limit', 'APR %', 'Payment', 'Due day', 'Paid in full']];
  for (const d of S.debts) debts.push([d.name, DEBT_TYPES[d.type], d.owner === 'joint' ? 'Joint' : nm(d.owner), +d.balance || 0, +d.limit || 0, +d.apr || 0, +d.payment || 0, d.dueDay || '', d.payInFull ? 'Yes' : 'No']);
  const sheets = [['Accounts', accts], ['Debts', debts], ['Budget', budget], ['Summary', sum], ['Goals', goals], ['Forecast', fc]];
  for (const sc of S.scenarios) { const k = compare(S.baseline, sc); sheets.push([('Scen ' + sc.name).replace(/[\\/?*\[\]:]/g, '').slice(0, 31), [['Measure', 'Baseline', 'Scenario', 'Difference'], ['Household left over / mo', r2(k.A.hh.remaining), r2(k.B.hh.remaining), r2(k.monthlyDiff)], [nm('dom') + ' left over / mo', r2(k.A.P.dom.remaining), r2(k.B.P.dom.remaining), r2(k.domDiff)], [nm('sid') + ' left over / mo', r2(k.A.P.sid.remaining), r2(k.B.P.sid.remaining), r2(k.sidDiff)], ['Yearly cash flow', r2(k.A.hh.remaining * 12), r2(k.B.hh.remaining * 12), r2(k.annualDiff)], ...k.goals.map(g => ['Finish: ' + g.name, g.base || 'n/a', g.scen || 'n/a', g.diff ?? ''])]]); }
  return sheets;
}
const csvOf = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');
let dlCap = undefined;
async function offerFile(filename, data, mime) {
  if (dlCap === undefined) { try { dlCap = window.claude?.use ? await window.claude.use('downloads') : null; } catch (e) { dlCap = null; } }
  if (dlCap) {
    try { await dlCap.save({ filename, data }); toast('Saved ' + filename); return; }
    catch (e) { if (e && e.code === 'declined') return; if (e && e.code === 'rate_limited') { toast('A save prompt is already open.'); return; } }
  }
  try { const blob = data instanceof Blob ? data : new Blob([data], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  catch (e) { toast('Downloads aren’t available here. Use “Copy backup to clipboard”.'); }
}
const stamp = () => fmtISO(new Date());

/* ---------- binding ---------- */
function target(path) {
  const parts = path.split('.'); const t = parts.shift();
  if (t === 'P') return [plan().people[parts.shift()], parts];
  const id0 = ['P','S'].includes(t) ? null : parts.shift();
  if (t === 'E') return [plan().expenses.find(e => e.id === id0), parts];
  if (t === 'G') return [plan().goals.find(e => e.id === id0), parts];
  if (t === 'I') return [plan().incomeEvents.find(e => e.id === id0), parts];
  if (t === 'S') return [plan().settings, parts];
  if (t === 'L') return [S.scenarios.find(s => s.id === id0)?.levers, parts];
  if (t === 'D') return [S.debts.find(x => x.id === id0), parts];
  if (t === 'A') return [S.accounts.find(a => a.id === id0), parts];
  if (t === 'B') { const aid = id0, bid = parts.shift(); const a = S.accounts.find(x => x.id === aid); return [a ? a.buckets.find(x => x.id === bid) : null, parts]; }
  if (t === 'N') return [S.scenarios.find(s => s.id === id0), ['name']];
  return [null, []];
}
function setBind(path, v) {
  let [o, parts] = target(path); if (!o) return;
  while (parts.length > 1) o = o[parts.shift()];
  o[parts[0]] = v;
}
function readVal(el) {
  if (el.type === 'checkbox') return el.checked;
  if (el.dataset.t === 'num') { const n = parseFloat(el.value); return isFinite(n) ? n : 0; }
  return el.value;
}
function syncSplitUI(id, v) {
  const r = document.querySelector(`.exp[data-id="${id}"] input.split`); if (r) { r.value = v; r.style.setProperty('--p', v); }
  const a = document.querySelector(`[data-pct-dom="${id}"]`), b = document.querySelector(`[data-pct-sid="${id}"]`);
  if (a) a.textContent = pct(v); if (b) b.textContent = pct(100 - v);
}
function changed(rr) { persist(); if (rr) render(); else update(); }

document.addEventListener('input', ev => {
  const el = ev.target;
  if (el.id === 'roomMonth' || el.id === 'roomBuf') { roomCalc(); return; }
  const b = el.dataset.bind; if (!b) return;
  if (el.tagName === 'SELECT' || el.type === 'checkbox') return; // handled on change
  if (el.type === 'date' || el.type === 'month') { if (!el.value) return; }
  setBind(b, readVal(el));
  if (el.classList.contains('split')) { const id = b.split('.')[1]; syncSplitUI(id, +el.value); }
  if (el.dataset.rr === '1') { changed(true); return; }
  if (b.startsWith('N.') || b.endsWith('.name') && b.startsWith('P.')) { persist(); return; } // names update on blur
  changed(false);
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'wsSel') { setActive(el.value); return; }
  if (el.id === 'chgType') { const sc = S.scenarios.find(x => x.id === S.compareId); if (sc) $('#chgFields').innerHTML = chgFields(el.value, sc); return; }
  if (['planEF', 'planBuf', 'planHi'].includes(el.id)) { const o = planOpts(); o[{ planEF: 'efMonths', planBuf: 'buffer', planHi: 'hiApr' }[el.id]] = +el.value; persist(); render(); return; }
  if (el.id === 'lookSel') { look = el.value; try { localStorage.setItem('kitect-pal', look); } catch (e) {} applyLook(); render(); return; }
  if (el.id === 'impFile') { const f = el.files[0]; if (f) f.text().then(importText).catch(() => toast('Couldn’t read that file.')); return; }
  const b = el.dataset.bind; if (!b) return;
  if (el.tagName === 'SELECT' || el.type === 'checkbox') { setBind(b, readVal(el)); changed(el.dataset.rr === '1' || b.includes('Src') || b.endsWith('.who') ? true : false); return; }
  if (el.dataset.rr === 'blur') { setBind(b, readVal(el)); changed(true); }
});
document.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[role="button"][data-act]')) { ev.preventDefault(); ev.target.click(); } });

function setActive(id) { S.active = id; persist(); render(); }
function confirmAct(msg) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'modal-bg';
    o.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="mTxt"><p id="mTxt">${esc(msg)}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-m="0">Cancel</button><button class="btn primary" data-m="1">Continue</button></div></div>`;
    const done = v => { o.remove(); document.removeEventListener('keydown', key); res(v); };
    const key = ev => { if (ev.key === 'Escape') done(false); };
    o.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('[data-m]'); if (b) done(b.dataset.m === '1'); else if (ev.target === o) done(false); });
    document.addEventListener('keydown', key); document.body.appendChild(o); o.querySelector('[data-m="1"]').focus();
  });
}
function cloneScen(name, fromPlan) { return { id: uid(), name, plan: clone(fromPlan || S.baseline), levers: defaultLevers() }; }

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, v = el.dataset.v, id = el.dataset.id;
  const p = plan();
  switch (a) {
    case 'nav': S.view = v; persist(); render(); window.scrollTo(0, 0); break;
    case 'ws': setActive(v); break;
    case 'theme': cycleTheme(); break;
    case 'horizon': S.horizon = +v; persist(); render(); break;
    case 'split': { const e = p.expenses.find(x => x.id === id); e.domPct = v === 'prop' ? proportionalDomPct(eplan()) : +v; syncSplitUI(id, e.domPct); changed(false); break; }
    case 'splitAll': { const val = v === 'prop' ? proportionalDomPct(eplan()) : +v; p.expenses.filter(e => e.shared).forEach(e => { e.domPct = val; syncSplitUI(e.id, val); }); changed(false); toast('Updated every shared bill'); break; }
    case 'addExp': p.expenses.push({ id: uid(), name: 'New item', amount: 0, freq: 'monthly', cat: v, domPct: CATS[v].kind === 'spend' ? 50 : 100, shared: CATS[v].kind === 'spend' }); changed(true); break;
    case 'delExp': { const e = p.expenses.find(x => x.id === id); if (!await confirmAct(`Delete “${e.name}”?`)) return; p.expenses = p.expenses.filter(x => x.id !== id); p.goals.forEach(g => { if (g.domSrc === id) g.domSrc = 'new'; if (g.sidSrc === id) g.sidSrc = 'new'; }); changed(true); break; }
    case 'addGoal': p.goals.push(newGoal($('#newGoalType').value)); changed(true); break;
    case 'delGoal': { const g = p.goals.find(x => x.id === id); if (!await confirmAct(`Delete the goal “${g.name}”?`)) return; p.goals = p.goals.filter(x => x.id !== id); changed(true); break; }
    case 'goalFund': {
      const g = p.goals.find(x => x.id === id), ge = eplan().goals.find(x => x.id === id), req = goalRequiredMonthly(ge, p.settings.start);
      if (v === 'pauseDom') g.dom = 0; else if (v === 'pauseSid') g.sid = 0;
      else { const share = v === 'prop' ? proportionalDomPct(eplan()) / 100 : .5; g.dom = Math.ceil(req * share); g.sid = Math.ceil(req * (1 - share)); }
      changed(true); break;
    }
    case 'moveGoal': {
      const amt = +$('#mvAmt').value || 0, who = $('#mvWho').value, from = p.goals.find(g => g.id === $('#mvFrom').value), to = p.goals.find(g => g.id === $('#mvTo').value);
      if (!from || !to || from === to) { toast('Pick two different goals.'); return; }
      const ws = who === 'both' ? [['dom', amt / 2], ['sid', amt / 2]] : [[who, amt]];
      for (const [w, x] of ws) { const mv = Math.min(x, from[w]); from[w] = r2(from[w] - mv); to[w] = r2(to[w] + mv); if (from[w + 'Src'] && from[w + 'Src'] !== 'new' && !to[w]) to[w + 'Src'] = from[w + 'Src']; }
      changed(true); toast(`Moved to ${to.name}`); break;
    }
    case 'addInc': p.incomeEvents.push({ id: uid(), name: 'Bonus', who: 'dom', amount: 500, date: fmtISO(parseD(addMonths(p.settings.start, 3) + '-15')) }); changed(true); break;
    case 'delInc': p.incomeEvents = p.incomeEvents.filter(x => x.id !== id); changed(true); break;
    case 'newScen': { const sc = cloneScen(`What if #${S.scenarios.length + 1}`); S.scenarios.push(sc); S.compareId = sc.id; persist(); render(); toast('New scenario: a copy of your budget'); break; }
    case 'applyChange': { const sc = S.scenarios.find(x => x.id === id); const err = applyChange(sc); if (err) { toast(err); return; } persist(); render(); toast('Change applied'); break; }
    case 'undoDiff': { const sc = S.scenarios.find(x => x.id === S.compareId); const d = diffItems[+v]; if (sc && d) { d.undo(sc); persist(); render(); } break; }
    case 'pickScen': S.compareId = id; persist(); render(); break;
    case 'dupScen': { const s0 = S.scenarios.find(x => x.id === id); const sc = { ...clone(s0), id: uid(), name: s0.name + ' (copy)' }; S.scenarios.push(sc); S.compareId = sc.id; persist(); render(); break; }
    case 'resetScen': { const sc = S.scenarios.find(x => x.id === id); if (!await confirmAct(`Undo every change in “${sc.name}” so it matches your baseline?`)) return; sc.plan = clone(S.baseline); sc.levers = defaultLevers(); persist(); render(); toast('Scenario reset'); break; }
    case 'promoteScen': { const sc = S.scenarios.find(x => x.id === id); if (!await confirmAct(`Make “${sc.name}” your real budget? Its changes replace your current baseline. Temporary pay gaps aren’t carried over.`)) return; S.baseline = clone(effectivePlan(sc.plan, sc.levers)); S.active = 'base'; persist(); render(); toast('Baseline updated'); break; }
    case 'delScen': { const sc = S.scenarios.find(x => x.id === id); if (!await confirmAct(`Delete the scenario “${sc.name}”?`)) return; S.scenarios = S.scenarios.filter(x => x.id !== id); if (S.active === id) S.active = 'base'; S.compareId = null; persist(); render(); break; }
    case 'exportCsv': offerFile(`household-budget-${stamp()}.csv`, csvOf(buildSheets()[2][1]), 'text/csv'); break;
    case 'exportJson': offerFile(`household-plan-backup-${stamp()}.json`, JSON.stringify(S, null, 2), 'application/json'); break;
    case 'copyJson': try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { const t = $('#impText'); t.value = JSON.stringify(S); t.select(); toast('Select-all and copy the text in the import box'); } break;
    case 'exportXlsx': {
      if (!window.XLSX) { toast('Excel export didn’t load. Use the CSV instead.'); return; }
      const wb = XLSX.utils.book_new(); const used = new Set();
      for (let [n, rows] of buildSheets()) { let nn = n, i = 2; while (used.has(nn)) nn = n.slice(0, 28) + ' ' + i++; used.add(nn); const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map((_, j) => ({ wch: j === 0 ? 30 : 16 })); XLSX.utils.book_append_sheet(wb, ws, nn); }
      const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      offerFile(`household-plan-${stamp()}.xlsx`, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); break;
    }
    case 'splitEven': { plan().expenses.filter(e => e.shared).forEach(e => e.domPct = +v); changed(true); toast(`Shared bills now split ${v} / ${100 - v}`); break; }
    case 'addDebt': S.debts.push({ id: uid(), name: v === 'credit' ? 'New card' : 'New loan', type: v, owner: 'joint', balance: 0, limit: 0, apr: 0, payment: 0, dueDay: '', payInFull: v === 'credit' }); changed(true); break;
    case 'delDebt': { const d = S.debts.find(x => x.id === id); if (!await confirmAct(`Remove “${d.name}”?`)) return; S.debts = S.debts.filter(x => x.id !== id); changed(true); break; }
    case 'snap': { const a = acctTotals(), d = debtTotals(); const date = fmtISO(new Date()); S.snapshots = S.snapshots.filter(s => s.date !== date); S.snapshots.push({ date, assets: r2(a.all), debts: r2(d.all), net: r2(a.all - d.all) }); S.snapshots.sort((x, y) => x.date < y.date ? -1 : 1); changed(true); toast('Snapshot saved for today'); break; }
    case 'delSnap': S.snapshots = S.snapshots.filter(s => s.date !== v); changed(true); break;
    case 'addAcct': S.accounts.push({ id: uid(), name: 'New account', type: 'bank', owner: 'joint', asOf: '', buckets: [{ id: uid(), name: 'Checking', kind: 'checking', balance: 0 }] }); changed(true); break;
    case 'delAcct': { const ac = S.accounts.find(x => x.id === id); if (!await confirmAct(`Remove the account “${ac.name}” and its buckets?`)) return; S.accounts = S.accounts.filter(x => x.id !== id); changed(true); break; }
    case 'addBucket': { const ac = S.accounts.find(x => x.id === id); if (ac.buckets.length >= MAX_BUCKETS) { toast(`Up to ${MAX_BUCKETS} buckets per account`); return; } const kind = ac.type === 'stocks' ? 'investment' : ac.type === 'crypto' ? 'crypto' : 'savings'; ac.buckets.push({ id: uid(), name: 'New bucket', kind, balance: 0 }); changed(true); break; }
    case 'delBucket': { const ac = S.accounts.find(x => x.id === id); ac.buckets = ac.buckets.filter(x => x.id !== v); changed(true); break; }
    case 'useBalances': {
      const st = plan().settings, t = { dom: 0, sid: 0 }; let sav = 0, inv = 0;
      for (const ac of S.accounts) for (const b of ac.buckets) { const x = +b.balance || 0; if (b.kind === 'checking') { if (ac.owner === 'joint') { t.dom += x / 2; t.sid += x / 2; } else t[ac.owner] += x; } else if (b.kind === 'investment' || b.kind === 'crypto') inv += x; else sav += x; }
      for (const d of S.debts) if (d.type === 'credit' && d.payInFull) { const x = +d.balance || 0; if (d.owner === 'joint') { t.dom -= x / 2; t.sid -= x / 2; } else t[d.owner] -= x; }
      st.cash.dom = r2(t.dom); st.cash.sid = r2(t.sid); st.savingsBal = r2(sav); st.investBal = r2(inv);
      changed(true); toast(`Forecast now starts from your balances${W() ? ' (this scenario)' : ''}`); break;
    }
    case 'importText': importText($('#impText').value); break;
    case 'restore': if (!await confirmAct('Put the baseline back to the original numbers? Your scenarios stay.')) return; S.baseline = defaultPlan(); S.active = 'base'; persist(); render(); toast('Original baseline restored'); break;
    case 'wipe': if (!await confirmAct('Delete the baseline, goals and every scenario from this device?')) return; S = freshState(); S.view = 'data'; persist(); render(); toast('Everything reset'); break;
  }
});
async function importText(txt) {
  try {
    const d = JSON.parse(txt);
    if (!d || !d.baseline || !d.baseline.people || !Array.isArray(d.baseline.expenses)) throw 0;
    if (!await confirmAct('Replace everything on this device with this backup?')) return;
    S = { ...freshState(), ...d }; S.view = 'dashboard'; S.active = S.scenarios.some(s => s.id === S.active) ? S.active : 'base';
    persist(); render(); toast('Backup imported');
  } catch (e) { toast('That isn’t a backup from this app.'); }
}

/* ---------- theme ---------- */
const PALETTES = { french: 'The French Dispatch', budapest: 'The Grand Budapest Hotel', moonrise: 'Moonrise Kingdom', tenenbaums: 'The Royal Tenenbaums', aquatic: 'The Life Aquatic', fox: 'Fantastic Mr. Fox', asteroid: 'Asteroid City', darjeeling: 'The Darjeeling Limited' };
let look = 'french'; try { look = localStorage.getItem('kitect-pal') || 'french'; } catch (e) {} if (!PALETTES[look]) look = 'french';
function applyLook() { document.documentElement.removeAttribute('data-look'); document.documentElement.setAttribute('data-pal', look); }
let theme = 'dark'; try { theme = localStorage.getItem(LS_THEME) || 'dark'; } catch (e) {}
function applyTheme() { if (theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', theme); }
function themeLabel() { return { auto: 'Night & day: auto', light: 'Day', dark: 'Night' }[theme]; }
function cycleTheme() { theme = { auto: 'light', light: 'dark', dark: 'auto' }[theme]; try { localStorage.setItem(LS_THEME, theme); } catch (e) {} applyTheme(); render(); }
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (theme === 'auto') render(); });

applyLook();
applyTheme();
render();
