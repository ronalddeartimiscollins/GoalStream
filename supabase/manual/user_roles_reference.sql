-- REFERENCE ONLY — NOT A TRACKED PRODUCTION MIGRATION.
-- The production user_roles table exists, but this version is absent from remote migration history.
-- Keep this file outside supabase/migrations until the complete schema history is recovered.
-- Do not apply it with db push or run it against production without a reviewed reconciliation plan.
-- GoalStream account roles.
-- After the administrator signs in with email and password once, run the bootstrap
-- statement at the bottom to assign the admin role to the approved email.

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'premium')),
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

revoke all on table public.user_roles from anon, authenticated;
grant select on table public.user_roles to authenticated;

drop policy if exists "Users can read their own role" on public.user_roles;
create policy "Users can read their own role"
  on public.user_roles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No client-side INSERT, UPDATE, or DELETE policies are granted.
-- Assign roles only from the Supabase SQL Editor or a trusted server
-- using a server-only secret key. Never expose that key in VITE_* variables.

-- Bootstrap an administrator only through a reviewed, private SQL operation.
-- Do not embed administrator email addresses or user IDs in source control.
