-- Makes two-step sign-in count everywhere, not just on the HQ screen.
-- Run once in Supabase: SQL Editor > New query > paste all of this > Run. Safe to run more than once.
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
