create table if not exists private.store_buyer_recovery_codes (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index if not exists store_buyer_recovery_codes_user_idx
  on private.store_buyer_recovery_codes(user_id, created_at desc);
alter table private.store_buyer_recovery_codes enable row level security;
revoke all on private.store_buyer_recovery_codes from public, anon, authenticated;
grant all on private.store_buyer_recovery_codes to service_role;

create table if not exists private.store_buyer_recovery_attempts (
  bucket_hash text primary key check (bucket_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0)
);
alter table private.store_buyer_recovery_attempts enable row level security;
revoke all on private.store_buyer_recovery_attempts from public, anon, authenticated;
grant all on private.store_buyer_recovery_attempts to service_role;

create or replace function public.replace_store_buyer_recovery_codes(p_user_id uuid, p_code_hashes text[])
returns integer language plpgsql security definer set search_path = ''
as $function$
declare v_count integer;
begin
  if p_user_id is null or coalesce(array_length(p_code_hashes,1),0) <> 10
     or exists(select 1 from unnest(p_code_hashes) as hashes(code_hash) where code_hash !~ '^[0-9a-f]{64} then
    raise exception 'invalid recovery code payload' using errcode='22023';
  end if;
  delete from private.store_buyer_recovery_codes where user_id=p_user_id;
  insert into private.store_buyer_recovery_codes(user_id,code_hash)
  select p_user_id,code_hash from unnest(p_code_hashes) as hashes(code_hash);
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

create or replace function public.lookup_store_buyer_recovery_account(p_identity text)
returns jsonb language sql security definer set search_path = ''
as $function$
  select jsonb_build_object('user_id',a.user_id,'login_mode',a.login_mode,'email',a.email,'username',a.username,'status',a.status)
  from private.store_buyer_accounts a
  where lower(coalesce(a.email,''))=lower(trim(p_identity))
     or lower(coalesce(a.username,''))=lower(trim(p_identity))
  limit 1;
$function$;

create or replace function public.consume_store_buyer_recovery_code(p_user_id uuid,p_code_hash text)
returns boolean language plpgsql security definer set search_path = ''
as $function$
begin
  update private.store_buyer_recovery_codes set used_at=now()
   where user_id=p_user_id and code_hash=p_code_hash and used_at is null;
  return found;
end;
$function$;

create or replace function public.check_store_buyer_recovery_rate(p_bucket_hash text,p_max_attempts integer,p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_attempts integer;
begin
  if p_bucket_hash !~ '^[0-9a-f]{64}$' or p_max_attempts < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments' using errcode='22023';
  end if;
  insert into private.store_buyer_recovery_attempts(bucket_hash,window_started_at,attempts)
  values(p_bucket_hash,now(),1)
  on conflict(bucket_hash) do update
    set attempts=case when private.store_buyer_recovery_attempts.window_started_at <= now()-make_interval(secs=>p_window_seconds) then 1 else private.store_buyer_recovery_attempts.attempts+1 end,
        window_started_at=case when private.store_buyer_recovery_attempts.window_started_at <= now()-make_interval(secs=>p_window_seconds) then now() else private.store_buyer_recovery_attempts.window_started_at end
  returning attempts into v_attempts;
  return v_attempts <= p_max_attempts;
end;
$function$;

revoke all on function public.replace_store_buyer_recovery_codes(uuid,text[]) from public,anon,authenticated;
revoke all on function public.lookup_store_buyer_recovery_account(text) from public,anon,authenticated;
revoke all on function public.consume_store_buyer_recovery_code(uuid,text) from public,anon,authenticated;
revoke all on function public.check_store_buyer_recovery_rate(text,integer,integer) from public,anon,authenticated;
grant execute on function public.replace_store_buyer_recovery_codes(uuid,text[]) to service_role;
grant execute on function public.lookup_store_buyer_recovery_account(text) to service_role;
grant execute on function public.consume_store_buyer_recovery_code(uuid,text) to service_role;
grant execute on function public.check_store_buyer_recovery_rate(text,integer,integer) to service_role;
) then
    raise exception 'invalid recovery code payload' using errcode='22023';
  end if;
  delete from private.store_buyer_recovery_codes where user_id=p_user_id;
  insert into private.store_buyer_recovery_codes(user_id,code_hash)
  select p_user_id,h from unnest(p_code_hashes) h;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

create or replace function public.lookup_store_buyer_recovery_account(p_identity text)
returns jsonb language sql security definer set search_path = ''
as $function$
  select jsonb_build_object('user_id',a.user_id,'login_mode',a.login_mode,'email',a.email,'username',a.username,'status',a.status)
  from private.store_buyer_accounts a
  where lower(coalesce(a.email,''))=lower(trim(p_identity))
     or lower(coalesce(a.username,''))=lower(trim(p_identity))
  limit 1;
$function$;

create or replace function public.consume_store_buyer_recovery_code(p_user_id uuid,p_code_hash text)
returns boolean language plpgsql security definer set search_path = ''
as $function$
begin
  update private.store_buyer_recovery_codes set used_at=now()
   where user_id=p_user_id and code_hash=p_code_hash and used_at is null;
  return found;
end;
$function$;

create or replace function public.check_store_buyer_recovery_rate(p_bucket_hash text,p_max_attempts integer,p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_attempts integer;
begin
  if p_bucket_hash !~ '^[0-9a-f]{64}$' or p_max_attempts < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit arguments' using errcode='22023';
  end if;
  insert into private.store_buyer_recovery_attempts(bucket_hash,window_started_at,attempts)
  values(p_bucket_hash,now(),1)
  on conflict(bucket_hash) do update
    set attempts=case when private.store_buyer_recovery_attempts.window_started_at <= now()-make_interval(secs=>p_window_seconds) then 1 else private.store_buyer_recovery_attempts.attempts+1 end,
        window_started_at=case when private.store_buyer_recovery_attempts.window_started_at <= now()-make_interval(secs=>p_window_seconds) then now() else private.store_buyer_recovery_attempts.window_started_at end
  returning attempts into v_attempts;
  return v_attempts <= p_max_attempts;
end;
$function$;

revoke all on function public.replace_store_buyer_recovery_codes(uuid,text[]) from public,anon,authenticated;
revoke all on function public.lookup_store_buyer_recovery_account(text) from public,anon,authenticated;
revoke all on function public.consume_store_buyer_recovery_code(uuid,text) from public,anon,authenticated;
revoke all on function public.check_store_buyer_recovery_rate(text,integer,integer) from public,anon,authenticated;
grant execute on function public.replace_store_buyer_recovery_codes(uuid,text[]) to service_role;
grant execute on function public.lookup_store_buyer_recovery_account(text) to service_role;
grant execute on function public.consume_store_buyer_recovery_code(uuid,text) to service_role;
grant execute on function public.check_store_buyer_recovery_rate(text,integer,integer) to service_role;
