-- 19단계: 회원이 마이페이지에서 직접 탈퇴 (2026-12-20)
-- 18-new-facility-types.sql 다음에 Supabase SQL Editor 에서 한 번 실행하세요.
--
-- 하는 일: 로그인한 본인 계정을 지웁니다.
--  - 후기·신고는 여기서 직접 지우고(후기는 계정이 지워져도 남는 구조라서),
--  - 문의·견학·담당자 지정·담당자 신청·간병 요청/지원/후기·간병인 정보·빈자리 알림은
--    계정을 지우면 함께 지워지도록(on delete cascade) 이미 만들어져 있어요.
--  - 서류 파일(manager-docs, caregiver-docs 의 본인 폴더)은 화면(js/mypage.js)이 먼저 지우고,
--    못 지운 파일은 관리자가 /admin 을 열 때 "주인 없는 파일"로 자동 정리돼요.
-- 관리자 계정은 실수로 관리자가 없어지지 않게 여기서 탈퇴할 수 없어요.

create or replace function public.delete_my_account(p_confirm text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception '로그인이 필요해요';
  end if;
  if coalesce(trim(p_confirm), '') <> '탈퇴' then
    raise exception '확인 글자가 맞지 않아요';
  end if;
  if exists (select 1 from public.admins where user_id = uid) then
    raise exception '관리자 계정은 여기서 탈퇴할 수 없어요. 다른 관리자에게 요청해 주세요';
  end if;
  delete from public.reviews where user_id = uid;
  delete from public.review_reports where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account(text) from public;
grant execute on function public.delete_my_account(text) to authenticated;
