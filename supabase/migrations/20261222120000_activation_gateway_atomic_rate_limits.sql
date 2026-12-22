
-- Atomic minute-window throttles for public AeRifvX license validation.
create table if not exists public.store_activation_rate_limits (
  bucket_hash text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint store_activation_rate_limits_pkey primary key (bucket_hash, window_start),
  constraint store_activation_rate_limits_bucket_hash_check check (bucket_hash ~ '^[a-f0-9]{64}$'),
  constraint store_activation_rate_limits_request_count_check check (request_count >= 0)
);
create index if not exists store_activation_rate_limits_window_idx
  on public.store_activation_rate_limits (window_start);
alter table public.store_activation_rate_limits enable row level security;
revoke all on table public.store_activation_rate_limits from anon, authenticated;
grant all on table public.store_activation_rate_limits to service_role;

create or replace function public.consume_activation_rate_limit(
  p_ip_fingerprint text,
  p_key_fingerprint text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_ip_count integer;
  v_key_count integer;
begin
  if p_ip_fingerprint !~ '^[a-f0-9]{64}$'
     or p_key_fingerprint !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid rate limit fingerprint';
  end if;
  insert into public.store_activation_rate_limits (bucket_hash, window_start, request_count, updated_at)
  values (p_ip_fingerprint, v_window, 1, now())
  on conflict (bucket_hash, window_start)
  do update set request_count = public.store_activation_rate_limits.request_count + 1,
                updated_at = now()
  returning request_count into v_ip_count;
  insert into public.store_activation_rate_limits (bucket_hash, window_start, request_count, updated_at)
  values (p_key_fingerprint, v_window, 1, now())
  on conflict (bucket_hash, window_start)
  do update set request_count = public.store_activation_rate_limits.request_count + 1,
                updated_at = now()
  returning request_count into v_key_count;
  delete from public.store_activation_rate_limits
  where window_start < now() - interval '2 days';
  return jsonb_build_object(
    'allowed', (v_ip_count <= 60 and v_key_count <= 10),
    'ip_count', v_ip_count,
    'key_count', v_key_count,
    'retry_after_seconds', 60
  );
end;
$$;
revoke all on function public.consume_activation_rate_limit(text, text) from public, anon, authenticated;
grant execute on function public.consume_activation_rate_limit(text, text) to service_role;
