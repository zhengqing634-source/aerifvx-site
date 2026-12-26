create table if not exists private.store_security_event_reviews (
  source_type text not null check (source_type in ('threat','endpoint')),
  source_event_id text not null,
  status text not null default 'open' check (status in ('open','acknowledged','resolved')),
  note text,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key(source_type,source_event_id)
);
alter table private.store_security_event_reviews enable row level security;
revoke all on table private.store_security_event_reviews from public,anon,authenticated;
grant select,insert,update on table private.store_security_event_reviews to service_role;

create or replace function public.set_store_security_event_review(
  p_source_type text,p_source_event_id text,p_status text,p_note text,p_admin_user_id uuid
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_updated timestamptz;
begin
  if p_source_type not in ('threat','endpoint') or p_status not in ('open','acknowledged','resolved')
     or p_admin_user_id is null or p_source_event_id is null or length(p_source_event_id)>80 then
    raise exception 'INVALID_SECURITY_EVENT_REVIEW' using errcode='22023';
  end if;
  if p_source_type='threat' and p_source_event_id !~ '^[0-9]{1,20}$' then
    raise exception 'INVALID_SECURITY_EVENT_ID' using errcode='22023';
  end if;
  if p_source_type='endpoint' and p_source_event_id !~ '^[0-9a-fA-F-]{36}$' then
    raise exception 'INVALID_SECURITY_EVENT_ID' using errcode='22023';
  end if;
  insert into private.store_security_event_reviews(source_type,source_event_id,status,note,updated_by,updated_at)
  values(p_source_type,p_source_event_id,p_status,nullif(left(coalesce(p_note,''),500),''),p_admin_user_id,now())
  on conflict(source_type,source_event_id) do update set
    status=excluded.status,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at
  returning updated_at into v_updated;
  return jsonb_build_object('source_type',p_source_type,'source_event_id',p_source_event_id,'status',p_status,'updated_at',v_updated);
end;
$$;
revoke all on function public.set_store_security_event_review(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.set_store_security_event_review(text,text,text,text,uuid) to service_role;

create or replace function public.get_store_security_overview(p_limit integer default 50)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_events jsonb; v_endpoint_events jsonb; v_blocks jsonb; v_trend jsonb;
  v_event_count bigint; v_endpoint_count bigint; v_block_count bigint;
  v_emergency boolean; v_updated timestamptz; v_level text;
begin
  if p_limit is null or p_limit<1 or p_limit>100 then raise exception 'INVALID_LIMIT' using errcode='22023'; end if;
  select emergency_mode,updated_at into v_emergency,v_updated from private.store_security_settings where singleton=true;
  v_emergency:=coalesce(v_emergency,false);
  select count(*) into v_event_count from private.store_security_threat_events where occurred_at>now()-interval '24 hours';
  select count(*) into v_endpoint_count from private.store_security_endpoint_events where occurred_at>now()-interval '24 hours';
  select count(*) into v_block_count from private.store_security_ip_blocks where blocked_until>now();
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
  select coalesce(jsonb_agg(to_jsonb(b) order by b.blocked_until desc),'[]'::jsonb) into v_blocks from (
    select fingerprint_hash,strike_count,blocked_until,reason_code,updated_at
    from private.store_security_ip_blocks where blocked_until>now() order by blocked_until desc limit p_limit
  ) b;

  select coalesce(jsonb_agg(jsonb_build_object('hour',h.hour_start,'threat_count',coalesce(t.event_count,0),
    'endpoint_count',coalesce(e.event_count,0)) order by h.hour_start),'[]'::jsonb) into v_trend
  from generate_series(date_trunc('hour',now())-interval '23 hours',date_trunc('hour',now()),interval '1 hour') h(hour_start)
  left join (select date_trunc('hour',occurred_at) bucket,count(*) event_count from private.store_security_threat_events
    where occurred_at>=date_trunc('hour',now())-interval '23 hours' group by 1) t on t.bucket=h.hour_start
  left join (select date_trunc('hour',occurred_at) bucket,count(*) event_count from private.store_security_endpoint_events
    where occurred_at>=date_trunc('hour',now())-interval '23 hours' group by 1) e on e.bucket=h.hour_start;

  return jsonb_build_object('events_24h',v_event_count,'endpoint_events_24h',v_endpoint_count,'active_blocks',v_block_count,
    'events',v_events,'endpoint_events',v_endpoint_events,'blocks',v_blocks,'emergency_mode',v_emergency,
    'emergency_updated_at',v_updated,'alert_level',v_level,'trend_24h',v_trend,'generated_at',now());
end;
$function$;
revoke all on function public.get_store_security_overview(integer) from public,anon,authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;
