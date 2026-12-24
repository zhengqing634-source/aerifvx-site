create table if not exists private.store_account_device_bindings (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_type text not null check (account_type in ('merchant','buyer')),
  device_model text not null default '',
  user_agent_hash text not null default '',
  ip_hash text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint store_account_device_bindings_device_user_key unique(device_hash,user_id)
);
create index if not exists store_account_device_bindings_device_idx
  on private.store_account_device_bindings(device_hash);
create index if not exists store_account_device_bindings_user_idx
  on private.store_account_device_bindings(user_id);
alter table private.store_account_device_bindings enable row level security;
revoke all on table private.store_account_device_bindings from public, anon, authenticated;
grant select, insert, update, delete on table private.store_account_device_bindings to service_role;

create or replace function public.bind_store_account_device(
  p_device_hash text,
  p_user_id uuid,
  p_account_type text,
  p_device_model text default '',
  p_user_agent_hash text default '',
  p_ip_hash text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_existing boolean;
begin
  if p_device_hash !~ '^[a-f0-9]{64}$'
     or p_account_type not in ('merchant','buyer')
     or coalesce(p_device_model,'') <> left(coalesce(p_device_model,''),120)
     or coalesce(p_user_agent_hash,'') !~ '^[a-f0-9]{64}$'
     or coalesce(p_ip_hash,'') !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid device binding input' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_device_hash, 0));
  select exists(
    select 1 from private.store_account_device_bindings
    where device_hash = p_device_hash and user_id = p_user_id
  ) into v_existing;
  if v_existing then
    update private.store_account_device_bindings
      set last_seen_at = now(),
          device_model = left(coalesce(p_device_model,''),120),
          user_agent_hash = p_user_agent_hash,
          ip_hash = p_ip_hash
    where device_hash = p_device_hash and user_id = p_user_id;
    return jsonb_build_object('allowed',true,'existing',true);
  end if;
  select count(distinct user_id)::integer into v_count
    from private.store_account_device_bindings
    where device_hash = p_device_hash;
  if v_count >= 2 then
    return jsonb_build_object('allowed',false,'reason','device_account_limit','account_count',v_count);
  end if;
  insert into private.store_account_device_bindings
    (device_hash,user_id,account_type,device_model,user_agent_hash,ip_hash)
  values
    (p_device_hash,p_user_id,p_account_type,left(coalesce(p_device_model,''),120),p_user_agent_hash,p_ip_hash);
  return jsonb_build_object('allowed',true,'existing',false,'account_count',v_count+1);
end;
$$;
revoke all on function public.bind_store_account_device(text,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.bind_store_account_device(text,uuid,text,text,text,text) to service_role;
