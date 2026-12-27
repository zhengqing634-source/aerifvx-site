ALTER TABLE public.store_maintenance_payments
  DROP CONSTRAINT IF EXISTS store_maintenance_payments_amount_cents_check;
ALTER TABLE public.store_maintenance_payments
  ADD COLUMN IF NOT EXISTS requested_days integer NOT NULL DEFAULT 1;
ALTER TABLE public.store_maintenance_payments
  ADD CONSTRAINT store_maintenance_payments_requested_days_check CHECK (requested_days BETWEEN 1 AND 365);
ALTER TABLE public.store_maintenance_payments
  ADD CONSTRAINT store_maintenance_payments_amount_cents_check
  CHECK ((amount_cents = 250 AND requested_days = 1) OR amount_cents = requested_days * 645);
ALTER TABLE public.store_merchants ALTER COLUMN server_fee_cents SET DEFAULT 645;
UPDATE public.store_merchants SET server_fee_cents = 645 WHERE server_fee_cents = 250;

CREATE TABLE IF NOT EXISTS private.store_maintenance_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.store_merchants(id) ON DELETE CASCADE,
  grant_source text NOT NULL CHECK (grant_source IN ('self_purchase','developer_gift','legacy')),
  granted_seconds bigint NOT NULL CHECK (granted_seconds > 0 AND granted_seconds <= 31536000),
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  amount_cents integer NOT NULL DEFAULT 0 CHECK (amount_cents >= 0),
  payment_id uuid UNIQUE REFERENCES public.store_maintenance_payments(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > starts_at)
);
CREATE INDEX IF NOT EXISTS store_maintenance_grants_merchant_expiry_idx ON private.store_maintenance_grants(merchant_id, expires_at);
ALTER TABLE private.store_maintenance_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.store_maintenance_grants FROM anon, authenticated;
GRANT ALL ON private.store_maintenance_grants TO service_role;

INSERT INTO private.store_maintenance_grants(merchant_id,grant_source,granted_seconds,starts_at,expires_at,amount_cents,note)
SELECT m.id,'legacy',greatest(1,ceil(extract(epoch FROM (m.server_expires_at-now())))::bigint),now(),m.server_expires_at,0,
'Migration carry-forward of previously purchased or gifted maintenance time'
FROM public.store_merchants m
WHERE m.server_enabled=true AND m.server_expires_at>now()
AND NOT EXISTS(SELECT 1 FROM private.store_maintenance_grants g WHERE g.merchant_id=m.id AND g.grant_source='legacy');

