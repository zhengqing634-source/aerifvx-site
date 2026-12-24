create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_events jsonb;
  v_endpoint_events jsonb;
  v_blocks jsonb;
  v_trend jsonb;
  v_event_count bigint;
  v_endpoint_count bigint;
  v_block_count bigint;
  v_emergency boolean;
  v_updated timestamptz;
  v_level text;
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'INVALID_LIMIT' using errcode = '22023';
  end if;

  select emergency_mode, updated_at into v_emergency, v_updated
  from private.store_security_settings where singleton = true;
  v_emergency := coalesce(v_emergency, false);

  select count(*) into v_event_count
  from private.store_security_threat_events
  where occurred_at > now() - interval '24 hours';

  select count(*) into v_endpoint_count
  from private.store_security_endpoint_events
  where occurred_at > now() - interval '24 hours';

  select count(*) into v_block_count
  from private.store_security_ip_blocks
  where blocked_until > now();

  v_level := case
    when v_event_count >= 10 or v_block_count >= 5 then 'high'
    when v_event_count > 0 or v_endpoint_count > 0 or v_block_count > 0 then 'warning'
    else 'normal'
  end;

  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc), '[]'::jsonb)
  into v_events
  from (
    select id, occurred_at, fingerprint_hash, event_type, strike_count, blocked_until, request_count, details
    from private.store_security_threat_events
    order by occurred_at desc limit p_limit
  ) e;

  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc), '[]'::jsonb)
  into v_endpoint_events
  from (
    select id, occurred_at, fingerprint_hash, endpoint_category, request_count, threshold
    from private.store_security_endpoint_events
    order by occurred_at desc limit p_limit
  ) e;

  select coalesce(jsonb_agg(to_jsonb(b) order by b.blocked_until desc), '[]'::jsonb)
  into v_blocks
  from (
    select fingerprint_hash, strike_count, blocked_until, reason_code, updated_at
    from private.store_security_ip_blocks
    where blocked_until > now()
    order by blocked_until desc limit p_limit
  ) b;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'hour', h.hour_start,
        'threat_count', coalesce(t.event_count, 0),
        'endpoint_count', coalesce(e.event_count, 0)
      ) order by h.hour_start
    ),
    '[]'::jsonb
  )
  into v_trend
  from generate_series(
    date_trunc('hour', now()) - interval '23 hours',
    date_trunc('hour', now()),
    interval '1 hour'
  ) as h(hour_start)
  left join (
    select date_trunc('hour', occurred_at) as bucket, count(*) as event_count
    from private.store_security_threat_events
    where occurred_at >= date_trunc('hour', now()) - interval '23 hours'
    group by 1
  ) t on t.bucket = h.hour_start
  left join (
    select date_trunc('hour', occurred_at) as bucket, count(*) as event_count
    from private.store_security_endpoint_events
    where occurred_at >= date_trunc('hour', now()) - interval '23 hours'
    group by 1
  ) e on e.bucket = h.hour_start;

  return jsonb_build_object(
    'events_24h', v_event_count,
    'endpoint_events_24h', v_endpoint_count,
    'active_blocks', v_block_count,
    'events', v_events,
    'endpoint_events', v_endpoint_events,
    'blocks', v_blocks,
    'emergency_mode', v_emergency,
    'emergency_updated_at', v_updated,
    'alert_level', v_level,
    'trend_24h', v_trend,
    'generated_at', now()
  );
end;
$$;

revoke all on function public.get_store_security_overview(integer) from public, anon, authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;
