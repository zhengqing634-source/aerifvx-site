-- Keep legacy buyer and merchant device fingerprints in one shared four-account limit.
-- Callers pass both historical hash variants so existing bindings continue to count.
CREATE OR REPLACE FUNCTION public.bind_store_account_device_multi(
  p_device_hashes text[],
  p_user_id uuid,
  p_account_type text,
  p_device_model text DEFAULT ''::text,
  p_user_agent_hash text DEFAULT ''::text,
  p_ip_hash text DEFAULT ''::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_hash text;
  v_existing boolean;
  v_count integer;
BEGIN
  IF p_device_hashes IS NULL
     OR cardinality(p_device_hashes) <> 2
     OR p_device_hashes[1] IS NULL
     OR p_device_hashes[2] IS NULL
     OR p_device_hashes[1] = p_device_hashes[2]
     OR p_device_hashes[1] !~ '^[a-f0-9]{64}$'
     OR p_device_hashes[2] !~ '^[a-f0-9]{64}$'
     OR p_user_id IS NULL
     OR p_account_type IS NULL
     OR p_account_type NOT IN ('merchant', 'buyer')
     OR coalesce(p_device_model, '') <> left(coalesce(p_device_model, ''), 120)
     OR coalesce(p_user_agent_hash, '') !~ '^[a-f0-9]{64}$'
     OR coalesce(p_ip_hash, '') !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'invalid multi-device binding input' USING errcode = '22023';
  END IF;

  -- Lock both aliases in deterministic order to avoid cross-flow race conditions.
  FOR v_hash IN
    SELECT DISTINCT candidate
    FROM unnest(p_device_hashes) AS hashes(candidate)
    ORDER BY candidate
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(v_hash, 0));
  END LOOP;

  SELECT EXISTS (
    SELECT 1
    FROM private.store_account_device_bindings
    WHERE device_hash = ANY(p_device_hashes)
      AND user_id = p_user_id
  ) INTO v_existing;

  IF v_existing THEN
    UPDATE private.store_account_device_bindings
       SET last_seen_at = now(),
           device_model = left(coalesce(p_device_model, ''), 120),
           user_agent_hash = p_user_agent_hash,
           ip_hash = p_ip_hash
     WHERE device_hash = ANY(p_device_hashes)
       AND user_id = p_user_id;

    RETURN jsonb_build_object('allowed', true, 'existing', true);
  END IF;

  SELECT count(DISTINCT user_id)::integer
    INTO v_count
    FROM private.store_account_device_bindings
   WHERE device_hash = ANY(p_device_hashes);

  IF v_count >= 4 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'device_account_limit',
      'account_count', v_count
    );
  END IF;

  -- Preserve the caller's legacy primary hash; both aliases are checked on
  -- every subsequent registration/login, so old and new rows share one limit.
  INSERT INTO private.store_account_device_bindings (
    device_hash, user_id, account_type, device_model, user_agent_hash, ip_hash
  ) VALUES (
    p_device_hashes[1], p_user_id, p_account_type,
    left(coalesce(p_device_model, ''), 120), p_user_agent_hash, p_ip_hash
  );

  RETURN jsonb_build_object(
    'allowed', true,
    'existing', false,
    'account_count', v_count + 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.bind_store_account_device_multi(text[], uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bind_store_account_device_multi(text[], uuid, text, text, text, text) TO service_role;
