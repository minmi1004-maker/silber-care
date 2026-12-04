-- 2단계: 후기 로그인 · 스팸 방지 · 신고
-- schema.sql 을 이미 실행한 데이터베이스에서, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.

-- ---------- 1. 후기에 작성자 계정·숨김 표시 추가 ----------
alter table public.reviews add column if not exists user_id uuid references auth.users (id) on delete set null default auth.uid();
alter table public.reviews add column if not exists report_count integer not null default 0;
alter table public.reviews add column if not exists hidden boolean not null default false;

-- 한 사람은 한 시설에 후기 1개만 (예전 익명 후기는 user_id가 비어 있어 제외)
create unique index if not exists reviews_one_per_user_facility on public.reviews (user_id, facility_id) where user_id is not null;
create index if not exists reviews_user_created_idx on public.reviews (user_id, created_at desc);

-- ---------- 2. 후기 권한(RLS): 읽기는 누구나, 쓰기는 로그인한 사람만 ----------
drop policy if exists "reviews are readable by everyone" on public.reviews;
create policy "reviews are readable by everyone"
  on public.reviews for select
  to anon, authenticated
  using (not hidden or user_id = auth.uid());

drop policy if exists "anyone can write a review" on public.reviews;
drop policy if exists "signed-in users can write a review" on public.reviews;
create policy "signed-in users can write a review"
  on public.reviews for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "users can delete own review" on public.reviews;
create policy "users can delete own review"
  on public.reviews for delete
  to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant insert (facility_id, author, relation, rating, score_facility, score_staff, score_program, score_meal, score_value, body)
  on public.reviews to authenticated;
grant delete on public.reviews to authenticated;

-- ---------- 3. 스팸 방지 (등록 직전에 데이터베이스가 검사) ----------
create or replace function public.reviews_spam_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent int;
begin
  -- 브라우저가 보낸 값과 관계없이 항상 본인 계정 · 보이는 상태 · 신고 0건으로 저장
  new.user_id := auth.uid();
  new.hidden := false;
  new.report_count := 0;
  new.created_at := now();
  if new.user_id is null then
    raise exception '로그인 후 후기를 남길 수 있어요' using errcode = 'P0001';
  end if;

  select count(*) into recent from public.reviews
   where user_id = new.user_id and created_at > now() - interval '1 day';
  if recent >= 5 then
    raise exception '후기는 하루에 5개까지 남길 수 있어요' using errcode = 'P0001';
  end if;

  if new.body ~* '(https?://|www\.|\.com\y|\.kr\y|\.net\y|open\.kakao|카톡\s*아이디|텔레그램)' then
    raise exception '후기에는 인터넷 주소나 연락처를 넣을 수 없어요' using errcode = 'P0001';
  end if;
  if new.body ~ '(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})' then
    raise exception '후기에는 전화번호를 넣을 수 없어요' using errcode = 'P0001';
  end if;
  if new.body ~ '(.)\1{9,}' then
    raise exception '같은 글자를 너무 많이 반복했어요' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.reviews where user_id = new.user_id and body = new.body) then
    raise exception '이미 같은 내용의 후기를 남기셨어요' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_spam_guard on public.reviews;
create trigger reviews_spam_guard
  before insert on public.reviews
  for each row execute function public.reviews_spam_guard();

-- ---------- 4. 신고 ----------
create table if not exists public.review_reports (
  id         bigint generated always as identity primary key,
  review_id  bigint not null references public.reviews (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason     text not null check (reason in ('욕설·비방', '광고·스팸', '허위 사실', '개인정보 노출', '기타')),
  detail     text check (char_length(detail) <= 300),
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);

alter table public.review_reports enable row level security;

-- 신고는 로그인한 사람만, 본인 이름으로만. 다른 사람의 신고 내용은 볼 수 없음
drop policy if exists "signed-in users can report" on public.review_reports;
create policy "signed-in users can report"
  on public.review_reports for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "users can see own reports" on public.review_reports;
create policy "users can see own reports"
  on public.review_reports for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.review_reports from anon;
grant select on public.review_reports to authenticated;
grant insert (review_id, reason, detail) on public.review_reports to authenticated;

-- 신고가 3건 쌓이면 후기를 자동으로 숨김 (관리자가 나중에 확인)
create or replace function public.review_reports_apply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reviews r
     set report_count = (select count(*) from public.review_reports where review_id = r.id),
         hidden = r.hidden or (select count(*) from public.review_reports where review_id = r.id) >= 3
   where r.id = new.review_id;
  return new;
end;
$$;

drop trigger if exists review_reports_apply on public.review_reports;
create trigger review_reports_apply
  after insert on public.review_reports
  for each row execute function public.review_reports_apply();

-- 자기 후기는 신고할 수 없음
create or replace function public.review_reports_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.user_id := auth.uid();
  if exists (select 1 from public.reviews where id = new.review_id and user_id = new.user_id) then
    raise exception '내가 쓴 후기는 신고할 수 없어요' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists review_reports_guard on public.review_reports;
create trigger review_reports_guard
  before insert on public.review_reports
  for each row execute function public.review_reports_guard();
