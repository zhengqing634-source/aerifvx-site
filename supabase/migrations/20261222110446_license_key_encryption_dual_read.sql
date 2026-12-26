
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name='aerifvx_license_key_encryption_v1') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32),'hex'),
      'aerifvx_license_key_encryption_v1',
      'AeRifvX store license key encryption key v1; accessed only by restricted SECURITY DEFINER functions'
    );
  end if;
  if not exists (select 1 from vault.secrets where name='aerifvx_license_key_hmac_v1') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32),'hex'),
      'aerifvx_license_key_hmac_v1',
      'AeRifvX store license key HMAC key v1; accessed only by restricted SECURITY DEFINER functions'
    );
  end if;
end $$;

alter table public.store_licenses
  add column if not exists license_key_digest text,
  add column if not exists license_key_ciphertext bytea,
  add column if not exists license_key_version smallint;

alter table public.store_licenses alter column license_key drop not null;

do $$
declare
  v_enc text;
  v_hmac text;
begin
  select decrypted_secret into v_enc
  from vault.decrypted_secrets
  where name='aerifvx_license_key_encryption_v1'
  limit 1;
  select decrypted_secret into v_hmac
  from vault.decrypted_secrets
  where name='aerifvx_license_key_hmac_v1'
  limit 1;
  if v_enc is null or v_hmac is null then
    raise exception 'AeRifvX license Vault secrets are unavailable; migration aborted';
  end if;

  update public.store_licenses
  set license_key_digest = encode(
        extensions.hmac(convert_to(upper(trim(license_key)),'UTF8'),convert_to(v_hmac,'UTF8'),'sha256'),
        'hex'
      ),
      license_key_ciphertext = extensions.pgp_sym_encrypt(
        upper(trim(license_key)),v_enc,'cipher-algo=aes256,compress-algo=0'
      ),
      license_key_version = 1
  where license_key is not null
    and (license_key_digest is null or license_key_ciphertext is null);
end $$;

create unique index if not exists store_licenses_license_key_digest_uidx
  on public.store_licenses(license_key_digest)
  where license_key_digest is not null;

