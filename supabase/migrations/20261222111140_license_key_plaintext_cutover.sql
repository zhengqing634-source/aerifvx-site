
do $$
begin
  if exists (
    select 1 from public.store_licenses
    where license_key is not null
      and (license_key_ciphertext is null or license_key_digest is null or license_key_version is null)
  ) then
    raise exception 'Cutover blocked: at least one legacy license lacks ciphertext/digest/version';
  end if;
  if exists (
    select 1 from public.store_licenses
    where license_key is null
      and (license_key_ciphertext is null or license_key_digest is null or license_key_version is null)
  ) then
    raise exception 'Cutover blocked: at least one license lacks encrypted material';
  end if;
end $$;

update public.store_licenses
set license_key = null
where license_key is not null;

create or replace function public.lookup_store_license(
  p_license_key text,
  p_product_id text default null
)
returns table(id uuid,game text,product_id text,status text,starts_at timestamptz,expires_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare v_hmac text; v_digest text; v_key text;
begin
  v_key:=upper(trim(coalesce(p_license_key,'')));
  if v_key !~ '^[A-F0-9]{20,80}$' then return; end if;
  select decrypted_secret into v_hmac
  from vault.decrypted_secrets
  where name='aerifvx_license_key_hmac_v1'
  limit 1;
  if v_hmac is null then raise exception 'License lookup secret unavailable'; end if;
  v_digest:=encode(extensions.hmac(convert_to(v_key,'UTF8'),convert_to(v_hmac,'UTF8'),'sha256'),'hex');
  return query
  select l.id,l.game,l.product_id,l.status,l.starts_at,l.expires_at
  from public.store_licenses l
  where l.license_key_digest=v_digest
    and (p_product_id is null or l.product_id=p_product_id)
  limit 1;
end $$;

create or replace function public.get_store_license_key(p_license_id uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare v_enc text; v_cipher bytea;
begin
  if p_license_id is null then return null; end if;
  select license_key_ciphertext into v_cipher
  from public.store_licenses where id=p_license_id;
  if not found or v_cipher is null then return null; end if;
  select decrypted_secret into v_enc
  from vault.decrypted_secrets
  where name='aerifvx_license_key_encryption_v1'
  limit 1;
  if v_enc is null then raise exception 'License decryption secret unavailable'; end if;
  return extensions.pgp_sym_decrypt(v_cipher,v_enc);
end $$;

create or replace function public.get_store_license_keys(p_license_ids uuid[])
returns table(license_id uuid,license_key text)
language plpgsql security definer
set search_path = pg_catalog, public, extensions, vault
as $$
declare v_enc text;
begin
  if p_license_ids is null or cardinality(p_license_ids)=0 then return; end if;
  if cardinality(p_license_ids)>500 then raise exception 'Too many license identifiers'; end if;
  select decrypted_secret into v_enc
  from vault.decrypted_secrets
  where name='aerifvx_license_key_encryption_v1'
  limit 1;
  if v_enc is null then raise exception 'License decryption secret unavailable'; end if;
  return query
  select l.id,extensions.pgp_sym_decrypt(l.license_key_ciphertext,v_enc)
  from public.store_licenses l
  where l.id=any(p_license_ids) and l.license_key_ciphertext is not null;
end $$;

revoke all on function public.lookup_store_license(text,text) from public,anon,authenticated;
grant execute on function public.lookup_store_license(text,text) to service_role;
revoke all on function public.get_store_license_key(uuid) from public,anon,authenticated;
grant execute on function public.get_store_license_key(uuid) to service_role;
revoke all on function public.get_store_license_keys(uuid[]) from public,anon,authenticated;
grant execute on function public.get_store_license_keys(uuid[]) to service_role;
