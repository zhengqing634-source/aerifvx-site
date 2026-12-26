
alter table public.store_merchants
  add column if not exists slug text,
  add column if not exists wechat_qr_path text,
  add column if not exists alipay_qr_path text;
update public.store_merchants
set slug = coalesce(nullif(slug,''), 'merchant-' || left(replace(id::text,'-',''),10))
where slug is null or slug = '';
create unique index if not exists store_merchants_slug_uidx on public.store_merchants(slug);

create table if not exists public.store_product_catalog (
  product_id text primary key,
  game text not null,
  product_name text not null,
  duration text not null,
  expiry_type text not null check (expiry_type in ('fixed','season','version')),
  developer_price_cents integer not null check (developer_price_cents > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.store_product_catalog(product_id,game,product_name,duration,expiry_type,developer_price_cents)
values
 ('delta_day','三角洲','天卡','24 小时','fixed',1200),
 ('delta_week','三角洲','周卡','7 天','fixed',4000),
 ('delta_month','三角洲','月卡','30 天','fixed',9900),
 ('pubg_day','和平精英','天卡','24 小时','fixed',500),
 ('pubg_week','和平精英','周卡','7 天','fixed',2200),
 ('pubg_month','和平精英','月卡','30 天','fixed',6500),
 ('zzz_season','绝区零','赛季卡','本赛季结束','season',550),
 ('genshin_season','原神','赛季卡','本赛季结束','season',650),
 ('yihuan_version','异环','版本卡','本版本结束','version',1250),
 ('silvercity_version','白银之城','版本卡','本版本结束','version',1600)
on conflict(product_id) do update set game=excluded.game,product_name=excluded.product_name,duration=excluded.duration,expiry_type=excluded.expiry_type,developer_price_cents=excluded.developer_price_cents,active=true,updated_at=now();

create table if not exists public.store_merchant_products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.store_merchants(id) on delete cascade,
  product_id text not null references public.store_product_catalog(product_id),
  merchant_price_cents integer not null check (merchant_price_cents > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(merchant_id,product_id)
);
alter table public.store_orders add column if not exists merchant_id uuid references public.store_merchants(id);
alter table public.store_orders add column if not exists merchant_store_slug text;
alter table public.store_orders add column if not exists merchant_store_name text;
create index if not exists store_orders_merchant_created_idx on public.store_orders(merchant_id,created_at desc);
create index if not exists store_merchant_products_merchant_idx on public.store_merchant_products(merchant_id,active);

alter table public.store_product_catalog enable row level security;
alter table public.store_merchant_products enable row level security;
revoke all on public.store_product_catalog from anon,authenticated;
revoke all on public.store_merchant_products from anon,authenticated;
grant all on public.store_product_catalog to service_role;
grant all on public.store_merchant_products to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('merchant-payment-qrs','merchant-payment-qrs',true,5242880,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "merchant_qr_upload_own_folder" on storage.objects;
create policy "merchant_qr_upload_own_folder"
on storage.objects for insert to authenticated
with check (bucket_id='merchant-payment-qrs' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "merchant_qr_delete_own_folder" on storage.objects;
create policy "merchant_qr_delete_own_folder"
on storage.objects for delete to authenticated
using (bucket_id='merchant-payment-qrs' and (storage.foldername(name))[1]=(select auth.uid())::text);
