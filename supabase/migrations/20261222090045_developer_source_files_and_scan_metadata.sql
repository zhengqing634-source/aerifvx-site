
create table if not exists public.store_developer_source_files (
  id uuid primary key default gen_random_uuid(),
  product_id text not null unique references public.store_product_catalog(product_id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  storage_path text not null,
  file_name text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 209715200),
  mime_type text not null default 'application/zip',
  source_analysis_status text not null default 'pending' check (source_analysis_status in ('pending','scanning','completed','failed')),
  authorization_mode text not null default 'pending' check (authorization_mode in ('pending','merchant','needs_review','needs_central_integration')),
  source_project_type text,
  source_build_status text not null default 'not_started',
  source_adapter_status text not null default 'not_assessed',
  source_analysis_note text,
  source_analysis_evidence jsonb not null default '[]'::jsonb,
  scanned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.store_developer_source_files enable row level security;
revoke all on public.store_developer_source_files from anon, authenticated;
create index if not exists idx_store_developer_source_files_product on public.store_developer_source_files(product_id);
