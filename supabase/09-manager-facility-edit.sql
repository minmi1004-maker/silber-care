-- 9단계: 시설 담당자가 마이페이지에서 자기 시설 정보(소개·사진·가격표·추가 정보)를 직접 고치기
-- 08-notify-timeout.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 담당자는 자기가 맡은 시설(facility_managers)만 고칠 수 있어요. 지우기·담당자 지정은 관리자만.
-- 누가 언제 무엇을 바꿨는지는 facility_info_history 에 모두 남아요 (관리자만 볼 수 있음, 분쟁 대비).

-- ---------- 1. 시설 정보 표: 담당자도 자기 시설은 쓰기 가능 ----------
drop policy if exists "managers can add own facility info" on public.facility_info;
create policy "managers can add own facility info"
  on public.facility_info for insert
  to authenticated
  with check (public.manages(facility_id));

drop policy if exists "managers can update own facility info" on public.facility_info;
create policy "managers can update own facility info"
  on public.facility_info for update
  to authenticated
  using (public.manages(facility_id))
  with check (public.manages(facility_id));

-- 담당자가 저장할 때: 출처는 항상 "업체 제공", 홈페이지·이메일은 받지 않음
create or replace function public.facility_info_manager_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;
  new.homepage := null;
  new.email := null;
  if new.prices is not null then
    new.prices := new.prices || jsonb_build_object('sourceName', '업체 제공', 'source', null);
  end if;
  return new;
end;
$$;
revoke all on function public.facility_info_manager_rules() from public, anon, authenticated;

drop trigger if exists facility_info_manager_rules on public.facility_info;
create trigger facility_info_manager_rules
  before insert or update on public.facility_info
  for each row execute function public.facility_info_manager_rules();

-- ---------- 2. 수정 기록 (관리자만 볼 수 있음) ----------
create table if not exists public.facility_info_history (
  id          bigint generated always as identity primary key,
  facility_id text not null,
  action      text not null check (action in ('insert', 'update', 'delete')),
  changed_by  uuid references auth.users (id) on delete set null,
  role        text check (role in ('admin', 'manager', 'system')),
  old_row     jsonb,
  new_row     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists facility_info_history_idx on public.facility_info_history (facility_id, created_at desc);
alter table public.facility_info_history enable row level security;

drop policy if exists "admins read facility history" on public.facility_info_history;
create policy "admins read facility history"
  on public.facility_info_history for select
  to authenticated
  using (public.is_admin());

revoke all on public.facility_info_history from anon, authenticated;
grant select on public.facility_info_history to authenticated;

create or replace function public.facility_info_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.facility_info_history (facility_id, action, changed_by, role, old_row, new_row)
  values (
    coalesce(new.facility_id, old.facility_id), lower(tg_op), auth.uid(),
    case when auth.uid() is null then 'system' when public.is_admin() then 'admin' else 'manager' end,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;
revoke all on function public.facility_info_log() from public, anon, authenticated;

drop trigger if exists facility_info_log on public.facility_info;
create trigger facility_info_log
  after insert or update or delete on public.facility_info
  for each row execute function public.facility_info_log();

-- ---------- 3. 사진 보관함: 담당자는 자기 시설 폴더({시설번호}/...)만 ----------
drop policy if exists "managers can upload own facility photos" on storage.objects;
create policy "managers can upload own facility photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'facility-photos' and public.manages((storage.foldername(name))[1]));

drop policy if exists "managers can delete own facility photos" on storage.objects;
create policy "managers can delete own facility photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'facility-photos' and public.manages((storage.foldername(name))[1]));

drop policy if exists "managers can list own facility photos" on storage.objects;
create policy "managers can list own facility photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'facility-photos' and public.manages((storage.foldername(name))[1]));

select '시설 담당자 정보 수정 기능 준비 완료' as result;
