-- Cover all foreign keys flagged by the Supabase performance advisor.
-- Partial indexes keep nullable audit/user columns compact.
CREATE INDEX IF NOT EXISTS idx_store_developer_source_files_uploaded_by_fk ON public.store_developer_source_files (uploaded_by) WHERE uploaded_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_licenses_revoked_by_fk ON public.store_licenses (revoked_by) WHERE revoked_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_licenses_user_id_fk ON public.store_licenses (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_maintenance_payments_reviewed_by_fk ON public.store_maintenance_payments (reviewed_by) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_maintenance_payments_user_id_fk ON public.store_maintenance_payments (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_merchant_products_product_id_fk ON public.store_merchant_products (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_merchants_banned_by_fk ON public.store_merchants (banned_by) WHERE banned_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_merchants_reviewed_by_fk ON public.store_merchants (reviewed_by) WHERE reviewed_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_orders_user_id_fk ON public.store_orders (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_product_files_deleted_by_fk ON public.store_product_files (deleted_by) WHERE deleted_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_product_files_merchant_id_fk ON public.store_product_files (merchant_id) WHERE merchant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_product_files_uploaded_by_fk ON public.store_product_files (uploaded_by) WHERE uploaded_by IS NOT NULL;
