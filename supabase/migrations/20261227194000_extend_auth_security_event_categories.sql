-- Extend the endpoint-event table constraint as well as its validating RPC.
-- Keep the existing event categories and add the authentication event types.
ALTER TABLE private.store_security_endpoint_events
  DROP CONSTRAINT IF EXISTS store_security_endpoint_events_endpoint_category_check;

ALTER TABLE private.store_security_endpoint_events
  ADD CONSTRAINT store_security_endpoint_events_endpoint_category_check
  CHECK (endpoint_category = ANY (ARRAY[
    'activation_license',
    'activation_project',
    'store_order',
    'merchant_portal',
    'merchant_storefront',
    'auth_login',
    'auth_registration',
    'auth_recovery'
  ]::text[]));

-- Extend security event categories so authentication throttling is auditable
-- through the existing private security event review workflow.
CREATE OR REPLACE FUNCTION public.record_store_endpoint_rate_limit_event(
  p_fingerprint_hash text,
  p_endpoint_category text,
  p_request_count integer,
  p_threshold integer DEFAULT 10
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET statement_timeout TO '5s'
AS $function$
DECLARE
  v_window timestamptz := date_trunc('minute', now());
BEGIN
  IF p_fingerprint_hash !~ '^[a-f0-9]{64}$'
    OR p_endpoint_category NOT IN (
      'activation_license',
      'activation_project',
      'store_order',
      'merchant_portal',
      'merchant_storefront',
      'auth_login',
      'auth_registration',
      'auth_recovery'
    )
    OR p_request_count IS NULL OR p_request_count < 1
    OR p_threshold IS NULL OR p_threshold < 1
  THEN
    RAISE EXCEPTION 'invalid endpoint rate-limit event';
  END IF;

  PERFORM public.maybe_cleanup_store_security_data();

  INSERT INTO private.store_security_endpoint_events(
    window_start, fingerprint_hash, endpoint_category, request_count, threshold
  )
  VALUES(v_window, p_fingerprint_hash, p_endpoint_category, p_request_count, p_threshold)
  ON CONFLICT(fingerprint_hash, window_start, endpoint_category)
  DO UPDATE SET
    request_count = greatest(private.store_security_endpoint_events.request_count, excluded.request_count),
    occurred_at = now();

  RETURN jsonb_build_object('recorded', true);
END;
$function$;
