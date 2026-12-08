-- My Money sync table, applied to the BudgetCalc Supabase project (the one src/sync.js points at).
-- One private row per signed-in person. Row-level security: you can only read, add or change your own row.
create table if not exists public.mymoney_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null,
  rev integer not null default 1,      -- bumped on every save, so two devices never overwrite each other
  edited bigint not null default 0,    -- when the data was last edited (ms), to pick the newer side on a true conflict
  updated_at timestamptz not null default now()
);
alter table public.mymoney_state enable row level security;
create policy "mymoney: read own row" on public.mymoney_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "mymoney: insert own row" on public.mymoney_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mymoney: update own row" on public.mymoney_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.mymoney_state from anon;
grant select, insert, update on public.mymoney_state to authenticated;
revoke delete, truncate, references, trigger on public.mymoney_state from authenticated;   -- rows are never deleted from the app

-- Admin: who runs the app, and the sign-up list only they can read (applied as migration mymoney_admin).
-- app_admins has RLS on and no API access; mymoney_is_admin() and mymoney_signups() check it server-side.
