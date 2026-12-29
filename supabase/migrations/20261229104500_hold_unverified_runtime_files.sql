-- Pending originals remain in the private bucket. Delivery queries require active.
alter table public.store_product_files
  drop constraint store_product_files_status_check,
  add constraint store_product_files_status_check check (status in ('active','deleted','pending_sdk'));
