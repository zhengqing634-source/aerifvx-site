
create table if not exists public.store_license_key_access_audit (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.store_licenses(id) on delete cascade,
  accessed_by uuid not null references auth.users(id) on delete restrict,
  access_source text not null default 'admin_reveal',
  accessed_at timestamptz not null default now()
);
create index if not exists store_license_key_access_audit_license_idx
  on public.store_license_key_access_audit(license_id,accessed_at desc);
alter table public.store_license_key_access_audit enable row level security;
revoke all on public.store_license_key_access_audit from public,anon,authenticated;
grant insert on public.store_license_key_access_audit to service_role;
