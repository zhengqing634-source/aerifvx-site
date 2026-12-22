-- Safe transactional regression test for Vault-backed license storage.
-- The synthetic order and license are deleted before the statement completes.
do $$
declare
  v_order_id uuid;
  v_result jsonb;
  v_license_id uuid;
  v_key text;
  v_cipher bytea;
  v_plain text;
  v_digest text;
  v_lookup_id uuid;
  v_decrypted text;
begin
  insert into public.store_orders(
    customer_email,product_id,selected_game,amount_cents,guest_token_hash,
    payment_status,payment_review_status,payment_reference,payment_method
  ) values(
    'aerifvx-security-test@example.invalid','day','原神',500,repeat('0',64),
    'pending','pending','SECURITY-TEST-NOT-A-REAL-PAYMENT','wechat'
  ) returning id into v_order_id;

  v_result:=public.admin_confirm_store_order(v_order_id,null);
  v_license_id:=(v_result->>'license_id')::uuid;
  v_key:=v_result->>'license_key';
  if v_license_id is null or v_key is null then raise exception 'One-time key issuance failed'; end if;

  select license_key_ciphertext,license_key,license_key_digest
    into v_cipher,v_plain,v_digest
  from public.store_licenses where id=v_license_id;
  if v_plain is not null then raise exception 'New key stored in plaintext'; end if;
  if v_cipher is null or v_digest is null then raise exception 'Ciphertext or digest missing'; end if;

  select public.get_store_license_key(v_license_id) into v_decrypted;
  if v_decrypted is distinct from v_key then raise exception 'Single-key decryption mismatch'; end if;
  select id into v_lookup_id from public.lookup_store_license(v_key,'day') limit 1;
  if v_lookup_id is distinct from v_license_id then raise exception 'HMAC digest lookup mismatch'; end if;
  if not exists (
    select 1 from public.get_store_license_keys(array[v_license_id])
    where license_id=v_license_id and license_key=v_key
  ) then raise exception 'Batch decryption mismatch'; end if;

  delete from public.store_licenses where id=v_license_id;
  delete from public.store_orders where id=v_order_id;
  raise notice 'PASS: encrypted issuance, HMAC lookup, and restricted decrypt RPCs.';
end $$;
