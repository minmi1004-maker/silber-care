-- 4단계: 관리자가 입력하는 시설 정보 (연락처·소개·가격·사진)
-- 03-admin.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.

-- ---------- 1. 시설 정보 표 ----------
-- 공공데이터(코드 파일)에 없는 정보를 덧붙이거나 바꿉니다. 비어 있는 칸은 원래 정보를 그대로 보여줘요.
create table if not exists public.facility_info (
  facility_id   text primary key check (char_length(facility_id) between 1 and 40),
  facility_type text not null check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  facility_name text check (char_length(facility_name) <= 100),
  region        text check (char_length(region) <= 10),
  phone         text check (char_length(phone) <= 30),
  homepage      text check (char_length(homepage) <= 300 and homepage ~* '^https?://'),
  email         text check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  intro         text check (char_length(intro) <= 2000),
  photos        text[] not null default '{}' check (cardinality(photos) <= 10),
  prices        jsonb check (prices is null or jsonb_typeof(prices) = 'object'),   -- 실버타운 가격표 (data/silver-prices.js 와 같은 모양)
  extra         jsonb not null default '{}' check (jsonb_typeof(extra) = 'object'), -- 운영시간·서비스 지역·비급여 비용 등
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid() references auth.users (id) on delete set null
);

alter table public.facility_info enable row level security;

drop policy if exists "facility info is readable by everyone" on public.facility_info;
create policy "facility info is readable by everyone"
  on public.facility_info for select
  to anon, authenticated
  using (true);

drop policy if exists "admins can write facility info" on public.facility_info;
create policy "admins can write facility info"
  on public.facility_info for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.facility_info from anon, authenticated;
grant select on public.facility_info to anon, authenticated;
grant insert, update, delete on public.facility_info to authenticated;

-- 고친 시각·고친 사람 자동 기록
create or replace function public.facility_info_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists facility_info_touch on public.facility_info;
create trigger facility_info_touch
  before insert or update on public.facility_info
  for each row execute function public.facility_info_touch();

-- ---------- 2. 시설 사진 보관함 (Supabase Storage) ----------
-- 누구나 사진을 볼 수 있고, 올리기·지우기는 관리자만 가능. 사진 1장 최대 5MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('facility-photos', 'facility-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins can upload facility photos" on storage.objects;
create policy "admins can upload facility photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'facility-photos' and public.is_admin());

drop policy if exists "admins can update facility photos" on storage.objects;
create policy "admins can update facility photos"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'facility-photos' and public.is_admin());

drop policy if exists "admins can delete facility photos" on storage.objects;
create policy "admins can delete facility photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'facility-photos' and public.is_admin());

drop policy if exists "admins can list facility photos" on storage.objects;
create policy "admins can list facility photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'facility-photos' and public.is_admin());
