/* CashOut: the screens. The math is in money.js, sign-in and sync in sync.js. */
const KEY = 'money-v1', CASHOUT_KEY = 'mymoney-v1';
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
const readJSON = k => { try { return JSON.parse(ls.get(k)); } catch (e) { return null; } };
const today = () => iso(new Date());
const now = () => Date.now();
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = n => (n < 0 ? '−' : '') + usd.format(Math.abs(n || 0));
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + usd.format(Math.abs(n || 0));
/** Short money for small spaces: $812, $4,213, $12.4k. */
const compact = (n, sign) => {
  const a = Math.abs(n || 0), s = n < 0 ? '−' : sign && n > 0 ? '+' : '';
  return s + '$' + (a < 10000 ? Math.round(a).toLocaleString('en-US') : a < 100000 ? (a / 1000).toFixed(1) + 'k' : Math.round(a / 1000) + 'k');
};
const short = d => parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const long = d => parse(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const wday = d => parse(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const monthName = k => parse(k + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const ordinal = d => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');
const pct = (a, t) => t ? Math.round(a / t * 100) + '%' : '';
const PAL = ['#c2573f', '#d08a2e', '#3f8f5a', '#4f7fc9', '#8a55b5', '#2a9d9a', '#c4588f', '#7a8f2e', '#9a8f7e'];
/** A category's colour: its own for the built-in ones, a steady pick from the palette for ones you add. */
const catColor = k => k === '_rest' ? 'var(--muted)' : CATS[k] || k === 'left' ? `var(--c-${k})` : PAL[[...String(k)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];
const billColor = r => `var(--b${r && Number.isInteger(r.color) ? r.color % BILL_COLORS : 0})`;

let S = load(readJSON(KEY));
if (!S) {
  const old = readJSON(CASHOUT_KEY);
  if (old && typeof old === 'object' && (old.paychecks || old.bills)) {
    const r = fromCashOut(old, today()); S = r.s;
    if (r.left.length) setTimeout(() => toast('From CashOut. Left behind: ' + r.left.join(', ')), 400);
  } else S = blank();
}
const V = { tab: 'period', day: today(), month: monthKey(today()), range: 'period', cday: today(), cmonth: monthKey(today()), back: 0 };

function save() { colorBills(S); if (!ls.set(KEY, JSON.stringify(S))) toast('Not saved: this browser blocks storage. Download a backup in Settings.'); if (typeof queueSync === 'function') queueSync(); }

/* ---------- small pieces ---------- */
function toast(text) {
  const el = $('#toast'); el.textContent = text; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}
const what = e => e.type === 'in' ? (e.pay ? 'Paycheck' : 'Money in') : e.repeat || e.bill ? 'Bill' : cats(S)[catOf(e, S)];
function row(e, { date = true } = {}) {
  const net = e.type === 'in' ? num(e.amt) : -num(e.amt), b = billOf(S, e.repeat || e.bill);
  const tag = e.expected ? (e.d < today() ? 'not marked paid' : 'due') : e.bill ? 'paid' : e.d > today() ? 'coming' : '';
  const sub = [date && short(e.d), e.note && e.note !== what(e) && what(e), ACCTS[acctOf(e.acct)], tag].filter(Boolean).join(' · ');
  return `<button class="row${e.expected ? ' expected' : ''}" data-act="${e.expected ? 'due' : 'edit'}" data-id="${esc(e.id)}">
    <i class="dot" style="--c:${b ? billColor(b) : e.type === 'in' ? 'var(--pos)' : catColor(catOf(e, S))}"></i>
    <span class="row-main"><span class="row-t">${esc(e.note || (b && b.name) || what(e))}</span><span class="row-s">${sub}</span></span>
    <span class="row-amt ${net >= 0 ? 'pos' : ''}">${signed(net)}</span></button>`;
}
const list = (items, opts) => items.length ? `<div class="list">${items.map(e => row(e, opts)).join('')}</div>` : '<p class="hint">Nothing yet.</p>';
const everyText = () => S.payEvery === 7 ? 'every week' : 'every two weeks';
const navRow = (act, label, sub = '', cls = '') => `<div class="nav-row ${cls}"><button class="icon" data-act="${act}" data-n="-1" aria-label="Earlier">‹</button>
  <span class="nav-mid"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><button class="icon" data-act="${act}" data-n="1" aria-label="Later">›</button></div>`;

/* ---------- the paycheck as a banknote ---------- */
/**
 * The money that came in, drawn as one bill cut into pieces: each category it went to, then what's left.
 * If more went out than came in, the note is everything that went out and a line marks where the paycheck ran out.
 */
function banknote(w, came) {
  const W = 340, H = 150, x0 = 6, y0 = 6, bw = W - 12, bh = H - 12, sum = Math.max(w.total, came, 1);
  let at = x0;
  const slices = w.parts.map(p => {
    const len = p.amt / sum * bw, x = at; at += len;
    return `<rect class="slice" data-act="cat" data-k="${esc(p.key)}" x="${x.toFixed(1)}" y="${y0}" width="${Math.max(0, len - 2).toFixed(1)}" height="${bh}" fill="${catColor(p.key)}"${p.key === 'left' ? ' fill-opacity=".28"' : ''}><title>${esc(p.label)}: ${money(p.amt)}</title></rect>`;
  }).join('');
  const ranOut = w.short && came > 0 ? x0 + came / sum * bw : null;
  return `<svg class="note" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(money(came) + ' came in. ' + w.parts.map(p => p.label + ' ' + money(p.amt)).join(', '))}">
    <defs><clipPath id="noteClip"><rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="12"/></clipPath>
      <pattern id="guil" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4 Q2 0 4 4 T8 4" fill="none" stroke="currentColor" stroke-width=".5" opacity=".35"/></pattern></defs>
    <rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" rx="12" fill="var(--paper)"/>
    <g clip-path="url(#noteClip)">${slices}<rect x="${x0}" y="${y0}" width="${bw}" height="${bh}" fill="url(#guil)" pointer-events="none" class="guil"/></g>
    <rect x="${x0 + 7}" y="${y0 + 7}" width="${bw - 14}" height="${bh - 14}" rx="7" fill="none" stroke="var(--paper)" stroke-width="1.5" opacity=".9" pointer-events="none"/>
    <rect x="${x0 + 11}" y="${y0 + 11}" width="${bw - 22}" height="${bh - 22}" rx="5" fill="none" stroke="var(--paper)" stroke-width=".8" stroke-dasharray="2 2" opacity=".8" pointer-events="none"/>
    ${[[x0 + 24, y0 + 26], [x0 + bw - 24, y0 + bh - 18]].map(([x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" class="note-corner">$</text>`).join('')}
    ${ranOut ? `<line x1="${ranOut}" x2="${ranOut}" y1="${y0 - 4}" y2="${y0 + bh + 4}" stroke="var(--text)" stroke-width="2" stroke-dasharray="4 3"/>` : ''}
    <g pointer-events="none"><ellipse cx="${W / 2}" cy="${H / 2}" rx="70" ry="42" fill="var(--paper)" stroke="var(--text)" stroke-opacity=".25"/>
      <ellipse cx="${W / 2}" cy="${H / 2}" rx="64" ry="36" fill="none" stroke="var(--text)" stroke-opacity=".18" stroke-dasharray="1.5 2.5"/>
      <text x="${W / 2}" y="${H / 2 + 3}" text-anchor="middle" class="note-amt">${esc(money(came).replace(/\.00$/, ''))}</text>
      <text x="${W / 2}" y="${H / 2 + 20}" text-anchor="middle" class="note-sub">came in</text></g></svg>`;
}
function legend(parts, total, act = 'cat') {
  return `<div class="list legend">${parts.map(x => `<button class="row" data-act="${act}" data-k="${esc(x.key)}"><i class="dot" style="--c:${catColor(x.key)}${x.key === 'left' ? ';opacity:.45' : ''}"></i><span class="row-main"><span class="row-t">${esc(x.label)}</span></span><span class="row-pct">${pct(x.amt, total)}</span><span class="row-amt">${money(x.amt)}</span></button>`).join('')}</div>`;
}

/* ---------- saved each pay period ---------- */
function savedChart(h) {
  const shown = h.filter(x => !x.empty), done = shown.filter(x => !x.now);
  const hi = Math.max(1, ...shown.map(x => x.saved)), lo = Math.min(0, ...shown.map(x => x.saved));
  const W = 340, H = 196, top = 22, bot = H - (lo < 0 ? 52 : 36), right = 30, gw = (W - right) / h.length, bw = Math.min(26, gw * .56);
  const k = (bot - top) / (hi - lo || 1), y0 = top + hi * k, y = v => y0 - v * k;
  const avg = done.length ? done.reduce((t, x) => t + x.saved, 0) / done.length : null;
  const bars = h.map((x, i) => {
    const cx = gw * i + gw / 2, v = x.saved, yy = y(v), hgt = Math.max(1.5, Math.abs(yy - y0));
    const r = Math.min(4, hgt / 2, bw / 2), up = v >= 0, x1 = cx - bw / 2, x2 = cx + bw / 2, yb = y0;
    const d = up ? `M${x1} ${yb}V${yb - hgt + r}Q${x1} ${yb - hgt} ${x1 + r} ${yb - hgt}H${x2 - r}Q${x2} ${yb - hgt} ${x2} ${yb - hgt + r}V${yb}Z`
      : `M${x1} ${yb}V${yb + hgt - r}Q${x1} ${yb + hgt} ${x1 + r} ${yb + hgt}H${x2 - r}Q${x2} ${yb + hgt} ${x2} ${yb + hgt - r}V${yb}Z`;
    return `<g class="sbar${x.now ? ' now' : ''}" data-act="goperiod" data-d="${x.start}"><rect x="${gw * i}" y="0" width="${gw}" height="${H}" fill="transparent"/>
      <title>${short(x.start)} – ${short(x.end)}: in ${money(x.in)}, out ${money(x.out)}, ${x.saved >= 0 ? 'saved' : 'overspent'} ${money(Math.abs(x.saved))}${x.now ? ' so far' : ''}</title>
      ${x.empty ? '' : `<path d="${d}" fill="${up ? 'var(--pos)' : 'var(--neg)'}"${x.now ? ' fill-opacity=".45" stroke-dasharray="3 2" stroke="' + (up ? 'var(--pos)' : 'var(--neg)') + '"' : ''}/>
      <text x="${cx}" y="${up ? yy - 6 : yy + 13}" text-anchor="middle" class="b-v">${compact(v, true)}</text>`}
      <text x="${cx}" y="${H - 16}" text-anchor="middle" class="b-l">${short(x.payday)}</text>${x.now ? `<text x="${cx}" y="${H - 4}" text-anchor="middle" class="b-l">so far</text>` : ''}</g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="What you saved each pay period">
    <line x1="0" x2="${W - right}" y1="${y0}" y2="${y0}" stroke="var(--muted)" stroke-opacity=".5"/>${bars}
    ${avg != null ? `<line x1="0" x2="${W - right + 2}" y1="${y(avg)}" y2="${y(avg)}" stroke="var(--text)" stroke-width="1.5" stroke-dasharray="5 4" pointer-events="none"/><text x="${W - right + 4}" y="${y(avg) + 4}" class="b-l avg">avg</text>` : ''}</svg>`;
}

/* ---------- where it went: coin stacks ---------- */
/** Each category as a stack of coins. Every coin is worth the same, so taller stacks cost more. */
function coinStacks(parts) {
  const W = 340, n = parts.length, slot = W / n, rx = Math.min(30, slot * .36), ry = rx * .34, th = 7;
  const max = Math.max(...parts.map(p => p.amt)), raw = max / 18, mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const unit = [1, 2, 5, 10].map(m => m * mag).find(u => u >= raw) || 10 * mag;
  const names = n <= 5, tallest = Math.max(...parts.map(p => Math.max(1, Math.round(p.amt / unit)))), H = tallest * th + ry * 2 + 30 + (names ? 22 : 4), base = H - ry - (names ? 26 : 6);
  const g = parts.map((p, i) => {
    const cx = slot * i + slot / 2, c = Math.max(1, Math.round(p.amt / unit)), col = catColor(p.key);
    let coins = '';
    for (let j = 0; j < c; j++) {
      const yb = base - j * th, yt = yb - th + 1;
      coins += `<path d="M${cx - rx} ${yt}V${yb}A${rx} ${ry} 0 0 0 ${cx + rx} ${yb}V${yt}Z" fill="${col}"/><path d="M${cx - rx} ${yt}V${yb}A${rx} ${ry} 0 0 0 ${cx + rx} ${yb}V${yt}Z" fill="#000" opacity=".22"/>
        <ellipse cx="${cx}" cy="${yt}" rx="${rx}" ry="${ry}" fill="${col}" stroke="var(--card)" stroke-width=".8"/>`;
    }
    const topY = base - (c - 1) * th - th + 1;
    coins += `<ellipse cx="${cx}" cy="${topY}" rx="${rx * .66}" ry="${ry * .62}" fill="none" stroke="#fff" stroke-opacity=".55"/>`;
    return `<g class="stack" data-act="cat" data-k="${esc(p.key)}"><rect x="${slot * i}" y="0" width="${slot}" height="${H}" fill="transparent"/><title>${esc(p.label)}: ${money(p.amt)}</title>${coins}
      <text x="${cx}" y="${topY - ry - 6}" text-anchor="middle" class="b-v">${compact(p.amt)}</text>
      ${names ? `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="b-l">${esc(p.label.length > slot / 6.5 ? p.label.slice(0, Math.floor(slot / 6.5) - 1) + '…' : p.label)}</text>` : ''}</g>`;
  }).join('');
  return { svg: `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(parts.map(p => p.label + ' ' + money(p.amt)).join(', '))}">${g}</svg>`, unit };
}

/* ---------- lines ---------- */
function line(pts, { W = 340, H = 120, marks = [] } = {}) {
  const v = pts.map(p => p.amt), lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * .12 || Math.max(1, hi * .05);
  const x = i => 4 + i / Math.max(1, pts.length - 1) * (W - 8), y = a => 8 + (1 - (a - lo + pad) / (hi - lo + 2 * pad)) * (H - 16);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.amt).toFixed(1)).join('');
  const dots = marks.map(m => { const i = pts.findIndex(p => p.d === m.d); return i < 0 ? '' : `<circle cx="${x(i)}" cy="${y(pts[i].amt)}" r="4" fill="var(--text)" stroke="var(--card)" stroke-width="2"><title>${short(m.d)}: ${money(pts[i].amt)}</title></circle>`; }).join('');
  return `<svg class="chart line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Total cash from ${short(pts[0].d)} to ${short(pts[pts.length - 1].d)}">
    <path d="${d}L${x(pts.length - 1)} ${H}L${x(0)} ${H}Z" fill="var(--text)" opacity=".06"/><path d="${d}" fill="none" stroke="var(--text)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>${dots}</svg>`;
}
function spark(hs) {
  if (hs.length < 2) return '<span class="spark"></span>';
  const v = hs.map(h => num(h.amt)), lo = Math.min(...v), hi = Math.max(...v);
  const pts = hs.map((h, i) => (4 + i / (hs.length - 1) * 64).toFixed(1) + ',' + (4 + (1 - (num(h.amt) - lo) / (hi - lo || 1)) * 18).toFixed(1)).join(' ');
  const up = v[v.length - 1] >= v[0];
  return `<svg class="spark" viewBox="0 0 72 26" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--pos)' : 'var(--neg)'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

/* ---------- screens ---------- */
function setupCard() {
  const st = setupSteps(S);
  if (st.pay && st.bills && st.accts) return '';
  const cashout = readJSON(CASHOUT_KEY);
  const step = (done, label, sub, act, extra = '') => `<button class="row step${done ? ' done' : ''}" data-act="${act}" ${extra}><i class="tick">${done ? '✓' : ''}</i><span class="row-main"><span class="row-t">${label}</span><span class="row-s">${sub}</span></span><span class="row-amt">${done ? 'Change' : 'Add'}</span></button>`;
  return `<section class="card"><h2>Set up CashOut</h2><div class="list">
    ${step(st.pay, 'Your pay days', 'When you get paid. You enter each paycheck when it lands.', 'paysheet')}
    ${step(st.bills, 'Your bills', 'Rent, loans, phone, PSE&G: anything due every month', st.bills ? 'tab' : 'bill', st.bills ? 'data-to="plan"' : '')}
    ${step(st.accts, 'Your accounts', 'What’s in PNC Checking, Savings, Reserve and Ally today', 'tab', 'data-to="accounts"')}
    </div>${cashout && isEmpty(S) ? '<div class="btns"><button class="btn" data-act="import">Bring my old CashOut data across</button></div>' : ''}</section>`;
}

function vPeriod() {
  const p = period(S, V.day, today()), w = whereItWent(S, p);
  const label = p.past ? (p.left >= 0 ? 'Saved that pay period' : 'Overspent that pay period') : 'Left after bills';
  return `${setupCard()}
    <section class="card hero">
      ${navRow('period', `${short(p.start)} – ${short(p.end)}`, `Payday ${wday(p.payday)}${p.now ? '' : ' · <button class="link" data-act="period" data-n="0">Back to now</button>'}`)}
      <div class="big ${p.left < 0 ? 'neg' : ''}">${money(p.left)}</div>
      <div class="sub">${label}</div>
      <div class="split"><div><span>Money in</span><b class="pos">${money(p.in)}</b></div><div><span>Money out</span><b>${money(p.out)}</b></div></div>
      ${p.billsLeft ? `<p class="hint">Money out includes ${money(p.billsLeft)} of bills still to pay.</p>` : ''}
    </section>
    ${w.parts.length ? `<section class="card"><h2>Where ${p.past ? 'that paycheck went' : 'this paycheck is going'}</h2>${banknote(w, p.in)}${legend(w.parts, Math.max(w.total, p.in))}
      ${w.short ? `<p class="hint">${p.in ? `The dashed line is where the ${money(p.in)} that came in ran out: ` : ''}${money(w.short)} more went out than came in.</p>` : ''}</section>` : ''}
    <section class="card"><h2>${p.now ? 'This' : 'That'} pay period</h2>${list(p.items.slice().reverse())}</section>`;
}

function vCalendar() {
  const [y, m] = V.month.split('-').map(Number), first = V.month + '-01', last = monthEnd(V.month);
  const items = itemsBetween(S, first, last), lead = parse(first).getDay(), t = today(), hasBal = S.snaps.some(x => !x.del);
  const cells = [], seen = new Map();
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= lastDay(y, m - 1); d++) {
    const date = V.month + '-' + String(d).padStart(2, '0'), day = items.filter(e => e.d === date);
    const bs = day.map(e => billOf(S, e.repeat || e.bill)).filter(Boolean);
    bs.forEach(b => seen.set(b.id, b));
    const cash = hasBal ? totalCash(S, date, t) : null, net = flow(day).net;
    const val = cash != null ? `<i class="${date > t ? 'ahead' : ''}">${compact(cash)}</i>` : day.length ? `<i class="${net >= 0 ? 'pos' : ''}">${compact(net, true)}</i>` : '';
    cells.push(`<button class="day${date === t ? ' today' : ''}" data-act="day" data-d="${date}" aria-label="${long(date)}${cash != null ? ', ' + money(cash) : ''}${bs.length ? ', ' + bs.map(b => b.name).join(', ') : ''}">
      <b>${d}</b>${val}<span class="pips">${bs.slice(0, 4).map(b => `<em style="--c:${billColor(b)}"></em>`).join('')}</span></button>`);
  }
  const f = flow(items), month = items.filter(e => !e.expected);
  return `<section class="card">${navRow('month', monthName(V.month))}
    <div class="cal-head">${'SMTWTFS'.split('').map(c => `<span>${c}</span>`).join('')}</div>
    <div class="cal">${cells.join('')}</div>
    <p class="hint">${hasBal ? 'Each day shows your total cash across PNC and Ally at the end of that day. Days ahead are faded: they count bills still to pay.' : 'Each day shows what came in or went out. Add your balances on the Accounts tab and each day shows your total cash instead.'} Tap a day to see it or add to it.</p>
    ${seen.size ? `<div class="key">${[...seen.values()].map(b => `<span><i class="dot" style="--c:${billColor(b)}"></i>${esc(b.name)}</span>`).join('')}</div>` : ''}
    <div class="split"><div><span>In this month</span><b class="pos">${money(flow(month).in)}</b></div><div><span>Out this month</span><b>${money(f.out)}</b></div></div>
  </section>`;
}

function vAccounts() {
  const t = today(), total = totalCash(S, t, t), h = cashHistory(S, t), as = Object.keys(ACCTS).map(a => account(S, a, t));
  const snapDays = [...new Set(S.snaps.filter(x => !x.del).map(x => x.d))].map(d => ({ d }));
  const firstAmt = h.length ? h[0].amt : null;
  return `<section class="card hero">
      <h2>Total cash</h2><div class="big">${total == null ? '—' : money(total)}</div>
      <div class="sub">${total == null ? 'Add a balance below to start' : 'PNC and Ally, end of today'}</div>
      ${h.length > 1 ? `${line(h, { marks: snapDays })}<div class="axis"><span>${short(h[0].d)}</span><span class="${total - firstAmt >= 0 ? 'pos' : 'neg'}">${signed(r2(total - firstAmt))} since</span><span>Today</span></div>` : ''}
    </section>
    <section class="card"><h2>Accounts</h2><div class="list">
      ${as.map(a => `<button class="row acct" data-act="acct" data-a="${a.acct}"><span class="row-main"><span class="row-t">${a.name}</span>
        <span class="row-s">${a.last ? `Updated ${short(a.last.d)}${a.since ? ` · ${signed(a.since)} since` : ''}` : 'Not set yet'}</span></span>
        ${spark(snapsOf(S, a.acct))}<span class="row-amt">${a.bal == null ? 'Add' : money(a.bal)}</span></button>`).join('')}</div>
      <p class="hint">Tap an account to type in what it has now. Every update is kept, so you can see how it changed. In between, what you enter moves it.</p></section>`;
}

/** The dates the Charts tab's coin stacks cover. */
function chartRange() {
  if (V.range === 'month') return { from: V.cmonth + '-01', to: monthEnd(V.cmonth), label: monthName(V.cmonth) };
  const p = periodOf(S, V.cday); return { from: p.start, to: p.end, label: short(p.start) + ' – ' + short(p.end) };
}
function vCharts() {
  const t = today(), h = savedPeriods(S, t, 8, V.back), shown = h.filter(x => !x.empty && !x.now);
  const sum = shown.reduce((a, x) => a + x.saved, 0), avg = shown.length ? sum / shown.length : 0;
  const r = chartRange(), items = itemsBetween(S, r.from, r.to), names = cats(S);
  let cs = byCat(S, items).map(x => ({ key: x.cat, label: names[x.cat], amt: x.amt }));
  if (cs.length > 8) { const rest = cs.slice(7); cs = cs.slice(0, 7).concat({ key: '_rest', label: 'Everything else', amt: r2(rest.reduce((a, x) => a + x.amt, 0)) }); }
  const total = cs.reduce((a, x) => a + x.amt, 0), st = cs.length ? coinStacks(cs) : null;
  return `<section class="card"><h2>Saved each pay period</h2>
      ${navRow('back', `${short(h[0].start)} – ${short(h[h.length - 1].end)}`, V.back ? '<button class="link" data-act="back" data-n="0">Back to now</button>' : '', 'sm')}
      ${savedChart(h)}
      ${shown.length ? `<div class="split"><div><span>Average</span><b class="${avg >= 0 ? 'pos' : 'neg'}">${signed(r2(avg))}</b></div><div><span>Total, ${shown.length} pay period${shown.length === 1 ? '' : 's'}</span><b class="${sum >= 0 ? 'pos' : 'neg'}">${signed(r2(sum))}</b></div></div>` : ''}
      <p class="hint">Money in minus money out, bills included. Faded is the pay period you’re in. Tap a bar to open it.</p></section>
    <section class="card"><h2>Where it went</h2>
      <div class="seg"><button data-act="range" data-v="period" aria-pressed="${V.range !== 'month'}">Pay period</button><button data-act="range" data-v="month" aria-pressed="${V.range === 'month'}">Month</button></div>
      ${navRow('crange', r.label, '', 'sm')}
      ${st ? `${st.svg}${legend(cs, total)}<p class="hint">Each coin is about ${money(st.unit).replace(/\.00$/, '')}. ${money(total)} went out in all. Tap a stack or a row to see what’s in it.</p>` : '<p class="hint">Nothing went out in this time.</p>'}</section>`;
}

function vPlan() {
  const bs = bills(S), t = today();
  const checks = S.entries.filter(e => !e.del && e.pay).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 4);
  const when = r => r.freq === 'payday' ? 'Every payday' : 'Due the ' + ordinal(num(r.day)) + ' · ' + ACCTS[acctOf(r.acct)];
  const brow = r => {
    const st = billStatus(S, r, t);
    const label = st.next ? (r.freq === 'payday' ? 'Mark paid' : `Mark ${parse(st.next.key + '-01').toLocaleDateString('en-US', { month: 'short' })} paid`) : '';
    return `<div class="row plan-row"><i class="dot" style="--c:${billColor(r)}"></i><button class="row-main plain" data-act="bill" data-id="${esc(r.id)}"><span class="row-t">${esc(r.name)}</span>
      <span class="row-s">${when(r)}</span><span class="row-s">${st.last ? 'Last paid ' + short(st.last.d) : 'Not paid yet'}</span></button>
      <span class="row-end"><span class="row-amt">${st.amt ? (r.varies ? '~' : '') + money(st.amt) : '—'}</span>
      ${st.next ? `<button class="pill${st.next.due < t ? ' late' : ''}" data-act="pay" data-id="${esc(st.next.id)}">${label}</button>` : ''}</span></div>`;
  };
  return `${setupCard()}
    <section class="card"><h2>Pay schedule</h2>
      <button class="row" data-act="paysheet"><span class="row-main"><span class="row-t">Paid ${everyText()}</span><span class="row-s">Next payday ${wday(nextPayday(S, t))} · pay period ${short(periodOf(S, t).start)} – ${short(periodOf(S, t).end)}</span></span><span class="row-amt link">Change</span></button></section>
    <section class="card"><h2>Paychecks you entered</h2>
      ${checks.length ? list(checks) : '<p class="hint">None yet.</p>'}
      <div class="btns"><button class="btn" data-act="add" data-type="in" data-pay="1">+ Enter a paycheck</button></div></section>
    <section class="card"><h2>Bills</h2>
      ${bs.length ? `<div class="list">${bs.map(brow).join('')}</div>` : '<p class="hint">No bills yet.</p>'}
      <div class="btns"><button class="btn" data-act="bill">+ Bill</button></div>
      <p class="hint">A bill counts on its due day until you mark it paid. Paying early is fine: Mark paid always pays the next one, and the bill moves to the day you paid. A ~ means the amount changes, so it plans on your last 3.</p></section>`;
}

function vSettings() {
  const cashout = readJSON(CASHOUT_KEY);
  return `<section class="card"><h2>Pay schedule</h2><button class="row" data-act="paysheet"><span class="row-main"><span class="row-t">Paid ${everyText()}</span><span class="row-s">Next payday ${wday(nextPayday(S, today()))}</span></span><span class="row-amt link">Change</span></button></section>
    <section class="card"><h2>Categories</h2>
      <div class="list">${Object.entries(cats(S)).map(([k, l]) => `<button class="row" data-act="catedit" data-k="${esc(k)}"><i class="dot" style="--c:${catColor(k)}"></i><span class="row-main"><span class="row-t">${esc(l)}</span>${k === 'bills' ? '<span class="row-s">Your bills on the Plan tab</span>' : ''}</span><span class="row-amt link">Change</span></button>`).join('')}</div>
      <div class="btns"><button class="btn" data-act="catedit">+ Category</button></div></section>
    ${typeof accountCard === 'function' ? accountCard() : ''}
    <section class="card"><h2>Backup</h2><div class="btns"><button class="btn" data-act="backup">Download a backup</button><label class="btn">Restore a backup<input type="file" accept=".json,application/json" data-act="restore" hidden></label></div>
      ${cashout && isEmpty(S) ? '<div class="btns"><button class="btn" data-act="import">Bring my old CashOut data across</button></div>' : ''}
      ${S.imported ? `<p class="hint">Paychecks, purchases, extra income and monthly bills came across from the old CashOut on ${short(S.imported)}. Its own copy wasn’t changed.</p>` : ''}</section>`;
}

function render() {
  const views = { period: vPeriod, calendar: vCalendar, accounts: vAccounts, charts: vCharts, plan: vPlan, settings: vSettings };
  if (!views[V.tab]) V.tab = 'period';
  $('#main').innerHTML = views[V.tab]();
  $$('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === V.tab ? 'page' : 'false'));
}

/* ---------- sheets ---------- */
function sheet(title, body, onSave, extra = '') {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<form class="sheet" novalidate><h2>${esc(title)}</h2>${body}<div class="btns">${extra}<button type="button" class="btn" data-close>Cancel</button><button class="btn-main">Save</button></div></form>`;
  document.body.append(bg);
  const f = $('form', bg), close = () => bg.remove();
  bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-close]')) close(); });
  f.addEventListener('submit', ev => { ev.preventDefault(); if (onSave(f) !== false) { close(); save(); render(); } });
  const first = $('input[inputmode=decimal]', f); if (first && matchMedia('(hover: hover)').matches) setTimeout(() => first.focus(), 50);
  return { f, close };
}
/** A sheet that only shows things: tapping anything in it that does something closes it. */
function panel(title, body) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet"><h2>${title}</h2>${body}</div>`;
  document.body.append(bg);
  bg.addEventListener('click', ev => { if (ev.target === bg || ev.target.closest('[data-close]') || ev.target.closest('[data-act]')) bg.remove(); });
}
const acctSelect = (name, v) => `<select name="${name}">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${k === acctOf(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
const amountField = (v, label = 'Amount') => `<label class="field"><span>${label}</span><input name="amt" inputmode="decimal" placeholder="0.00" value="${v != null && v !== '' ? num(v).toFixed(2) : ''}"></label>`;
const amountOf = (f, zeroOk) => { const raw = String(f.amt.value).replace(/[$,\s]/g, ''); const a = r2(num(raw)); if (!(a > 0 || (zeroOk && raw !== '' && a >= 0))) { toast('Enter an amount.'); return null; } return a; };
const timeName = (r, k) => r.freq === 'payday' ? 'payday ' + short(k) : parse(k + '-01').toLocaleDateString('en-US', { month: 'long' });

/** Add or change money in or money out. Money out can pay one of your bills, this time's or an early one. */
function entrySheet(e) {
  const isNew = !e.id;
  e = { type: 'out', d: today(), acct: 'checking', ...e };
  const bs = bills(S), linked = billOf(S, e.bill);
  const picked = linked ? 'bill:' + linked.id : cats(S)[e.cat] && e.cat !== 'bills' ? e.cat : null;
  const guess = note => { const b = billNamed(S, note), g = guessCat(note); return b ? 'bill:' + b.id : g === 'bills' || !cats(S)[g] ? 'other' : g; };
  const body = `<div class="seg"><button type="button" data-type="out" aria-pressed="${e.type !== 'in'}">Money out</button><button type="button" data-type="in" aria-pressed="${e.type === 'in'}">Money in</button></div>
    ${amountField(e.amt)}
    <label class="field"><span>What for</span><input name="note" value="${esc(e.note || '')}" placeholder="Optional" autocomplete="off"></label>
    <div data-show="out"><label class="field"><span>Category</span><select name="cat">
      ${bs.length ? `<optgroup label="Pays a bill">${bs.map(r => `<option value="bill:${esc(r.id)}">${esc(r.name)}</option>`).join('')}</optgroup>` : ''}
      <optgroup label="Spending">${Object.entries(cats(S)).filter(([k]) => k !== 'bills').map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</optgroup></select></label>
      <label class="field" data-for hidden><span>Pays the one due</span><select name="for"></select></label></div>
    <div class="two"><label class="field"><span data-label>${e.type === 'in' ? 'Into' : 'From'}</span>${acctSelect('acct', e.acct)}</label>
      <label class="field"><span>Date</span><input name="d" type="date" value="${e.d}"></label></div>
    <label class="check" data-show="in"><input type="checkbox" name="pay" ${e.pay ? 'checked' : ''}> This is my paycheck</label>`;
  const { f } = sheet(isNew ? 'Add' : 'Change', body, f => {
    const amt = amountOf(f); if (amt == null) return false;
    if (!isDate(f.d.value)) { toast('Pick a date.'); return false; }
    const type = $('[aria-pressed=true]', f).dataset.type;
    const out = { id: e.id || uid(), d: f.d.value, type, amt, acct: f.acct.value, note: f.note.value.trim(), t: now() };
    let msg = isNew ? 'Added' : 'Saved';
    if (type === 'out') {
      const v = f.cat.value;
      if (v.startsWith('bill:') && f.for.value) { const r = billOf(S, v.slice(5)); out.bill = f.for.value; out.cat = 'bills'; if (!out.note) out.note = r.name; msg = `${r.name} for ${timeName(r, keyOf(out.bill))} marked paid`; }
      else out.cat = v.startsWith('bill:') ? 'bills' : v;
    }
    if (type === 'in' && f.pay.checked) out.pay = true;
    S.entries = S.entries.filter(x => x.id !== out.id).concat(out);
    toast(msg);
  }, isNew ? '' : '<button type="button" class="btn danger" data-del>Delete</button>');
  let catTouched = !!picked;
  f.cat.value = picked || guess(e.note);
  /** Which time of the bill this pays: the next unpaid ones from the month before on, plus the one it already pays. */
  const forList = () => {
    const v = f.cat.value, box = $('[data-for]', f), type = $('[aria-pressed=true]', f).dataset.type;
    if (type !== 'out' || !v.startsWith('bill:')) { box.hidden = true; return; }
    const r = billOf(S, v.slice(5)), d = isDate(f.d.value) ? f.d.value : today();
    const from = r.freq === 'payday' ? addDays(d, -S.payEvery) : addMonths(monthKey(d), -1) + '-01';
    let opts = unpaid(S, r, from, 4);
    if (e.bill && billOf(S, e.bill) === r && !opts.some(o => o.id === e.bill)) opts = [{ id: e.bill, key: keyOf(e.bill), due: dueOf(r, keyOf(e.bill)) }].concat(opts);
    opts.sort((a, b) => a.due.localeCompare(b.due));
    const want = e.bill && billOf(S, e.bill) === r ? e.bill : (unpaid(S, r, d)[0] || opts[0] || {}).id;
    f.for.innerHTML = opts.map(o => `<option value="${esc(o.id)}" ${o.id === want ? 'selected' : ''}>${esc(timeName(r, o.key))} (due ${short(o.due)})</option>`).join('');
    box.hidden = !opts.length;
    if (!f.acct.dataset.touched && isNew) f.acct.value = acctOf(r.acct);
  };
  const show = type => {
    $$('[data-type]', f).forEach(b => b.setAttribute('aria-pressed', b.dataset.type === type));
    $$('[data-show]', f).forEach(d => { d.hidden = !d.dataset.show.split(' ').includes(type); });
    $('[data-label]', f).textContent = type === 'in' ? 'Into' : 'From';
    forList();
  };
  show(e.type === 'in' ? 'in' : 'out');
  f.note.addEventListener('input', () => { if (!catTouched) { f.cat.value = guess(f.note.value); forList(); } });
  f.cat.addEventListener('change', () => { catTouched = true; forList(); });
  f.acct.addEventListener('change', () => { f.acct.dataset.touched = '1'; });
  f.d.addEventListener('change', forList);
  f.addEventListener('click', ev => {
    const b = ev.target.closest('[data-type]'); if (b) show(b.dataset.type);
    if (ev.target.closest('[data-del]')) { const x = S.entries.find(i => i.id === e.id); if (x) { x.del = true; x.t = now(); } f.parentNode.remove(); save(); render(); toast('Deleted'); }
  });
}

/** Your pay schedule: dates only. Each paycheck is entered by hand when it lands. */
function paySheet() {
  const body = `<label class="field"><span>Paid</span><select name="every"><option value="14" ${S.payEvery === 14 ? 'selected' : ''}>Every two weeks</option><option value="7" ${S.payEvery === 7 ? 'selected' : ''}>Every week</option></select></label>
    <label class="field"><span>A recent or next payday</span><input name="anchor" type="date" value="${S.payAnchor}"></label>
    <p class="hint" data-preview></p>`;
  const { f } = sheet('Your pay days', body, f => {
    if (!isDate(f.anchor.value)) { toast('Pick a payday.'); return false; }
    S.payEvery = +f.every.value; S.payAnchor = f.anchor.value; S.setT = now();
    const p = periodOf(S, today());
    toast(`Saved. This pay period is ${short(p.start)} – ${short(p.end)}`);
  });
  const preview = () => {
    if (!isDate(f.anchor.value)) return;
    const s = { ...S, payEvery: +f.every.value, payAnchor: f.anchor.value }, p = periodOf(s, today()), n = periodOf(s, addDays(p.end, 1));
    $('[data-preview]', f).innerHTML = `Pay periods start on the Thursday of a payday week. With this: <b>${short(p.start)} – ${short(p.end)}</b> (payday ${wday(p.payday)}), then ${short(n.start)} – ${short(n.end)}.`;
  };
  preview(); f.every.addEventListener('change', preview); f.anchor.addEventListener('input', preview); f.anchor.addEventListener('change', preview);
}

/** A bill: what it is, when it's due, and this time's status. */
function billSheet(r) {
  const isNew = !r.id;
  r = { type: 'out', acct: 'checking', day: 1, freq: 'monthly', ...r };
  if (isNew) { const used = new Set(bills(S).map(b => b.color)); r.color = [...Array(BILL_COLORS).keys()].find(c => !used.has(c)) ?? 0; }
  const st = isNew ? null : billStatus(S, r, today());
  const body = `<label class="field"><span>Name</span><input name="name" value="${esc(r.name || '')}" placeholder="Rent, loan, PSE&amp;G…" autocomplete="off"></label>
    ${amountField(r.amt || null, r.varies ? 'Usual amount (until you’ve paid it a few times)' : 'Amount')}
    <label class="check"><input type="checkbox" name="varies" ${r.varies ? 'checked' : ''}> The amount changes, like water or PSE&amp;G</label>
    <p class="hint" data-varies ${r.varies ? '' : 'hidden'}>It plans on the average of the last 3 you paid${st && r.varies ? `, ${money(st.amt)} right now` : ''}.</p>
    <div class="two"><label class="field"><span>How often</span><select name="freq"><option value="monthly">Every month</option><option value="payday" ${r.freq === 'payday' ? 'selected' : ''}>Every payday</option></select></label>
      <label class="field" data-day><span>Due day</span><input name="day" type="number" min="1" max="31" inputmode="numeric" value="${num(r.day) || 1}"></label></div>
    <label class="field"><span>Comes out of</span>${acctSelect('acct', r.acct)}</label>
    <div class="field"><span>Colour on the calendar</span><div class="swatches">${[...Array(BILL_COLORS).keys()].map(c => `<label><input type="radio" name="color" value="${c}" ${c === r.color ? 'checked' : ''}><i style="--c:var(--b${c})"></i></label>`).join('')}</div></div>
    ${st && st.next ? `<h3 class="sub-h">Next one: ${esc(timeName(r, st.next.key))}</h3><p class="hint">${money(st.next.amt)} due ${long(st.next.due)}.${st.last ? ` Last paid ${short(st.last.d)}, ${money(st.last.amt)}.` : ''}</p>
      <div class="btns"><button type="button" class="btn-main" data-pay="${esc(st.next.id)}">Mark paid</button><button type="button" class="btn" data-skip="${esc(st.next.id)}">Skip ${esc(timeName(r, st.next.key))}</button></div>` : ''}`;
  const { f } = sheet(isNew ? 'New bill' : r.name, body, f => {
    const name = f.name.value.trim(), freq = f.freq.value, day = Math.round(num(f.day.value));
    if (!name) { toast('Give it a name.'); return false; }
    if (freq === 'monthly' && !(day >= 1 && day <= 31)) { toast('Pick a day from 1 to 31.'); return false; }
    const varies = f.varies.checked, amt = f.amt.value.trim() ? amountOf(f) : 0; if (amt == null) return false;
    if (!amt && !varies) { toast('Enter an amount, or tick that it changes.'); return false; }
    const color = +(($('[name=color]:checked', f) || {}).value || 0);
    const out = { ...r, id: r.id || uid(), name, amt, varies, day: freq === 'payday' ? r.day : day, freq, acct: f.acct.value, color, t: now(), start: r.start || today().slice(0, 8) + '01' };
    S.repeats = S.repeats.filter(x => x.id !== out.id).concat(out);
    toast('Saved');
  }, isNew ? '' : '<button type="button" class="btn danger" data-del>Delete</button>');
  const sync = () => { $('[data-day]', f).hidden = f.freq.value === 'payday'; $('[data-varies]', f).hidden = !f.varies.checked; };
  sync(); f.freq.addEventListener('change', sync); f.varies.addEventListener('change', sync);
  f.addEventListener('click', ev => {
    const k = ev.target.closest('[data-skip]');
    if (k) { S.once[k.dataset.skip] = { ...(S.once[k.dataset.skip] || {}), skip: true, t: now() }; f.parentNode.remove(); save(); render(); toast('Skipped that one'); }
    if (ev.target.closest('[data-del]')) { const x = S.repeats.find(i => i.id === r.id); if (x) { x.del = true; x.t = now(); } f.parentNode.remove(); save(); render(); toast('Deleted. Payments you made stay.'); }
  });
}
/** Open the add sheet filled in for one time of a bill, so saving it marks that time paid. */
function payBill(id) {
  const r = billOf(S, id); if (!r) return;
  const st = billState(S, r, keyOf(id));
  entrySheet({ type: 'out', amt: st.amt || undefined, d: today(), note: r.name, acct: r.acct, bill: id });
}
/** One time of a bill that's still due: pay it, skip it, or change the bill. */
function dueSheet(id) {
  const r = billOf(S, id); if (!r) return;
  const st = billState(S, r, keyOf(id));
  panel(esc(r.name), `<p class="hint">${money(st.amt)} due ${long(st.due)}.${r.varies ? ' The amount changes, so this is the average of the last 3 you paid.' : ''}</p>
    <div class="btns"><button class="btn-main" data-act="pay" data-id="${esc(id)}">Mark paid</button><button class="btn" data-act="skip" data-id="${esc(id)}">Skip ${esc(timeName(r, st.key))}</button><button class="btn" data-act="bill" data-id="${esc(r.id)}">Change the bill</button><button class="btn" data-close>Close</button></div>`);
}

/** What's in one category (or what's left) for the dates on screen. */
function catSheet(cat, from, to, keys) {
  const p = V.tab === 'period' ? period(S, V.day, today()) : null;
  if (cat === 'left') return panel('Left · ' + money(p ? p.left : 0), `<p class="hint">${short(from)} – ${short(to)}. Everything that came in, minus everything that went out and bills still to pay.</p><div class="btns"><button class="btn" data-close>Close</button></div>`);
  const ks = keys || [cat], items = itemsBetween(S, from, to).filter(e => e.type === 'out' && ks.includes(catOf(e, S))), total = items.reduce((t, e) => t + num(e.amt), 0);
  panel(`${esc(keys ? 'Everything else' : cats(S)[cat])} · ${money(total)}`, `<p class="hint">${short(from)} – ${short(to)}</p>${list(items.slice().reverse())}<div class="btns"><button class="btn" data-close>Close</button></div>`);
}

/** Add, rename or remove a category. Bills and Other always stay. */
function catEditSheet(k) {
  const isNew = !k, name = k ? cats(S)[k] : '', keep = k === 'bills' || k === 'other';
  const used = k ? S.entries.filter(e => !e.del && e.type === 'out' && catOf(e, S) === k).length : 0;
  const { f } = sheet(isNew ? 'New category' : 'Change ' + name, `<label class="field"><span>Name</span><input name="name" value="${esc(name)}" maxlength="40" autocomplete="off"></label>
    ${!isNew && !keep ? `<p class="hint">${used ? `${used} thing${used === 1 ? '' : 's'} you entered ${used === 1 ? 'is' : 'are'} in it. If you remove it, ${used === 1 ? 'it moves' : 'they move'} to Other.` : 'Nothing you entered is in it yet.'}</p>` : ''}`, f => {
    const n = f.name.value.trim(); if (!n) { toast('Give it a name.'); return false; }
    const id = k || n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) + '-' + uid().slice(-4);
    S.cats = S.cats || {}; S.cats[id] = { name: n, t: now() }; toast(isNew ? 'Added' : 'Saved');
  }, isNew || keep ? '' : '<button type="button" class="btn danger" data-del>Remove</button>');
  f.addEventListener('click', ev => {
    if (!ev.target.closest('[data-del]')) return;
    S.cats = S.cats || {}; S.cats[k] = { name, del: true, t: now() };
    f.parentNode.remove(); save(); render(); toast('Removed. ' + (used ? 'What was in it is now under Other.' : ''));
  });
}

function daySheet(date) {
  V.day = date;
  const items = itemsBetween(S, date, date), f = flow(items), cash = S.snaps.some(x => !x.del) ? totalCash(S, date, today()) : null;
  panel(long(date), `${cash != null || items.length ? `<div class="split">${cash != null ? `<div><span>Total cash${date > today() ? ' (planned)' : ''}</span><b>${money(cash)}</b></div>` : ''}${items.length ? `<div><span>In</span><b class="pos">${money(f.in)}</b></div><div><span>Out</span><b>${money(f.out)}</b></div>` : ''}</div>` : ''}
    ${list(items, { date: false })}
    <div class="btns"><button class="btn" data-close>Close</button><button class="btn-main" data-act="add" data-d="${date}">+ Add to this day</button></div>`);
}

/** One account: type in what it has, and see every update with the change from the one before. */
function acctSheet(a) {
  const info = account(S, a, today());
  const body = `<div class="two">${amountField(info.bal, 'What it has')}<label class="field"><span>On</span><input name="d" type="date" value="${today()}"></label></div>
    <p class="hint">${info.last ? `Last updated ${long(info.last.d)}${info.since ? `. What you entered since moved it ${signed(info.since)}, so it should be about ${money(info.bal)}` : ''}.` : 'Type in what’s in the account. From then on, what you enter moves it.'}</p>
    ${info.hist.length ? `<h3 class="sub-h">Updates</h3><div class="list">${info.hist.map(h => `<div class="row"><span class="row-main"><span class="row-t">${money(h.amt)}</span><span class="row-s">${long(h.d)}</span></span>
      ${h.change == null ? '<span class="row-pct">first</span>' : `<span class="row-pct ${h.change >= 0 ? 'pos' : 'neg'}">${signed(h.change)}</span>`}<button type="button" class="x" data-delsnap="${esc(h.id)}" aria-label="Delete this update">×</button></div>`).join('')}</div>` : ''}`;
  const { f } = sheet(ACCTS[a], body, f => {
    const amt = amountOf(f, true); if (amt == null) return false;
    if (!isDate(f.d.value)) { toast('Pick a date.'); return false; }
    S.snaps.push({ id: uid(), acct: a, d: f.d.value, amt, t: now() });
    toast(ACCTS[a] + ' updated');
  });
  f.addEventListener('click', ev => {
    const x = ev.target.closest('[data-delsnap]'); if (!x) return;
    const s = S.snaps.find(i => i.id === x.dataset.delsnap); if (s) { s.del = true; s.t = now(); }
    f.parentNode.remove(); save(); render(); acctSheet(a); toast('Update deleted');
  });
}

/* ---------- taps ---------- */
document.addEventListener('click', ev => {
  const tab = ev.target.closest('[data-tab]'); if (tab) { V.tab = tab.dataset.tab; if (V.tab === 'period') V.day = today(); render(); scrollTo(0, 0); return; }
  const pd = ev.target.closest('[data-pay]'); if (pd) { ev.target.closest('.sheet-bg').remove(); payBill(pd.dataset.pay); return; }
  const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  const d = b.dataset;
  switch (d.act) {
    case 'add': entrySheet({ type: d.type || 'out', d: d.d || (V.tab === 'calendar' && V.day.startsWith(V.month) ? V.day : today()), pay: !!d.pay, note: d.pay ? 'Paycheck' : '' }); break;
    case 'edit': { const e = S.entries.find(x => x.id === d.id); if (e) entrySheet({ ...e }); break; }
    case 'due': dueSheet(d.id); break;
    case 'pay': payBill(d.id); break;
    case 'skip': S.once[d.id] = { ...(S.once[d.id] || {}), skip: true, t: now() }; save(); render(); toast('Skipped'); break;
    case 'bill': billSheet(d.id ? S.repeats.find(r => r.id === d.id) : {}); break;
    case 'paysheet': paySheet(); break;
    case 'catedit': catEditSheet(d.k); break;
    case 'tab': V.tab = d.to; render(); scrollTo(0, 0); break;
    case 'goperiod': V.tab = 'period'; V.day = d.d; render(); scrollTo(0, 0); break;
    case 'range': V.range = d.v; render(); break;
    case 'crange': if (V.range === 'month') V.cmonth = addMonths(V.cmonth, +d.n); else V.cday = addDays(periodOf(S, V.cday).start, +d.n * S.payEvery); render(); break;
    case 'back': V.back = d.n === '0' ? 0 : Math.max(0, V.back - d.n * 8); render(); break;
    case 'cat': {
      const r = V.tab === 'charts' ? chartRange() : (p => ({ from: p.start, to: p.end }))(periodOf(S, V.day));
      catSheet(d.k, r.from, r.to, d.k === '_rest' ? byCat(S, itemsBetween(S, r.from, r.to)).slice(7).map(x => x.cat) : null); break;
    }
    case 'period': V.day = d.n === '0' ? today() : addDays(periodOf(S, V.day).start, +d.n * S.payEvery); render(); break;
    case 'month': V.month = addMonths(V.month, +d.n); render(); break;
    case 'day': daySheet(d.d); break;
    case 'acct': acctSheet(d.a); break;
    case 'backup': backup(); break;
    case 'import': { const r = fromCashOut(readJSON(CASHOUT_KEY), today()); S = merge(S, r.s); save(); render(); toast('Brought across' + (r.left.length ? '. Left behind: ' + r.left.join(', ') : '')); break; }
    default: if (typeof syncAction === 'function') syncAction(d.act, b);
  }
});
document.addEventListener('change', ev => {
  const d = ev.target.dataset || {};
  if (d.act === 'restore' && ev.target.files[0]) {
    ev.target.files[0].text().then(txt => {
      const r = load(JSON.parse(txt)); if (!r) throw new Error('not a CashOut backup');
      S = r; save(); render(); toast('Backup restored');
    }).catch(e => toast('Couldn’t restore: ' + e.message));
  }
});
function backup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
  a.download = 'cashout-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

save(); render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
