
create table if not exists public.store_merchant_custom_products (
  product_id text primary key,
  merchant_id uuid not null references public.store_merchants(id) on delete cascade,
  game text not null,
  product_name text not null,
  description text not null default '',
  duration text not null default '数字商品',
  price_cents integer not null check (price_cents > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_merchant_custom_products_id_format check (product_id ~ '^m_[0-9a-f]{32}$'),
  constraint store_merchant_custom_products_name_len check (char_length(product_name) between 2 and 80),
  constraint store_merchant_custom_products_game_len check (char_length(game) between 1 and 80)
);
create index if not exists store_merchant_custom_products_merchant_active_idx
  on public.store_merchant_custom_products(merchant_id, active, created_at desc);

create table if not exists public.store_product_files (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('developer','merchant')),
  merchant_id uuid references public.store_merchants(id) on delete cascade,
  product_id text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  file_name text not null,
  storage_path text not null unique,
  file_size bigint not null check (file_size > 0 and file_size <= 209715200),
  mime_type text not null default 'application/octet-stream',
  description text not null default '',
  status text not null default 'active' check (status in ('active','deleted')),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint store_product_files_owner_check check (
    (owner_type = 'developer' and merchant_id is null) or
    (owner_type = 'merchant' and merchant_id is not null)
  )
);
create index if not exists store_product_files_product_idx
  on public.store_product_files(owner_type, merchant_id, product_id, status, created_at desc);

alter table public.store_merchant_custom_products enable row level security;
alter table public.store_product_files enable row level security;

alter table public.store_orders drop constraint if exists store_orders_product_id_check;
alter table public.store_licenses drop constraint if exists store_licenses_product_id_check;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-project-files', 'store-project-files', false, 209715200, null)
on conflict (id) do update set public = false, file_size_limit = 209715200, allowed_mime_types = null;

drop policy if exists store_project_files_upload_own_prefix on storage.objects;
create policy store_project_files_upload_own_prefix
on storage.objects for insert to authenticated
with check (
  bucket_id = 'store-project-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
