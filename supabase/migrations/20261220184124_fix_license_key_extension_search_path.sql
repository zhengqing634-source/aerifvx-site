
create or replace function public.admin_confirm_store_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_order public.store_orders%rowtype;
  v_license_key text;
  v_expires_at timestamptz;
  v_license_id uuid;
begin
  select * into v_order
  from public.store_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception '订单不存在';
  end if;

  if v_order.payment_status <> 'pending' then
    raise exception '订单不是待核验状态，不能重复发卡';
  end if;

  v_expires_at := now() + case v_order.product_id
    when 'day' then interval '24 hours'
    when 'week' then interval '7 days'
    when 'month' then interval '30 days'
    else null
  end;

  if v_expires_at is null then
    raise exception '无效套餐';
  end if;

  v_license_key := upper(encode(extensions.gen_random_bytes(14), 'hex'));

  insert into public.store_licenses (
    order_id, user_id, customer_email, game, product_id,
    license_key, status, starts_at, expires_at
  ) values (
    v_order.id, v_order.user_id, v_order.customer_email, v_order.selected_game,
    v_order.product_id, v_license_key, 'active', now(), v_expires_at
  ) returning id into v_license_id;

  update public.store_orders
  set payment_status = 'paid', paid_at = now()
  where id = v_order.id;

  return jsonb_build_object(
    'license_id', v_license_id,
    'license_key', v_license_key,
    'game', v_order.selected_game,
    'customer_email', v_order.customer_email,
    'expires_at', v_expires_at,
    'order_id', v_order.id
  );
end;
$$;

revoke all on function public.admin_confirm_store_order(uuid) from public, anon, authenticated;
grant execute on function public.admin_confirm_store_order(uuid) to service_role;
