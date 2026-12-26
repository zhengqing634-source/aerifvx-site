CREATE OR REPLACE FUNCTION public.admin_confirm_store_order(
  p_order_id uuid,
  p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
declare
  v_order public.store_orders%rowtype;
  v_license_key text;
  v_expires_at timestamptz;
  v_license_id uuid;
  v_duration text;
  v_amount numeric;
begin
  select * into v_order
  from public.store_orders
  where id = p_order_id
  for update;

  if not found then raise exception '订单不存在'; end if;
  if v_order.payment_status <> 'pending' then raise exception '订单不是待核验状态，不能重复发卡'; end if;
  if v_order.payment_review_status <> 'pending' or v_order.payment_reference is null or length(trim(v_order.payment_reference)) = 0 then
    raise exception '订单尚未提交支付信息或不处于待审核状态';
  end if;

  if v_order.product_id like 'm\_%' escape '\\' then
    select duration into v_duration
    from public.store_merchant_custom_products
    where product_id = v_order.product_id and merchant_id = v_order.merchant_id;
    if not found then raise exception '商家自定义商品记录不存在'; end if;
    v_amount := nullif(substring(coalesce(v_duration,'') from '([0-9]+)'), '')::numeric;
    if coalesce(v_duration,'') ~ '小时' then
      v_expires_at := now() + least(greatest(coalesce(v_amount,24),1),87600) * interval '1 hour';
    elsif coalesce(v_duration,'') ~ '天' then
      v_expires_at := now() + least(greatest(coalesce(v_amount,1),1),36500) * interval '1 day';
    elsif coalesce(v_duration,'') ~ '周' then
      v_expires_at := now() + least(greatest(coalesce(v_amount,1),1),5200) * interval '1 week';
    elsif coalesce(v_duration,'') ~ '月' then
      v_expires_at := now() + least(greatest(coalesce(v_amount,1),1),1200) * interval '1 month';
    else
      v_expires_at := now() + interval '100 years';
    end if;
    if p_expires_at is not null then raise exception '商家自定义商品使用其商品时长设置，不能额外指定结束日期'; end if;
  else
    v_expires_at := case v_order.product_id
      when 'day' then now() + interval '24 hours'
      when 'week' then now() + interval '7 days'
      when 'month' then now() + interval '30 days'
      when 'delta_day' then now() + interval '24 hours'
      when 'delta_week' then now() + interval '7 days'
      when 'delta_month' then now() + interval '30 days'
      when 'pubg_day' then now() + interval '24 hours'
      when 'pubg_week' then now() + interval '7 days'
      when 'pubg_month' then now() + interval '30 days'
      when 'zzz_season' then p_expires_at
      when 'genshin_season' then p_expires_at
      when 'yihuan_version' then p_expires_at
      when 'silvercity_version' then p_expires_at
      else null
    end;
    if v_expires_at is null then raise exception '无效套餐或缺少赛季/版本结束日期'; end if;
    if v_order.product_id in ('zzz_season','genshin_season','yihuan_version','silvercity_version')
       and v_expires_at <= now() then
      raise exception '赛季/版本结束日期必须晚于当前时间';
    end if;
    if v_order.product_id not in ('zzz_season','genshin_season','yihuan_version','silvercity_version')
       and p_expires_at is not null then
      raise exception '固定期限套餐不能自定义到期日期';
    end if;
  end if;

  v_license_key := upper(encode(extensions.gen_random_bytes(14), 'hex'));
  insert into public.store_licenses (
    order_id, user_id, customer_email, game, product_id,
    license_key, status, starts_at, expires_at
  ) values (
    v_order.id, v_order.user_id, v_order.customer_email, v_order.selected_game,
    v_order.product_id, v_license_key, 'active', now(), v_expires_at
  ) returning id into v_license_id;

  update public.store_orders set payment_status = 'paid', paid_at = now()
  where id = v_order.id;

  return jsonb_build_object(
    'license_id', v_license_id, 'license_key', v_license_key,
    'game', v_order.selected_game, 'customer_email', v_order.customer_email,
    'expires_at', v_expires_at, 'order_id', v_order.id
  );
end;
$function$;

REVOKE ALL ON FUNCTION public.admin_confirm_store_order(uuid, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_store_order(uuid, timestamp with time zone) TO service_role;