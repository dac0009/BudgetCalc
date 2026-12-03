/* ===== Kite Court UI: views, events, storage. All math is in engine.js ===== */
const KEY = 'kitect-household-v2', OLD_KEY = 'kitect-household-plan-v1', THEME_KEY = 'kitect-theme', PAL_KEY = 'kitect-pal';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = n => money(n), M0 = n => money(Math.round(n), 0);
const pct = n => Math.round(n * 10) / 10 + '%';
const thisMonth = () => monthKey(new Date());
const today = () => { const d = new Date(); return monthKey(d) + '-' + String(d.getDate()).padStart(2, '0'); };
const monthName = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' }); };
const dateName = iso => iso ? new Date(...iso.split('-').map((v, i) => i === 1 ? v - 1 : +v)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

/* ---------- state & storage ---------- */
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
let S = migrate(readKey(KEY)) || migrate(readKey(OLD_KEY)) || defaultState();
let C = summarize(S), storageOK = true, saveTimer;
const nm = w => S.people[w].name || (w === 'dom' ? 'Dom' : 'Sidney');

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); storageOK = true; $('#saved').textContent = 'Saved on this device'; }
    catch (e) { storageOK = false; $('#saved').textContent = 'Not saved: this browser blocks storage. Download a backup.'; }
  }, 250);
}
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2400); }

