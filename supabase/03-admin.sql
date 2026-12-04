-- 3단계: 관리자 페이지 (신고 후기 처리 · 전체 후기 · 회원 관리)
-- 02-login-spam-report.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- ※ 관리자 지정은 이 파일 맨 아래 "관리자 지정" 부분을 따로 실행합니다.

-- ---------- 1. 관리자 명단 ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

drop policy if exists "users can see own admin row" on public.admins;
create policy "users can see own admin row"
  on public.admins for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- 2. 후기에 시설 이름·지역 저장 (관리자 화면에서 어느 시설인지 보이도록) ----------
alter table public.reviews add column if not exists facility_name text check (char_length(facility_name) <= 100);
alter table public.reviews add column if not exists facility_region text check (char_length(facility_region) <= 10);
grant insert (facility_name, facility_region) on public.reviews to authenticated;

-- ---------- 3. 관리자는 숨겨진 후기·모든 신고를 볼 수 있음 ----------
drop policy if exists "reviews are readable by everyone" on public.reviews;
create policy "reviews are readable by everyone"
  on public.reviews for select
  to anon, authenticated
  using (not hidden or user_id = auth.uid() or public.is_admin());

drop policy if exists "users can see own reports" on public.review_reports;
create policy "users can see own reports"
  on public.review_reports for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------- 4. 관리자 기능 (데이터베이스 함수: 관리자가 아니면 실행이 거부됨) ----------
create or replace function public.admin_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있어요' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.admin_guard() from public;

-- 현황 숫자
create or replace function public.admin_stats()
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  return json_build_object(
    'reviews',        (select count(*) from public.reviews),
    'reviews_today',  (select count(*) from public.reviews where created_at > now() - interval '1 day'),
    'hidden',         (select count(*) from public.reviews where hidden),
    'reported',       (select count(*) from public.reviews where report_count > 0),
    'users',          (select count(*) from auth.users),
    'users_today',    (select count(*) from auth.users where created_at > now() - interval '1 day')
  );
end;
$$;

-- 신고된 후기 처리: keep(문제없음 → 다시 보이고 신고 기록 정리) / hide(숨기기) / delete(삭제)
create or replace function public.admin_review_action(p_review_id bigint, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  if p_action = 'keep' then
    delete from public.review_reports where review_id = p_review_id;
    update public.reviews set hidden = false, report_count = 0 where id = p_review_id;
  elsif p_action = 'hide' then
    update public.reviews set hidden = true where id = p_review_id;
  elsif p_action = 'show' then
    update public.reviews set hidden = false where id = p_review_id;
  elsif p_action = 'delete' then
    delete from public.reviews where id = p_review_id;
  else
    raise exception '알 수 없는 처리 방법이에요: %', p_action;
  end if;
  if not found and p_action <> 'keep' then
    raise exception '후기를 찾을 수 없어요';
  end if;
end;
$$;

-- 회원 목록 (이메일·로그인 방법·가입일·마지막 로그인·후기 수). q: 이메일·닉네임 검색어
create or replace function public.admin_list_users(q text default '', lim int default 50, off int default 0)
returns table (
  id uuid, email text, name text, providers text, created_at timestamptz, last_sign_in_at timestamptz,
  review_count bigint, is_admin boolean
)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  return query
    select u.id,
           u.email::text,
           coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'nickname', u.raw_user_meta_data->>'preferred_username')::text,
           coalesce(array_to_string(array(select jsonb_array_elements_text(u.raw_app_meta_data->'providers')), ', '), u.raw_app_meta_data->>'provider')::text,
           u.created_at,
           u.last_sign_in_at,
           (select count(*) from public.reviews r where r.user_id = u.id),
           exists (select 1 from public.admins a where a.user_id = u.id)
      from auth.users u
     where coalesce(q, '') = ''
        or u.email ilike '%' || q || '%'
        or u.raw_user_meta_data::text ilike '%' || q || '%'
     order by u.created_at desc
     limit least(greatest(lim, 1), 200) offset greatest(off, 0);
end;
$$;

-- 회원 탈퇴 처리: 그 회원의 후기·신고를 지우고 계정을 삭제
create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.admin_guard();
  if p_user_id = auth.uid() then
    raise exception '내 관리자 계정은 여기서 삭제할 수 없어요';
  end if;
  delete from public.reviews where user_id = p_user_id;
  delete from public.review_reports where user_id = p_user_id;
  delete from auth.users where id = p_user_id;
  if not found then
    raise exception '회원을 찾을 수 없어요';
  end if;
end;
$$;

revoke all on function public.admin_stats() from public;
revoke all on function public.admin_review_action(bigint, text) from public;
revoke all on function public.admin_list_users(text, int, int) from public;
revoke all on function public.admin_delete_user(uuid) from public;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_review_action(bigint, text) to authenticated;
grant execute on function public.admin_list_users(text, int, int) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- ---------- 관리자 지정 (따로 실행) ----------
-- 관리자 페이지에 로그인하면 화면에 "내 회원 번호"가 나옵니다. 아래 따옴표 안에 넣고 이 한 줄만 실행하세요.
-- insert into public.admins (user_id) values ('여기에-회원-번호') on conflict do nothing;
