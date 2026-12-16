/* ===== Sign in and sync. Your data saves on this device first (works offline), and your account keeps one copy every device shares. ===== */
/*
 * SUPA: the Supabase project URL and its publishable (anon) key. Both are meant to be public: the table only lets a
 * signed-in person read or write their own row (row-level security), so the key alone can't see anyone's data.
 */
const SUPA = { url: 'https://fsimfcycmhzbneappheg.supabase.co', key: 'sb_publishable_nMMRNBzIxJZRXwH0H7Cmvg_Nu6JsNUJ' };
const AUTH_KEY = 'mymoney-auth', BASE_KEY = 'mymoney-base', BEFORE_KEY = 'mymoney-before-signin';
const syncReady = () => !!(SUPA.url && SUPA.key);
const Sync = { session: syncReady() ? readJSON(AUTH_KEY) : null, state: 'idle', error: '', last: 0, busy: false, again: false, timer: null };
const signedIn = () => syncReady() && !!(Sync.session && Sync.session.user);

async function supa(path, { method = 'GET', body, auth, headers = {} } = {}) {
  const r = await fetch(SUPA.url + path, { method, headers: { apikey: SUPA.key, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const txt = await r.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
  if (!r.ok) { const e = new Error((data && (data.msg || data.error_description || data.message || data.error)) || r.statusText || 'Network error'); e.status = r.status; throw e; }
  return data;
}
function keepSession(d) {
  Sync.session = d && d.access_token ? { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: { id: d.user.id, email: d.user.email } } : null;
  if (Sync.session) ls.set(AUTH_KEY, JSON.stringify(Sync.session)); else try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* storage blocked */ }
}
/** A valid access token, refreshing it when it's about to run out. */
async function accessToken() {
  const s = Sync.session; if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try { keepSession(await supa('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })); return Sync.session.access_token; }
  catch (e) { if (e.status === 400 || e.status === 401) { keepSession(null); syncState('error', 'Signed out. Sign in again on Settings.'); } throw e; }
}
const HERE = () => location.origin + location.pathname;
async function signIn(email, password) {
  const d = await supa('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  if (!d || !d.access_token) throw new Error('Couldn’t sign in. Try the email link.');
  keepSession(d);
  await syncNow();
}
/** Email a one-time sign-in link: no password needed. Opening it brings you back here signed in. */
async function emailLink(email) {
  await supa('/auth/v1/otp?redirect_to=' + encodeURIComponent(HERE()), { method: 'POST', body: { email, create_user: false } });
}
/** Coming back from an email link (or a confirmation email): the session is in the address after #. */
async function finishEmailLink() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('error_description')) { history.replaceState(null, '', HERE()); toast(h.get('error_description')); return; }
  const at = h.get('access_token'); if (!at || !syncReady()) return;
  history.replaceState(null, '', HERE());
  try {
    const user = await supa('/auth/v1/user', { auth: at });
    keepSession({ access_token: at, refresh_token: h.get('refresh_token'), expires_at: +h.get('expires_at') || undefined, expires_in: +h.get('expires_in') || 3600, user });
    toast('Signed in'); render(); await syncNow();
  } catch (e) { toast('That sign-in link didn’t work: ' + e.message); }
}
/**
 * Sign out: your data lives in your account, so this device is cleared (the next person to sign in here never sees it).
 * Anything not synced yet goes up first.
 */
async function signOut() {
  if (signedIn() && navigator.onLine !== false) { clearTimeout(Sync.timer); try { await syncNow(); } catch (e) { /* sync shows its own error */ } }
  const t = Sync.session && Sync.session.access_token;
  if (t) supa('/auth/v1/logout', { method: 'POST', auth: t }).catch(() => {});
  keepSession(null);
  for (const k of [BASE_KEY, BEFORE_KEY]) try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
  S = defaultState(); seedPaychecks(S); ls.set(KEY, JSON.stringify(S));
  syncState('idle'); render();
}
function syncState(state, error = '') {
  Sync.state = state; Sync.error = error;
  const el = $('#syncStatus'); if (el) el.innerHTML = syncLine();
  const dot = $('#syncDot'); if (dot) dot.className = 'sync-dot ' + state;
}
function syncLine() {
  if (!signedIn()) return '';
  if (Sync.state === 'syncing') return 'Syncing…';
  if (Sync.state === 'error') return `<span class="neg">Not synced: ${esc(Sync.error)}</span>`;
  if (Sync.state === 'offline') return 'Offline. Changes are saved here and sync when you’re back online.';
  return Sync.last ? `Synced ${new Date(Sync.last).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'Signed in';
}
/** Anything typed in on this device: purchases, bills, loans, cards, income, goals, balances, or a paycheck you logged. */
const hasOwnData = st => !!st && (['spends', 'bills', 'debts', 'incomes', 'goals'].some(k => (st[k] || []).length)
  || (st.paychecks || []).some(p => !String(p.id).startsWith('base-'))
  || (st.accounts || []).some(a => +a.balance || (a.buckets || []).length) || (st.investments || []).some(i => i.id !== PENSION_ID && +i.balance));
/** Put back what this device had before it first signed in. It's added to your account (nothing there is removed). */
function restoreBeforeSignIn() {
  const b = readJSON(BEFORE_KEY), st = b && load(b.state); if (!st) return false;
  const merged = load({ ...mergeStates(null, syncable(st), syncable(S), true), ...Object.fromEntries(VIEW_KEYS.filter(k => k in S).map(k => [k, S[k]])) });
  if (!merged) return false;
  S = merged; persist(); render(); syncNow();
  return true;
}
/** After a change: sync a moment later (several quick edits go up together). */
function queueSync() { if (!signedIn()) return; clearTimeout(Sync.timer); Sync.timer = setTimeout(syncNow, 1500); }

/**
 * Pull your account's copy, merge it with this device's (each item takes whichever side changed it; if both changed
 * the same item, the newer edit wins), save the result here, and push it back. The row has a revision number, so if
 * another device saved in between, this tries again with the newer copy instead of overwriting it.
 */
async function syncNow() {
  if (!signedIn()) return;
  if (Sync.busy) { Sync.again = true; return; }
  if (navigator.onLine === false) { syncState('offline'); return; }
  Sync.busy = true; syncState('syncing');
  try {
    const uidv = Sync.session.user.id;
    for (let tries = 0; tries < 4; tries++) {
      const auth = await accessToken();
      const rows = await supa(`/rest/v1/mymoney_state?user_id=eq.${encodeURIComponent(uidv)}&select=data,rev,edited`, { auth });
      const row = rows && rows[0], base = readJSON(BASE_KEY);
      const localEdited = +S.updatedAt || 0, mine = syncable(S);
      // A device that was never used (nothing typed in yet) just takes your account's copy, so its blank defaults aren't added to it.
      const untouched = !base && !localEdited && !hasOwnData(S);
      if (!base && !ls.get(BEFORE_KEY) && hasOwnData(S)) ls.set(BEFORE_KEY, JSON.stringify({ at: Date.now(), state: S }));   // a copy of this device before it ever synced
      const merged = row ? (untouched ? row.data : mergeStates(base, mine, row.data, localEdited > (+row.edited || 0))) : mine;
      const view = Object.fromEntries(VIEW_KEYS.filter(k => k in S).map(k => [k, S[k]]));
      const next = load({ ...merged, ...view });
      if (!next) throw new Error('the copy in your account couldn’t be read');
      const changedHere = !same(syncable(next), mine);
      const edited = Math.max(localEdited, row ? +row.edited || 0 : 0), body = { data: syncable(next), edited };
      if (!row) {
        await supa('/rest/v1/mymoney_state', { method: 'POST', auth, body: { user_id: uidv, rev: 1, ...body }, headers: { Prefer: 'return=minimal' } });
      } else if (!same(body.data, row.data)) {
        const done = await supa(`/rest/v1/mymoney_state?user_id=eq.${encodeURIComponent(uidv)}&rev=eq.${row.rev}`, { method: 'PATCH', auth, body: { ...body, rev: row.rev + 1, updated_at: new Date().toISOString() }, headers: { Prefer: 'return=representation' } });
        if (!done || !done.length) continue;   // another device saved first: merge with theirs and try again
      }
      if ((+S.updatedAt || 0) !== localEdited) { Sync.again = true; break; }   // you edited while this ran: go again with that edit
      ls.set(BASE_KEY, JSON.stringify(body.data));
      if (changedHere) { S = next; S.updatedAt = edited; ls.set(KEY, JSON.stringify(S)); if (!$('.sheet-bg')) render(); }
      Sync.last = Date.now(); syncState('ok');
      break;
    }
  } catch (e) {
    syncState(navigator.onLine === false || e instanceof TypeError ? 'offline' : 'error', e.message || 'something went wrong');
  } finally {
    Sync.busy = false;
    if (Sync.again) { Sync.again = false; queueSync(); }
  }
}
addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - Sync.last > 15000) syncNow(); });

/** Settings: sign in, or who you're signed in as and when it last synced. */
function accountCard() {
  if (!syncReady()) return card('Account', '<p class="hint">Sign-in isn’t set up yet, so everything stays on this device.</p>');
  if (signedIn()) return card('Account', `<div class="row static"><span class="row-main"><span class="row-t">${esc(Sync.session.user.email)}</span><span class="row-s" id="syncStatus">${syncLine()}</span></span></div>
    <p class="hint">Sign in with the same email on your phone and computer and they share everything. Changes save here first, so it works offline too.</p>
    ${readJSON(BEFORE_KEY) ? `<p class="hint">This device kept a copy of what it had before you signed in (${new Date(readJSON(BEFORE_KEY).at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}). <button class="link" data-act="restoreBefore">Add it back</button></p>` : ''}
    <div class="btns"><button class="btn-gold" data-act="syncNow">Sync now</button><button class="btn" data-act="newPassword">Set a new password</button><button class="btn" data-act="signOut">Sign out</button></div>
    <p class="hint">Signing out clears this device. Everything stays in your account.</p>`);
  return card('Sign in', `<p class="hint">Your money, on every device. Sign in and it's all there, on your phone or any computer.</p>
    <form id="signInForm" class="fields" autocomplete="on" novalidate>
      <label class="field"><span>Email</span><input name="email" type="email" autocomplete="username" inputmode="email" required></label>
      <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" minlength="8"></label>
      <p class="hint neg" id="signInErr" hidden></p>
      <div class="btns"><button class="btn-gold" type="submit" data-mode="in">Sign in</button><button class="btn" type="submit" data-mode="link">Email me a sign-in link</button></div>
    </form>
    <p class="hint">No password? Use the email link.</p>`);
}
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'signInForm') return;
  ev.preventDefault();
  const f = ev.target, mode = (ev.submitter && ev.submitter.dataset.mode) || 'in', err = $('#signInErr', f);
  const email = f.email.value.trim(), password = f.password.value;
  const say = t => { err.hidden = false; err.textContent = t; };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('Enter your email.');
  if (mode !== 'link' && password.length < 8) return say('Passwords are at least 8 characters. Or use the email link.');
  $$('button', f).forEach(b => { b.disabled = true; });
  try {
    if (mode === 'link') { await emailLink(email); err.hidden = false; err.classList.remove('neg'); err.textContent = `Check ${email} for a sign-in link. Open it on this device.`; $$('button', f).forEach(b => { b.disabled = false; }); return; }
    await signIn(email, password); render(); toast('Signed in and synced');
  }
  catch (e) {
    err.hidden = false; $$('button', f).forEach(b => { b.disabled = false; });
    err.textContent = /invalid login/i.test(e.message) ? 'That email and password don’t match. Forgot it? Tap “Email me a sign-in link”, then set a new password in Settings.' : e.message;
  }
});
/** Signed in (by password or email link): pick a new password for next time. */
function newPasswordSheet() {
  sheet({ title: 'Set a new password', body: `<div class="fields"><label class="field"><span>New password</span><input name="pw" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters"></label>
    <label class="field"><span>Type it again</span><input name="pw2" type="password" autocomplete="new-password" minlength="8"></label></div>`,
    onOpen: f => focusIn(f, 'input'),
    onSave: f => {
      const pw = f.pw.value;
      if (pw.length < 8) { toast('Use at least 8 characters.'); return false; }
      if (pw !== f.pw2.value) { toast('Those two don’t match.'); return false; }
      accessToken().then(auth => supa('/auth/v1/user', { method: 'PUT', auth, body: { password: pw } }))
        .then(() => toast('New password saved. Use it on your other devices.'))
        .catch(e => toast('Couldn’t change it: ' + (/same|different/i.test(e.message) ? 'pick one you haven’t used.' : e.message)));
    } });
}

/* ---------- start ---------- */
applyLook();
syncPension(S); snapshot(); persist(false);
render();
if (/access_token=|error_description=/.test(location.hash)) finishEmailLink(); else syncNow();

/* ---------- login first: the app is your account ---------- */
function vGate() {
  return `<section class="hero gate"><div class="gate-brand">${MARK}<span class="wm">Cash<i>Out</i></span></div><p class="hero-num">Know what you can spend before payday.</p>
    <p class="hero-sub">Bills, cards and savings in one place. Sign in and it follows you to your phone and computer.</p></section>` + accountCard();
}
