create table if not exists private.store_security_settings (
  singleton boolean primary key default true check (singleton),
  emergency_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table private.store_security_settings enable row level security;
revoke all on table private.store_security_settings from public, anon, authenticated;
grant select, insert, update on table private.store_security_settings to service_role;
insert into private.store_security_settings(singleton, emergency_mode)
values (true, false) on conflict (singleton) do nothing;

create or replace function public.set_store_security_emergency_mode(p_enabled boolean, p_admin_user_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_updated timestamptz;
begin
  if p_enabled is null or p_admin_user_id is null then
    raise exception 'INVALID_SECURITY_SETTING' using errcode = '22023';
  end if;
  update private.store_security_settings
    set emergency_mode=p_enabled, updated_at=now(), updated_by=p_admin_user_id
    where singleton=true returning updated_at into v_updated;
  if not found then
    insert into private.store_security_settings(singleton, emergency_mode, updated_at, updated_by)
    values (true,p_enabled,now(),p_admin_user_id)
    returning updated_at into v_updated;
  end if;
  return jsonb_build_object('emergency_mode',p_enabled,'updated_at',v_updated);
end;
$$;
revoke all on function public.set_store_security_emergency_mode(boolean,uuid) from public, anon, authenticated;
grant execute on function public.set_store_security_emergency_mode(boolean,uuid) to service_role;

create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_events jsonb; v_endpoint_events jsonb; v_blocks jsonb;
  v_event_count bigint; v_endpoint_count bigint; v_block_count bigint;
  v_emergency boolean; v_updated timestamptz; v_level text;
begin
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'INVALID_LIMIT' using errcode = '22023';
  end if;
  select emergency_mode, updated_at into v_emergency, v_updated
    from private.store_security_settings where singleton=true;
  v_emergency := coalesce(v_emergency,false);
  select count(*) into v_event_count from private.store_security_threat_events
    where occurred_at > now() - interval '24 hours';
  select count(*) into v_endpoint_count from private.store_security_endpoint_events
    where occurred_at > now() - interval '24 hours';
  select count(*) into v_block_count from private.store_security_ip_blocks
    where blocked_until > now();
  v_level := case
    when v_event_count >= 10 or v_block_count >= 5 then 'high'
    when v_event_count > 0 or v_endpoint_count > 0 or v_block_count > 0 then 'warning'
    else 'normal' end;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]'::jsonb) into v_events from (
    select id,occurred_at,fingerprint_hash,event_type,strike_count,blocked_until,request_count,details
    from private.store_security_threat_events order by occurred_at desc limit p_limit
  ) e;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]'::jsonb) into v_endpoint_events from (
    select id,occurred_at,fingerprint_hash,endpoint_category,request_count,threshold
    from private.store_security_endpoint_events order by occurred_at desc limit p_limit
  ) e;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.blocked_until desc),'[]'::jsonb) into v_blocks from (
    select fingerprint_hash,strike_count,blocked_until,reason_code,updated_at
    from private.store_security_ip_blocks where blocked_until > now() order by blocked_until desc limit p_limit
  ) b;
  return jsonb_build_object(
    'events_24h',v_event_count,'endpoint_events_24h',v_endpoint_count,
    'active_blocks',v_block_count,'events',v_events,'endpoint_events',v_endpoint_events,
    'blocks',v_blocks,'emergency_mode',v_emergency,'emergency_updated_at',v_updated,
    'alert_level',v_level,'generated_at',now()
  );
end;
$$;
revoke all on function public.get_store_security_overview(integer) from public, anon, authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;

