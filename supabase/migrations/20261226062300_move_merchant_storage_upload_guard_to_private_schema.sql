-- Keep the Storage upload gate out of the exposed public API schema.
-- Authenticated users may invoke it only as part of Storage RLS policy evaluation.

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

  RETURN EXISTS (
    SELECT 1
    FROM public.store_merchants AS m
    WHERE m.user_id = v_user_id
      AND m.status = 'approved'
      AND m.banned_at IS NULL
      AND (
        (
          p_bucket_id = 'store-project-files'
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

GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON FUNCTION private.can_upload_merchant_storage_object(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_upload_merchant_storage_object(text, text) TO authenticated;

DROP POLICY IF EXISTS store_project_files_upload_own_prefix ON storage.objects;
CREATE POLICY store_project_files_upload_own_prefix
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'store-project-files'
  AND private.can_upload_merchant_storage_object(name, bucket_id)
);

DROP POLICY IF EXISTS "Merchants upload their own product images" ON storage.objects;
CREATE POLICY "Merchants upload their own product images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'merchant-product-images'
  AND private.can_upload_merchant_storage_object(name, bucket_id)
);

DROP POLICY IF EXISTS merchant_qr_upload_own_folder ON storage.objects;
CREATE POLICY merchant_qr_upload_own_folder
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'merchant-payment-qrs'
  AND private.can_upload_merchant_storage_object(name, bucket_id)
);

REVOKE ALL ON FUNCTION public.can_upload_merchant_storage_object(text, text) FROM PUBLIC, anon, authenticated;
DROP FUNCTION public.can_upload_merchant_storage_object(text, text);
