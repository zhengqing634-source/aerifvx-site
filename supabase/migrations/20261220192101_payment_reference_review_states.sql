alter table public.store_orders
  add column if not exists payment_reference text,
  add column if not exists payment_review_status text not null default 'not_submitted',
  add column if not exists payment_reviewed_at timestamptz,
  add column if not exists payment_rejection_reason text;
alter table public.store_orders drop constraint if exists store_orders_payment_review_status_check;
alter table public.store_orders add constraint store_orders_payment_review_status_check
  check (payment_review_status in ('not_submitted','pending','approved','rejected'));
