CREATE OR REPLACE FUNCTION private.can_upload_merchant_storage_object(p_object_name text, p_bucket_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_parts text[];
BEGIN
  IF v_user_id IS NULL OR p_object_name IS NULL OR p_bucket_id IS NULL THEN
    RETURN false;
  END IF;

  v_parts := string_to_array(p_object_name, '/');
  IF cardinality(v_parts) < 2
     OR array_position(v_parts, '') IS NOT NULL
     OR array_position(v_parts, '.') IS NOT NULL
     OR array_position(v_parts, '..') IS NOT NULL
     OR v_parts[1] <> v_user_id::text THEN
    RETURN false;
  END IF;

  -- Developer uploads are restricted to the confirmed first-party administrator.
  -- The browser still uses its user JWT; no service-role key is exposed to the client.
  IF p_bucket_id = 'store-project-files'
     AND cardinality(v_parts) = 3
     AND v_parts[2] IN ('developer', 'developer-source')
     AND v_parts[3] ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,180}$'
     AND EXISTS (
       SELECT 1
       FROM auth.users AS u
       WHERE u.id = v_user_id
         AND lower(u.email) = 'zhengqing634@gmail.com'
         AND u.email_confirmed_at IS NOT NULL
     ) THEN
    RETURN true;
  END IF;

  -- Merchant uploads retain their existing ownership, approval and service checks.
  RETURN EXISTS (
    SELECT 1
    FROM public.store_merchants AS m
    WHERE m.user_id = v_user_id
      AND m.status IN ('pending', 'approved')
      AND m.banned_at IS NULL
      AND (
        (
          p_bucket_id = 'store-project-files'
          AND m.status = 'approved'
          AND cardinality(v_parts) >= 4
          AND v_parts[2] = 'merchant'
          AND v_parts[3] = m.id::text
          AND m.server_enabled = true
          AND m.server_expires_at > now()
        )
        OR
        (
          p_bucket_id = 'merchant-product-images'
          AND cardinality(v_parts) >= 4
          AND v_parts[2] = 'merchant'
          AND v_parts[3] = m.id::text
        )
        OR
        (
          p_bucket_id = 'merchant-payment-qrs'
          AND cardinality(v_parts) = 2
        )
      )
  );
END;
$function$;