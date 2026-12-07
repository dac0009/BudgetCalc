/* ===== Sync between devices =====
   Sign in with a username and password on each device. The password never leaves the device: it's turned
   into (1) a login proof for the server and (2) a separate key that locks your data (PBKDF2 → AES-GCM)
   before upload. The server (api/mm.js on Vercel) only ever stores scrambled text.
   Changes from both devices are merged item by item (see mergeStates in engine.js). */
const SYNC_KEY = 'mymoney-sync', BASE_KEY = 'mymoney-sync-base';
const API_HOST = '';   // the Vercel address, e.g. 'https://budgetcalc.vercel.app' (needed when the app runs on GitHub Pages)
const API = (location.hostname.endsWith('.vercel.app') || ['localhost', '127.0.0.1'].includes(location.hostname)) ? '/api/mm'
  : API_HOST ? API_HOST + '/api/mm' : '';
const Sync = (() => {
  let cfg = readJSON(SYNC_KEY);   // { v: 2, user, token, key (raw, base64), rev (version of the server copy we last saw) }
  if (cfg && cfg.v !== 2) { cfg = null; localStorage.removeItem(SYNC_KEY); localStorage.removeItem(BASE_KEY); }   // old GitHub-gist sync
  let busy = false, again = false, timer = null, status = '', mode = 'in';
  const save = () => cfg ? ls.set(SYNC_KEY, JSON.stringify(cfg)) : localStorage.removeItem(SYNC_KEY);
  /** The copy both devices last agreed on, so a merge can tell what changed on each side. */
  const setBase = st => ls.set(BASE_KEY, JSON.stringify(syncable(st)));
  const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  const enc = new TextEncoder(), dec = new TextDecoder();
  const newRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /** From username + password: a login proof for the server, and the data key that never leaves this device. */
  async function keysFor(user, pw) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
    const p = what => ({ name: 'PBKDF2', salt: enc.encode(`my-money/${what}/${user}`), iterations: 600000, hash: 'SHA-256' });
    const auth = hex(await crypto.subtle.deriveBits(p('auth'), base, 256));
    const key = await crypto.subtle.deriveKey(p('data'), base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    return { auth, key };
  }
  const storedKey = () => crypto.subtle.importKey('raw', unb64(cfg.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function encrypt(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)))) };
  }
  async function decrypt(key, box) { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data)))); }

  async function api(method, body, token = cfg && cfg.token) {
    let r;
    try {
      r = await fetch(API, { method, cache: 'no-store', headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { throw Object.assign(new Error('Couldn’t reach the server. Check your connection.'), { status: 0 }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok && r.status !== 409) throw Object.assign(new Error(j.error || 'Server error ' + r.status), { status: r.status });
    return { status: r.status, ...j };
  }

  /** Save this device's copy, but only on top of the version we last saw. If the other device got there first, merge again. */
  async function upload(key, baseRev) {
    const snap = clone(S), rev = newRev();
    const r = await api('PUT', { rev, base: baseRev || '', box: await encrypt(key, snap) });
    if (r.status === 409) { again = true; return; }
    cfg.rev = rev; save(); setBase(snap);
  }
  function setStatus(t, bad) {
    status = t;
    for (const id of ['#saved', '#syncStatus', '#syncPill']) { const el = $(id); if (el) el.textContent = t; }
    const pill = $('#syncPill'); if (pill) pill.classList.toggle('bad', !!bad);
  }
  const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  /** Pull what the other device changed, merge it with what changed here, and push the result. */
  async function now() {
    if (!cfg) return;
    clearTimeout(timer); timer = null;
    if (busy) { again = true; return; }
    busy = true; setStatus('Syncing…');
    try {
      const key = await storedKey();
      const remote = await api('GET');
      const base = readJSON(BASE_KEY), dirty = !base || !same(syncable(S), base);
      if (remote.rev && remote.rev !== cfg.rev) {
        const theirs = load(await decrypt(key, remote.box));
        if (!theirs) throw new Error('bad data');
        const mine = clone(S);
        const merged = dirty ? load(mergeStates(base, S, theirs, (+S.updatedAt || 0) > (+remote.updatedAt || 0))) : theirs;
        for (const k of VIEW_KEYS) if (k in mine) merged[k] = mine[k];
        S = merged; ls.set(KEY, JSON.stringify(S));
        if (same(syncable(S), syncable(theirs))) { cfg.rev = remote.rev; save(); setBase(theirs); }
        else await upload(key, remote.rev);
        if (!same(syncable(S), syncable(mine))) render();
      } else if (!remote.rev || dirty) await upload(key, remote.rev);
      setStatus('Synced ' + clock());
    } catch (e) {
      if (e.status === 401) { cfg = null; save(); setStatus('Signed out', true); render(); }
      else setStatus(e.name === 'OperationError' ? 'Sync off: wrong password' : 'Offline · will retry', true);
    }
    busy = false;
    if (again) { again = false; now(); }
  }
  const later = () => { if (!cfg) return; clearTimeout(timer); timer = setTimeout(now, 1500); };

  const hasLocal = () => S.spends.length || S.paychecks.length || S.bills.length || S.debts.length || S.goals.length;
  async function signIn(user, pw, create) {
    const { auth, key } = await keysFor(user, pw);
    const r = await api('POST', { op: create ? 'signup' : 'login', user, auth });
    if (r.status === 409) throw new Error(r.error);
    cfg = { v: 2, user, token: r.token, key: b64(await crypto.subtle.exportKey('raw', key)), rev: '' }; save();
    localStorage.removeItem(BASE_KEY);
    const remote = create ? { rev: '' } : await api('GET');
    if (remote.rev) {
      let theirs;
      try { theirs = load(await decrypt(key, remote.box)); } catch (e) { cfg = null; save(); throw new Error('Couldn’t open your synced data with that password.'); }
      const useRemote = !hasLocal() || await modal(`<h2>Which data should this device use?</h2>
        <p style="margin:10px 0">Your account has data from ${new Date(+remote.updatedAt || 0).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. This device has its own data too.</p>
        <div class="btn-row end"><button class="btn" data-m="0">Keep this device’s</button><button class="btn primary" data-m="1">Use my account’s</button></div>`) !== null;
      if (useRemote) { theirs.view = 'settings'; S = theirs; ls.set(KEY, JSON.stringify(S)); cfg.rev = remote.rev; save(); setBase(theirs); }
      else { S.updatedAt = Date.now(); ls.set(KEY, JSON.stringify(S)); await upload(key, remote.rev); }
    } else { S.updatedAt = Date.now(); ls.set(KEY, JSON.stringify(S)); await upload(key, ''); }
    setStatus('Synced ' + clock());
    render();
  }
  async function signOut() {
    try { await api('POST', { op: 'logout' }); } catch (e) { }
    cfg = null; save(); localStorage.removeItem(BASE_KEY); setStatus('Saved on this device'); render();
  }

  const input = (name, type, ph, auto) => `<input name="${name}" type="${type}" placeholder="${ph}" autocomplete="${auto}" autocapitalize="none" spellcheck="false">`;
  function panel() {
    if (!API) return `<h2>Sync</h2><p class="small muted">The sync server isn’t connected to this app yet.</p>`;
    if (cfg) return `<h2>Sync</h2>
      <p class="small">Signed in as <b>${esc(cfg.user)}</b> · <span id="syncStatus">${esc(status || 'Connected')}</span></p>
      <div class="btn-row"><button class="btn" data-act="syncNow">Sync now</button><button class="btn danger" data-act="syncOff">Sign out</button></div>`;
    const up = mode === 'up';
    return `<h2>Sync</h2>
      <form id="signForm" class="stack" autocomplete="on">
        <p class="small muted">${up ? 'Make your account once, here. Then sign in with it on your phone.' : 'Sign in to keep this device in sync with your others.'}</p>
        <div class="fields">${field('Username', input('user', 'text', 'e.g. dom', 'username'))}${field('Password', input('pw', 'password', up ? '10+ characters' : 'Your password', up ? 'new-password' : 'current-password'))}${up ? field('Again', input('pw2', 'password', 'Same password', 'new-password')) : ''}</div>
        <div class="btn-row"><button class="btn primary" type="submit">${up ? 'Create account' : 'Sign in'}</button><button class="btn" type="button" data-act="signMode">${up ? 'I have an account' : 'Create account'}</button></div>
        <p class="small muted">${up ? 'If you forget it, synced data can’t be opened. Each device keeps its own copy either way.' : 'On iPhone, sign in inside the home-screen app. It keeps its own data, separate from Safari.'}</p></form>`;
  }

  document.addEventListener('submit', async ev => {
    const f = ev.target; if (f.id !== 'signForm') return;
    ev.preventDefault();
    const user = f.user.value.trim().toLowerCase(), pw = f.pw.value, up = mode === 'up';
    if (!/^[a-z0-9._-]{2,40}$/.test(user)) { toast('Username: letters and numbers, 2+ characters'); return; }
    if (up && pw.length < 10) { toast('Use a password of 10+ characters'); return; }
    if (up && pw !== f.pw2.value) { toast('Passwords don’t match'); return; }
    if (!pw) { toast('Type your password'); return; }
    const btn = f.querySelector('button[type=submit]'), was = btn.textContent; btn.disabled = true; btn.textContent = up ? 'Creating…' : 'Signing in…';
    try { await signIn(user, pw, up); mode = 'in'; toast(up ? 'Account made · sign in on your phone' : 'Signed in · syncing'); }
    catch (e) { toast(e.message); btn.disabled = false; btn.textContent = was; }
  });
  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'syncNow') now();
    if (el.dataset.act === 'signMode') { mode = mode === 'up' ? 'in' : 'up'; render(); }
    if (el.dataset.act === 'syncOff' && await confirmAct('Sign out on this device? Your data stays here and in your account.')) signOut();
  });
  // Coming back pulls; leaving pushes anything still waiting.
  document.addEventListener('visibilitychange', () => { if (!document.hidden || timer) now(); });
  addEventListener('pagehide', () => { if (timer) now(); });
  addEventListener('online', () => now());
  setInterval(() => { if (!document.hidden) now(); }, 60000);

  const pill = () => !API ? '' : cfg ? `<span id="syncPill" class="sync-pill">${esc(status || 'Syncing…')}</span>`
    : `<button class="sync-pill off" data-act="nav" data-v="settings">Sign in to sync</button>`;
  return { now, later, panel, pill, on: () => !!cfg, _cfg: () => cfg };
})();
render();
Sync.now();
