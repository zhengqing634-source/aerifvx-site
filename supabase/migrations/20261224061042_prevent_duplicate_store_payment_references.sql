create or replace function public.prevent_duplicate_store_payment_reference()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_reference text;
  v_lock_key bigint;
begin
  v_reference := lower(btrim(coalesce(new.payment_reference, '')));
  if v_reference = '' then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and new.payment_reference is not distinct from old.payment_reference
     and new.payment_method is not distinct from old.payment_method then
    return new;
  end if;

  v_lock_key := hashtextextended(new.payment_method || ':' || v_reference, 0);
  perform pg_advisory_xact_lock(v_lock_key);

  if exists (
    select 1
    from public.store_orders o
    where o.id is distinct from new.id
      and o.payment_method = new.payment_method
      and lower(btrim(coalesce(o.payment_reference, ''))) = v_reference
  ) then
    raise exception '该支付订单号已被其他订单使用。'
      using errcode = '23505', constraint = 'store_orders_payment_reference_unique';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_duplicate_store_payment_reference() from public, anon, authenticated;
drop trigger if exists store_orders_prevent_duplicate_payment_reference on public.store_orders;
create trigger store_orders_prevent_duplicate_payment_reference
before insert or update of payment_reference, payment_method
on public.store_orders
for each row
execute function public.prevent_duplicate_store_payment_reference();