// CashOut alerts: once an hour, for every device that turned notifications on, work out that person's alerts
// from their saved data (the same engine the app uses) and push any that haven't been sent yet.
// Only sends between 8 AM and 9 PM in the device's own time zone. Triggered by cron with a shared secret.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { load, alertsNow } from './engine.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
// Keys live in the database's Vault; only the server role can read them. The push keys are made here on first use,
// so the private one never leaves the server.
const secret = async (name: string) => { const { data, error } = await db.rpc('cashout_secret', { secret_name: name }); if (error) throw error; return data as string | null; };
let ready: Promise<{ pub: string; cron: string | null }> | null = null;
const setup = () => ready ??= (async () => {
  let pub = await secret('cashout_vapid_public'), priv = await secret('cashout_vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    const { error } = await db.rpc('cashout_set_keys', { pub: k.publicKey, priv: k.privateKey });
    if (error) throw error;
    pub = await secret('cashout_vapid_public'); priv = await secret('cashout_vapid_private');   // whoever stored first wins
  }
  webpush.setVapidDetails('mailto:alerts@cashout.app', pub!, priv!);
  return { pub: pub!, cron: await secret('cashout_cron') };
})();
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, content-type, authorization' };
const localNow = (tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const keys = await setup();
  if (req.method === 'GET') return Response.json({ publicKey: keys.pub }, { headers: cors });   // the app asks for this to subscribe
  if (!keys.cron || req.headers.get('x-cron-secret') !== keys.cron) return new Response('no', { status: 401 });
  const { data: subs, error } = await db.from('cashout_push').select('id,user_id,endpoint,p256dh,auth,tz');
  if (error) return new Response(error.message, { status: 500 });
  const byUser = new Map<string, any[]>();
  for (const s of subs || []) byUser.set(s.user_id, [...(byUser.get(s.user_id) || []), s]);
  let sent = 0;
  for (const [uid, devices] of byUser) {
    const { date, hour } = localNow(devices[0].tz || 'America/New_York');
    if (hour < 8 || hour > 21) continue;
    const { data: row } = await db.from('mymoney_state').select('data').eq('user_id', uid).maybeSingle();
    const st = row && load(row.data);
    if (!st) continue;
    const alerts = alertsNow(st, date);
    if (!alerts.length) continue;
    const { data: done } = await db.from('cashout_sent').select('key').eq('user_id', uid).in('key', alerts.map((a: any) => a.key));
    const old = new Set((done || []).map((d: any) => d.key));
    for (const a of alerts.filter((a: any) => !old.has(a.key))) {
      const payload = JSON.stringify({ title: a.title, body: a.body, tag: a.key, url: './' });
      for (const d of devices) {
        try { await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 6 * 3600 }); sent++; }
        catch (e: any) { if (e.statusCode === 404 || e.statusCode === 410) await db.from('cashout_push').delete().eq('id', d.id); }   // that device unsubscribed
      }
      await db.from('cashout_sent').insert({ user_id: uid, key: a.key });
    }
  }
  // keep the sent log small
  await db.from('cashout_sent').delete().lt('sent_at', new Date(Date.now() - 60 * 864e5).toISOString());
  return Response.json({ users: byUser.size, sent });
});
