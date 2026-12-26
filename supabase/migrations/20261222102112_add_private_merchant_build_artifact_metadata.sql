
alter table public.store_merchant_build_tasks
  add column if not exists artifact_storage_path text,
  add column if not exists artifact_content_type text,
  add column if not exists artifact_uploaded_at timestamptz,
  add column if not exists artifact_verified_at timestamptz;

alter table public.store_merchant_custom_products
  add column if not exists source_artifact_path text,
  add column if not exists source_artifact_sha256 text,
  add column if not exists source_artifact_size bigint,
  add column if not exists source_artifact_created_at timestamptz;

comment on column public.store_merchant_build_tasks.artifact_storage_path is 'Private quarantine artifact object path; never exposed to storefront customers.';
comment on column public.store_merchant_custom_products.source_artifact_path is 'Private quarantined build output path; not a buyer download URL and not evidence of authorization integration.';
