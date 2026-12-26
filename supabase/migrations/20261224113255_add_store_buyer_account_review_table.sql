create table if not exists private.store_buyer_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  login_mode text not null check (login_mode in ('email_otp','username_password')),
  email text,
  username text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','suspended')),
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_buyer_accounts_email_check check (email is null or length(email)<=254),
  constraint store_buyer_accounts_username_check check (username is null or username ~ '^[a-z0-9_]{4,24}$')
);
create unique index if not exists store_buyer_accounts_username_unique
  on private.store_buyer_accounts (lower(username)) where username is not null;
create index if not exists store_buyer_accounts_status_created_idx
  on private.store_buyer_accounts (status,created_at desc);
alter table private.store_buyer_accounts enable row level security;
revoke all on table private.store_buyer_accounts from public, anon, authenticated;
grant select,insert,update,delete on table private.store_buyer_accounts to service_role;
