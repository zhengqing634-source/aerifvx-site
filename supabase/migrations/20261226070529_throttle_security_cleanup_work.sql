-- Keep cleanup work out of the hot path during traffic spikes.
CREATE TABLE IF NOT EXISTS private.store_security_maintenance_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  last_cleanup_at timestamptz NOT NULL DEFAULT 'epoch'::timestamptz
);
INSERT INTO private.store_security_maintenance_state(singleton,last_cleanup_at)
VALUES (true,'epoch'::timestamptz) ON CONFLICT(singleton) DO NOTHING;
ALTER TABLE private.store_security_maintenance_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.store_security_maintenance_state FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON private.store_security_maintenance_state TO service_role;

CREATE OR REPLACE FUNCTION public.maybe_cleanup_store_security_data()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' SET statement_timeout TO '5s'
AS $function$
DECLARE v_cleanup boolean := false; v_deleted integer := 0; v_total integer := 0;
BEGIN
  IF NOT pg_try_advisory_xact_lock(20261224,1100) THEN
    RETURN jsonb_build_object('cleaned',false,'reason','cleanup_lock_busy');
  END IF;
  UPDATE private.store_security_maintenance_state SET last_cleanup_at=now()
    WHERE singleton=true AND last_cleanup_at < now()-interval '15 minutes'
    RETURNING true INTO v_cleanup;
  IF NOT coalesce(v_cleanup,false) THEN
    RETURN jsonb_build_object('cleaned',false,'reason','not_due');
  END IF;
  WITH doomed AS (SELECT ctid FROM public.store_activation_rate_limits WHERE window_start < now()-interval '2 days' LIMIT 1000)
  DELETE FROM public.store_activation_rate_limits t USING doomed d WHERE t.ctid=d.ctid;
  GET DIAGNOSTICS v_deleted=ROW_COUNT; v_total:=v_total+v_deleted;
  WITH doomed AS (SELECT ctid FROM private.store_security_ip_blocks WHERE is_permanent=false AND blocked_until < now()-interval '7 days' LIMIT 1000)
  DELETE FROM private.store_security_ip_blocks t USING doomed d WHERE t.ctid=d.ctid;
  GET DIAGNOSTICS v_deleted=ROW_COUNT; v_total:=v_total+v_deleted;
  WITH doomed AS (SELECT ctid FROM private.store_security_threat_events WHERE occurred_at < now()-interval '30 days' LIMIT 1000)
  DELETE FROM private.store_security_threat_events t USING doomed d WHERE t.ctid=d.ctid;
  GET DIAGNOSTICS v_deleted=ROW_COUNT; v_total:=v_total+v_deleted;
  WITH doomed AS (SELECT ctid FROM private.store_security_endpoint_events WHERE occurred_at < now()-interval '30 days' LIMIT 1000)
  DELETE FROM private.store_security_endpoint_events t USING doomed d WHERE t.ctid=d.ctid;
  GET DIAGNOSTICS v_deleted=ROW_COUNT; v_total:=v_total+v_deleted;
  RETURN jsonb_build_object('cleaned',true,'deleted_rows',v_total);
END;
$function$;
REVOKE ALL ON FUNCTION public.maybe_cleanup_store_security_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.maybe_cleanup_store_security_data() TO service_role;