create or replace function public.lookup_store_license(
  p_license_key text,
  p_product_id text default null
)
returns table(
  id uuid,
  game text,
  product_id text,
  status text,
  starts_at timestamptz,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare
  v_hmac text;
  v_digest text;
  v_key text;
begin
  v_key := upper(trim(coalesce(p_license_key,'')));
  if v_key !~ '^[A-F0-9]{20,80}$' then
    return;
  end if;
  select decrypted_secret into v_hmac
  from vault.decrypted_secrets
  where name='aerifvx_license_key_hmac_v1'
  limit 1;
  if v_hmac is null then raise exception 'License lookup secret unavailable'; end if;
  v_digest := encode(extensions.hmac(convert_to(v_key,'UTF8'),convert_to(v_hmac,'UTF8'),'sha256'),'hex');

  return query
  select l.id,l.game,l.product_id,l.status,l.starts_at,l.expires_at
  from public.store_licenses l
  where (l.license_key_digest=v_digest or l.license_key=v_key)
    and (p_product_id is null or l.product_id=p_product_id)
  limit 1;
end;
$$;

create or replace function public.get_store_license_key(p_license_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare
  v_enc text;
  v_cipher bytea;
  v_legacy text;
begin
  if p_license_id is null then return null; end if;
  select license_key_ciphertext,license_key
    into v_cipher,v_legacy
  from public.store_licenses
  where id=p_license_id;
  if not found then return null; end if;
  if v_cipher is null then return v_legacy; end if;
  select decrypted_secret into v_enc
  from vault.decrypted_secrets
  where name='aerifvx_license_key_encryption_v1'
  limit 1;
  if v_enc is null then raise exception 'License decryption secret unavailable'; end if;
  return extensions.pgp_sym_decrypt(v_cipher,v_enc);
end;
$$;

revoke all on function public.lookup_store_license(text,text) from public, anon, authenticated;
grant execute on function public.lookup_store_license(text,text) to service_role;
revoke all on function public.get_store_license_key(uuid) from public, anon, authenticated;
grant execute on function public.get_store_license_key(uuid) to service_role;

create or replace function public.admin_confirm_store_order(
  p_order_id uuid,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, vault
as $function$
declare
  v_order public.store_orders%rowtype;
  v_license_key text;
  v_license_digest text;
  v_license_ciphertext bytea;
  v_enc_secret text;
  v_hmac_secret text;
  v_expires_at timestamptz;
  v_license_id uuid;
  v_duration text;
  v_amount numeric;
  v_auth_mode text;
  v_build_status text;
  v_adapter_status text;
begin
  select * into v_order from public.store_orders where id=p_order_id for update;
  if not found then raise exception '订单不存在'; end if;
  if v_order.payment_status <> 'pending' then raise exception '订单不是待核验状态，不能重复确认'; end if;
  if v_order.payment_review_status <> 'pending' or v_order.payment_reference is null or length(trim(v_order.payment_reference))=0 then
    raise exception '订单尚未提交支付信息或不处于待审核状态';
  end if;

  if left(v_order.product_id,2)='m_' then
    select authorization_mode,source_build_status,source_adapter_status,duration
      into v_auth_mode,v_build_status,v_adapter_status,v_duration
      from public.store_merchant_custom_products
      where product_id=v_order.product_id and merchant_id=v_order.merchant_id;
    if not found then raise exception '商家自定义商品记录不存在'; end if;

    if v_auth_mode='merchant' then
      update public.store_orders
        set payment_status='paid',paid_at=now(),delivery_status='merchant_managed',
            delivery_note='付款已核实；保留商家原有授权机制，不签发 AeRifvX 中央授权密钥。'
        where id=v_order.id;
      return jsonb_build_object('license_id',null,'license_key',null,'authorization_mode','merchant',
        'delivery_status','merchant_managed','delivery_note','保留商家原有授权机制。',
        'game',v_order.selected_game,'customer_email',v_order.customer_email,'expires_at',null,'order_id',v_order.id);
    elsif v_auth_mode='needs_central_integration' then
      if coalesce(v_build_status,'')<>'success' or coalesce(v_adapter_status,'')<>'integrated' then
        update public.store_orders
          set payment_status='paid',paid_at=now(),delivery_status='awaiting_integration',
              delivery_note='付款已核实；源码尚未完成 AeRifvX 中央授权适配、隔离构建与验证，暂缓交付。'
          where id=v_order.id;
        return jsonb_build_object('license_id',null,'license_key',null,'authorization_mode','central_pending',
          'delivery_status','awaiting_integration',
          'delivery_note','付款已核实，授权适配尚未完成；交付暂缓，不会错误签发密钥。',
          'game',v_order.selected_game,'customer_email',v_order.customer_email,'expires_at',null,'order_id',v_order.id);
      end if;
    else
      update public.store_orders
        set payment_status='paid',paid_at=now(),delivery_status='awaiting_review',
            delivery_note='付款已核实；商品授权机制仍需人工确认，暂缓交付。'
        where id=v_order.id;
      return jsonb_build_object('license_id',null,'license_key',null,'authorization_mode','review_pending',
        'delivery_status','awaiting_review',
        'delivery_note','付款已核实，授权模式待人工确认；交付暂缓。',
        'game',v_order.selected_game,'customer_email',v_order.customer_email,'expires_at',null,'order_id',v_order.id);
    end if;

    v_amount := nullif(substring(coalesce(v_duration,'') from '([0-9]+)'), '')::numeric;
    if coalesce(v_duration,'') ~ '小时' then
      v_expires_at := now()+least(greatest(coalesce(v_amount,24),1),87600)*interval '1 hour';
    elsif coalesce(v_duration,'') ~ '天' then
      v_expires_at := now()+least(greatest(coalesce(v_amount,1),1),36500)*interval '1 day';
    elsif coalesce(v_duration,'') ~ '周' then
      v_expires_at := now()+least(greatest(coalesce(v_amount,1),1),5200)*interval '1 week';
    elsif coalesce(v_duration,'') ~ '月' then
      v_expires_at := now()+least(greatest(coalesce(v_amount,1),1),1200)*interval '1 month';
    else
      v_expires_at := now()+interval '100 years';
    end if;
    if p_expires_at is not null then raise exception '商家自定义商品使用其商品时长设置，不能额外指定结束日期'; end if;
  else
    v_expires_at := case v_order.product_id
      when 'day' then now()+interval '24 hours'
      when 'week' then now()+interval '7 days'
      when 'month' then now()+interval '30 days'
      when 'delta_day' then now()+interval '24 hours'
      when 'delta_week' then now()+interval '7 days'
      when 'delta_month' then now()+interval '30 days'
      when 'pubg_day' then now()+interval '24 hours'
      when 'pubg_week' then now()+interval '7 days'
      when 'pubg_month' then now()+interval '30 days'
      when 'zzz_season' then p_expires_at
      when 'genshin_season' then p_expires_at
      when 'yihuan_version' then p_expires_at
      when 'silvercity_version' then p_expires_at
      else null end;
    if v_expires_at is null then raise exception '无效套餐或缺少赛季/版本结束日期'; end if;
    if v_order.product_id in ('zzz_season','genshin_season','yihuan_version','silvercity_version') and v_expires_at<=now() then
      raise exception '赛季/版本结束日期必须晚于当前时间';
    end if;
    if v_order.product_id not in ('zzz_season','genshin_season','yihuan_version','silvercity_version') and p_expires_at is not null then
      raise exception '固定期限套餐不能自定义到期日期';
    end if;
  end if;

  select decrypted_secret into v_enc_secret
  from vault.decrypted_secrets where name='aerifvx_license_key_encryption_v1' limit 1;
  select decrypted_secret into v_hmac_secret
  from vault.decrypted_secrets where name='aerifvx_license_key_hmac_v1' limit 1;
  if v_enc_secret is null or v_hmac_secret is null then
    raise exception '授权密钥安全服务暂不可用，订单未完成核实';
  end if;

  v_license_key := upper(encode(extensions.gen_random_bytes(24),'hex'));
  v_license_digest := encode(extensions.hmac(convert_to(v_license_key,'UTF8'),convert_to(v_hmac_secret,'UTF8'),'sha256'),'hex');
  v_license_ciphertext := extensions.pgp_sym_encrypt(v_license_key,v_enc_secret,'cipher-algo=aes256,compress-algo=0');

  insert into public.store_licenses(
    order_id,user_id,customer_email,game,product_id,license_key,license_key_digest,license_key_ciphertext,license_key_version,
    status,starts_at,expires_at
  )
  values(
    v_order.id,v_order.user_id,v_order.customer_email,v_order.selected_game,v_order.product_id,null,v_license_digest,v_license_ciphertext,1,
    'active',now(),v_expires_at
  )
  returning id into v_license_id;

  update public.store_orders
    set payment_status='paid',paid_at=now(),delivery_status='delivered',
        delivery_note='授权已签发并加密保存，交付完成。'
    where id=v_order.id;

  return jsonb_build_object('license_id',v_license_id,'license_key',v_license_key,'game',v_order.selected_game,
    'customer_email',v_order.customer_email,'expires_at',v_expires_at,'order_id',v_order.id,
    'authorization_mode',case when left(v_order.product_id,2)='m_' then 'central' else 'developer' end,
    'delivery_status','delivered');
end;
$function$;

revoke all on function public.admin_confirm_store_order(uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.admin_confirm_store_order(uuid,timestamptz) to service_role;
