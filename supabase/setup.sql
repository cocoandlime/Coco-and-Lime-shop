-- Coco and Lime HQ: run once in Supabase → SQL Editor → New query → Run

-- Who may use HQ
create table if not exists public.hq_users (
  email text primary key
);
alter table public.hq_users enable row level security;
insert into public.hq_users (email) values ('cocoandlime@outlook.com.au')
  on conflict do nothing;

-- Checks whether the signed-in person is on the list. If they've turned on two-step sign-in in HQ,
-- a password alone isn't enough: they also need to have entered their 6-digit code.
create or replace function public.is_hq_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.hq_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  ) and (
    coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status = 'verified')
  );
$$;
revoke all on function public.is_hq_user() from public, anon;
grant execute on function public.is_hq_user() to authenticated;

-- All HQ records: products, materials, orders, customers and settings
create table if not exists public.docs (
  collection text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
alter table public.docs enable row level security;

drop policy if exists "HQ users can read" on public.docs;
drop policy if exists "HQ users can add" on public.docs;
drop policy if exists "HQ users can change" on public.docs;
drop policy if exists "HQ users can delete" on public.docs;
create policy "HQ users can read" on public.docs for select to authenticated using (public.is_hq_user());
create policy "HQ users can add" on public.docs for insert to authenticated with check (public.is_hq_user());
create policy "HQ users can change" on public.docs for update to authenticated using (public.is_hq_user()) with check (public.is_hq_user());
create policy "HQ users can delete" on public.docs for delete to authenticated using (public.is_hq_user());

revoke all on public.docs from anon;
grant select, insert, update, delete on public.docs to authenticated;
grant all on public.docs, public.hq_users to service_role;

-- Live updates between your phone and computer
alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
