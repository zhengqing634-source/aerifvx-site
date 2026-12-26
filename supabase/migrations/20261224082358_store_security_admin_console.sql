create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_events jsonb;
  v_blocks jsonb;
  v_event_count bigint;
  v_block_count bigint;
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'INVALID_LIMIT' using errcode = '22023';
  end if;
  select count(*) into v_event_count from private.store_security_threat_events
    where occurred_at > now() - interval '24 hours';
  select count(*) into v_block_count from private.store_security_ip_blocks
    where blocked_until > now();
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc), '[]'::jsonb)
    into v_events from (
      select id, occurred_at, fingerprint_hash, event_type, strike_count,
             blocked_until, request_count, details
      from private.store_security_threat_events
      order by occurred_at desc limit p_limit
    ) e;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.blocked_until desc), '[]'::jsonb)
    into v_blocks from (
      select fingerprint_hash, strike_count, blocked_until, reason_code, updated_at
      from private.store_security_ip_blocks
      where blocked_until > now()
      order by blocked_until desc limit p_limit
    ) b;
  return jsonb_build_object(
    'events_24h', v_event_count,
    'active_blocks', v_block_count,
    'events', v_events,
    'blocks', v_blocks,
    'generated_at', now()
  );
end;
$$;

create or replace function public.release_store_security_ip_block(p_fingerprint_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if p_fingerprint_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_FINGERPRINT' using errcode = '22023';
  end if;
  delete from private.store_security_ip_blocks
    where fingerprint_hash = p_fingerprint_hash;
  get diagnostics v_deleted = row_count;
  return jsonb_build_object('success', v_deleted = 1, 'released', v_deleted);
end;
$$;

revoke all on function public.get_store_security_overview(integer) from public, anon, authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;
revoke all on function public.release_store_security_ip_block(text) from public, anon, authenticated;
grant execute on function public.release_store_security_ip_block(text) to service_role;
