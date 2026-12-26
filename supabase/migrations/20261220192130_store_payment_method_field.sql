alter table public.store_orders add column if not exists payment_method text not null default 'wechat';
alter table public.store_orders drop constraint if exists store_orders_payment_method_check;
alter table public.store_orders add constraint store_orders_payment_method_check check (payment_method in ('wechat','alipay'));