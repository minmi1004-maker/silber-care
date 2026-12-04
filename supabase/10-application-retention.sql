-- 10단계: 시설 담당자 신청서·사업자등록증 보관 기간 관리 (개인정보처리방침의 보유 기간대로 파기)
-- 09-manager-facility-edit.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 보유 기간: 반려된 신청 → 반려 후 1년 / 승인된 신청 → 담당자 지정 해제 후 1년 / 회원 탈퇴 → 바로
-- 파일(사업자등록증)은 Supabase 규칙상 데이터베이스에서 직접 지울 수 없어서,
-- 관리자가 /admin 을 열 때 화면이 "지울 목록"을 받아 파일을 지우고 → 신청서를 지워요.

-- ---------- 1. 담당 해제 시각 기록 ----------
alter table public.manager_applications add column if not exists ended_at timestamptz;

-- 이미 담당이 해제된 승인 신청은 지금부터 1년
update public.manager_applications a
   set ended_at = now()
 where a.status = 'approved' and a.ended_at is null
   and not exists (select 1 from public.facility_managers m where m.user_id = a.user_id and m.facility_id = a.facility_id);

-- 담당자 지정·해제될 때 자동으로 기록 (관리자 화면의 해제, 승인 취소 모두)
create or replace function private.track_manager_end()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.manager_applications
       set ended_at = now()
     where user_id = old.user_id and facility_id = old.facility_id and status = 'approved' and ended_at is null;
    return old;
  end if;
  update public.manager_applications
     set ended_at = null
   where user_id = new.user_id and facility_id = new.facility_id and status = 'approved';
  return new;
end;
$$;
revoke all on function private.track_manager_end() from public, anon, authenticated;

drop trigger if exists track_manager_end on public.facility_managers;
create trigger track_manager_end
  after insert or delete on public.facility_managers
  for each row execute function private.track_manager_end();

-- ---------- 2. 지울 목록 (관리자만) ----------
-- kind: expired = 보관 기간 지난 신청서 / orphan = 신청서 없이 남은 파일 (탈퇴 회원·실패한 신청)
create or replace function public.admin_retention_targets()
returns table (application_id bigint, doc_path text, kind text)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  return query
    select a.id, a.doc_path, 'expired'::text
      from public.manager_applications a
     where (a.status = 'rejected' and a.decided_at < now() - interval '1 year')
        or (a.status = 'approved' and a.ended_at < now() - interval '1 year')
    union all
    select null::bigint, o.name, 'orphan'::text
      from storage.objects o
     where o.bucket_id = 'manager-docs'
       and o.created_at < now() - interval '1 day'
       and not exists (select 1 from public.manager_applications a where a.doc_path = o.name);
end;
$$;
revoke all on function public.admin_retention_targets() from public;
grant execute on function public.admin_retention_targets() to authenticated;

-- 파일을 지운 뒤 신청서 지우기 (보관 기간이 지난 것만 지워져요)
create or replace function public.admin_purge_applications(p_ids bigint[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  perform public.admin_guard();
  delete from public.manager_applications a
   where a.id = any (p_ids)
     and ((a.status = 'rejected' and a.decided_at < now() - interval '1 year')
       or (a.status = 'approved' and a.ended_at < now() - interval '1 year'));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.admin_purge_applications(bigint[]) from public;
grant execute on function public.admin_purge_applications(bigint[]) to authenticated;

select '신청서 보관 기간 관리 준비 완료' as result;
