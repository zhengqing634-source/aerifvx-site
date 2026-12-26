
create extension if not exists pgcrypto;

create table public.store_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references auth.users(id) on delete set null,
  customer_email text not null,
  product_id text not null check (product_id in ('day','week','month')),
  selected_game text not null,
  amount_cents integer not null check (amount_cents > 0),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','cancelled')),
  guest_token_hash text not null unique,
  created_at timestamptz not null default now(),
  paid_at timestamptz null
);

create index store_orders_status_created_idx on public.store_orders(payment_status, created_at desc);
create index store_orders_email_idx on public.store_orders(customer_email);

create table public.store_licenses (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.store_orders(id) on delete restrict,
  user_id uuid null references auth.users(id) on delete set null,
  customer_email text not null,
  game text not null,
  product_id text not null check (product_id in ('day','week','month')),
  license_key text not null unique,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index store_licenses_status_expiry_idx on public.store_licenses(status, expires_at desc);
create index store_licenses_email_idx on public.store_licenses(customer_email);

alter table public.store_orders enable row level security;
alter table public.store_licenses enable row level security;

revoke all on table public.store_orders from anon, authenticated;
revoke all on table public.store_licenses from anon, authenticated;
grant all on table public.store_orders to service_role;
grant all on table public.store_licenses to service_role;

create or replace function public.admin_confirm_store_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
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

  v_license_key := upper(encode(gen_random_bytes(14), 'hex'));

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
