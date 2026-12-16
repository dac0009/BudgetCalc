/* CashOut: sign in and keep your phone and computer in step.
 * Uses the same sign-in as the old CashOut (same Supabase project, same saved session), with its own table,
 * money_state, so the old app's copy is never written to. On first sign-in with nothing here yet, the old app's
 * copy is read once and brought across.
 */
const SUPA = { url: 'https://fsimfcycmhzbneappheg.supabase.co', key: 'sb_publishable_nMMRNBzIxJZRXwH0H7Cmvg_Nu6JsNUJ' };
const AUTH_KEY = 'mymoney-auth';   // shared with the old CashOut, so signing in once covers both
const Sync = { session: readJSON(AUTH_KEY), state: '', error: '', last: 0, busy: false, again: false, timer: null };
const signedIn = () => !!(Sync.session && Sync.session.user);

async function supa(path, { method = 'GET', body, auth, headers = {} } = {}) {
  const r = await fetch(SUPA.url + path, { method, headers: { apikey: SUPA.key, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { /* not JSON */ }
  if (!r.ok) { const e = new Error((data && (data.msg || data.error_description || data.message || data.error)) || r.statusText || 'Network error'); e.status = r.status; throw e; }
  return data;
}
function keepSession(d) {
  Sync.session = d && d.access_token ? { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(now() / 1000) + (d.expires_in || 3600), user: { id: d.user.id, email: d.user.email } } : null;
  if (Sync.session) ls.set(AUTH_KEY, JSON.stringify(Sync.session)); else try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* blocked */ }
}
async function accessToken() {
  const fresh = readJSON(AUTH_KEY); if (fresh && fresh.access_token) Sync.session = fresh;   // the old app may have refreshed it
  const s = Sync.session; if (!s) return null;
  if (s.expires_at - 60 > now() / 1000) return s.access_token;
  try { keepSession(await supa('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); return Sync.session.access_token; }
  catch (e) { if (e.status === 400 || e.status === 401) { keepSession(null); setSync('error', 'signed out, sign in again in Settings'); } throw e; }
}
const HERE = () => location.origin + location.pathname;

async function syncNow() {
  if (!signedIn()) return;
  if (Sync.busy) { Sync.again = true; return; }
  if (navigator.onLine === false) { setSync('offline'); return; }
  Sync.busy = true; setSync('syncing');
  try {
    const id = encodeURIComponent(Sync.session.user.id);
    for (let tries = 0; tries < 4; tries++) {
      const auth = await accessToken();
      const rows = await supa(`/rest/v1/money_state?user_id=eq.${id}&select=data,rev`, { auth });
      const row = rows && rows[0];
      let theirs = row && load(row.data);
      if (!row && (isEmpty(S) || S.imported)) {   // first time: bring the old app's copy across, read only
        const old = await supa(`/rest/v1/mymoney_state?user_id=eq.${id}&select=data`, { auth }).catch(() => null);
        if (old && old[0]) { const r = fromCashOut(old[0].data, today()); theirs = r.s; if (r.left.length && !S.imported) toast('From CashOut. Left behind: ' + r.left.join(', ')); }
      }
      const before = JSON.stringify(S), next = merge(S, theirs);
      if (!row) await supa('/rest/v1/money_state', { method: 'POST', auth, body: { user_id: Sync.session.user.id, data: next, rev: 1 }, headers: { Prefer: 'return=minimal' } });
      else if (JSON.stringify(next) !== JSON.stringify(theirs)) {
        const done = await supa(`/rest/v1/money_state?user_id=eq.${id}&rev=eq.${row.rev}`, { method: 'PATCH', auth, body: { data: next, rev: row.rev + 1, updated_at: new Date().toISOString() }, headers: { Prefer: 'return=representation' } });
        if (!done || !done.length) continue;   // another device saved first: go again with theirs
      }
      if (JSON.stringify(S) !== before) { Sync.again = true; break; }   // edited while this ran
      if (JSON.stringify(next) !== before) { S = next; ls.set(KEY, JSON.stringify(S)); if (!$('.sheet-bg')) render(); }
      Sync.last = now(); setSync('ok');
      break;
    }
  } catch (e) {
    setSync(navigator.onLine === false || e instanceof TypeError ? 'offline' : 'error', /money_state/.test(e.message) ? 'sync isn’t switched on yet' : e.message);
  } finally {
    Sync.busy = false;
    if (Sync.again) { Sync.again = false; queueSync(); }
  }
}
function queueSync() { if (!signedIn()) return; clearTimeout(Sync.timer); Sync.timer = setTimeout(syncNow, 1200); }
function setSync(state, error = '') { Sync.state = state; Sync.error = error; const el = $('#syncLine'); if (el) el.innerHTML = syncLine(); }
function syncLine() {
  if (Sync.state === 'syncing') return 'Syncing…';
  if (Sync.state === 'error') return `<span class="neg">Not synced: ${esc(Sync.error)}</span>`;
  if (Sync.state === 'offline') return 'Offline. Saved here, and it syncs when you’re back online.';
  return Sync.last ? 'Synced ' + new Date(Sync.last).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : 'Signed in';
}
addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden && now() - Sync.last > 15000) syncNow(); });

function accountCard() {
  if (signedIn()) return `<section class="card"><h2>Account</h2><p>${esc(Sync.session.user.email)}</p><p class="hint" id="syncLine">${syncLine()}</p>
    <div class="btns"><button class="btn" data-act="syncNow">Sync now</button><button class="btn" data-act="signOut">Sign out</button></div>
    <p class="hint">Sign in with the same email on your phone and computer and they match.</p></section>`;
  return `<section class="card"><h2>Sign in</h2><p class="hint">Same email and password as CashOut. Your phone and computer then match.</p>
    <form id="signIn" class="fields" novalidate>
      <label class="field"><span>Email</span><input name="email" type="email" autocomplete="username" inputmode="email"></label>
      <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password"></label>
      <p class="hint neg" id="signInMsg" hidden></p>
      <div class="btns"><button class="btn-main" data-mode="pw">Sign in</button><button class="btn" data-mode="link">Email me a sign-in link</button></div>
    </form></section>`;
}
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'signIn') return;
  ev.preventDefault();
  const f = ev.target, mode = ev.submitter && ev.submitter.dataset.mode, msg = $('#signInMsg', f);
  const say = (t, bad = true) => { msg.hidden = false; msg.textContent = t; msg.classList.toggle('neg', bad); };
  const email = f.email.value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('Enter your email.');
  try {
    if (mode === 'link') { await supa('/auth/v1/otp?redirect_to=' + encodeURIComponent(HERE()), { method: 'POST', body: { email, create_user: false } }); return say(`Check ${email} for a link, and open it on this device.`, false); }
    const d = await supa('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: f.password.value } });
    keepSession(d); render(); toast('Signed in'); syncNow();
  } catch (e) { say(/invalid login/i.test(e.message) ? 'That email and password don’t match. Try the email link.' : e.message); }
});
async function finishEmailLink() {
  const h = new URLSearchParams(location.hash.slice(1)), at = h.get('access_token');
  history.replaceState(null, '', HERE());
  if (!at) { if (h.get('error_description')) toast(h.get('error_description')); return; }
  try {
    const user = await supa('/auth/v1/user', { auth: at });
    keepSession({ access_token: at, refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600, user });
    toast('Signed in'); render(); syncNow();
  } catch (e) { toast('That sign-in link didn’t work: ' + e.message); }
}
function syncAction(act) {
  if (act === 'syncNow') syncNow();
  if (act === 'signOut') {
    const t = Sync.session && Sync.session.access_token;
    if (t) supa('/auth/v1/logout', { method: 'POST', auth: t }).catch(() => {});
    keepSession(null); render(); toast('Signed out. What’s on this device stays here.');
  }
}

if (/access_token=|error_description=/.test(location.hash)) finishEmailLink(); else syncNow();