/* ---------- icons ---------- */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${d}</svg>`;
const IC = {
  overview: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  budget: svg('<path d="M4 7h16M4 12h16M4 17h10"/><circle cx="17" cy="17" r="3"/>'),
  goals: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>'),
  accounts: svg('<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>'),
  settings: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  warn: svg('<path d="M12 9v4M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};
const VIEWS = { overview: 'Overview', budget: 'Budget', goals: 'Goals', accounts: 'Accounts', settings: 'Settings' };
const TITLES = { overview: 'Household overview', budget: 'Budget & who pays', goals: 'Savings goals', accounts: 'Accounts', settings: 'Settings & backup' };

/* ---------- rendering ---------- */
function render() {
  if (!VIEWS[S.view]) S.view = 'overview';
  const nav = Object.entries(VIEWS).map(([k, l]) => `<button data-act="nav" data-v="${k}" ${S.view === k ? 'aria-current="page"' : ''}>${IC[k]}<span>${l}</span></button>`).join('');
  $('#nav').innerHTML = nav; $('#bnav').innerHTML = nav;
  $('#topbar').innerHTML = `<h1>${TITLES[S.view]}</h1>`;
  $('#banner').innerHTML = S.notice?.length ? `<div class="banner"><ul>${S.notice.map(t => `<li>${esc(t)}</li>`).join('')}</ul><button class="btn sm" data-act="dismiss">Got it</button></div>` : '';
  $('#view').innerHTML = { overview: vOverview, budget: vBudget, goals: vGoals, accounts: vAccounts, settings: vSettings }[S.view]();
  update();
}

/** Refresh every live number without rebuilding inputs (keeps focus while typing). */
function update() {
  C = summarize(S);
  $$('[data-k]').forEach(el => {
    const v = outVal(el.dataset.k);
    el.textContent = el.dataset.f === 'pct' ? pct(v) : M(v);
    if (el.hasAttribute('data-sign')) { el.classList.toggle('neg', v < -0.005); el.classList.toggle('pos', v > 0.005); }
  });
  ({ overview: updOverview, budget: updBudget, goals: updGoals, accounts: updAccounts }[S.view] || (() => {}))();
}
function outVal(k) {
  const [t, a, b] = k.split('.');
  if (t === 'P') return C.P[a][b];
  if (t === 'hh') return C.hh[a];
  if (t === 'yr') return C.hh[a] * 12;
  if (t === 'cat') return C.hh.byCat[a] || 0;
  if (t === 'line') { const e = S.expenses.find(x => x.id === a); if (!e) return 0; return b === 'monthly' ? monthlyOf(e) : b === 'domPct' ? +e.domPct : b === 'sidPct' ? 100 - e.domPct : monthlyOf(e) * shareOf(e, b); }
  return 0;
}
function shortFlags() {
  return PEOPLE.filter(w => C.P[w].left < -0.5).map(w => {
    const x = evenSplitPct(S);
    return `<div class="flag bad">${IC.warn}<span><b>${esc(nm(w))} is short ${M0(-C.P[w].left)} a month.</b> ${x !== null ? `<button class="btn sm" data-act="splitAll" data-v="${x}">Split shared bills ${x} / ${100 - x} to even it out</button>` : 'Lower a savings or goal amount.'}</span></div>`;
  }).join('');
}

/* ---------- Overview ---------- */
function vOverview() {
  return `<section class="panel hero">
      <p class="hero-lead">Together you bring home <b data-k="hh.income"></b> a month. After bills, saving and goals, <b data-k="hh.left" data-sign></b> is left over.</p>
      <div class="alloc" id="alloc" role="img" aria-label="Where household income goes"></div>
      <div class="legend" id="legend"></div>
      <div class="flags" id="flags"></div>
      <div class="stats">
        <div class="stat"><span>Saving each month</span><b id="savingMo"></b><small>savings, investments and goals</small></div>
        <div class="stat"><span>Left over each year</span><b data-k="yr.left" data-sign></b></div>
        <div class="stat"><span>Net worth</span><b id="netWorth"></b><small><button class="link" data-act="nav" data-v="accounts">Update balances</button></small></div>
      </div>
    </section>
    <div class="grid g2">
      <div class="panel"><div class="panel-head"><h2>Each of you</h2><p>Average month</p></div><div class="people">${PEOPLE.map(personCard).join('')}</div></div>
      <div class="panel"><div class="panel-head"><h2>Goals</h2><button class="btn sm" data-act="nav" data-v="goals">Edit goals</button></div><div class="stack" id="goalBars"></div></div>
    </div>`;
}
function personCard(w) {
  return `<div class="person ${w}"><h3>${esc(nm(w))}</h3>
    <div class="kv"><span>Take-home</span><b data-k="P.${w}.income"></b></div>
    <div class="kv"><span>Bills</span><span data-k="P.${w}.bills"></span></div>
    <div class="kv"><span>Savings & investing</span><span data-k="P.${w}.save"></span></div>
    <div class="kv"><span>Goals</span><span data-k="P.${w}.goals"></span></div>
    <div class="kv total"><span>Left over</span><b data-k="P.${w}.left" data-sign></b></div></div>`;
}
function updOverview() {
  const bc = C.hh.byCat;
  const parts = [...Object.keys(CATS).map(c => [c, CATS[c].label, bc[c] || 0]), ['goals', 'Goals', C.hh.goals], ['free', 'Left over', Math.max(0, C.hh.left)]];
  $('#alloc').innerHTML = parts.map(([c, l, v]) => v > 0 ? `<div style="flex-grow:${v};background:var(--c-${c})" title="${l}: ${M(v)}"></div>` : '').join('');
  $('#legend').innerHTML = parts.filter(p => p[2] > 0 || p[0] === 'free').map(([c, l, v]) => `<div><i style="background:var(--c-${c})"></i>${l}<b>${M0(v)}</b></div>`).join('')
    + (C.hh.left < 0 ? `<div><i style="background:var(--bad)"></i>Over by<b class="neg">${M0(-C.hh.left)}</b></div>` : '');
  $('#flags').innerHTML = shortFlags();
  $('#savingMo').textContent = M(C.hh.save + C.hh.goals);
  const nw = worth().net; $('#netWorth').textContent = M(nw); $('#netWorth').classList.toggle('neg', nw < 0);
  const now = thisMonth();
  $('#goalBars').innerHTML = S.goals.length ? S.goals.map(g => {
    const st = goalStatus(g, now);
    const note = st.done ? '<span class="pos">Fully saved</span>' : !st.perMonth ? `Needs ${M0(st.needed)}/mo` : st.onTrack ? `On track for ${monthName(st.eta)}` : `<span class="neg">${st.monthsLate} mo late at this pace</span>`;
    return `<div><div class="row-between"><b>${esc(g.name)}</b><span class="small muted">${M0(+g.saved || 0)} of ${M0(+g.target || 0)}</span></div>
      <div class="progress"><div style="width:${st.pct}%"></div></div><div class="small muted">${note}</div></div>`;
  }).join('') : '<p class="empty">No goals yet.</p>';
}

/* ---------- Budget ---------- */
function vBudget() {
  const prop = proportionalDomPct(S);
  const groups = Object.entries(CATS).map(([cat, c]) => `<div class="cat-head"><h3><i style="background:var(--c-${cat})"></i>${c.label}</h3><span class="small muted"><b data-k="cat.${cat}"></b> a month</span></div>
    ${S.expenses.filter(e => e.cat === cat).map(expRow).join('')}
    <button class="btn sm add" data-act="addExp" data-v="${cat}">+ Add</button>`).join('');
  return `<div class="layout-side"><div class="stack">
    <div class="panel"><div class="panel-head"><h2>Take-home pay</h2><p>Per paycheck, every two weeks</p></div>
      <div class="grid g2 pay">${PEOPLE.map(w => `<div class="person ${w} fields">
        <label class="field">Name<input type="text" data-bind="people.${w}.name" data-rr value="${esc(S.people[w].name)}"></label>
        <label class="field">Net per paycheck${moneyIn(`people.${w}.net`, S.people[w].net)}</label>
        <p class="small muted span-all">About <b data-k="P.${w}.income"></b> in an average month</p></div>`).join('')}</div></div>
    <div class="panel"><div class="panel-head"><h2>Bills and saving</h2>
      <div class="btn-row"><span class="small muted">Split every shared bill</span><button class="btn sm" data-act="splitAll" data-v="50">50 / 50</button><button class="btn sm" data-act="splitAll" data-v="${prop}">By pay (${Math.round(prop)} / ${Math.round(100 - prop)})</button></div></div>
      ${groups}</div></div>
    <aside class="panel sticky stack" aria-label="Live totals"><h2>Each month</h2>
      ${PEOPLE.map(w => `<div><h3><span class="dot ${w}"></span>${esc(nm(w))}</h3>
        <div class="kv"><span>Take-home</span><span data-k="P.${w}.income"></span></div>
        <div class="kv"><span>Bills</span><span data-k="P.${w}.bills"></span></div>
        <div class="kv"><span>Saving & goals</span><span id="saveGoals-${w}"></span></div>
        <div class="kv total"><span>Left over</span><b data-k="P.${w}.left" data-sign></b></div></div>`).join('')}
      <div><h3>Household</h3><div class="kv total"><span>Left over</span><b data-k="hh.left" data-sign></b></div>
        <div class="kv"><span>Per year</span><b data-k="yr.left" data-sign></b></div></div>
      <div class="flags" id="flags"></div></aside></div>`;
}
const moneyIn = (bind, v, label = '') => `<span class="money-in"><span>$</span><input type="number" step="0.01" inputmode="decimal" ${label ? `aria-label="${esc(label)}"` : ''} data-bind="${bind}" data-num value="${v ?? 0}"></span>`;
function expRow(e) {
  const who = e.shared ? 'shared' : e.domPct >= 50 ? 'dom' : 'sid';
  return `<div class="exp" data-id="${e.id}">
    <div class="exp-top">
      <input type="text" class="exp-name" aria-label="Name" data-bind="exp.${e.id}.name" value="${esc(e.name)}">
      ${moneyIn(`exp.${e.id}.amount`, e.amount, 'Amount')}
      <select aria-label="How often" data-bind="exp.${e.id}.freq" data-rr>${Object.entries(FREQ).map(([k, f]) => `<option value="${k}" ${e.freq === k ? 'selected' : ''}>${f.label}</option>`).join('')}</select>
      <select aria-label="Who pays" data-who="${e.id}"><option value="shared" ${who === 'shared' ? 'selected' : ''}>Shared</option>${PEOPLE.map(w => `<option value="${w}" ${who === w ? 'selected' : ''}>${esc(nm(w))}</option>`).join('')}</select>
      <button class="icon-btn" data-act="delExp" data-id="${e.id}" aria-label="Delete ${esc(e.name)}">${IC.x}</button>
    </div>
    ${e.shared ? `<div class="exp-split">
      <span class="who dom"><b data-k="line.${e.id}.dom"></b><small>${esc(nm('dom'))} · <span data-k="line.${e.id}.domPct" data-f="pct"></span></small></span>
      <input type="range" class="split" min="0" max="100" step="1" value="${e.domPct}" style="--p:${e.domPct}" aria-label="${esc(nm('dom'))}'s share of ${esc(e.name)}" data-bind="exp.${e.id}.domPct" data-num>
      <span class="who sid"><b data-k="line.${e.id}.sid"></b><small>${esc(nm('sid'))} · <span data-k="line.${e.id}.sidPct" data-f="pct"></span></small></span></div>` : ''}
    ${e.cat === 'debt' ? `<div class="debt-row"><label class="field">Still owe${moneyIn(`exp.${e.id}.owed`, e.owed)}</label>
      <label class="field">Interest rate %<input type="number" step="0.01" data-bind="exp.${e.id}.apr" data-num value="${e.apr ?? 0}"></label>
      <span class="small" data-payoff="${e.id}"></span></div>` : ''}
    ${e.freq !== 'monthly' ? `<p class="note">About <b data-k="line.${e.id}.monthly"></b> a month</p>` : ''}
  </div>`;
}
function payoffText(e) {
  if (!(+e.owed > 0)) return '';
  const p = payoff(e.owed, e.apr, monthlyOf(e));
  if (p.months === Infinity) return `<span class="neg">${monthlyOf(e) > 0 ? 'This payment doesn’t cover the interest' : 'Add a payment'}</span>`;
  return `Paid off <b>${monthName(addMonths(thisMonth(), p.months))}</b>${p.interest > 0.5 ? ` · ${M0(p.interest)} in interest` : ''}`;
}
function updBudget() {
  for (const w of PEOPLE) $('#saveGoals-' + w).textContent = M(C.P[w].save + C.P[w].goals);
  for (const e of S.expenses) { const el = $(`[data-payoff="${e.id}"]`); if (el) el.innerHTML = payoffText(e); }
  $('#flags').innerHTML = shortFlags();
}

/* ---------- Goals ---------- */
function vGoals() {
  return `<div class="stack">
    <div class="panel row-between"><p id="goalSummary"></p><button class="btn primary" data-act="addGoal">+ Add goal</button></div>
    <div class="grid g3">${S.goals.map(g => `<div class="panel goal">
      <div class="goal-head"><input type="text" aria-label="Goal name" data-bind="goal.${g.id}.name" value="${esc(g.name)}"><button class="icon-btn" data-act="delGoal" data-id="${g.id}" aria-label="Delete ${esc(g.name)}">${IC.x}</button></div>
      <div class="fields">
        <label class="field">Goal${moneyIn(`goal.${g.id}.target`, g.target)}</label>
        <label class="field">Saved so far${moneyIn(`goal.${g.id}.saved`, g.saved)}</label>
        <label class="field">Want it by<input type="date" data-bind="goal.${g.id}.targetDate" value="${esc(g.targetDate)}"></label>
      </div>
      <div class="progress"><div data-gbar="${g.id}"></div></div>
      <div class="contrib">${PEOPLE.map(w => `<label class="field ${w}">${esc(nm(w))} each month${moneyIn(`goal.${g.id}.${w}`, g[w])}</label>`).join('')}</div>
      <p class="small" data-gstatus="${g.id}"></p></div>`).join('') || '<p class="empty">No goals yet.</p>'}</div></div>`;
}
function updGoals() {
  $('#goalSummary').innerHTML = C.hh.goals ? `Goals take <b>${M(C.P.dom.goals)}</b> a month from ${esc(nm('dom'))} and <b>${M(C.P.sid.goals)}</b> from ${esc(nm('sid'))}.` : 'Nothing is going to goals each month yet.';
  const now = thisMonth();
  for (const g of S.goals) {
    const st = goalStatus(g, now), el = $(`[data-gstatus="${g.id}"]`); if (!el) continue;
    $(`[data-gbar="${g.id}"]`).style.width = st.pct + '%';
    const fix = st.needed > 0 ? ` <button class="btn sm" data-act="fundGoal" data-id="${g.id}">Use ${M0(Math.ceil(st.needed))}/mo, split by pay</button>` : '';
    el.innerHTML = st.done ? '<b class="pos">Fully saved.</b>'
      : !st.due ? 'Pick a date to see what it takes.'
      : !st.perMonth ? `Needs <b>${M(st.needed)}</b> a month together to reach it by ${monthName(st.due)}.${fix}`
      : st.onTrack ? `On track: done by <b>${monthName(st.eta)}</b>.`
      : `At this pace it’s done <b>${monthName(st.eta)}</b>, <span class="neg">${st.monthsLate} month${st.monthsLate > 1 ? 's' : ''} late</span>.${fix}`;
  }
}

/* ---------- Accounts ---------- */
function worth() {
  let have = 0, cash = 0; for (const a of S.accounts) { have += +a.balance || 0; if (a.kind === 'checking' || a.kind === 'savings') cash += +a.balance || 0; }
  const owe = S.expenses.reduce((t, e) => t + (e.cat === 'debt' ? +e.owed || 0 : 0), 0);
  return { have, owe, cash, net: have - owe };
}
function vAccounts() {
  const owner = cur => [...PEOPLE.map(w => [w, nm(w)]), ['joint', 'Joint']].map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `<div class="stack">
    <div class="panel"><div class="stats" id="worth"></div></div>
    <div class="panel"><div class="panel-head"><h2>What you have</h2><p id="asOf"></p></div>
      ${S.accounts.map(a => `<div class="acct">
        <input type="text" aria-label="Account name" data-bind="acct.${a.id}.name" value="${esc(a.name)}">
        <select aria-label="Kind" data-bind="acct.${a.id}.kind">${Object.entries(ACCOUNT_KINDS).map(([k, l]) => `<option value="${k}" ${a.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select aria-label="Whose" data-bind="acct.${a.id}.owner">${owner(a.owner)}</select>
        ${moneyIn(`acct.${a.id}.balance`, a.balance, a.name + ' balance')}
        <button class="icon-btn" data-act="delAcct" data-id="${a.id}" aria-label="Remove ${esc(a.name)}">${IC.x}</button></div>`).join('')}
      <button class="btn sm add" data-act="addAcct">+ Add account</button></div>
    <div class="panel"><div class="panel-head"><h2>What you owe</h2><button class="btn sm" data-act="nav" data-v="budget">Edit under Debt payments</button></div><div id="owe"></div></div></div>`;
}
function updAccounts() {
  const w = worth(), bills = C.hh.bills;
  $('#worth').innerHTML = `<div class="stat"><span>What you have</span><b>${M(w.have)}</b></div><div class="stat"><span>What you owe</span><b class="${w.owe > 0 ? 'neg' : ''}">${M(w.owe)}</b></div>
    <div class="stat"><span>Net worth</span><b class="${w.net < 0 ? 'neg' : 'pos'}">${M(w.net)}</b></div>
    <div class="stat"><span>Cash cushion</span><b>${bills > 0 ? (Math.floor(w.cash / bills * 10) / 10) + ' months' : '—'}</b><small>checking and savings ÷ monthly bills</small></div>`;
  $('#asOf').textContent = S.balancesAsOf ? 'Updated ' + dateName(S.balancesAsOf) : '';
  const debts = S.expenses.filter(e => e.cat === 'debt' && +e.owed > 0);
  $('#owe').innerHTML = debts.length ? debts.map(e => `<div class="kv"><span>${esc(e.name)}${+e.apr ? ` <span class="muted small">${e.apr}%</span>` : ''}<br><span class="small muted">${payoffText(e)}</span></span><b>${M(e.owed)}</b></div>`).join('')
    : '<p class="small muted">Nothing owed. To track a loan or card balance, fill in “Still owe” on its line under Debt payments.</p>';
}

/* ---------- Settings ---------- */
const PALETTES = { french: 'The French Dispatch', budapest: 'The Grand Budapest Hotel', moonrise: 'Moonrise Kingdom', tenenbaums: 'The Royal Tenenbaums', aquatic: 'The Life Aquatic', fox: 'Fantastic Mr. Fox', asteroid: 'Asteroid City', darjeeling: 'The Darjeeling Limited' };
let look = 'french', theme = 'dark';
try { look = localStorage.getItem(PAL_KEY) || look; theme = localStorage.getItem(THEME_KEY) || theme; } catch (e) {}
if (!PALETTES[look]) look = 'french';
function applyLook() { const r = document.documentElement; r.setAttribute('data-pal', look); if (theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme); }
function vSettings() {
  const opt = (o, cur) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('');
  return `<div class="grid g2">
    <div class="panel stack"><h2>Look</h2><div class="fields">
      <label class="field">Colors<select id="palSel">${opt(PALETTES, look)}</select></label>
      <label class="field">Day or night<select id="themeSel">${opt({ auto: 'Match this device', light: 'Day', dark: 'Night' }, theme)}</select></label></div></div>
    <div class="panel stack"><h2>Backup</h2>
      <p class="small ${storageOK ? 'muted' : 'neg'}">${storageOK ? 'Everything is saved in this browser only. To use it on another device, download a backup here and import it there.' : 'This browser is blocking storage, so changes will be lost when you close the page. Download a backup now.'}</p>
      <div class="btn-row"><button class="btn primary" data-act="exportJson">Download backup</button><button class="btn" data-act="copyJson">Copy backup</button><button class="btn" data-act="exportCsv">Budget as CSV</button></div>
      <label class="field">Import a backup<input type="file" id="impFile" accept=".json,application/json"></label>
      <textarea id="impText" placeholder="Or paste backup text here"></textarea>
      <div><button class="btn" data-act="importText">Import pasted backup</button></div></div>
    <div class="panel stack"><h2>Start over</h2><p class="small muted">Puts everything back to the starting numbers and clears your balances.</p><div><button class="btn danger" data-act="reset">Start over</button></div></div></div>`;
}
function download(filename, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = filename;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function budgetCsv() {
  const rows = [['Item', 'Category', 'How often', 'Amount', 'Per month', nm('dom') + ' per month', nm('sid') + ' per month', 'Still owe', 'Interest %']];
  for (const e of S.expenses) { const m = monthlyOf(e); rows.push([e.name, CATS[e.cat].label, FREQ[e.freq].label, +e.amount, r2(m), r2(m * shareOf(e, 'dom')), r2(m * shareOf(e, 'sid')), e.cat === 'debt' ? +e.owed || 0 : '', e.cat === 'debt' ? +e.apr || 0 : '']); }
  for (const g of S.goals) rows.push(['Goal: ' + g.name, 'Goals', 'Monthly', (+g.dom || 0) + (+g.sid || 0), (+g.dom || 0) + (+g.sid || 0), +g.dom || 0, +g.sid || 0, '', '']);
  rows.push(['Take-home', '', '', '', r2(C.hh.income), r2(C.P.dom.income), r2(C.P.sid.income), '', ''], ['Left over', '', '', '', r2(C.hh.left), r2(C.P.dom.left), r2(C.P.sid.left), '', '']);
  return rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(',')).join('\n');
}
async function importText(txt) {
  let st = null; try { st = migrate(JSON.parse(txt)); } catch (e) {}
  if (!st) { toast('That isn’t a backup from this app.'); return; }
  if (!await confirmAct('Replace everything on this device with this backup?')) return;
  S = st; S.view = 'overview'; persist(); render(); toast('Backup imported');
}

/* ---------- editing ---------- */
function bindTarget(path) {
  const [t, id, key] = path.split('.');
  if (t === 'people') return [S.people[id], key];
  const list = { exp: S.expenses, goal: S.goals, acct: S.accounts }[t];
  return [list && list.find(x => x.id === id), key];
}
function setBind(el) {
  const [o, key] = bindTarget(el.dataset.bind); if (!o) return;
  o[key] = el.hasAttribute('data-num') ? (isFinite(parseFloat(el.value)) ? parseFloat(el.value) : 0) : el.value;
  if (el.dataset.bind.startsWith('acct.') && key === 'balance') S.balancesAsOf = today();
  if (el.classList.contains('split')) el.style.setProperty('--p', el.value);
}
document.addEventListener('input', ev => {
  const el = ev.target; if (!el.dataset.bind || el.tagName === 'SELECT') return;
  if (el.type === 'date' && !el.value) return;
  setBind(el); persist();
  if (!el.hasAttribute('data-rr')) update();
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.id === 'palSel') { look = el.value; try { localStorage.setItem(PAL_KEY, look); } catch (e) {} applyLook(); return; }
  if (el.id === 'themeSel') { theme = el.value; try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} applyLook(); return; }
  if (el.id === 'impFile') { const f = el.files[0]; if (f) f.text().then(importText); return; }
  if (el.dataset.who) {
    const e = S.expenses.find(x => x.id === el.dataset.who);
    e.shared = el.value === 'shared'; e.domPct = el.value === 'dom' ? 100 : el.value === 'sid' ? 0 : (e.domPct > 0 && e.domPct < 100 ? e.domPct : 50);
    persist(); render(); return;
  }
  if (!el.dataset.bind) return;
  if (el.tagName === 'SELECT') setBind(el);
  persist();
  if (el.tagName === 'SELECT' || el.hasAttribute('data-rr')) render(); else update();
});

