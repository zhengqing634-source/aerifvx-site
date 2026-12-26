create table if not exists private.store_security_endpoint_events (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  window_start timestamptz not null,
  fingerprint_hash text not null check (fingerprint_hash ~ '^[a-f0-9]{64}$'),
  endpoint_category text not null check (endpoint_category in ('activation_license','activation_project','store_order','merchant_portal','merchant_storefront')),
  request_count integer not null check (request_count > 0),
  threshold integer not null check (threshold > 0),
  unique (fingerprint_hash, window_start, endpoint_category)
);
alter table private.store_security_endpoint_events enable row level security;
revoke all on table private.store_security_endpoint_events from public, anon, authenticated;
grant select, insert on table private.store_security_endpoint_events to service_role;
create index if not exists store_security_endpoint_events_occurred_idx
  on private.store_security_endpoint_events (occurred_at desc);

create or replace function public.record_store_endpoint_rate_limit_event(
  p_fingerprint_hash text,
  p_endpoint_category text,
  p_request_count integer,
  p_threshold integer default 10
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_window timestamptz := date_trunc('minute', now());
begin
  if p_fingerprint_hash !~ '^[a-f0-9]{64}$'
     or p_endpoint_category not in ('activation_license','activation_project','store_order','merchant_portal','merchant_storefront')
     or p_request_count is null or p_request_count < 1
     or p_threshold is null or p_threshold < 1 then
    raise exception 'invalid endpoint rate-limit event';
  end if;
  insert into private.store_security_endpoint_events(
    window_start,fingerprint_hash,endpoint_category,request_count,threshold
  ) values (v_window,p_fingerprint_hash,p_endpoint_category,p_request_count,p_threshold)
  on conflict (fingerprint_hash,window_start,endpoint_category)
  do update set request_count=greatest(private.store_security_endpoint_events.request_count,excluded.request_count),
                occurred_at=now();
  delete from private.store_security_endpoint_events where occurred_at < now() - interval '30 days';
  return jsonb_build_object('recorded',true);
end;
$$;
revoke all on function public.record_store_endpoint_rate_limit_event(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.record_store_endpoint_rate_limit_event(text,text,integer,integer) to service_role;

create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_events jsonb;
  v_endpoint_events jsonb;
  v_blocks jsonb;
  v_event_count bigint;
  v_endpoint_count bigint;
  v_block_count bigint;
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'INVALID_LIMIT' using errcode = '22023';
  end if;
  select count(*) into v_event_count from private.store_security_threat_events
    where occurred_at > now() - interval '24 hours';
  select count(*) into v_endpoint_count from private.store_security_endpoint_events
    where occurred_at > now() - interval '24 hours';
  select count(*) into v_block_count from private.store_security_ip_blocks
    where blocked_until > now();
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc), '[]'::jsonb)
    into v_events from (
      select id, occurred_at, fingerprint_hash, event_type, strike_count,
             blocked_until, request_count, details
      from private.store_security_threat_events order by occurred_at desc limit p_limit
    ) e;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc), '[]'::jsonb)
    into v_endpoint_events from (
      select id, occurred_at, fingerprint_hash, endpoint_category, request_count, threshold
      from private.store_security_endpoint_events order by occurred_at desc limit p_limit
    ) e;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.blocked_until desc), '[]'::jsonb)
    into v_blocks from (
      select fingerprint_hash, strike_count, blocked_until, reason_code, updated_at
      from private.store_security_ip_blocks where blocked_until > now()
      order by blocked_until desc limit p_limit
    ) b;
  return jsonb_build_object(
    'events_24h',v_event_count,'endpoint_events_24h',v_endpoint_count,
    'active_blocks',v_block_count,'events',v_events,
    'endpoint_events',v_endpoint_events,'blocks',v_blocks,'generated_at',now()
  );
end;
$$;
revoke all on function public.get_store_security_overview(integer) from public, anon, authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;
