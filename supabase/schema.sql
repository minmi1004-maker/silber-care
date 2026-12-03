-- 돌봄비교: 후기 테이블
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.

create table if not exists public.reviews (
  id            bigint generated always as identity primary key,
  facility_id   text not null check (char_length(facility_id) between 1 and 20),
  author        text not null check (char_length(author) between 1 and 20),
  relation      text not null check (relation in ('자녀', '배우자', '본인', '기타 가족')),
  rating        smallint not null check (rating between 1 and 5),
  score_facility smallint not null check (score_facility between 1 and 5),
  score_staff    smallint not null check (score_staff between 1 and 5),
  score_program  smallint not null check (score_program between 1 and 5),
  score_meal     smallint not null check (score_meal between 1 and 5),
  score_value    smallint not null check (score_value between 1 and 5),
  body          text not null check (char_length(body) between 10 and 1000),
  created_at    timestamptz not null default now()
);

create index if not exists reviews_facility_idx on public.reviews (facility_id, created_at desc);

-- 행 단위 보안(RLS): 누구나 읽고 쓸 수 있지만, 수정·삭제는 불가
alter table public.reviews enable row level security;

drop policy if exists "reviews are readable by everyone" on public.reviews;
create policy "reviews are readable by everyone"
  on public.reviews for select
  to anon, authenticated
  using (true);

drop policy if exists "anyone can write a review" on public.reviews;
create policy "anyone can write a review"
  on public.reviews for insert
  to anon, authenticated
  with check (true);

grant select, insert on public.reviews to anon, authenticated;
