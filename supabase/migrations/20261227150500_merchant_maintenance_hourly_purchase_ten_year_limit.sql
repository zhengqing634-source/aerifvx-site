ALTER TABLE public.store_maintenance_payments
  ADD COLUMN IF NOT EXISTS requested_hours integer;

ALTER TABLE public.store_maintenance_payments
  DROP CONSTRAINT IF EXISTS store_maintenance_payments_requested_days_check;
ALTER TABLE public.store_maintenance_payments
  ADD CONSTRAINT store_maintenance_payments_requested_days_check
  CHECK (requested_days BETWEEN 1 AND 3650);

ALTER TABLE public.store_maintenance_payments
  DROP CONSTRAINT IF EXISTS store_maintenance_payments_amount_cents_check;
ALTER TABLE public.store_maintenance_payments
  ADD CONSTRAINT store_maintenance_payments_amount_cents_check
  CHECK (
    (requested_hours IS NULL AND amount_cents = 250 AND requested_days = 1)
    OR (
      requested_hours BETWEEN 1 AND 87600
      AND requested_days = ((requested_hours + 23) / 24)
      AND amount_cents = ((requested_hours::bigint * 645 + 12) / 24)::integer
    )
  );

ALTER TABLE private.store_maintenance_grants
  DROP CONSTRAINT IF EXISTS store_maintenance_grants_granted_seconds_check;
ALTER TABLE private.store_maintenance_grants
  ADD CONSTRAINT store_maintenance_grants_granted_seconds_check
  CHECK (granted_seconds > 0 AND granted_seconds <= 315360000);

CREATE OR REPLACE FUNCTION public.admin_confirm_merchant_maintenance_payment(p_payment_id uuid,p_reviewed_by uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE payment_row public.store_maintenance_payments%rowtype; merchant_row public.store_merchants%rowtype;
 v_seconds bigint; v_days integer; base_time timestamptz; grant_start timestamptz; new_expiry timestamptz;
BEGIN
 SELECT * INTO payment_row FROM public.store_maintenance_payments WHERE id=p_payment_id FOR UPDATE;
 IF NOT FOUND OR payment_row.status<>'pending' THEN RAISE EXCEPTION '维护费申请不存在或已处理'; END IF;
 IF payment_row.requested_hours IS NOT NULL THEN
  IF payment_row.requested_hours<1 OR payment_row.requested_hours>87600
   OR payment_row.requested_days<>((payment_row.requested_hours+23)/24)
   OR payment_row.amount_cents<>((payment_row.requested_hours::bigint*645+12)/24)::integer
  THEN RAISE EXCEPTION '维护费金额与购买小时数不匹配'; END IF;
  v_seconds:=payment_row.requested_hours::bigint*3600; v_days:=payment_row.requested_days;
 ELSE
  v_days:=payment_row.requested_days;
  IF v_days IS NULL OR v_days<1 OR v_days>365 OR NOT ((payment_row.amount_cents=250 AND v_days=1) OR payment_row.amount_cents=v_days*645)
  THEN RAISE EXCEPTION '旧版维护费申请金额与购买天数不匹配'; END IF;
  v_seconds:=v_days::bigint*86400;
 END IF;
 SELECT * INTO merchant_row FROM public.store_merchants WHERE id=payment_row.merchant_id FOR UPDATE;
 IF NOT FOUND OR merchant_row.status<>'approved' THEN RAISE EXCEPTION '商家未通过入驻审核，不能激活服务器'; END IF;
 base_time:=greatest(coalesce(merchant_row.server_expires_at,now()),now()); grant_start:=base_time;
 new_expiry:=base_time+make_interval(secs=>v_seconds::double precision);
 UPDATE public.store_merchants SET server_enabled=true,server_expires_at=new_expiry,server_suspended_at=null,server_fee_cents=645,updated_at=now() WHERE id=merchant_row.id;
 INSERT INTO private.store_maintenance_grants(merchant_id,grant_source,granted_seconds,starts_at,expires_at,amount_cents,payment_id,created_by,note)
 VALUES(merchant_row.id,'self_purchase',v_seconds,grant_start,new_expiry,payment_row.amount_cents,payment_row.id,p_reviewed_by,
 CASE WHEN payment_row.requested_hours IS NOT NULL THEN 'Merchant self-purchased maintenance time ('||payment_row.requested_hours||' hours)'
 ELSE 'Legacy merchant self-purchased maintenance time ('||v_days||' days)' END);
 UPDATE public.store_maintenance_payments SET status='approved',reviewed_at=now(),reviewed_by=p_reviewed_by WHERE id=p_payment_id;
 RETURN jsonb_build_object('payment_id',p_payment_id,'merchant_id',merchant_row.id,'requested_hours',payment_row.requested_hours,'requested_days',v_days,'granted_seconds',v_seconds,'server_enabled',true,'server_expires_at',new_expiry);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_confirm_merchant_maintenance_payment(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_merchant_maintenance_payment(uuid,uuid) TO service_role;
