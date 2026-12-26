
create or replace function public.admin_confirm_merchant_maintenance_payment(p_payment_id uuid, p_reviewed_by uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.store_maintenance_payments%rowtype;
  merchant_row public.store_merchants%rowtype;
  base_time timestamptz;
  new_expiry timestamptz;
begin
  select * into payment_row
    from public.store_maintenance_payments
   where id = p_payment_id
   for update;
  if not found or payment_row.status <> 'pending' then
    raise exception '维护费申请不存在或已处理';
  end if;

  select * into merchant_row
    from public.store_merchants
   where id = payment_row.merchant_id
   for update;
  if not found or merchant_row.status <> 'approved' then
    raise exception '商家未通过入驻审核，不能激活服务器';
  end if;

  base_time := case
    when merchant_row.server_enabled and merchant_row.server_expires_at > now()
      then merchant_row.server_expires_at
    else now()
  end;
  new_expiry := base_time + interval '24 hours';

  update public.store_merchants
     set server_enabled = true,
         server_expires_at = new_expiry,
         server_suspended_at = null,
         updated_at = now()
   where id = merchant_row.id;

  update public.store_maintenance_payments
     set status = 'approved',
         reviewed_at = now(),
         reviewed_by = p_reviewed_by
   where id = p_payment_id;

  return jsonb_build_object('payment_id', p_payment_id, 'merchant_id', merchant_row.id,
    'server_enabled', true, 'server_expires_at', new_expiry);
end;
$$;
revoke all on function public.admin_confirm_merchant_maintenance_payment(uuid,uuid) from public, anon, authenticated;
grant execute on function public.admin_confirm_merchant_maintenance_payment(uuid,uuid) to service_role;
