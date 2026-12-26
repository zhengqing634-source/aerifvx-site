
create table if not exists public.store_activation_projects (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique check (project_code ~ '^[a-z0-9][a-z0-9_-]{2,63}$'),
  game text not null,
  enabled boolean not null default false,
  adapter_type text not null default 'license_only',
  secret_hash text not null,
  public_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_activation_projects enable row level security;
revoke all on table public.store_activation_projects from public, anon, authenticated;
grant all on table public.store_activation_projects to service_role;
comment on table public.store_activation_projects is
'Server-only registry for future AeRifvX activation integrations. secret_hash is SHA-256 of the per-project x-project-key; never expose it to clients.';
