create table if not exists private.store_account_password_reset_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_type text not null check (account_type = 'merchant'),
  device_hash text not null check (device_hash ~ '^[a-f0-9]{64}$'),
  code_hash text not null check (code_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists store_account_password_reset_codes_user_created_idx
  on private.store_account_password_reset_codes(user_id, created_at desc);
alter table private.store_account_password_reset_codes enable row level security;
revoke all on private.store_account_password_reset_codes from public, anon, authenticated;
grant select, insert, update on private.store_account_password_reset_codes to service_role;

create or replace function public.check_store_account_device_binding(
  p_device_hash text, p_user_id uuid, p_account_type text
) returns boolean
language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from private.store_account_device_bindings
    where device_hash = p_device_hash and user_id = p_user_id
      and account_type = p_account_type
  );
$$;
revoke all on function public.check_store_account_device_binding(text,uuid,text) from public, anon, authenticated;
grant execute on function public.check_store_account_device_binding(text,uuid,text) to service_role;

create or replace function public.issue_store_account_password_reset_code(
  p_user_id uuid, p_device_hash text, p_code_hash text, p_expires_at timestamptz
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_device_hash !~ '^[a-f0-9]{64}$' or p_code_hash !~ '^[a-f0-9]{64}$'
     or p_expires_at <= now() or p_expires_at > now() + interval '15 minutes' then
    raise exception 'invalid password reset code input' using errcode = '22023';
  end if;
  update private.store_account_password_reset_codes
    set used_at = now()
    where user_id = p_user_id and used_at is null;
  insert into private.store_account_password_reset_codes(user_id, account_type, device_hash, code_hash, expires_at)
  values (p_user_id, 'merchant', p_device_hash, p_code_hash, p_expires_at);
end;
$$;
revoke all on function public.issue_store_account_password_reset_code(uuid,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.issue_store_account_password_reset_code(uuid,text,text,timestamptz) to service_role;

create or replace function public.consume_store_account_password_reset_code(
  p_user_id uuid, p_device_hash text, p_code_hash text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  select id into v_id
  from private.store_account_password_reset_codes
  where user_id = p_user_id and account_type = 'merchant'
    and device_hash = p_device_hash and code_hash = p_code_hash
    and used_at is null and expires_at > now()
  order by created_at desc
  limit 1
  for update;
  if v_id is null then return false; end if;
  update private.store_account_password_reset_codes set used_at = now() where id = v_id;
  return true;
end;
$$;
revoke all on function public.consume_store_account_password_reset_code(uuid,text,text) from public, anon, authenticated;
grant execute on function public.consume_store_account_password_reset_code(uuid,text,text) to service_role;
