
create table if not exists public.store_merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  login_mode text not null check (login_mode in ('email_otp','username_password')),
  username text unique,
  email text,
  store_name text not null,
  description text not null default '',
  contact text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_merchants_username_format check (username is null or username ~ '^[a-zA-Z0-9_]{4,24}$'),
  constraint store_merchants_email_required check (
    (login_mode = 'email_otp' and email is not null) or
    (login_mode = 'username_password' and username is not null)
  )
);
create index if not exists store_merchants_status_created_idx on public.store_merchants(status, created_at desc);
alter table public.store_merchants enable row level security;
revoke all on public.store_merchants from anon, authenticated;
grant all on public.store_merchants to service_role;
comment on table public.store_merchants is 'AeRifvX merchant onboarding profiles; all reads and writes are mediated by server-side Edge Functions.';
