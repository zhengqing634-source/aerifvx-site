-- Only the work queue excludes handled events. Historical security counts still use all events.
CREATE OR REPLACE FUNCTION public.get_store_security_overview(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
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
    where coalesce(r.status,'open')='open'
    order by t.occurred_at desc, t.id limit p_limit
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
revoke execute on function public.get_store_security_overview(integer) from public, anon, authenticated;
grant execute on function public.get_store_security_overview(integer) to service_role;

-- The authenticated developer edge function supplies the actor and an explicit, bounded
-- snapshot. A changed row cannot be approved using stale payment details. The single-order
-- RPC remains responsible for delivery and issuance. No key material is returned here.
create or replace function public.admin_process_store_batch(
  p_actor uuid, p_operation text, p_items jsonb, p_reason text default null
) returns jsonb language plpgsql security invoker set search_path='' as $batch$
declare
  item jsonb;
  item_id uuid;
  product text;
  expiry timestamptz;
  done uuid[] := '{}';
  failed uuid[] := '{}';
  reason text := left(btrim(p_reason),500);
begin
  if p_actor is null or p_operation is null or p_operation not in ('approve','revoke','acknowledge')
     or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 50
     or (p_operation='revoke' and coalesce(length(reason),0)<3) then
    raise exception 'INVALID_BATCH' using errcode='22023';
  end if;
  if (select count(distinct (value->>'id')::uuid) from jsonb_array_elements(p_items)) <> jsonb_array_length(p_items) then
    raise exception 'INVALID_BATCH_IDS' using errcode='22023';
  end if;
  -- Lock in a deterministic order. A failed item rolls back independently.
  for item in select value from jsonb_array_elements(p_items) order by value->>'id' loop
    item_id := (item->>'id')::uuid;
    perform public.write_store_security_audit_event('admin',p_actor,
      case p_operation when 'approve' then 'confirm_paid' when 'revoke' then 'revoke_license' else 'set_security_event_review' end,
      case p_operation when 'approve' then 'order' when 'revoke' then 'license' else 'endpoint' end,
      item_id::text,jsonb_build_object('batch',true));
    begin
      if p_operation='approve' then
        select o.product_id into strict product from public.store_orders o
          where o.id=item_id and o.archived_at is null and o.payment_status='pending'
            and o.payment_review_status='pending' and btrim(o.payment_reference)<>''
            and o.payment_reference=item->>'payment_reference' and o.product_id=item->>'product_id'
            and o.amount_cents=(item->>'amount_cents')::bigint
          for update nowait;
        expiry := (item->>'expires_at')::timestamptz;
        if product in ('zzz_season','genshin_season','yihuan_version','silvercity_version') then
          if expiry is null or not isfinite(expiry) or expiry<=clock_timestamp() then raise exception 'INVALID_EXPIRY'; end if;
        elsif expiry is not null then
          raise exception 'UNEXPECTED_EXPIRY';
        end if;
        perform public.admin_confirm_store_order(item_id,expiry);
      elsif p_operation='revoke' then
        update public.store_licenses set status='revoked', revoked_at=now(), revoked_by=p_actor,
          revocation_reason=reason, revoked_by_type='developer'
          where id=item_id and status='active' and expires_at>clock_timestamp();
        if not found then raise exception 'LICENSE_CHANGED'; end if;
      else
        insert into private.store_security_event_reviews as r(source_type,source_event_id,status,updated_by,updated_at)
          select 'endpoint',e.id::text,'acknowledged',p_actor,now()
          from private.store_security_endpoint_events e where e.id=item_id
          on conflict(source_type,source_event_id) do update set
            status=excluded.status,updated_by=excluded.updated_by,updated_at=excluded.updated_at
          where r.status='open';
        if not found then raise exception 'EVENT_CHANGED'; end if;
      end if;
      done := array_append(done,item_id);
    exception when others then
      failed := array_append(failed,item_id);
    end;
  end loop;
  return jsonb_build_object('processed_ids',done,'failed_ids',failed);
end;
$batch$;
revoke all on function public.admin_process_store_batch(uuid,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.admin_process_store_batch(uuid,text,jsonb,text) to service_role;

-- A buyer can still submit a real payment reference from an open checkout
-- after the operator cleared its unsubmitted card. Return only that new review
-- to the active queue; refreshing old data alone never undoes an archive.
create or replace function private.requeue_submitted_store_order()
returns trigger language plpgsql security invoker set search_path='' as $requeue$
begin
  new.archived_at := null;
  new.archived_by := null;
  return new;
end;
$requeue$;
revoke all on function private.requeue_submitted_store_order() from public, anon, authenticated, service_role;
create or replace trigger requeue_submitted_store_order
before update of payment_review_status on public.store_orders
for each row when (
  old.archived_at is not null and old.payment_review_status='not_submitted'
  and new.payment_status='pending' and new.payment_review_status='pending'
  and nullif(btrim(new.payment_reference),'') is not null
) execute function private.requeue_submitted_store_order();

-- Each order has at most one license (unique order_id, ON DELETE RESTRICT).
-- Lock both rows and delete their exact dependents in the same transaction, even for
-- archived or revoked licenses. No tombstone, payment reference or business copy is kept.
create or replace function private.purge_expired_store_orders()
returns integer language plpgsql security invoker set search_path='' as $purge$
declare
  row_to_remove record;
  removed integer := 0;
begin
  for row_to_remove in
    select o.id order_id,l.id license_id
    from public.store_orders o join public.store_licenses l on l.order_id=o.id
    where l.expires_at<=statement_timestamp()
    order by l.expires_at,l.id limit 500 for update of o,l skip locked
  loop
    -- License key read audits cascade on license deletion.
    delete from public.store_licenses where id=row_to_remove.license_id
      and order_id=row_to_remove.order_id and expires_at<=statement_timestamp();
    if not found then continue; end if;
    delete from private.store_security_audit_events
      where (target_type='order' and target_id=row_to_remove.order_id::text)
         or (target_type='license' and target_id=row_to_remove.license_id::text);
    delete from public.store_orders where id=row_to_remove.order_id;
    if not found then raise exception 'ORDER_PURGE_FAILED'; end if;
    removed := removed+1;
  end loop;
  return removed;
end;
$purge$;
revoke all on function private.purge_expired_store_orders() from public, anon, authenticated, service_role;
create extension if not exists pg_cron;
select cron.schedule('aerifvx-expired-store-orders','* * * * *',
  $job$select private.purge_expired_store_orders();$job$);