function confirmAct(msg) {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'modal-bg';
    o.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="mTxt"><p id="mTxt">${esc(msg)}</p><div class="btn-row end"><button class="btn" data-m="0">Cancel</button><button class="btn primary" data-m="1">Continue</button></div></div>`;
    const done = v => { o.remove(); document.removeEventListener('keydown', key); res(v); };
    const key = ev => { if (ev.key === 'Escape') done(false); };
    o.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('[data-m]'); if (b) done(b.dataset.m === '1'); else if (ev.target === o) done(false); });
    document.addEventListener('keydown', key); document.body.appendChild(o); o.querySelector('[data-m="1"]').focus();
  });
}

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const { act, v, id } = el.dataset;
  const stamp = today();
  switch (act) {
    case 'nav': S.view = v; persist(); render(); window.scrollTo(0, 0); return;
    case 'dismiss': S.notice = []; break;
    case 'splitAll': S.expenses.filter(e => e.shared).forEach(e => { e.domPct = +v; }); toast(`Shared bills split ${v} / ${Math.round((100 - v) * 10) / 10}`); break;
    case 'addExp': { const bill = CATS[v].kind === 'bill'; S.expenses.push({ id: uid(), name: 'New item', amount: 0, freq: 'monthly', cat: v, domPct: bill ? 50 : 100, shared: bill, ...(v === 'debt' ? { owed: 0, apr: 0 } : {}) }); break; }
    case 'delExp': { const e = S.expenses.find(x => x.id === id); if (!await confirmAct(`Delete “${e.name}”?`)) return; S.expenses = S.expenses.filter(x => x !== e); break; }
    case 'addGoal': S.goals.push({ id: uid(), name: 'New goal', target: 1000, saved: 0, targetDate: addMonths(thisMonth(), 12) + '-01', dom: 0, sid: 0 }); break;
    case 'delGoal': { const g = S.goals.find(x => x.id === id); if (!await confirmAct(`Delete the goal “${g.name}”?`)) return; S.goals = S.goals.filter(x => x !== g); break; }
    case 'fundGoal': { const g = S.goals.find(x => x.id === id), need = Math.ceil(goalStatus(g, thisMonth()).needed), share = proportionalDomPct(S) / 100; g.dom = Math.round(need * share); g.sid = need - g.dom; break; }
    case 'addAcct': S.accounts.push({ id: uid(), name: 'New account', kind: 'savings', owner: 'joint', balance: 0 }); break;
    case 'delAcct': { const a = S.accounts.find(x => x.id === id); if (!await confirmAct(`Remove “${a.name}”?`)) return; S.accounts = S.accounts.filter(x => x !== a); break; }
    case 'exportJson': download(`household-plan-backup-${stamp}.json`, JSON.stringify(S, null, 2), 'application/json'); return;
    case 'exportCsv': download(`household-budget-${stamp}.csv`, budgetCsv(), 'text/csv'); return;
    case 'copyJson': try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { const t = $('#impText'); t.value = JSON.stringify(S); t.select(); toast('Copy the selected text'); } return;
    case 'importText': importText($('#impText').value); return;
    case 'reset': if (!await confirmAct('Put everything back to the starting numbers? This clears your budget, goals and balances on this device.')) return; S = defaultState(); S.view = 'settings'; toast('Started over'); break;
    default: return;
  }
  persist(); render();
});

applyLook();
if (S.notice?.length) persist(); // save upgraded data right away so it isn't migrated again
render();
