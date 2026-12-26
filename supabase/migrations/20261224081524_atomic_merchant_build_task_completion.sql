
create or replace function public.complete_merchant_build_task_atomic(
  p_task_id uuid,
  p_run_id text,
  p_run_attempt text,
  p_result text,
  p_artifact_storage_path text,
  p_artifact_sha256 text,
  p_artifact_size bigint,
  p_build_log_summary text,
  p_error_code text,
  p_artifact_verified_at timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.store_merchant_build_tasks%rowtype;
  v_now timestamptz := clock_timestamp();
  v_expected_path text;
begin
  if p_result not in ('succeeded_quarantined', 'failed') then
    raise exception 'INVALID_BUILD_RESULT' using errcode = '22023';
  end if;

  select * into v_task
  from public.store_merchant_build_tasks
  where id = p_task_id
  for update;

  if not found
     or v_task.status <> 'claimed'
     or v_task.github_run_id is distinct from p_run_id
     or v_task.github_run_attempt is distinct from p_run_attempt
     or v_task.claim_expires_at is null
     or v_task.claim_expires_at <= v_now then
    raise exception 'TASK_CLAIM_MISMATCH_OR_EXPIRED' using errcode = 'P0001';
  end if;

  if p_result = 'succeeded_quarantined' then
    v_expected_path := 'merchant-build-artifacts/' || v_task.merchant_id::text || '/' || v_task.product_id || '/' || v_task.id::text || '.tar.gz';
    if p_artifact_storage_path is distinct from v_expected_path
       or p_artifact_sha256 !~ '^[a-f0-9]{64}$'
       or p_artifact_size is null
       or p_artifact_size < 1
       or p_artifact_size > 209715200
       or p_artifact_verified_at is null then
      raise exception 'INVALID_VERIFIED_ARTIFACT_METADATA' using errcode = '22023';
    end if;
  elsif p_artifact_storage_path is not null
     or p_artifact_sha256 is not null
     or p_artifact_size is not null
     or p_artifact_verified_at is not null then
    raise exception 'FAILED_BUILD_MUST_NOT_INCLUDE_ARTIFACT' using errcode = '22023';
  end if;

  update public.store_merchant_custom_products
  set source_build_status = case when p_result = 'succeeded_quarantined' then 'quarantined' else 'failed' end,
      source_artifact_path = case when p_result = 'succeeded_quarantined' then p_artifact_storage_path else null end,
      source_artifact_sha256 = case when p_result = 'succeeded_quarantined' then lower(p_artifact_sha256) else null end,
      source_artifact_size = case when p_result = 'succeeded_quarantined' then p_artifact_size else null end,
      source_artifact_created_at = case when p_result = 'succeeded_quarantined' then v_now else null end,
      source_analysis_note = case
        when p_result = 'succeeded_quarantined' then 'Node.js 隔离构建产物已回传私有隔离存储；服务端已重新计算私有对象 SHA-256 与实际大小。产物仍隔离，尚未完成授权 SDK 适配、运行验收或公开发布。'
        else 'Node.js 隔离构建失败；原始源码仍保存在私有存储，未修改商品运行文件。'
      end,
      updated_at = v_now
  where merchant_id = v_task.merchant_id
    and product_id = v_task.product_id
    and active = true
    and source_storage_path = v_task.source_storage_path
    and source_analysis_status = 'completed'
    and source_project_type = 'javascript_node'
    and authorization_mode = 'needs_central_integration'
    and source_adapter_status = 'candidate';

  if not found then
    raise exception 'SOURCE_PRODUCT_STATE_CHANGED' using errcode = 'P0001';
  end if;

  update public.store_merchant_build_tasks
  set status = p_result,
      artifact_sha256 = case when p_result = 'succeeded_quarantined' then lower(p_artifact_sha256) else null end,
      artifact_size_bytes = case when p_result = 'succeeded_quarantined' then p_artifact_size else null end,
      build_log_summary = left(coalesce(p_build_log_summary, ''), 500),
      error_code = case when p_result = 'failed' then left(coalesce(nullif(p_error_code, ''), 'BUILD_FAILED'), 80) else null end,
      completed_at = v_now,
      updated_at = v_now,
      artifact_storage_path = p_artifact_storage_path,
      artifact_content_type = case when p_result = 'succeeded_quarantined' then 'application/gzip' else null end,
      artifact_uploaded_at = case when p_result = 'succeeded_quarantined' then v_now else null end,
      artifact_verified_at = p_artifact_verified_at
  where id = p_task_id;

  return jsonb_build_object('success', true, 'task_id', p_task_id, 'status', p_result, 'completed_at', v_now);
end;
$$;

revoke all on function public.complete_merchant_build_task_atomic(uuid,text,text,text,text,text,bigint,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.complete_merchant_build_task_atomic(uuid,text,text,text,text,text,bigint,text,text,timestamptz) to service_role;
