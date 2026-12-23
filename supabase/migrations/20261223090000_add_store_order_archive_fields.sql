alter table public.store_orders
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid;

create index if not exists store_orders_active_history_idx
  on public.store_orders (created_at desc)
  where archived_at is null;
