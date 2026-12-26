create table if not exists private.store_merchant_login_failures (
  identity_hash text primary key check (identity_hash ~ '^[a-f0-9]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts between 0 and 5),
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table private.store_merchant_login_failures enable row level security;
revoke all on table private.store_merchant_login_failures from public, anon, authenticated;
grant select, insert, update, delete on table private.store_merchant_login_failures to service_role;

create or replace function public.check_store_merchant_login_lock(p_identity_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row private.store_merchant_login_failures%rowtype;
begin
 if auth.role() <> 'service_role' or p_identity_hash !~ '^[a-f0-9]{64}$' then
  raise exception 'not authorized';
 end if;
 select * into v_row from private.store_merchant_login_failures where identity_hash=p_identity_hash;
 if not found then return jsonb_build_object('allowed',true,'failed_attempts',0); end if;
 if v_row.locked_until is not null and v_row.locked_until > now() then
  return jsonb_build_object('allowed',false,'locked_until',v_row.locked_until,'retry_after_seconds',greatest(1,ceil(extract(epoch from (v_row.locked_until-now())))::int),'failed_attempts',v_row.failed_attempts);
 end if;
 if v_row.window_started_at < now()-interval '10 minutes' or (v_row.locked_until is not null and v_row.locked_until <= now()) then
  delete from private.store_merchant_login_failures where identity_hash=p_identity_hash;
  return jsonb_build_object('allowed',true,'failed_attempts',0);
 end if;
 return jsonb_build_object('allowed',true,'failed_attempts',v_row.failed_attempts);
end $$;
revoke all on function public.check_store_merchant_login_lock(text) from public, anon, authenticated;
grant execute on function public.check_store_merchant_login_lock(text) to service_role;

create or replace function public.record_store_merchant_login_result(p_identity_hash text,p_success boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row private.store_merchant_login_failures%rowtype;
begin
 if auth.role() <> 'service_role' or p_identity_hash !~ '^[a-f0-9]{64}$' then
  raise exception 'not authorized';
 end if;
 if p_success then
  delete from private.store_merchant_login_failures where identity_hash=p_identity_hash;
  return jsonb_build_object('success',true,'failed_attempts',0);
 end if;
 insert into private.store_merchant_login_failures(identity_hash,failed_attempts,window_started_at,updated_at)
 values(p_identity_hash,1,now(),now())
 on conflict(identity_hash) do update set
 failed_attempts=case when private.store_merchant_login_failures.window_started_at < now()-interval '10 minutes' or (private.store_merchant_login_failures.locked_until is not null and private.store_merchant_login_failures.locked_until <= now()) then 1 else least(5,private.store_merchant_login_failures.failed_attempts+1) end,
 window_started_at=case when private.store_merchant_login_failures.window_started_at < now()-interval '10 minutes' or (private.store_merchant_login_failures.locked_until is not null and private.store_merchant_login_failures.locked_until <= now()) then now() else private.store_merchant_login_failures.window_started_at end,
 locked_until=case when (case when private.store_merchant_login_failures.window_started_at < now()-interval '10 minutes' or (private.store_merchant_login_failures.locked_until is not null and private.store_merchant_login_failures.locked_until <= now()) then 1 else least(5,private.store_merchant_login_failures.failed_attempts+1) end)>=5 then now()+interval '10 minutes' else null end,
 updated_at=now()
 returning * into v_row;
 return jsonb_build_object('success',false,'failed_attempts',v_row.failed_attempts,'locked',v_row.locked_until is not null and v_row.locked_until>now(),'locked_until',v_row.locked_until,'retry_after_seconds',case when v_row.locked_until>now() then greatest(1,ceil(extract(epoch from (v_row.locked_until-now())))::int) else 0 end);
end $$;
revoke all on function public.record_store_merchant_login_result(text,boolean) from public, anon, authenticated;
grant execute on function public.record_store_merchant_login_result(text,boolean) to service_role;