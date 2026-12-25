-- Merchant custom products: required public-facing contact, details and image metadata.
alter table public.store_merchant_custom_products
  add column if not exists contact text not null default '',
  add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('merchant-product-images', 'merchant-product-images', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Merchant product images are publicly readable" on storage.objects;
create policy "Merchant product images are publicly readable"
on storage.objects for select
to public
using (bucket_id = 'merchant-product-images');

drop policy if exists "Merchants upload their own product images" on storage.objects;
create policy "Merchants upload their own product images"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'merchant-product-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (storage.foldername(name))[2] = 'merchant'
);

drop policy if exists "Merchants delete their own product images" on storage.objects;
create policy "Merchants delete their own product images"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'merchant-product-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and (storage.foldername(name))[2] = 'merchant'
);
