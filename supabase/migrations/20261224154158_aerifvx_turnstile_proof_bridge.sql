create or replace function public.issue_aerifvx_turnstile_proof(p_proof_hash text,p_ip_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  delete from private.aerifvx_captcha_challenges where expires_at < now() - interval '1 day';
  insert into private.aerifvx_captcha_challenges(
    id, answer_hash, ip_hash, attempts, created_at, expires_at,
    verified_at, proof_hash, proof_expires_at
  ) values (
    gen_random_uuid(), 'turnstile-verified', p_ip_hash, 0, now(), now()+interval '2 minutes',
    now(), p_proof_hash, now()+interval '2 minutes'
  );
  return true;
end; $$;
revoke all on function public.issue_aerifvx_turnstile_proof(text,text) from public,anon,authenticated;
grant execute on function public.issue_aerifvx_turnstile_proof(text,text) to service_role;
