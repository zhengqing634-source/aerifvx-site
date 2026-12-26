create table if not exists public.store_merchant_build_tasks (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null,
  product_id text not null,
  requested_by uuid not null,
  source_storage_path text not null,
  source_file_name text not null,
  source_sha256 text,
  project_type text not null,
  status text not null default 'queued'
    check (status in ('queued','claimed','succeeded_quarantined','failed','expired')),
  github_run_id text,
  github_run_attempt text,
  claim_expires_at timestamptz,
  artifact_sha256 text,
  artifact_size_bytes bigint,
  build_log_summary text,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists store_merchant_build_tasks_status_created_idx
  on public.store_merchant_build_tasks(status, created_at desc);
create index if not exists store_merchant_build_tasks_merchant_product_idx
  on public.store_merchant_build_tasks(merchant_id, product_id, created_at desc);
alter table public.store_merchant_build_tasks enable row level security;
revoke all on public.store_merchant_build_tasks from anon, authenticated;
grant all on public.store_merchant_build_tasks to service_role;
