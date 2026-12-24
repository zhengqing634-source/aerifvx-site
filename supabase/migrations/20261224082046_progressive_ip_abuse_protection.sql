create table if not exists private.store_security_ip_blocks (
  fingerprint_hash text primary key check (fingerprint_hash ~ '^[a-f0-9]{64}$'),
  strike_count integer not null default 0 check (strike_count >= 0),
  blocked_until timestamptz not null,
  last_trigger_window timestamptz not null,
  reason_code text not null default 'rate_limit_exceeded',
  updated_at timestamptz not null default now()
);
alter table private.store_security_ip_blocks enable row level security;
revoke all on table private.store_security_ip_blocks from public, anon, authenticated;
grant select, insert, update, delete on table private.store_security_ip_blocks to service_role;

create table if not exists private.store_security_threat_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  fingerprint_hash text not null check (fingerprint_hash ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  event_type text not null check (event_type in ('ip_rate_limit_block')),
  strike_count integer not null check (strike_count > 0),
  blocked_until timestamptz not null,
  request_count integer not null,
  details jsonb not null default '{}'::jsonb,
  unique (fingerprint_hash, window_start, event_type)
);
alter table private.store_security_threat_events enable row level security;
revoke all on table private.store_security_threat_events from public, anon, authenticated;
grant select, insert on table private.store_security_threat_events to service_role;
create index if not exists store_security_threat_events_occurred_at_idx
  on private.store_security_threat_events (occurred_at desc);
create index if not exists store_security_ip_blocks_blocked_until_idx
  on private.store_security_ip_blocks (blocked_until);

create or replace function public.consume_activation_rate_limit(
  p_ip_fingerprint text,
  p_key_fingerprint text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_now timestamptz := clock_timestamp();
  v_ip_count integer;
  v_key_count integer;
  v_blocked_until timestamptz;
  v_strike_count integer;
  v_retry integer;
begin
  if p_ip_fingerprint !~ '^[a-f0-9]{64}$'
     or p_key_fingerprint !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid rate limit fingerprint';
  end if;

  select blocked_until into v_blocked_until
  from private.store_security_ip_blocks
  where fingerprint_hash = p_ip_fingerprint
    and blocked_until > v_now;

  if found then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - v_now)))::integer);
    return jsonb_build_object(
      'allowed', false,
      'ip_blocked', true,
      'retry_after_seconds', v_retry,
      'reason_code', 'TEMPORARY_IP_BLOCK'
    );
  end if;

  insert into public.store_activation_rate_limits (bucket_hash, window_start, request_count, updated_at)
  values (p_ip_fingerprint, v_window, 1, v_now)
  on conflict (bucket_hash, window_start)
  do update set request_count = public.store_activation_rate_limits.request_count + 1,
                updated_at = v_now
  returning request_count into v_ip_count;

  insert into public.store_activation_rate_limits (bucket_hash, window_start, request_count, updated_at)
  values (p_key_fingerprint, v_window, 1, v_now)
  on conflict (bucket_hash, window_start)
  do update set request_count = public.store_activation_rate_limits.request_count + 1,
                updated_at = v_now
  returning request_count into v_key_count;

  delete from public.store_activation_rate_limits
  where window_start < v_now - interval '2 days';

  delete from private.store_security_ip_blocks
  where blocked_until < v_now - interval '7 days';

  delete from private.store_security_threat_events
  where occurred_at < v_now - interval '30 days';

  if v_ip_count > 60 then
    insert into private.store_security_ip_blocks (
      fingerprint_hash, strike_count, blocked_until, last_trigger_window, reason_code, updated_at
    ) values (
      p_ip_fingerprint, 1, v_now + interval '5 minutes', v_window, 'rate_limit_exceeded', v_now
    )
    on conflict (fingerprint_hash) do update
      set strike_count = case
            when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
              then least(private.store_security_ip_blocks.strike_count + 1, 10)
            else private.store_security_ip_blocks.strike_count
          end,
          blocked_until = case
            when private.store_security_ip_blocks.last_trigger_window is distinct from excluded.last_trigger_window
              then v_now + case
                when private.store_security_ip_blocks.strike_count + 1 <= 1 then interval '5 minutes'
                when private.store_security_ip_blocks.strike_count + 1 = 2 then interval '15 minutes'
                else interval '1 hour'
              end
            else greatest(private.store_security_ip_blocks.blocked_until, excluded.blocked_until)
          end,
          last_trigger_window = excluded.last_trigger_window,
          reason_code = excluded.reason_code,
          updated_at = v_now
    returning strike_count, blocked_until into v_strike_count, v_blocked_until;

    insert into private.store_security_threat_events (
      fingerprint_hash, window_start, event_type, strike_count, blocked_until, request_count, details
    ) values (
      p_ip_fingerprint, v_window, 'ip_rate_limit_block', v_strike_count, v_blocked_until, v_ip_count,
      jsonb_build_object('ip_limit_per_minute', 60, 'key_count', v_key_count)
    ) on conflict (fingerprint_hash, window_start, event_type) do nothing;

    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - v_now)))::integer);
    return jsonb_build_object(
      'allowed', false,
      'ip_blocked', true,
      'ip_count', v_ip_count,
      'key_count', v_key_count,
      'retry_after_seconds', v_retry,
      'reason_code', 'TEMPORARY_IP_BLOCK'
    );
  end if;

  return jsonb_build_object(
    'allowed', (v_key_count <= 10),
    'ip_count', v_ip_count,
    'key_count', v_key_count,
    'retry_after_seconds', 60,
    'ip_blocked', false,
    'reason_code', case when v_key_count > 10 then 'RATE_LIMITED' else null end
  );
end;
$function$;

revoke all on function public.consume_activation_rate_limit(text,text) from public, anon, authenticated;
grant execute on function public.consume_activation_rate_limit(text,text) to service_role;
