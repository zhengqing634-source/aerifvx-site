
create or replace function public.get_store_license_keys(p_license_ids uuid[])
returns table(license_id uuid, license_key text)
language plpgsql
security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare
  v_enc text;
begin
  if p_license_ids is null or cardinality(p_license_ids)=0 then
    return;
  end if;
  if cardinality(p_license_ids)>500 then
    raise exception 'Too many license identifiers';
  end if;
  select decrypted_secret into v_enc
  from vault.decrypted_secrets
  where name='aerifvx_license_key_encryption_v1'
  limit 1;
  if v_enc is null then raise exception 'License decryption secret unavailable'; end if;

  return query
  select l.id,
         case when l.license_key_ciphertext is not null
              then extensions.pgp_sym_decrypt(l.license_key_ciphertext,v_enc)
              else l.license_key end
  from public.store_licenses l
  where l.id = any(p_license_ids);
end;
$$;

revoke all on function public.get_store_license_keys(uuid[]) from public, anon, authenticated;
grant execute on function public.get_store_license_keys(uuid[]) to service_role;
