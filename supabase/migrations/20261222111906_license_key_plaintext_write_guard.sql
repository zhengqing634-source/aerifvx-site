
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.store_licenses'::regclass
      and conname='store_licenses_license_key_must_be_null'
  ) then
    alter table public.store_licenses
      add constraint store_licenses_license_key_must_be_null
      check (license_key is null) not valid;
  end if;
end $$;
alter table public.store_licenses validate constraint store_licenses_license_key_must_be_null;
comment on column public.store_licenses.license_key is
  'Deprecated compatibility column. Must remain NULL; license values are stored as HMAC digest and encrypted ciphertext.';
