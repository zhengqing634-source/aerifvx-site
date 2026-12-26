
create index if not exists store_license_key_access_audit_actor_idx
on public.store_license_key_access_audit(accessed_by,accessed_at desc);
