create table if not exists private.aerifvx_captcha_challenges (
  id uuid primary key,
  answer_hash text not null,
  ip_hash text not null,
  attempts smallint not null default 0 check (attempts between 0 and 5),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  verified_at timestamptz,
  proof_hash text,
  proof_expires_at timestamptz,
  consumed_at timestamptz
);
create index if not exists aerifvx_captcha_ip_created_idx on private.aerifvx_captcha_challenges (ip_hash, created_at desc);
create index if not exists aerifvx_captcha_expiry_idx on private.aerifvx_captcha_challenges (expires_at);
alter table private.aerifvx_captcha_challenges enable row level security;
revoke all on table private.aerifvx_captcha_challenges from public, anon, authenticated;
grant all on table private.aerifvx_captcha_challenges to service_role;
grant usage on schema private to service_role;

create or replace function private.issue_aerifvx_captcha(p_id uuid,p_answer_hash text,p_ip_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_count integer;
begin
  delete from private.aerifvx_captcha_challenges where expires_at < now() - interval '1 day';
  select count(*) into v_count from private.aerifvx_captcha_challenges
  where ip_hash=p_ip_hash and created_at>now()-interval '10 minutes';
  if v_count>=8 then return false; end if;
  insert into private.aerifvx_captcha_challenges(id,answer_hash,ip_hash,expires_at)
  values(p_id,p_answer_hash,p_ip_hash,now()+interval '2 minutes');
  return true;
end; $$;

create or replace function private.verify_aerifvx_captcha(p_id uuid,p_answer_hash text,p_proof_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_row private.aerifvx_captcha_challenges%rowtype;
begin
  select * into v_row from private.aerifvx_captcha_challenges where id=p_id for update;
  if not found or v_row.expires_at<=now() or v_row.verified_at is not null
     or v_row.consumed_at is not null or v_row.attempts>=5 then return false; end if;
  if v_row.answer_hash<>p_answer_hash then
    update private.aerifvx_captcha_challenges set attempts=least(attempts+1,5) where id=p_id;
    return false;
  end if;
  update private.aerifvx_captcha_challenges set verified_at=now(),proof_hash=p_proof_hash,
    proof_expires_at=now()+interval '2 minutes' where id=p_id;
  return true;
end; $$;

create or replace function private.consume_aerifvx_captcha_proof(p_proof_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  update private.aerifvx_captcha_challenges set consumed_at=now()
  where proof_hash=p_proof_hash and verified_at is not null
    and proof_expires_at>now() and consumed_at is null returning id into v_id;
  return v_id is not null;
end; $$;

revoke all on function private.issue_aerifvx_captcha(uuid,text,text) from public,anon,authenticated;
revoke all on function private.verify_aerifvx_captcha(uuid,text,text) from public,anon,authenticated;
revoke all on function private.consume_aerifvx_captcha_proof(text) from public,anon,authenticated;
grant execute on function private.issue_aerifvx_captcha(uuid,text,text) to service_role;
grant execute on function private.verify_aerifvx_captcha(uuid,text,text) to service_role;
grant execute on function private.consume_aerifvx_captcha_proof(text) to service_role;

create or replace function public.issue_aerifvx_captcha(p_id uuid,p_answer_hash text,p_ip_hash text)
returns boolean language sql security invoker set search_path = '' as $$ select private.issue_aerifvx_captcha(p_id,p_answer_hash,p_ip_hash); $$;
create or replace function public.verify_aerifvx_captcha(p_id uuid,p_answer_hash text,p_proof_hash text)
returns boolean language sql security invoker set search_path = '' as $$ select private.verify_aerifvx_captcha(p_id,p_answer_hash,p_proof_hash); $$;
create or replace function public.consume_aerifvx_captcha_proof(p_proof_hash text)
returns boolean language sql security invoker set search_path = '' as $$ select private.consume_aerifvx_captcha_proof(p_proof_hash); $$;
revoke all on function public.issue_aerifvx_captcha(uuid,text,text) from public,anon,authenticated;
revoke all on function public.verify_aerifvx_captcha(uuid,text,text) from public,anon,authenticated;
revoke all on function public.consume_aerifvx_captcha_proof(text) from public,anon,authenticated;
grant execute on function public.issue_aerifvx_captcha(uuid,text,text) to service_role;
grant execute on function public.verify_aerifvx_captcha(uuid,text,text) to service_role;
grant execute on function public.consume_aerifvx_captcha_proof(text) to service_role;
