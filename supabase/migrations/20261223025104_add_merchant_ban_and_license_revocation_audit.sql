
alter table public.store_merchants
  add column if not exists banned_at timestamptz,
  add column if not exists banned_by uuid references auth.users(id),
  add column if not exists ban_reason text;
alter table public.store_licenses
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id),
  add column if not exists revocation_reason text,
  add column if not exists revoked_by_type text;
alter table public.store_licenses
  drop constraint if exists store_licenses_revoked_by_type_check;
alter table public.store_licenses
  add constraint store_licenses_revoked_by_type_check
  check (revoked_by_type is null or revoked_by_type in ('developer','merchant'));
create index if not exists store_merchants_banned_at_idx on public.store_merchants (banned_at) where banned_at is not null;
create index if not exists store_licenses_revoked_at_idx on public.store_licenses (revoked_at) where revoked_at is not null;
