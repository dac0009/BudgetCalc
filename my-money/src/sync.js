/* ===== Sync between devices =====
   Your data is encrypted on the device with a key made from your passphrase (PBKDF2 → AES-GCM),
   then saved as a secret gist on your GitHub account. GitHub only ever sees scrambled text.
   Each device needs the same GitHub key (gist scope only) and passphrase once, or a setup code from a device
   that's already on. Changes from both devices are merged item by item (see mergeStates in engine.js). */
const SYNC_KEY = 'mymoney-sync', BASE_KEY = 'mymoney-sync-base', CODE_PREFIX = 'MM1:', GIST_FILE = 'my-money.json', GIST_DESC = 'My Money sync (encrypted)';
const Sync = (() => {
  let cfg = readJSON(SYNC_KEY);   // { token, login, gistId, salt, key (raw, base64), rev (version of the gist we last saw) }
  if (cfg && !cfg.rev) cfg.rev = String(cfg.lastSynced || 0);
  let busy = false, again = false, timer = null, status = '';
  const save = () => cfg ? ls.set(SYNC_KEY, JSON.stringify(cfg)) : localStorage.removeItem(SYNC_KEY);
  /** The copy both devices last agreed on, so a merge can tell what changed on each side. */
  const setBase = st => ls.set(BASE_KEY, JSON.stringify(syncable(st)));
  const revOf = r => r ? String(r.rev || r.updatedAt || 0) : '';
  const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const enc = new TextEncoder(), dec = new TextDecoder();

  async function deriveKey(pass, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  const storedKey = () => crypto.subtle.importKey('raw', unb64(cfg.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function encrypt(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)))) };
  }
  async function decrypt(key, box) { return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data)))); }

  async function gh(path, token, opts = {}) {
    const r = await fetch('https://api.github.com' + path, { ...opts, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
    return r.json();
  }
  async function readGist(token, id) {
    const f = (await gh('/gists/' + id + '?t=' + Date.now(), token)).files[GIST_FILE];   // ?t= dodges any cached copy
    if (!f) return null;
    return JSON.parse(f.truncated ? await (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content);
  }
  async function findGist(token) {
    for (let page = 1; page <= 10; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`, token);
      const g = list.find(x => x.description === GIST_DESC && x.files && x.files[GIST_FILE]);
      if (g) return g.id;
      if (list.length < 100) return null;
    }
    return null;
  }
  async function upload(key) {
    const snap = clone(S), rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const box = await encrypt(key, snap);
    const files = { [GIST_FILE]: { content: JSON.stringify({ app: 'my-money', v: 1, salt: cfg.salt, ...box, updatedAt: Date.now(), rev }) } };
    if (cfg.gistId) await gh('/gists/' + cfg.gistId, cfg.token, { method: 'PATCH', body: JSON.stringify({ files }) });
    else cfg.gistId = (await gh('/gists', cfg.token, { method: 'POST', body: JSON.stringify({ description: GIST_DESC, public: false, files }) })).id;
    // If the other device saved at the same moment, its copy may have landed on top of ours.
    // Then keep the old common copy and merge again, so neither side's changes are lost.
    if (revOf(await readGist(cfg.token, cfg.gistId)) !== rev) { again = true; return; }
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
      const remote = cfg.gistId ? await readGist(cfg.token, cfg.gistId) : null;
      const base = readJSON(BASE_KEY), dirty = !base || !same(syncable(S), base);
      if (remote && revOf(remote) !== cfg.rev) {
        const theirs = load(await decrypt(key, remote));
        if (!theirs) throw new Error('bad data');
        const mine = clone(S);
        const merged = dirty ? load(mergeStates(base, S, theirs, (+S.updatedAt || 0) > (+remote.updatedAt || 0))) : theirs;
        for (const k of VIEW_KEYS) if (k in mine) merged[k] = mine[k];
        S = merged; ls.set(KEY, JSON.stringify(S));
        if (same(syncable(S), syncable(theirs))) { cfg.rev = revOf(remote); save(); setBase(theirs); }
        else await upload(key);
        if (!same(syncable(S), syncable(mine))) render();
      } else if (!remote || dirty) await upload(key);
      setStatus('Synced ' + clock());
    } catch (e) {
      setStatus(e.status === 401 ? 'Sync off: GitHub key expired' : e.status === 404 ? 'Sync file missing: reconnect' : e.name === 'OperationError' ? 'Sync off: wrong key' : 'Offline · will retry', true);
    }
    busy = false;
    if (again) { again = false; now(); }
  }
  const later = () => { if (!cfg) return; clearTimeout(timer); timer = setTimeout(now, 1500); };

  /** First time on a device: check the key, find or create the sync file, and settle which data to keep. */
  async function connect(token, pass) {
    let code = null;
    if (token.startsWith(CODE_PREFIX)) {
      try { code = JSON.parse(atob(token.slice(CODE_PREFIX.length).replace(/\s/g, ''))); token = code.t; } catch (e) { throw new Error('That setup code is cut off. Copy it again.'); }
    }
    const user = await gh('/user', token).catch(e => { throw new Error(e.status === 401 ? 'That GitHub key didn’t work.' : 'Couldn’t reach GitHub.'); });
    const gistId = code ? code.g : await findGist(token);
    const remote = gistId ? await readGist(token, gistId).catch(() => null) : null;
    const salt = remote ? remote.salt : b64(crypto.getRandomValues(new Uint8Array(16)));
    const key = code ? await crypto.subtle.importKey('raw', unb64(code.k), 'AES-GCM', true, ['encrypt', 'decrypt']) : await deriveKey(pass, salt);
    let remoteState = null;
    if (remote) { try { remoteState = load(await decrypt(key, remote)); } catch (e) { throw new Error(code ? 'That setup code is out of date. Copy a new one.' : 'Wrong passphrase for your synced data.'); } }
    const hasLocal = S.spends.length || S.paychecks.length || S.bills.length || S.debts.length || S.goals.length;
    let useRemote = !!remoteState;
    if (remoteState && hasLocal) useRemote = await modal(`<h2>Which data should this device use?</h2>
        <p style="margin:10px 0">Your synced data was last changed ${new Date(+remote.updatedAt || 0).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. This device has its own data too.</p>
        <div class="btn-row end"><button class="btn" data-m="0">Keep this device’s</button><button class="btn primary" data-m="1">Use synced data</button></div>`) !== null;
    cfg = { token, login: user.login, gistId: remote ? gistId : null, salt, key: b64(await crypto.subtle.exportKey('raw', key)), rev: '' };
    if (useRemote) { remoteState.view = 'settings'; S = remoteState; S.updatedAt = +remote.updatedAt || Date.now(); ls.set(KEY, JSON.stringify(S)); cfg.rev = revOf(remote); save(); setBase(remoteState); }
    else { S.updatedAt = Date.now(); ls.set(KEY, JSON.stringify(S)); save(); await upload(await storedKey()); }
    setStatus('Synced ' + clock());
    render();
  }
  function disconnect() { cfg = null; save(); localStorage.removeItem(BASE_KEY); setStatus('Saved on this device'); render(); }
  const setupCode = () => CODE_PREFIX + btoa(JSON.stringify({ t: cfg.token, g: cfg.gistId, k: cfg.key }));

  function panel() {
    if (cfg) return `<h2>Sync devices</h2>
      <p class="small">On as <b>@${esc(cfg.login)}</b> · <span id="syncStatus">${esc(status || 'Connected')}</span></p>
      <div class="btn-row"><button class="btn" data-act="syncNow">Sync now</button><button class="btn" data-act="syncCode">Copy setup code</button><button class="btn danger" data-act="syncOff">Turn off on this device</button></div>
      <p class="small muted">To add your phone: copy the setup code, send it to yourself (AirDrop or Notes), then paste it into the GitHub key box on the phone. Keep the code private: it opens your data.</p>`;
    return `<h2>Sync devices</h2>
      <p class="small muted">Edit on your phone and computer. Your data is encrypted with your passphrase and kept in a private file on your GitHub. Use the same key and passphrase on each device.</p>
      <p class="small"><b>Already on another device?</b> Tap <b>Copy setup code</b> there and paste it in the first box below. No passphrase needed.</p>
      <p class="small muted">On iPhone, do this inside the home-screen app. It doesn’t share data with Safari.</p>
      <p class="small"><a class="link" href="https://github.com/settings/tokens/new?scopes=gist&description=My%20Money%20sync" target="_blank" rel="noopener">Make a GitHub key</a> (only “gist” checked; pick “No expiration” or a long one)</p>
      <form id="syncForm" class="stack" autocomplete="off">
        <div class="fields">${field('GitHub key or setup code', '<input name="token" type="password" placeholder="ghp_… or MM1:…" autocomplete="off">')}${field('Passphrase', '<input name="pass" type="password" placeholder="Make one up and remember it" autocomplete="new-password">')}</div>
        <div><button class="btn primary" type="submit">Turn on sync</button></div>
        <p class="small muted">If you forget the passphrase, synced data can’t be opened. This device keeps its own copy either way.</p></form>`;
  }

  document.addEventListener('submit', async ev => {
    if (ev.target.id !== 'syncForm') return;
    ev.preventDefault();
    const f = ev.target, token = f.token.value.trim(), pass = f.pass.value;
    if (!token || (pass.length < 6 && !token.startsWith(CODE_PREFIX))) { toast(!token ? 'Paste your GitHub key or setup code' : 'Use a passphrase of 6+ characters'); return; }
    const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Connecting…';
    try { await connect(token, pass); toast('Sync is on'); }
    catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Turn on sync'; }
  });
  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'syncNow') now();
    if (el.dataset.act === 'syncCode') {
      if (!cfg.gistId) { toast('Sync once first'); return; }
      try { await navigator.clipboard.writeText(setupCode()); toast('Setup code copied'); }
      catch (e) { await modal(`<h2>Setup code</h2><p class="small muted" style="margin:8px 0">Copy this and paste it on your other device. Keep it private.</p><textarea readonly style="width:100%;min-height:120px;font-family:var(--font-mono);font-size:.7rem" onfocus="this.select()">${esc(setupCode())}</textarea><div class="btn-row end"><button class="btn primary" data-m="1">Done</button></div>`); }
    }
    if (el.dataset.act === 'syncOff' && await confirmAct('Turn off sync on this device? Your data stays here, and the synced copy stays on GitHub.')) disconnect();
  });
  // Coming back pulls; leaving pushes anything still waiting (closing the app right after an edit used to lose it).
  document.addEventListener('visibilitychange', () => { if (!document.hidden || timer) now(); });
  addEventListener('pagehide', () => { if (timer) now(); });
  addEventListener('online', () => now());
  setInterval(() => { if (!document.hidden) now(); }, 60000);

  const pill = () => cfg ? `<span id="syncPill" class="sync-pill">${esc(status || 'Syncing…')}</span>` : '';
  return { now, later, panel, pill, on: () => !!cfg, _cfg: () => cfg };
})();
render();
Sync.now();
