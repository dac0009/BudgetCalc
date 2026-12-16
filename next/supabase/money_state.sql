-- The new CashOut's sync table, in the same BudgetCalc Supabase project as the old one (mymoney_state is left alone).
-- One private row per signed-in person. Row-level security: you can only read, add or change your own row.
create table if not exists public.money_state (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null,
  rev integer not null default 1,   -- bumped on every save, so two devices never overwrite each other
  updated_at timestamptz not null default now()
);
alter table public.money_state enable row level security;
create policy "money: read own row" on public.money_state for select to authenticated using ((select auth.uid()) = user_id);
create policy "money: insert own row" on public.money_state for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "money: update own row" on public.money_state for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.money_state from anon;
grant select, insert, update on public.money_state to authenticated;
revoke delete, truncate, references, trigger on public.money_state from authenticated;
