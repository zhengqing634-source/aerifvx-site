create or replace function public.get_store_buyer_account(p_user_id uuid)
returns jsonb language sql security definer set search_path = ''
as $$
  select to_jsonb(a) from private.store_buyer_accounts a where a.user_id=p_user_id limit 1;
$$;
create or replace function public.create_store_buyer_account(
 p_user_id uuid,p_login_mode text,p_email text,p_username text,p_status text,p_review_note text
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_row private.store_buyer_accounts;
begin
 if p_login_mode not in ('email_otp','username_password') or p_status not in ('pending','approved') then
  raise exception 'invalid buyer account state' using errcode='22023';
 end if;
 insert into private.store_buyer_accounts(user_id,login_mode,email,username,status,review_note,reviewed_at,updated_at)
 values(p_user_id,p_login_mode,nullif(p_email,''),nullif(p_username,''),p_status,left(coalesce(p_review_note,''),500),
 case when p_status='approved' then now() else null end,now())
 on conflict(user_id) do update set login_mode=excluded.login_mode,email=excluded.email,username=excluded.username,status=excluded.status,review_note=excluded.review_note,reviewed_at=excluded.reviewed_at,updated_at=now()
 returning * into v_row;
 return to_jsonb(v_row);
end;
$$;
create or replace function public.find_store_buyer_username(p_username text)
returns jsonb language sql security definer set search_path = ''
as $$
 select jsonb_build_object('user_id',a.user_id,'email',a.email,'login_mode',a.login_mode,'status',a.status)
 from private.store_buyer_accounts a where a.username=lower(p_username) limit 1;
$$;
create or replace function public.approve_store_buyer_account(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
 update private.store_buyer_accounts set status='approved',reviewed_at=now(),review_note='邮箱验证码验证通过，系统自动审核通过。',updated_at=now() where user_id=p_user_id;
 return found;
end;
$$;
revoke all on function public.get_store_buyer_account(uuid) from public,anon,authenticated;
revoke all on function public.create_store_buyer_account(uuid,text,text,text,text,text) from public,anon,authenticated;
revoke all on function public.find_store_buyer_username(text) from public,anon,authenticated;
revoke all on function public.approve_store_buyer_account(uuid) from public,anon,authenticated;
grant execute on function public.get_store_buyer_account(uuid) to service_role;
grant execute on function public.create_store_buyer_account(uuid,text,text,text,text,text) to service_role;
grant execute on function public.find_store_buyer_username(text) to service_role;
grant execute on function public.approve_store_buyer_account(uuid) to service_role;