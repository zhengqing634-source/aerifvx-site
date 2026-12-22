-- Manual regression test for consume_activation_rate_limit.
-- Safe to run in SQL Editor: all generated rows are rolled back.
begin;
do $$
declare
  v_result jsonb;
  v_ip text := repeat('a',64);
  v_key text := repeat('b',64);
  v_ip_only text := repeat('c',64);
  v_unique_key text;
  i integer;
begin
  -- Per credential + product/project key threshold: 10 allowed, 11th rejected.
  for i in 1..10 loop
    v_result := public.consume_activation_rate_limit(v_ip, v_key);
    if not coalesce((v_result->>'allowed')::boolean, false) then
      raise exception 'credential request % unexpectedly rejected: %', i, v_result;
    end if;
  end loop;
  v_result := public.consume_activation_rate_limit(v_ip, v_key);
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception '11th credential request was not rejected';
  end if;
  if (v_result->>'ip_count')::integer <> 11 or (v_result->>'key_count')::integer <> 11 then
    raise exception 'unexpected credential counters: %', v_result;
  end if;
  if (v_result->>'retry_after_seconds')::integer <> 60 then
    raise exception 'unexpected credential retry window: %', v_result;
  end if;

  -- Per source IP threshold: 60 allowed across distinct credential fingerprints, 61st rejected.
  for i in 1..60 loop
    v_unique_key := encode(extensions.digest('aerifvx-ip-test-' || i::text,'sha256'),'hex');
    v_result := public.consume_activation_rate_limit(v_ip_only, v_unique_key);
    if not coalesce((v_result->>'allowed')::boolean, false) then
      raise exception 'IP request % unexpectedly rejected: %', i, v_result;
    end if;
    if (v_result->>'ip_count')::integer <> i then
      raise exception 'unexpected IP counter at request %: %', i, v_result;
    end if;
  end loop;
  v_unique_key := encode(extensions.digest('aerifvx-ip-test-61','sha256'),'hex');
  v_result := public.consume_activation_rate_limit(v_ip_only, v_unique_key);
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception '61st IP request was not rejected';
  end if;
  if (v_result->>'ip_count')::integer <> 61 or (v_result->>'key_count')::integer <> 1 then
    raise exception 'unexpected IP limit counters: %', v_result;
  end if;
  if (v_result->>'retry_after_seconds')::integer <> 60 then
    raise exception 'unexpected IP retry window: %', v_result;
  end if;
end $$;
rollback;
