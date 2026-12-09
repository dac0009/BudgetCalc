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

-- The push keys and the cron secret sit in Vault. Only the server role can read them, through this function.
create or replace function public.cashout_secret(secret_name text) returns text
  language sql security definer set search_path = '' as
  $$ select decrypted_secret from vault.decrypted_secrets where name = secret_name and name like 'cashout\_%' $$;
revoke all on function public.cashout_secret(text) from public, anon, authenticated;
grant execute on function public.cashout_secret(text) to service_role;
-- The push keys are made by the function on first use and stored here; nobody else can call this.
create or replace function public.cashout_set_keys(pub text, priv text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from vault.secrets where name = 'cashout_vapid_public') then
    perform vault.create_secret(pub, 'cashout_vapid_public');
    perform vault.create_secret(priv, 'cashout_vapid_private');
  end if;
end $$;
revoke all on function public.cashout_set_keys(text, text) from public, anon, authenticated;
grant execute on function public.cashout_set_keys(text, text) to service_role;
-- The cron secret is random, made inside the database.
select vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'cashout_cron')
  where not exists (select 1 from vault.secrets where name = 'cashout_cron');

-- Every hour at :05, run the alerts function. It only sends 8 AM to 9 PM in each device's time zone.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('cashout-alerts', '5 * * * *', $cron$
  select net.http_post(
    url := 'https://fsimfcycmhzbneappheg.supabase.co/functions/v1/cashout-alerts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cashout_cron')),
    body := '{}'::jsonb)
$cron$);
