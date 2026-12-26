alter table public.store_orders
  add column if not exists payment_proof_path text,
  add column if not exists payment_proof_uploaded_at timestamptz,
  add column if not exists payment_proof_status text not null default 'not_submitted'
    check (payment_proof_status in ('not_submitted','submitted','reviewed'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-payment-proofs', 'store-payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];