-- Replace the previous rate-limit function while retaining its thresholds and progressive block logic.
CREATE OR REPLACE FUNCTION public.consume_activation_rate_limit(p_ip_fingerprint text,p_key_fingerprint text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' SET statement_timeout TO '5s'
AS $function$
DECLARE
  v_window timestamptz:=date_trunc('minute',now()); v_now timestamptz:=clock_timestamp();
  v_ip_count integer; v_key_count integer; v_blocked_until timestamptz;
  v_strike_count integer; v_permanent boolean:=false; v_retry integer;
  v_emergency boolean:=false; v_ip_limit integer:=60; v_key_limit integer:=10;
BEGIN
  IF p_ip_fingerprint !~ '^[a-f0-9]{64}$' OR p_key_fingerprint !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'invalid rate limit fingerprint'; END IF;
  PERFORM public.maybe_cleanup_store_security_data();
  SELECT emergency_mode INTO v_emergency FROM private.store_security_settings WHERE singleton=true;
  IF coalesce(v_emergency,false) THEN v_ip_limit:=40; v_key_limit:=6; END IF;
  SELECT blocked_until,is_permanent INTO v_blocked_until,v_permanent FROM private.store_security_ip_blocks
    WHERE fingerprint_hash=p_ip_fingerprint AND (is_permanent OR blocked_until>v_now);
  IF FOUND THEN
    v_retry:=CASE WHEN v_permanent THEN 2147483647 ELSE greatest(1,ceil(extract(epoch FROM (v_blocked_until-v_now)))::integer) END;
    RETURN jsonb_build_object('allowed',false,'ip_blocked',true,'is_permanent',v_permanent,'retry_after_seconds',v_retry,
      'reason_code',CASE WHEN v_permanent THEN 'PERMANENT_IP_BLACKLIST' ELSE 'TEMPORARY_IP_BLOCK' END,
      'key_count',0,'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false));
  END IF;
  INSERT INTO public.store_activation_rate_limits(bucket_hash,window_start,request_count,updated_at)
    VALUES(p_ip_fingerprint,v_window,1,v_now)
    ON CONFLICT(bucket_hash,window_start) DO UPDATE SET request_count=public.store_activation_rate_limits.request_count+1,updated_at=v_now
    RETURNING request_count INTO v_ip_count;
  INSERT INTO public.store_activation_rate_limits(bucket_hash,window_start,request_count,updated_at)
    VALUES(p_key_fingerprint,v_window,1,v_now)
    ON CONFLICT(bucket_hash,window_start) DO UPDATE SET request_count=public.store_activation_rate_limits.request_count+1,updated_at=v_now
    RETURNING request_count INTO v_key_count;
  IF v_ip_count>v_ip_limit THEN
    INSERT INTO private.store_security_ip_blocks(fingerprint_hash,strike_count,blocked_until,last_trigger_window,reason_code,updated_at,is_permanent)
      VALUES(p_ip_fingerprint,1,v_now+interval '5 minutes',v_window,'rate_limit_exceeded',v_now,false)
    ON CONFLICT(fingerprint_hash) DO UPDATE SET
      strike_count=CASE WHEN private.store_security_ip_blocks.last_trigger_window IS DISTINCT FROM excluded.last_trigger_window THEN least(private.store_security_ip_blocks.strike_count+1,10) ELSE private.store_security_ip_blocks.strike_count END,
      is_permanent=private.store_security_ip_blocks.is_permanent OR (private.store_security_ip_blocks.last_trigger_window IS DISTINCT FROM excluded.last_trigger_window AND private.store_security_ip_blocks.strike_count+1>=3),
      blocked_until=CASE WHEN private.store_security_ip_blocks.is_permanent THEN private.store_security_ip_blocks.blocked_until
        WHEN private.store_security_ip_blocks.last_trigger_window IS DISTINCT FROM excluded.last_trigger_window AND private.store_security_ip_blocks.strike_count+1>=3 THEN v_now+interval '100 years'
        WHEN private.store_security_ip_blocks.last_trigger_window IS DISTINCT FROM excluded.last_trigger_window THEN v_now+CASE WHEN private.store_security_ip_blocks.strike_count+1<=1 THEN interval '5 minutes' WHEN private.store_security_ip_blocks.strike_count+1=2 THEN interval '15 minutes' ELSE interval '1 hour' END
        ELSE greatest(private.store_security_ip_blocks.blocked_until,excluded.blocked_until) END,
      reason_code=CASE WHEN private.store_security_ip_blocks.is_permanent OR (private.store_security_ip_blocks.last_trigger_window IS DISTINCT FROM excluded.last_trigger_window AND private.store_security_ip_blocks.strike_count+1>=3) THEN 'automatic_blacklist' ELSE excluded.reason_code END,
      last_trigger_window=excluded.last_trigger_window,updated_at=v_now
    RETURNING strike_count,blocked_until,is_permanent INTO v_strike_count,v_blocked_until,v_permanent;
    INSERT INTO private.store_security_threat_events(fingerprint_hash,window_start,event_type,strike_count,blocked_until,request_count,details)
      VALUES(p_ip_fingerprint,v_window,'ip_rate_limit_block',v_strike_count,v_blocked_until,v_ip_count,
        jsonb_build_object('ip_limit_per_minute',v_ip_limit,'key_count',v_key_count,'key_limit_per_minute',v_key_limit,'emergency_mode',coalesce(v_emergency,false),'automatic_blacklist',v_permanent))
      ON CONFLICT(fingerprint_hash,window_start,event_type) DO NOTHING;
    v_retry:=CASE WHEN v_permanent THEN 2147483647 ELSE greatest(1,ceil(extract(epoch FROM (v_blocked_until-v_now)))::integer) END;
    RETURN jsonb_build_object('allowed',false,'ip_blocked',true,'is_permanent',v_permanent,'ip_count',v_ip_count,'key_count',v_key_count,
      'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false),'retry_after_seconds',v_retry,
      'reason_code',CASE WHEN v_permanent THEN 'PERMANENT_IP_BLACKLIST' ELSE 'TEMPORARY_IP_BLOCK' END);
  END IF;
  RETURN jsonb_build_object('allowed',(v_key_count<=v_key_limit),'ip_count',v_ip_count,'key_count',v_key_count,
    'key_threshold',v_key_limit,'ip_limit',v_ip_limit,'emergency_mode',coalesce(v_emergency,false),'retry_after_seconds',60,'ip_blocked',false,
    'reason_code',CASE WHEN v_key_count>v_key_limit THEN 'RATE_LIMITED' ELSE null END);
END;
$function$;
REVOKE ALL ON FUNCTION public.consume_activation_rate_limit(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_activation_rate_limit(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.record_store_endpoint_rate_limit_event(p_fingerprint_hash text,p_endpoint_category text,p_request_count integer,p_threshold integer DEFAULT 10)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO '' SET statement_timeout TO '5s'
AS $function$
DECLARE v_window timestamptz:=date_trunc('minute',now());
BEGIN
  IF p_fingerprint_hash !~ '^[a-f0-9]{64}$' OR p_endpoint_category NOT IN ('activation_license','activation_project','store_order','merchant_portal','merchant_storefront')
    OR p_request_count IS NULL OR p_request_count<1 OR p_threshold IS NULL OR p_threshold<1 THEN RAISE EXCEPTION 'invalid endpoint rate-limit event'; END IF;
  PERFORM public.maybe_cleanup_store_security_data();
  INSERT INTO private.store_security_endpoint_events(window_start,fingerprint_hash,endpoint_category,request_count,threshold)
    VALUES(v_window,p_fingerprint_hash,p_endpoint_category,p_request_count,p_threshold)
    ON CONFLICT(fingerprint_hash,window_start,endpoint_category) DO UPDATE
      SET request_count=greatest(private.store_security_endpoint_events.request_count,excluded.request_count),occurred_at=now();
  RETURN jsonb_build_object('recorded',true);
END;
$function$;
REVOKE ALL ON FUNCTION public.record_store_endpoint_rate_limit_event(text,text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_endpoint_rate_limit_event(text,text,integer,integer) TO service_role;
