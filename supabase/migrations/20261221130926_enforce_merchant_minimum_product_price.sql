
create or replace function public.enforce_merchant_product_price_floor()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare floor_price integer;
begin
  select developer_price_cents into floor_price
  from public.store_product_catalog
  where product_id = new.product_id and active = true;
  if floor_price is null then
    raise exception 'Product is not available in developer catalog';
  end if;
  if new.merchant_price_cents < floor_price then
    raise exception 'Merchant price cannot be below developer minimum price';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_merchant_product_price_floor on public.store_merchant_products;
create trigger trg_merchant_product_price_floor
before insert or update of product_id, merchant_price_cents
on public.store_merchant_products
for each row execute function public.enforce_merchant_product_price_floor();
revoke all on function public.enforce_merchant_product_price_floor() from public, anon, authenticated;
