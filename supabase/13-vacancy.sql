-- 13단계: 빈자리 정보 (입소 가능 여부·대기 현황)
-- 시설 담당자(자기 시설)·관리자가 입력하고, 누구나 볼 수 있어요.
-- 저장하거나 [변동 없음]을 누르면 확인 시각(checked_at)이 DB 시계로 자동 기록돼요.
-- 05(facility_managers·manages), 03(is_admin) 다음에 실행하세요. 여러 번 실행해도 괜찮아요.

create table if not exists public.facility_vacancy (
  facility_id   text primary key check (char_length(facility_id) between 1 and 40),
  facility_type text not null check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  facility_name text check (char_length(facility_name) <= 100),
  region        text check (char_length(region) <= 10),
  status        text not null check (status in ('open', 'wait', 'full')), -- 입소 가능 / 대기 / 마감
  female        int check (female between 0 and 999),      -- 요양원: 여자 어르신 빈자리
  male          int check (male between 0 and 999),        -- 요양원: 남자 어르신 빈자리
  seats         int check (seats between 0 and 999),       -- 주야간보호: 빈자리
  single_units  int check (single_units between 0 and 999), -- 실버타운: 1인 세대 입주 가능
  couple_units  int check (couple_units between 0 and 999), -- 실버타운: 부부 세대 입주 가능
  waiting       int check (waiting between 0 and 9999),    -- 대기 인원(세대)
  wait_period   text check (wait_period in ('1m', '1-3m', '3-6m', '6m+', 'unknown')),
  note          text check (char_length(note) <= 80),
  checked_at    timestamptz not null default now(),
  updated_by    uuid references auth.users (id) on delete set null
);
alter table public.facility_vacancy enable row level security;
create index if not exists facility_vacancy_type_idx on public.facility_vacancy (facility_type);

-- 누구나 읽기
drop policy if exists "anyone reads vacancy" on public.facility_vacancy;
create policy "anyone reads vacancy" on public.facility_vacancy for select to anon, authenticated using (true);

-- 쓰기: 관리자 또는 그 시설 담당자
drop policy if exists "managers write vacancy" on public.facility_vacancy;
create policy "managers write vacancy" on public.facility_vacancy for insert to authenticated
  with check (public.is_admin() or public.manages(facility_id));
drop policy if exists "managers update vacancy" on public.facility_vacancy;
create policy "managers update vacancy" on public.facility_vacancy for update to authenticated
  using (public.is_admin() or public.manages(facility_id))
  with check (public.is_admin() or public.manages(facility_id));
drop policy if exists "admins delete vacancy" on public.facility_vacancy;
create policy "admins delete vacancy" on public.facility_vacancy for delete to authenticated
  using (public.is_admin() or public.manages(facility_id));

grant select on public.facility_vacancy to anon, authenticated;
grant insert, update, delete on public.facility_vacancy to authenticated;

-- 확인 시각·입력한 사람은 화면에서 보낸 값이 아니라 DB가 정해요. 시설 번호·종류는 바꿀 수 없어요
create or replace function public.vacancy_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.facility_id := old.facility_id;
    new.facility_type := old.facility_type;
  end if;
  new.checked_at := now();
  new.updated_by := auth.uid();
  new.note := nullif(btrim(new.note), '');
  return new;
end;
$$;
revoke all on function public.vacancy_stamp() from public, anon, authenticated;
drop trigger if exists vacancy_stamp on public.facility_vacancy;
create trigger vacancy_stamp before insert or update on public.facility_vacancy
  for each row execute function public.vacancy_stamp();
