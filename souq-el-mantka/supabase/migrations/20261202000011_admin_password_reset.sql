-- =====================================================================
-- Migration 11: super admin sets a new password for a user who forgot it
-- (no SMS / real e-mail, so recovery goes through the admin).
-- =====================================================================
create or replace function public.admin_set_user_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_admin uuid := public._require_admin(); v_n int;
begin
  if p_password is null or length(p_password) < 8 then raise exception 'PASSWORD_TOO_SHORT'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')) where id = p_user;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_FOUND'; end if;
  -- sign the account out everywhere else (someone else may know the old password)
  if p_user <> v_admin and to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user;
  end if;
  perform public._audit('reset_password', 'user', p_user::text, '{}');
  perform public._notify(p_user, 'password_reset', 'كلمة السر اتغيرت', 'الإدارة غيّرت كلمة السر بتاعتك بناءً على طلبك. غيّرها من "حسابي" بعد ما تدخل.', null, 'normal', '{}');
end $$;

revoke all on function public.admin_set_user_password(uuid, text) from public, anon;
grant execute on function public.admin_set_user_password(uuid, text) to authenticated;
