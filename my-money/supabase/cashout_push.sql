-- CashOut notifications: which devices want alerts, and which alerts were already sent.
-- Each person only ever sees and changes their own devices. The "sent" log is server-only.

create table if not exists public.cashout_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz text not null default 'America/New_York',
  device text,
  created_at timestamptz not null default now()
);
alter table public.cashout_push enable row level security;
revoke all on public.cashout_push from anon;
grant select, insert, update, delete on public.cashout_push to authenticated;
create policy "own devices: read" on public.cashout_push for select to authenticated using (auth.uid() = user_id);
create policy "own devices: add" on public.cashout_push for insert to authenticated with check (auth.uid() = user_id);
create policy "own devices: update" on public.cashout_push for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own devices: remove" on public.cashout_push for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.cashout_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.cashout_sent enable row level security;   -- no policies: only the server (service role) touches it
revoke all on public.cashout_sent from anon, authenticated;

-- Every hour, the cashout-alerts function looks for new alerts and sends them (8 AM to 9 PM in each device's time zone).
-- The function checks a shared secret kept in Vault, so nobody else can trigger it.
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- select vault.create_secret('<random>', 'cashout_cron');   -- run once with a random value, and set the same value as the function's CRON_SECRET
-- select cron.schedule('cashout-alerts', '5 * * * *', $$
--   select net.http_post(
--     url := 'https://fsimfcycmhzbneappheg.supabase.co/functions/v1/cashout-alerts',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cashout_cron')),
--     body := '{}'::jsonb)
-- $$);