create or replace function public.consume_activation_rate_limit(p_ip_fingerprint text, p_key_fingerprint text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_now timestamptz := clock_timestamp();
  v_ip_count integer;
  v_key_count integer;
  v_blocked_until timestamptz;
  v_strike_count integer;
  v_retry integer;
  v_emergency boolean := false;
  v_ip_limit integer := 60;
  v_key_limit integer := 10;
begin
  if p_ip_fingerprint !~ '^[a-f0-9]{64}$' or p_key_fingerprint !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid rate limit fingerprint';
  end if;
  select emergency_mode into v_emergency from private.store_security_settings where singleton=true;
  if coalesce(v_emergency,false) then
    v_ip_limit := 40;
    v_key_limit := 6;
  end if;

  select blocked_until into v_blocked_until
  from private.store_security_ip_blocks
  where fingerprint_hash=p_ip_fingerprint and blocked_until>v_now;
  if found then
    v_retry := greatest(1,ceil(extract(epoch from (v_blocked_until-v_now)))::integer);
    return jsonb_build_object('allowed',false,'ip_blocked',true,'retry_after_seconds',v_retry,
      'reason_code','TEMPORARY_IP_BLOCK','key_count',0,'key_threshold',v_key_limit,
      'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false));
  end if;

  insert into public.store_activation_rate_limits(bucket_hash,window_start,request_count,updated_at)
  values(p_ip_fingerprint,v_window,1,v_now)
  on conflict(bucket_hash,window_start) do update
    set request_count=public.store_activation_rate_limits.request_count+1,updated_at=v_now
  returning request_count into v_ip_count;

  insert into public.store_activation_rate_limits(bucket_hash,window_start,request_count,updated_at)
  values(p_key_fingerprint,v_window,1,v_now)
  on conflict(bucket_hash,window_start) do update
    set request_count=public.store_activation_rate_limits.request_count+1,updated_at=v_now
  returning request_count into v_key_count;

  delete from public.store_activation_rate_limits where window_start<v_now-interval '2 days';
  delete from private.store_security_ip_blocks where blocked_until<v_now-interval '7 days';
  delete from private.store_security_threat_events where occurred_at<v_now-interval '30 days';
  delete from private.store_security_endpoint_events where occurred_at<v_now-interval '30 days';

  if v_ip_count>v_ip_limit then
    insert into private.store_security_ip_blocks(fingerprint_hash,strike_count,blocked_until,last_trigger_window,reason_code,updated_at)
    values(p_ip_fingerprint,1,v_now+interval '5 minutes',v_window,'rate_limit_exceeded',v_now)
    on conflict(fingerprint_hash) do update
      set strike_count=case when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
        then least(private.store_security_ip_blocks.strike_count+1,10) else private.store_security_ip_blocks.strike_count end,
      blocked_until=case when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
        then v_now+case when private.store_security_ip_blocks.strike_count+1<=1 then interval '5 minutes'
          when private.store_security_ip_blocks.strike_count+1=2 then interval '15 minutes' else interval '1 hour' end
        else greatest(private.store_security_ip_blocks.blocked_until,excluded.blocked_until) end,
      last_trigger_window=excluded.last_trigger_window,reason_code=excluded.reason_code,updated_at=v_now
    returning strike_count,blocked_until into v_strike_count,v_blocked_until;

    insert into private.store_security_threat_events(fingerprint_hash,window_start,event_type,strike_count,blocked_until,request_count,details)
    values(p_ip_fingerprint,v_window,'ip_rate_limit_block',v_strike_count,v_blocked_until,v_ip_count,
      jsonb_build_object('ip_limit_per_minute',v_ip_limit,'key_count',v_key_count,'key_limit_per_minute',v_key_limit,'emergency_mode',coalesce(v_emergency,false)))
    on conflict(fingerprint_hash,window_start,event_type) do nothing;

    v_retry:=greatest(1,ceil(extract(epoch from (v_blocked_until-v_now)))::integer);
    return jsonb_build_object('allowed',false,'ip_blocked',true,'ip_count',v_ip_count,'key_count',v_key_count,
      'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false),
      'retry_after_seconds',v_retry,'reason_code','TEMPORARY_IP_BLOCK');
  end if;

  return jsonb_build_object('allowed',(v_key_count<=v_key_limit),'ip_count',v_ip_count,'key_count',v_key_count,
    'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false),
    'retry_after_seconds',60,'ip_blocked',false,
    'reason_code',case when v_key_count>v_key_limit then 'RATE_LIMITED' else null end);
end;
$function$;
revoke all on function public.consume_activation_rate_limit(text,text) from public, anon, authenticated;
grant execute on function public.consume_activation_rate_limit(text,text) to service_role;
