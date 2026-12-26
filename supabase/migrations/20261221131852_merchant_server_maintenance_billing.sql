
alter table public.store_merchants
  add column if not exists server_enabled boolean not null default false,
  add column if not exists server_expires_at timestamptz,
  add column if not exists server_suspended_at timestamptz,
  add column if not exists server_fee_cents integer not null default 250;

create table if not exists public.store_maintenance_payments (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.store_merchants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_cents integer not null default 250 check (amount_cents = 250),
  payment_method text not null check (payment_method in ('wechat','alipay')),
  payment_reference text not null check (char_length(payment_reference) between 4 and 100),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  review_note text
);
create index if not exists store_maintenance_payments_merchant_created_idx
  on public.store_maintenance_payments(merchant_id, created_at desc);
alter table public.store_maintenance_payments enable row level security;
revoke all on public.store_maintenance_payments from anon, authenticated;
grant all on public.store_maintenance_payments to service_role;

create or replace function public.expire_merchant_servers()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare affected integer;
begin
  update public.store_merchants
     set server_enabled = false,
         server_suspended_at = coalesce(server_suspended_at, now()),
         updated_at = now()
   where status = 'approved'
     and server_enabled = true
     and server_expires_at is not null
     and server_expires_at <= now();
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.expire_merchant_servers() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'aerifvx-merchant-maintenance-expiry',
  '* * * * *',
  'select public.expire_merchant_servers();'
);
