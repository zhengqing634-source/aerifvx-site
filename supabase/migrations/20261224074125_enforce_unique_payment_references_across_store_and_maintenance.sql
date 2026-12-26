
create or replace function public.prevent_duplicate_store_payment_reference()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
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

  if tg_table_name = 'store_orders' then
    if exists (
      select 1 from public.store_orders o
      where o.id is distinct from new.id
        and o.payment_method = new.payment_method
        and lower(btrim(coalesce(o.payment_reference, ''))) = v_reference
    ) or exists (
      select 1 from public.store_maintenance_payments m
      where m.id is distinct from new.id
        and m.payment_method = new.payment_method
        and lower(btrim(coalesce(m.payment_reference, ''))) = v_reference
    ) then
      raise exception '该支付订单号已被其他付款记录使用。'
        using errcode = '23505', constraint = 'store_payment_reference_unique';
    end if;
  elsif tg_table_name = 'store_maintenance_payments' then
    if exists (
      select 1 from public.store_maintenance_payments m
      where m.id is distinct from new.id
        and m.payment_method = new.payment_method
        and lower(btrim(coalesce(m.payment_reference, ''))) = v_reference
    ) or exists (
      select 1 from public.store_orders o
      where o.payment_method = new.payment_method
        and lower(btrim(coalesce(o.payment_reference, ''))) = v_reference
    ) then
      raise exception '该支付订单号已被其他付款记录使用。'
        using errcode = '23505', constraint = 'store_payment_reference_unique';
    end if;
  else
    raise exception 'Unsupported payment reference table';
  end if;

  return new;
end;
$function$;

drop trigger if exists store_maintenance_payments_prevent_duplicate_reference
  on public.store_maintenance_payments;

create trigger store_maintenance_payments_prevent_duplicate_reference
before insert or update of payment_reference, payment_method
on public.store_maintenance_payments
for each row
execute function public.prevent_duplicate_store_payment_reference();
