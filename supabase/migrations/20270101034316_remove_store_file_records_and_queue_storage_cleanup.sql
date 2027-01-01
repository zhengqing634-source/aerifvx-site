-- Keep only outstanding work. Object bytes must be removed through the Storage API.
alter table public.store_product_files add column original_storage_path text;
create index store_product_files_original_path_idx on public.store_product_files(original_storage_path)
  where original_storage_path is not null;

create table public.store_file_cleanup_queue (
  storage_path text primary key,
  queued_at timestamptz not null default now()
);
alter table public.store_file_cleanup_queue enable row level security;
revoke all on public.store_file_cleanup_queue from public, anon, authenticated;
grant select, insert, delete on public.store_file_cleanup_queue to service_role;

-- Distinguish a ZIP used by a batch from a replacement still being uploaded.
-- The flag survives deleting the most recent runtime before its older siblings.
alter table public.store_developer_source_files add column linked_to_runtime boolean not null default false;
update public.store_developer_source_files s set linked_to_runtime = true
where exists (select 1 from public.store_product_files f where f.owner_type='developer'
  and f.product_id=s.product_id and s.updated_at<=coalesce(f.deleted_at, f.created_at));

create function public.link_store_file_source() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('store_files:' || new.product_id, 0));
  update public.store_developer_source_files set linked_to_runtime=true
    where product_id=new.product_id and not linked_to_runtime;
  return new;
end;
$$;
revoke execute on function public.link_store_file_source() from public, anon, authenticated;
create trigger link_store_file_source after insert on public.store_product_files
  for each row when (new.owner_type='developer') execute function public.link_store_file_source();

-- The API passes the authenticated merchant's id. Only the admin endpoint passes NULL.
create function public.purge_store_project_file(p_file_id uuid, p_merchant_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  f public.store_product_files%rowtype;
  source_path text;
  queued integer;
begin
  select * into f from public.store_product_files
  where id = p_file_id and (p_merchant_id is null or (owner_type = 'merchant' and merchant_id = p_merchant_id))
  for update;
  if not found then return null; end if;

  -- Serialize simultaneous last-file removals. Do not delete a replacement ZIP uploaded later.
  if f.owner_type = 'developer' then
    perform pg_advisory_xact_lock(hashtextextended('store_files:' || f.product_id, 0));
    perform 1 from public.store_developer_source_files where product_id = f.product_id for update;
  end if;
  delete from public.store_product_files where id = f.id;
  if f.owner_type = 'developer' and not exists (
    select 1 from public.store_product_files where owner_type = 'developer'
    and product_id = f.product_id and status in ('active','pending_sdk')
  ) then
    delete from public.store_developer_source_files s where s.product_id = f.product_id
      and s.linked_to_runtime
      and s.storage_path like s.uploaded_by::text || '/developer-source/%'
      returning storage_path into source_path;
  end if;

  insert into public.store_file_cleanup_queue(storage_path)
  select distinct path from unnest(array[f.storage_path, f.original_storage_path, source_path]) as paths(path)
  where path is not null and path <> ''
    and not exists (select 1 from public.store_product_files where storage_path = path or original_storage_path = path)
    and not exists (select 1 from public.store_developer_source_files where storage_path = path)
    and not exists (select 1 from public.store_merchant_custom_products where source_storage_path = path or source_artifact_path = path)
  on conflict do nothing;
  get diagnostics queued = row_count;
  return jsonb_build_object('removed', true, 'source_removed', source_path is not null, 'queued', queued);
end;
$$;
revoke execute on function public.purge_store_project_file(uuid, uuid) from public, anon, authenticated;
grant execute on function public.purge_store_project_file(uuid, uuid) to service_role;
