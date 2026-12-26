create or replace function public.replace_store_buyer_recovery_codes(p_user_id uuid, p_code_hashes text[])
returns integer language plpgsql security definer set search_path = ''
as $function$
declare v_count integer;
begin
  if p_user_id is null
     or coalesce(array_length(p_code_hashes, 1), 0) <> 1
     or exists (
       select 1
       from unnest(p_code_hashes) as hashes(code_hash)
       where code_hash !~ '^[0-9a-f]{64}$'
     ) then
    raise exception 'invalid recovery code payload' using errcode = '22023';
  end if;
  delete from private.store_buyer_recovery_codes
  where user_id = p_user_id;
  insert into private.store_buyer_recovery_codes(user_id, code_hash)
  select p_user_id, code_hash
  from unnest(p_code_hashes) as hashes(code_hash);
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;
revoke all on function public.replace_store_buyer_recovery_codes(uuid, text[]) from public, anon, authenticated;
grant execute on function public.replace_store_buyer_recovery_codes(uuid, text[]) to service_role;