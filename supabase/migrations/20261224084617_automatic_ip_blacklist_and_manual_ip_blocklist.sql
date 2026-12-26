alter table private.store_security_ip_blocks
  add column if not exists is_permanent boolean not null default false;

create or replace function public.consume_activation_rate_limit(p_ip_fingerprint text, p_key_fingerprint text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_now timestamptz := clock_timestamp();
  v_ip_count integer;
  v_key_count integer;
  v_blocked_until timestamptz;
  v_strike_count integer;
  v_permanent boolean := false;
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

  select blocked_until,is_permanent into v_blocked_until,v_permanent
  from private.store_security_ip_blocks
  where fingerprint_hash=p_ip_fingerprint and (is_permanent or blocked_until>v_now);
  if found then
    v_retry := case when v_permanent then 2147483647
      else greatest(1,ceil(extract(epoch from (v_blocked_until-v_now)))::integer) end;
    return jsonb_build_object('allowed',false,'ip_blocked',true,'is_permanent',v_permanent,
      'retry_after_seconds',v_retry,'reason_code',case when v_permanent then 'PERMANENT_IP_BLACKLIST' else 'TEMPORARY_IP_BLOCK' end,
      'key_count',0,'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false));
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
  delete from private.store_security_ip_blocks where is_permanent=false and blocked_until<v_now-interval '7 days';
  delete from private.store_security_threat_events where occurred_at<v_now-interval '30 days';
  delete from private.store_security_endpoint_events where occurred_at<v_now-interval '30 days';

  if v_ip_count>v_ip_limit then
    insert into private.store_security_ip_blocks(fingerprint_hash,strike_count,blocked_until,last_trigger_window,reason_code,updated_at,is_permanent)
    values(p_ip_fingerprint,1,v_now+interval '5 minutes',v_window,'rate_limit_exceeded',v_now,false)
    on conflict(fingerprint_hash) do update
      set strike_count=case when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
        then least(private.store_security_ip_blocks.strike_count+1,10) else private.store_security_ip_blocks.strike_count end,
      is_permanent=private.store_security_ip_blocks.is_permanent or
        (private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
          and private.store_security_ip_blocks.strike_count+1>=3),
      blocked_until=case
        when private.store_security_ip_blocks.is_permanent then private.store_security_ip_blocks.blocked_until
        when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
          and private.store_security_ip_blocks.strike_count+1>=3 then v_now+interval '100 years'
        when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
          then v_now+case when private.store_security_ip_blocks.strike_count+1<=1 then interval '5 minutes'
            when private.store_security_ip_blocks.strike_count+1=2 then interval '15 minutes' else interval '1 hour' end
        else greatest(private.store_security_ip_blocks.blocked_until,excluded.blocked_until) end,
      reason_code=case
        when private.store_security_ip_blocks.is_permanent or
          (private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
            and private.store_security_ip_blocks.strike_count+1>=3) then 'automatic_blacklist'
        else excluded.reason_code end,
      last_trigger_window=excluded.last_trigger_window,updated_at=v_now
    returning strike_count,blocked_until,is_permanent into v_strike_count,v_blocked_until,v_permanent;

    insert into private.store_security_threat_events(fingerprint_hash,window_start,event_type,strike_count,blocked_until,request_count,details)
    values(p_ip_fingerprint,v_window,'ip_rate_limit_block',v_strike_count,v_blocked_until,v_ip_count,
      jsonb_build_object('ip_limit_per_minute',v_ip_limit,'key_count',v_key_count,'key_limit_per_minute',v_key_limit,
        'emergency_mode',coalesce(v_emergency,false),'automatic_blacklist',v_permanent))
    on conflict(fingerprint_hash,window_start,event_type) do nothing;

    v_retry:=case when v_permanent then 2147483647
      else greatest(1,ceil(extract(epoch from (v_blocked_until-v_now)))::integer) end;
    return jsonb_build_object('allowed',false,'ip_blocked',true,'is_permanent',v_permanent,
      'ip_count',v_ip_count,'key_count',v_key_count,'key_threshold',v_key_limit,'ip_limit',v_ip_limit,
      'emergency_mode',coalesce(v_emergency,false),'retry_after_seconds',v_retry,
      'reason_code',case when v_permanent then 'PERMANENT_IP_BLACKLIST' else 'TEMPORARY_IP_BLOCK' end);
  end if;

  return jsonb_build_object('allowed',(v_key_count<=v_key_limit),'ip_count',v_ip_count,'key_count',v_key_count,
    'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false),
    'retry_after_seconds',60,'ip_blocked',false,
    'reason_code',case when v_key_count>v_key_limit then 'RATE_LIMITED' else null end);
end;
$function$;

create or replace function public.blacklist_store_security_ip(p_fingerprint_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
  v_row private.store_security_ip_blocks%rowtype;
begin
  if p_fingerprint_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_FINGERPRINT' using errcode='22023';
  end if;
  insert into private.store_security_ip_blocks(fingerprint_hash,strike_count,blocked_until,last_trigger_window,reason_code,updated_at,is_permanent)
  values(p_fingerprint_hash,0,v_now+interval '100 years',date_trunc('minute',v_now),'manual_blacklist',v_now,true)
  on conflict(fingerprint_hash) do update set
    blocked_until=v_now+interval '100 years',is_permanent=true,reason_code='manual_blacklist',updated_at=v_now
  returning * into v_row;
  return jsonb_build_object('success',true,'is_permanent',true,'strike_count',v_row.strike_count,'blocked_until',v_row.blocked_until);
end;
$function$;

create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_events jsonb; v_endpoint_events jsonb; v_blocks jsonb; v_trend jsonb;
  v_event_count bigint; v_endpoint_count bigint; v_block_count bigint; v_blacklisted_count bigint;
  v_emergency boolean; v_updated timestamptz; v_level text;
begin
  if p_limit is null or p_limit<1 or p_limit>100 then raise exception 'INVALID_LIMIT' using errcode='22023'; end if;
  select emergency_mode,updated_at into v_emergency,v_updated from private.store_security_settings where singleton=true;
  v_emergency:=coalesce(v_emergency,false);
  select count(*) into v_event_count from private.store_security_threat_events where occurred_at>now()-interval '24 hours';
  select count(*) into v_endpoint_count from private.store_security_endpoint_events where occurred_at>now()-interval '24 hours';
  select count(*) into v_blacklisted_count from private.store_security_ip_blocks where is_permanent=true;
  select count(*) into v_block_count from private.store_security_ip_blocks where is_permanent=true or blocked_until>now();
  v_level:=case when v_event_count>=10 or v_block_count>=5 then 'high'
    when v_event_count>0 or v_endpoint_count>0 or v_block_count>0 then 'warning' else 'normal' end;

  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]'::jsonb) into v_events from (
    select t.id,t.occurred_at,t.fingerprint_hash,t.event_type,t.strike_count,t.blocked_until,t.request_count,t.details,
      coalesce(r.status,'open') as review_status,r.note as review_note,r.updated_at as review_updated_at
    from private.store_security_threat_events t
    left join private.store_security_event_reviews r on r.source_type='threat' and r.source_event_id=t.id::text
    order by t.occurred_at desc limit p_limit
  ) e;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]'::jsonb) into v_endpoint_events from (
    select t.id,t.occurred_at,t.fingerprint_hash,t.endpoint_category,t.request_count,t.threshold,
      coalesce(r.status,'open') as review_status,r.note as review_note,r.updated_at as review_updated_at
    from private.store_security_endpoint_events t
    left join private.store_security_event_reviews r on r.source_type='endpoint' and r.source_event_id=t.id::text
    order by t.occurred_at desc limit p_limit
  ) e;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.is_permanent desc,b.blocked_until desc),'[]'::jsonb) into v_blocks from (
    select fingerprint_hash,strike_count,blocked_until,reason_code,updated_at,is_permanent
    from private.store_security_ip_blocks where is_permanent=true or blocked_until>now()
    order by is_permanent desc,blocked_until desc limit p_limit
  ) b;

  select coalesce(jsonb_agg(jsonb_build_object('hour',h.hour_start,'threat_count',coalesce(t.event_count,0),
    'endpoint_count',coalesce(e.event_count,0)) order by h.hour_start),'[]'::jsonb) into v_trend
  from generate_series(date_trunc('hour',now())-interval '23 hours',date_trunc('hour',now()),interval '1 hour') h(hour_start)
  left join (select date_trunc('hour',occurred_at) bucket,count(*) event_count from private.store_security_threat_events
    where occurred_at>=date_trunc('hour',now())-interval '23 hours' group by 1) t on t.bucket=h.hour_start
  left join (select date_trunc('hour',occurred_at) bucket,count(*) event_count from private.store_security_endpoint_events
    where occurred_at>=date_trunc('hour',now())-interval '23 hours' group by 1) e on e.bucket=h.hour_start;

  return jsonb_build_object('events_24h',v_event_count,'endpoint_events_24h',v_endpoint_count,
    'active_blocks',v_block_count,'blacklisted_count',v_blacklisted_count,'events',v_events,
    'endpoint_events',v_endpoint_events,'blocks',v_blocks,'emergency_mode',v_emergency,
    'emergency_updated_at',v_updated,'alert_level',v_level,'trend_24h',v_trend,'generated_at',now());
end;
$function$;

revoke all on function public.blacklist_store_security_ip(text) from public,anon,authenticated;
grant execute on function public.blacklist_store_security_ip(text) to service_role;
revoke all on function public.get_store_security_overview(integer) from public,anon,authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;
revoke all on function public.consume_activation_rate_limit(text,text) from public,anon,authenticated;
grant execute on function public.consume_activation_rate_limit(text,text) to service_role;
