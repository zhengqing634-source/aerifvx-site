
create or replace function public.issue_aerifvx_captcha(
  p_id uuid, p_answer_hash text, p_ip_hash text
) returns boolean
language sql
security invoker
set search_path = ''
as $$ select private.issue_aerifvx_captcha(p_id, p_answer_hash, p_ip_hash); $$;

create or replace function public.verify_aerifvx_captcha(
  p_id uuid, p_answer_hash text, p_proof_hash text
) returns boolean
language sql
security invoker
set search_path = ''
as $$ select private.verify_aerifvx_captcha(p_id, p_answer_hash, p_proof_hash); $$;

create or replace function public.consume_aerifvx_captcha_proof(
  p_proof_hash text
) returns boolean
language sql
security invoker
set search_path = ''
as $$ select private.consume_aerifvx_captcha_proof(p_proof_hash); $$;

revoke all on function public.issue_aerifvx_captcha(uuid, text, text) from public, anon, authenticated;
revoke all on function public.verify_aerifvx_captcha(uuid, text, text) from public, anon, authenticated;
revoke all on function public.consume_aerifvx_captcha_proof(text) from public, anon, authenticated;
grant execute on function public.issue_aerifvx_captcha(uuid, text, text) to service_role;
grant execute on function public.verify_aerifvx_captcha(uuid, text, text) to service_role;
grant execute on function public.consume_aerifvx_captcha_proof(text) to service_role;
