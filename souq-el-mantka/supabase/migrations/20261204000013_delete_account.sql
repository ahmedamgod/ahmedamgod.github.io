-- =====================================================================
-- Migration 13: users delete their own account (required by Google Play).
-- Orders stay for the shops' accounting but lose the person's name,
-- phone and address; the login is disabled and the phone can register again.
-- =====================================================================
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public._require_user();
begin
  if exists (select 1 from public.merchants where user_id = v_uid) then raise exception 'MERCHANT_CONTACT_ADMIN'; end if;
  if public.is_support(v_uid) or exists (select 1 from public.couriers where user_id = v_uid) then raise exception 'STAFF_CONTACT_ADMIN'; end if;
  if exists (select 1 from public.orders where customer_id = v_uid
             and status not in ('COMPLETED', 'CANCELLED', 'REJECTED')) then raise exception 'HAS_OPEN_ORDERS'; end if;

  perform set_config('souq.internal', 'on', true);
  update public.orders set customer_name = 'عميل محذوف', customer_phone = '-', delivery_address = null,
         delivery_lat = null, delivery_lng = null, notes = null where customer_id = v_uid;
  update public.reviews set customer_name = 'عميل' where customer_id = v_uid;
  delete from public.favorites where customer_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  delete from public.post_likes where user_id = v_uid;
  delete from public.post_comments where user_id = v_uid;
  delete from public.push_tokens where user_id = v_uid;
  delete from public.user_roles where user_id = v_uid;
  perform set_config('souq.internal', 'on', true);  -- triggers above may have switched it off
  update public.profiles set full_name = 'حساب محذوف', phone = null, email = null, avatar_url = null, address_text = null,
         lat = null, lng = null, neighborhood_id = null, is_suspended = true where id = v_uid;
  perform set_config('souq.internal', 'off', true);

  -- disable the login and free the phone number
  update auth.users set email = 'deleted+' || v_uid || '@deleted.invalid', phone = null, encrypted_password = null,
         raw_user_meta_data = '{}' where id = v_uid;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'banned_until') then
    execute 'update auth.users set banned_until = ''infinity'' where id = $1' using v_uid;
  end if;
  if to_regclass('auth.identities') is not null then execute 'delete from auth.identities where user_id = $1' using v_uid; end if;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using v_uid; end if;
  perform public._audit('delete_account', 'user', v_uid::text, '{}');
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
