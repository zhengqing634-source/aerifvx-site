-- Manual regression test for consume_activation_rate_limit.
-- Safe to run in SQL Editor: all generated rows are rolled back.
begin;
do $$
declare
  v_result jsonb;
  v_ip text := repeat('a',64);
  v_key text := repeat('b',64);
  i integer;
begin
  for i in 1..10 loop
    v_result := public.consume_activation_rate_limit(v_ip, v_key);
    if not coalesce((v_result->>'allowed')::boolean, false) then
      raise exception 'request % unexpectedly rejected: %', i, v_result;
    end if;
  end loop;
  v_result := public.consume_activation_rate_limit(v_ip, v_key);
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception '11th request was not rejected';
  end if;
  if (v_result->>'ip_count')::integer <> 11 or (v_result->>'key_count')::integer <> 11 then
    raise exception 'unexpected counters: %', v_result;
  end if;
end $$;
rollback;
