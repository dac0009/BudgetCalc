/* My Money sync server (Vercel function) — one account, end-to-end encrypted.

   The app never sends your password. It sends a login proof derived from it (PBKDF2), which is hashed again
   here (scrypt) before it's stored. Your data arrives already locked with a separate key that only your
   devices can make from your password, so this server and the database only ever hold scrambled text.

   Storage: Upstash Redis (add it from the Vercel dashboard: Storage → Upstash for Redis). It sets
   KV_REST_API_URL and KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL / _TOKEN) automatically.
   Optional: SIGNUP_CODE — if set, creating the account needs this code too.

   POST   /api/mm {op:'status'}                       → { hasAccount }
   POST   /api/mm {op:'signup', user, auth, code?}   → { token }
   POST   /api/mm {op:'login',  user, auth}          → { token }
   POST   /api/mm {op:'logout'}            (Bearer)  → { ok }
   GET    /api/mm                          (Bearer)  → { rev, box } | { rev: '' }
   PUT    /api/mm {rev, base, box}         (Bearer)  → { rev } | 409 { rev } when someone else saved since `base`
*/
const crypto = require('crypto');

const ORIGINS = ['https://dac0009.github.io'];
const MAX_BODY = 4_000_000;

const R_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const R_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
async function redis(...cmd) {
  const r = await fetch(R_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + R_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error('storage: ' + (j.error || r.status));
  return j.result;
}

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k.toString('hex'))));
const okUser = u => typeof u === 'string' && /^[a-z0-9._-]{2,40}$/.test(u);
const okAuth = a => typeof a === 'string' && /^[0-9a-f]{64}$/.test(a);

async function newSession(user) {
  const token = crypto.randomBytes(32).toString('base64url');
  await redis('SET', 'mm:session:' + sha(token), user, 'EX', 60 * 60 * 24 * 400);
  return token;
}
async function sessionUser(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  return m ? redis('GET', 'mm:session:' + sha(m[1])) : null;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  let s = '';
  for await (const c of req) { s += c; if (s.length > MAX_BODY) throw Object.assign(new Error('too big'), { code: 413 }); }
  return JSON.parse(s || '{}');
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (!R_URL || !R_TOKEN) return send(503, { error: 'Storage isn’t connected yet. In Vercel, add Upstash for Redis to this project.' });

  try {
    if (req.method === 'POST') {
      const b = await readBody(req);
      if (b.op === 'status') return send(200, { hasAccount: !!(await redis('EXISTS', 'mm:account')) });

      if (b.op === 'signup') {
        if (!okUser(b.user) || !okAuth(b.auth)) return send(400, { error: 'Bad username or password.' });
        if (process.env.SIGNUP_CODE && b.code !== process.env.SIGNUP_CODE) return send(403, { error: 'Wrong sign-up code.' });
        const salt = crypto.randomBytes(16).toString('hex');
        const acct = JSON.stringify({ user: b.user, salt, hash: await scrypt(b.auth, salt), created: Date.now() });
        if (!(await redis('SET', 'mm:account', acct, 'NX'))) return send(409, { error: 'An account already exists here. Sign in instead.' });
        return send(200, { token: await newSession(b.user) });
      }

      if (b.op === 'login') {
        if (!okUser(b.user) || !okAuth(b.auth)) return send(400, { error: 'Wrong username or password.' });
        const failKey = 'mm:fail:' + b.user;
        if (+(await redis('GET', failKey)) >= 10) return send(429, { error: 'Too many tries. Wait 15 minutes.' });
        const acct = JSON.parse((await redis('GET', 'mm:account')) || 'null');
        const good = acct && acct.user === b.user && crypto.timingSafeEqual(Buffer.from(await scrypt(b.auth, acct.salt), 'hex'), Buffer.from(acct.hash, 'hex'));
        if (!good) { await redis('INCR', failKey); await redis('EXPIRE', failKey, 900); return send(401, { error: 'Wrong username or password.' }); }
        await redis('DEL', failKey);
        return send(200, { token: await newSession(b.user) });
      }

      if (b.op === 'logout') {
        const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
        if (m) await redis('DEL', 'mm:session:' + sha(m[1]));
        return send(200, { ok: true });
      }
      return send(400, { error: 'Unknown request.' });
    }

    const user = await sessionUser(req);
    if (!user) return send(401, { error: 'Signed out. Sign in again.' });

    if (req.method === 'GET') {
      const raw = await redis('GET', 'mm:data:' + user);
      return send(200, raw ? JSON.parse(raw) : { rev: '' });
    }
    if (req.method === 'PUT') {
      const b = await readBody(req);
      if (!b.box || typeof b.box.iv !== 'string' || typeof b.box.data !== 'string' || typeof b.rev !== 'string') return send(400, { error: 'Bad data.' });
      const key = 'mm:data:' + user;
      // Save only if nobody else saved since this device last looked (atomic check-and-set).
      const script = "local cur = redis.call('GET', KEYS[1]); local rev = ''; if cur then rev = cjson.decode(cur).rev end; " +
        "if rev ~= ARGV[1] then return rev end; redis.call('SET', KEYS[1], ARGV[2]); return 'OK'";
      const out = await redis('EVAL', script, '1', key, String(b.base || ''), JSON.stringify({ rev: b.rev, updatedAt: Date.now(), box: b.box }));
      return out === 'OK' ? send(200, { rev: b.rev }) : send(409, { rev: out });
    }
    return send(405, { error: 'Method not allowed.' });
  } catch (e) {
    return send(e.code === 413 ? 413 : 500, { error: e.code === 413 ? 'Too big.' : 'Server error. Try again.' });
  }
};
