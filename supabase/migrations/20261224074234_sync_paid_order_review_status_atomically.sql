
create or replace function public.sync_paid_store_order_review_status()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
begin
  if new.payment_status = 'paid'
     and old.payment_status is distinct from 'paid' then
    new.payment_review_status := 'approved';
    new.payment_reviewed_at := coalesce(new.payment_reviewed_at, now());
  end if;
  return new;
end;
$function$;

drop trigger if exists store_orders_sync_paid_review_status on public.store_orders;

create trigger store_orders_sync_paid_review_status
before update of payment_status on public.store_orders
for each row
execute function public.sync_paid_store_order_review_status();