CREATE OR REPLACE FUNCTION public.get_merchant_maintenance_breakdown(p_merchant_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' STABLE
AS $function$
SELECT jsonb_build_object(
 'self_purchase_seconds',coalesce(sum(greatest(0,extract(epoch FROM (g.expires_at-greatest(now(),g.starts_at))))) FILTER(WHERE g.grant_source='self_purchase'),0),
 'developer_gift_seconds',coalesce(sum(greatest(0,extract(epoch FROM (g.expires_at-greatest(now(),g.starts_at))))) FILTER(WHERE g.grant_source='developer_gift'),0),
 'legacy_seconds',coalesce(sum(greatest(0,extract(epoch FROM (g.expires_at-greatest(now(),g.starts_at))))) FILTER(WHERE g.grant_source='legacy'),0),
 'total_seconds',coalesce(sum(greatest(0,extract(epoch FROM (g.expires_at-greatest(now(),g.starts_at))))),0),
 'grants',coalesce(jsonb_agg(jsonb_build_object('id',g.id,'source',g.grant_source,'granted_seconds',g.granted_seconds,
 'remaining_seconds',greatest(0,extract(epoch FROM (g.expires_at-greatest(now(),g.starts_at)))),
 'starts_at',g.starts_at,'expires_at',g.expires_at,'amount_cents',g.amount_cents,'created_at',g.created_at,'note',g.note)
 ORDER BY g.created_at DESC) FILTER(WHERE g.id IS NOT NULL),'[]'::jsonb))
FROM private.store_maintenance_grants g WHERE g.merchant_id=p_merchant_id;
$function$;
REVOKE ALL ON FUNCTION public.get_merchant_maintenance_breakdown(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_merchant_maintenance_breakdown(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_confirm_merchant_maintenance_payment(p_payment_id uuid,p_reviewed_by uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE payment_row public.store_maintenance_payments%rowtype; merchant_row public.store_merchants%rowtype;
 v_days integer; base_time timestamptz; grant_start timestamptz; new_expiry timestamptz;
BEGIN
 SELECT * INTO payment_row FROM public.store_maintenance_payments WHERE id=p_payment_id FOR UPDATE;
 IF NOT FOUND OR payment_row.status<>'pending' THEN RAISE EXCEPTION '维护费申请不存在或已处理'; END IF;
 v_days:=payment_row.requested_days;
 IF v_days IS NULL OR v_days<1 OR v_days>365 OR NOT ((payment_row.amount_cents=250 AND v_days=1) OR payment_row.amount_cents=v_days*645)
 THEN RAISE EXCEPTION '维护费金额与购买天数不匹配'; END IF;
 SELECT * INTO merchant_row FROM public.store_merchants WHERE id=payment_row.merchant_id FOR UPDATE;
 IF NOT FOUND OR merchant_row.status<>'approved' THEN RAISE EXCEPTION '商家未通过入驻审核，不能激活服务器'; END IF;
 base_time:=greatest(coalesce(merchant_row.server_expires_at,now()),now()); grant_start:=base_time;
 new_expiry:=base_time+make_interval(days=>v_days);
 UPDATE public.store_merchants SET server_enabled=true,server_expires_at=new_expiry,server_suspended_at=null,server_fee_cents=645,updated_at=now() WHERE id=merchant_row.id;
 INSERT INTO private.store_maintenance_grants(merchant_id,grant_source,granted_seconds,starts_at,expires_at,amount_cents,payment_id,created_by,note)
 VALUES(merchant_row.id,'self_purchase',v_days::bigint*86400,grant_start,new_expiry,payment_row.amount_cents,payment_row.id,p_reviewed_by,'Merchant self-purchased maintenance time');
 UPDATE public.store_maintenance_payments SET status='approved',reviewed_at=now(),reviewed_by=p_reviewed_by WHERE id=p_payment_id;
 RETURN jsonb_build_object('payment_id',p_payment_id,'merchant_id',merchant_row.id,'requested_days',v_days,'server_enabled',true,'server_expires_at',new_expiry);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_confirm_merchant_maintenance_payment(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_merchant_maintenance_payment(uuid,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_gift_merchant_maintenance(p_merchant_id uuid,p_days integer,p_reviewed_by uuid,p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE merchant_row public.store_merchants%rowtype; base_time timestamptz; new_expiry timestamptz;
BEGIN
 IF p_merchant_id IS NULL OR p_reviewed_by IS NULL OR p_days IS NULL OR p_days<1 OR p_days>365 THEN RAISE EXCEPTION '赠送商家或维护天数无效（1–365天）'; END IF;
 SELECT * INTO merchant_row FROM public.store_merchants WHERE id=p_merchant_id FOR UPDATE;
 IF NOT FOUND OR merchant_row.status<>'approved' THEN RAISE EXCEPTION '商家不存在或尚未通过入驻审核'; END IF;
 base_time:=greatest(coalesce(merchant_row.server_expires_at,now()),now()); new_expiry:=base_time+make_interval(days=>p_days);
 UPDATE public.store_merchants SET server_enabled=true,server_expires_at=new_expiry,server_suspended_at=null,updated_at=now() WHERE id=merchant_row.id;
 INSERT INTO private.store_maintenance_grants(merchant_id,grant_source,granted_seconds,starts_at,expires_at,amount_cents,created_by,note)
 VALUES(merchant_row.id,'developer_gift',p_days::bigint*86400,base_time,new_expiry,0,p_reviewed_by,left(coalesce(nullif(trim(p_note),''),'开发商赠送服务器维护时间'),300));
 RETURN jsonb_build_object('merchant_id',merchant_row.id,'gifted_days',p_days,'server_enabled',true,'server_expires_at',new_expiry);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_gift_merchant_maintenance(uuid,integer,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_gift_merchant_maintenance(uuid,integer,uuid,text) TO service_role;
