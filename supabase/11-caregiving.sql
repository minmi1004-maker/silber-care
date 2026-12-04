-- 11단계: 간병 매칭 (보호자 간병 요청 → 간병인 지원 → 보호자 선택 → 서로 연락처 공개)
-- 10-application-retention.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다. ("Run and enable RLS" 를 눌러도 괜찮아요)
--
-- 누가 무엇을 볼 수 있나요?
--   보호자: 내가 올린 간병 요청과 거기에 온 지원 (간병인 이름 일부·경력·자격 등. 연락처는 선택한 간병인만)
--   간병인: 관리자 승인 뒤, 진행 중인 간병 요청 (보호자 연락처·병원 이름은 선택된 뒤에만)
--   관리자: 모두
-- 쓰기는 아래 함수로만 할 수 있어요. 환자 상태는 건강 정보(민감정보)라 별도 동의를 받아요.

-- ---------- 1. 간병인 ----------
create table if not exists public.caregivers (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 20),
  gender        text not null check (gender in ('여', '남')),
  birth_year    int  not null check (birth_year between 1930 and 2010),
  phone         text not null check (char_length(phone) <= 20),
  email         text not null check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  regions       text[] not null check (cardinality(regions) between 1 and 17),   -- 일할 수 있는 시·도
  career_years  int  not null default 0 check (career_years between 0 and 60),
  licenses      text[] not null default '{}' check (cardinality(licenses) <= 10),  -- 요양보호사, 간호조무사 등
  skills        text[] not null default '{}' check (cardinality(skills) <= 20),    -- 치매, 석션, 욕창 관리 등
  work_types    text[] not null default '{}' check (cardinality(work_types) <= 5), -- 24h, hourly
  intro         text check (char_length(intro) <= 1000),
  doc_path      text check (char_length(doc_path) <= 300),  -- 비공개 보관함(caregiver-docs) 안의 자격증·신분 확인 서류
  terms_version text not null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  admin_note    text check (char_length(admin_note) <= 500),
  decided_at    timestamptz,
  decided_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.caregivers enable row level security;
drop policy if exists "caregiver reads own, admin all" on public.caregivers;
create policy "caregiver reads own, admin all"
  on public.caregivers for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
revoke all on public.caregivers from anon, authenticated;
grant select on public.caregivers to authenticated;

-- 승인된 간병인인지
create or replace function public.is_caregiver()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.caregivers where user_id = auth.uid() and status = 'approved'); $$;
revoke all on function public.is_caregiver() from public;
grant execute on function public.is_caregiver() to authenticated;

-- 비공개 서류 보관함 (본인 폴더에 올리기, 본인·관리자만 보기)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('caregiver-docs', 'caregiver-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "caregivers upload own docs" on storage.objects;
create policy "caregivers upload own docs"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'caregiver-docs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "caregivers and admins read docs" on storage.objects;
create policy "caregivers and admins read docs"
  on storage.objects for select to authenticated
  using (bucket_id = 'caregiver-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "caregivers and admins delete docs" on storage.objects;
create policy "caregivers and admins delete docs"
  on storage.objects for delete to authenticated
  using (bucket_id = 'caregiver-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- 간병인 등록 신청 (처음 신청·반려 뒤 다시 신청). 승인된 뒤에는 caregiver_update 로 일부만 고쳐요
create or replace function public.caregiver_apply(
  p_name text, p_gender text, p_birth_year int, p_phone text, p_email text, p_regions text[],
  p_career_years int, p_licenses text[], p_skills text[], p_work_types text[], p_intro text,
  p_doc_path text, p_terms_version text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_cur public.caregivers;
  v_phone text := btrim(coalesce(p_phone, ''));
begin
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = 'P0001'; end if;
  select * into v_cur from public.caregivers where user_id = auth.uid();
  if found and v_cur.status in ('approved', 'suspended') then
    raise exception '이미 등록된 간병인이에요' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_name), '') = '' then raise exception '이름을 적어 주세요' using errcode = 'P0001'; end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요 (예: 010-1234-5678)' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_regions), 0) = 0 then raise exception '일할 수 있는 지역을 골라 주세요' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_work_types), 0) = 0 then raise exception '가능한 근무 형태를 골라 주세요' using errcode = 'P0001'; end if;
  if p_doc_path is null or (storage.foldername(p_doc_path))[1] <> auth.uid()::text
     or not exists (select 1 from storage.objects where bucket_id = 'caregiver-docs' and name = p_doc_path) then
    raise exception '자격증 또는 신분 확인 서류를 첨부해 주세요' using errcode = 'P0001';
  end if;
  insert into public.caregivers (user_id, name, gender, birth_year, phone, email, regions, career_years, licenses, skills,
                                 work_types, intro, doc_path, terms_version, status, admin_note, decided_at, decided_by, updated_at)
  values (auth.uid(), left(btrim(p_name), 20), p_gender, p_birth_year, v_phone, btrim(p_email), p_regions,
          coalesce(p_career_years, 0), coalesce(p_licenses, '{}'), coalesce(p_skills, '{}'), p_work_types,
          nullif(left(btrim(coalesce(p_intro, '')), 1000), ''), p_doc_path, p_terms_version, 'pending', null, null, null, now())
  on conflict (user_id) do update set
    name = excluded.name, gender = excluded.gender, birth_year = excluded.birth_year, phone = excluded.phone,
    email = excluded.email, regions = excluded.regions, career_years = excluded.career_years, licenses = excluded.licenses,
    skills = excluded.skills, work_types = excluded.work_types, intro = excluded.intro, doc_path = excluded.doc_path,
    terms_version = excluded.terms_version, status = 'pending', admin_note = null, decided_at = null, decided_by = null,
    updated_at = now();
end;
$$;
revoke all on function public.caregiver_apply(text, text, int, text, text, text[], int, text[], text[], text[], text, text, text) from public;
grant execute on function public.caregiver_apply(text, text, int, text, text, text[], int, text[], text[], text[], text, text, text) to authenticated;

-- 승인된 간병인이 고칠 수 있는 칸 (이름·성별·나이·자격증은 관리자 확인이 필요해서 못 고쳐요)
create or replace function public.caregiver_update(
  p_phone text, p_email text, p_regions text[], p_career_years int, p_skills text[], p_work_types text[], p_intro text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_phone text := btrim(coalesce(p_phone, ''));
begin
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_regions), 0) = 0 then raise exception '일할 수 있는 지역을 골라 주세요' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_work_types), 0) = 0 then raise exception '가능한 근무 형태를 골라 주세요' using errcode = 'P0001'; end if;
  update public.caregivers
     set phone = v_phone, email = btrim(p_email), regions = p_regions, career_years = coalesce(p_career_years, 0),
         skills = coalesce(p_skills, '{}'), work_types = p_work_types,
         intro = nullif(left(btrim(coalesce(p_intro, '')), 1000), ''), updated_at = now()
   where user_id = auth.uid() and status = 'approved';
  if not found then raise exception '승인된 간병인만 고칠 수 있어요' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function public.caregiver_update(text, text, text[], int, text[], text[], text) from public;
grant execute on function public.caregiver_update(text, text, text[], int, text[], text[], text) to authenticated;

-- 관리자: 승인 · 반려 · 활동 정지
create or replace function public.admin_decide_caregiver(p_user_id uuid, p_status text, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.admin_guard();
  if p_status not in ('approved', 'rejected', 'suspended') then
    raise exception '알 수 없는 처리예요' using errcode = 'P0001';
  end if;
  if p_status <> 'approved' and coalesce(btrim(p_note), '') = '' then
    raise exception '사유를 적어 주세요 (간병인에게 보여요)' using errcode = 'P0001';
  end if;
  update public.caregivers
     set status = p_status, admin_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         decided_at = now(), decided_by = auth.uid()
   where user_id = p_user_id;
  if not found then raise exception '간병인을 찾을 수 없어요' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function public.admin_decide_caregiver(uuid, text, text) from public;
grant execute on function public.admin_decide_caregiver(uuid, text, text) to authenticated;

-- ---------- 2. 간병 요청 ----------
create table if not exists public.care_requests (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  place_type     text not null check (place_type in ('hospital', 'nursing_hospital', 'home', 'etc')),
  region         text not null check (char_length(region) <= 10),
  district       text check (char_length(district) <= 30),
  place_name     text check (char_length(place_name) <= 100),          -- 병원 이름 (선택된 간병인에게만)
  care_type      text not null check (care_type in ('24h', 'hourly')),
  hours          text check (char_length(hours) <= 60),                -- 시간제일 때 (예: 평일 9~18시)
  start_date     date not null,
  end_date       date,
  patient_gender text not null check (patient_gender in ('여', '남')),
  patient_age    int  not null check (patient_age between 0 and 120),
  mobility       text not null check (mobility in ('walk', 'assist', 'bed')),
  dementia       text not null check (dementia in ('none', 'mild', 'severe')),
  needs          text[] not null default '{}' check (cardinality(needs) <= 20),
  condition      text check (char_length(condition) <= 500),           -- 진단명·상태 (건강 정보)
  pref_gender    text not null default 'any' check (pref_gender in ('any', '여', '남')),
  budget         int  check (budget between 0 and 2000000),            -- 희망 금액 (원, 24시간은 하루 / 시간제는 시간당)
  message        text check (char_length(message) <= 1000),
  contact_name   text not null check (char_length(contact_name) between 1 and 20),
  contact_phone  text not null check (char_length(contact_phone) <= 20),
  terms_version  text not null,
  status         text not null default 'open' check (status in ('open', 'matched', 'done', 'cancelled')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists care_requests_open_idx on public.care_requests (status, region, start_date);
create index if not exists care_requests_user_idx on public.care_requests (user_id, created_at desc);
alter table public.care_requests enable row level security;
drop policy if exists "requester reads own, admin all" on public.care_requests;
create policy "requester reads own, admin all"
  on public.care_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
revoke all on public.care_requests from anon, authenticated;
grant select on public.care_requests to authenticated;

create or replace function public.care_request_create(
  p_place_type text, p_region text, p_district text, p_place_name text, p_care_type text, p_hours text,
  p_start_date date, p_end_date date, p_patient_gender text, p_patient_age int, p_mobility text, p_dementia text,
  p_needs text[], p_condition text, p_pref_gender text, p_budget int, p_message text,
  p_contact_name text, p_contact_phone text, p_terms_version text
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint;
  v_phone text := btrim(coalesce(p_contact_phone, ''));
begin
  if auth.uid() is null then raise exception '로그인 후 간병을 요청할 수 있어요' using errcode = 'P0001'; end if;
  if coalesce(btrim(p_contact_name), '') = '' then raise exception '보호자 이름을 적어 주세요' using errcode = 'P0001'; end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요 (예: 010-1234-5678)' using errcode = 'P0001';
  end if;
  if p_start_date is null or p_start_date < current_date - 1 then
    raise exception '시작일을 확인해 주세요' using errcode = 'P0001';
  end if;
  if p_end_date is not null and p_end_date < p_start_date then
    raise exception '종료일이 시작일보다 빨라요' using errcode = 'P0001';
  end if;
  if (select count(*) from public.care_requests where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
    raise exception '간병 요청은 하루 5건까지 올릴 수 있어요' using errcode = 'P0001';
  end if;
  insert into public.care_requests (user_id, place_type, region, district, place_name, care_type, hours, start_date, end_date,
    patient_gender, patient_age, mobility, dementia, needs, condition, pref_gender, budget, message,
    contact_name, contact_phone, terms_version)
  values (auth.uid(), p_place_type, left(p_region, 10), nullif(left(btrim(coalesce(p_district, '')), 30), ''),
    nullif(left(btrim(coalesce(p_place_name, '')), 100), ''), p_care_type,
    case when p_care_type = 'hourly' then nullif(left(btrim(coalesce(p_hours, '')), 60), '') end,
    p_start_date, p_end_date, p_patient_gender, p_patient_age, p_mobility, p_dementia, coalesce(p_needs, '{}'),
    nullif(left(btrim(coalesce(p_condition, '')), 500), ''), coalesce(p_pref_gender, 'any'), p_budget,
    nullif(left(btrim(coalesce(p_message, '')), 1000), ''), left(btrim(p_contact_name), 20), v_phone, p_terms_version)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.care_request_create(text, text, text, text, text, text, date, date, text, int, text, text, text[], text, text, int, text, text, text, text) from public;
grant execute on function public.care_request_create(text, text, text, text, text, text, date, date, text, int, text, text, text[], text, text, int, text, text, text, text) to authenticated;

-- 보호자: 요청 마감(간병 끝남) · 취소
create or replace function public.care_request_set_status(p_id bigint, p_status text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_status not in ('done', 'cancelled') then raise exception '알 수 없는 처리예요' using errcode = 'P0001'; end if;
  update public.care_requests set status = p_status, updated_at = now()
   where id = p_id and (user_id = auth.uid() or public.is_admin())
     and status in ('open', 'matched');
  if not found then raise exception '처리할 수 없는 요청이에요' using errcode = 'P0001'; end if;
  if p_status = 'cancelled' then
    update public.care_proposals set status = 'declined' where request_id = p_id and status = 'sent';
  end if;
end;
$$;

-- ---------- 3. 간병인 지원 ----------
create table if not exists public.care_proposals (
  id           bigint generated always as identity primary key,
  request_id   bigint not null references public.care_requests (id) on delete cascade,
  caregiver_id uuid not null references public.caregivers (user_id) on delete cascade,
  rate         int  not null check (rate between 1000 and 2000000),  -- 24시간은 하루 금액, 시간제는 시간당 금액 (원)
  message      text check (char_length(message) <= 500),
  status       text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'withdrawn')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (request_id, caregiver_id)
);
create index if not exists care_proposals_caregiver_idx on public.care_proposals (caregiver_id, created_at desc);
alter table public.care_proposals enable row level security;
drop policy if exists "proposal visible to caregiver, admin" on public.care_proposals;
create policy "proposal visible to caregiver, admin"
  on public.care_proposals for select to authenticated
  using (caregiver_id = auth.uid() or public.is_admin());
revoke all on public.care_proposals from anon, authenticated;
grant select on public.care_proposals to authenticated;

revoke all on function public.care_request_set_status(bigint, text) from public;
grant execute on function public.care_request_set_status(bigint, text) to authenticated;

-- 간병인: 진행 중인 간병 요청 목록 (보호자 이름·연락처·병원 이름은 빼고)
create or replace function public.care_jobs(p_region text default null)
returns table (
  id bigint, place_type text, region text, district text, care_type text, hours text, start_date date, end_date date,
  patient_gender text, patient_age int, mobility text, dementia text, needs text[], condition text, pref_gender text,
  budget int, message text, created_at timestamptz, proposals int, my_status text
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (public.is_caregiver() or public.is_admin()) then
    raise exception '승인된 간병인만 볼 수 있어요' using errcode = 'P0001';
  end if;
  return query
    select r.id, r.place_type, r.region, r.district, r.care_type, r.hours, r.start_date, r.end_date,
           r.patient_gender, r.patient_age, r.mobility, r.dementia, r.needs, r.condition, r.pref_gender,
           r.budget, r.message, r.created_at,
           (select count(*)::int from public.care_proposals p where p.request_id = r.id and p.status in ('sent', 'accepted')),
           (select p.status from public.care_proposals p where p.request_id = r.id and p.caregiver_id = auth.uid())
      from public.care_requests r
     where r.status = 'open'
       and coalesce(r.end_date, r.start_date) >= current_date
       and (p_region is null or r.region = p_region)
       and r.user_id <> auth.uid()
     order by r.start_date, r.created_at desc
     limit 200;
end;
$$;
revoke all on function public.care_jobs(text) from public;
grant execute on function public.care_jobs(text) to authenticated;

-- 간병인: 지원하기 (같은 요청에 다시 지원하면 금액·메시지를 바꿔요)
create or replace function public.care_propose(p_request_id bigint, p_rate int, p_message text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_req public.care_requests;
begin
  if not public.is_caregiver() then raise exception '승인된 간병인만 지원할 수 있어요' using errcode = 'P0001'; end if;
  select * into v_req from public.care_requests where id = p_request_id;
  if not found or v_req.status <> 'open' then raise exception '마감된 간병 요청이에요' using errcode = 'P0001'; end if;
  if v_req.user_id = auth.uid() then raise exception '내가 올린 요청에는 지원할 수 없어요' using errcode = 'P0001'; end if;
  if p_rate is null or p_rate < 1000 then raise exception '금액을 적어 주세요' using errcode = 'P0001'; end if;
  if (select count(*) from public.care_proposals where caregiver_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception '지원은 하루 30건까지 할 수 있어요' using errcode = 'P0001';
  end if;
  insert into public.care_proposals (request_id, caregiver_id, rate, message)
  values (p_request_id, auth.uid(), p_rate, nullif(left(btrim(coalesce(p_message, '')), 500), ''))
  on conflict (request_id, caregiver_id) do update
    set rate = excluded.rate, message = excluded.message, status = 'sent', updated_at = now()
    where public.care_proposals.status in ('sent', 'withdrawn');
end;
$$;
revoke all on function public.care_propose(bigint, int, text) from public;
grant execute on function public.care_propose(bigint, int, text) to authenticated;

-- 간병인: 지원 취소
create or replace function public.care_withdraw(p_proposal_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.care_proposals set status = 'withdrawn', updated_at = now()
   where id = p_proposal_id and caregiver_id = auth.uid() and status = 'sent';
  if not found then raise exception '취소할 수 없는 지원이에요' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function public.care_withdraw(bigint) from public;
grant execute on function public.care_withdraw(bigint) to authenticated;

-- 간병인: 내 지원 목록 (선택된 요청은 보호자 이름·연락처·병원 이름까지)
create or replace function public.care_my_proposals()
returns table (
  proposal_id bigint, rate int, proposal_message text, proposal_status text, proposed_at timestamptz,
  request_id bigint, request_status text, place_type text, region text, district text, care_type text, hours text,
  start_date date, end_date date, patient_gender text, patient_age int, mobility text, dementia text, needs text[],
  condition text, message text, place_name text, contact_name text, contact_phone text
)
language sql stable security definer set search_path = public
as $$
  select p.id, p.rate, p.message, p.status, p.created_at,
         r.id, r.status, r.place_type, r.region, r.district, r.care_type, r.hours, r.start_date, r.end_date,
         r.patient_gender, r.patient_age, r.mobility, r.dementia, r.needs, r.condition, r.message,
         case when p.status = 'accepted' then r.place_name end,
         case when p.status = 'accepted' then r.contact_name end,
         case when p.status = 'accepted' then r.contact_phone end
    from public.care_proposals p join public.care_requests r on r.id = p.request_id
   where p.caregiver_id = auth.uid()
   order by p.created_at desc
   limit 200;
$$;
revoke all on function public.care_my_proposals() from public;
grant execute on function public.care_my_proposals() to authenticated;

-- 보호자: 내 요청에 온 지원 (간병인 이름은 일부만. 선택한 간병인은 이름·연락처 전체)
create or replace function public.care_request_proposals(p_request_id bigint)
returns table (
  proposal_id bigint, rate int, message text, status text, created_at timestamptz,
  caregiver_name text, gender text, age_band text, career_years int, licenses text[], skills text[], work_types text[],
  intro text, phone text
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.care_requests where id = p_request_id and (user_id = auth.uid() or public.is_admin())) then
    raise exception '볼 수 없는 요청이에요' using errcode = 'P0001';
  end if;
  return query
    select p.id, p.rate, p.message, p.status, p.created_at,
           case when p.status = 'accepted' or public.is_admin() then c.name
                else left(c.name, 1) || repeat('○', greatest(char_length(c.name) - 1, 1)) end,
           c.gender,
           ((extract(year from now())::int - c.birth_year) / 10 * 10)::text || '대',
           c.career_years, c.licenses, c.skills, c.work_types, c.intro,
           case when p.status = 'accepted' or public.is_admin() then c.phone end
      from public.care_proposals p join public.caregivers c on c.user_id = p.caregiver_id
     where p.request_id = p_request_id and p.status in ('sent', 'accepted')
     order by (p.status = 'accepted') desc, p.created_at;
end;
$$;
revoke all on function public.care_request_proposals(bigint) from public;
grant execute on function public.care_request_proposals(bigint) to authenticated;

-- 보호자: 간병인 선택 → 서로 연락처 공개, 나머지 지원은 마감
create or replace function public.care_accept(p_proposal_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_p public.care_proposals;
begin
  select * into v_p from public.care_proposals where id = p_proposal_id;
  if not found or v_p.status <> 'sent' then raise exception '선택할 수 없는 지원이에요' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.care_requests where id = v_p.request_id and user_id = auth.uid() and status = 'open') then
    raise exception '선택할 수 없는 요청이에요' using errcode = 'P0001';
  end if;
  update public.care_proposals set status = 'accepted', updated_at = now() where id = p_proposal_id;
  update public.care_proposals set status = 'declined', updated_at = now()
   where request_id = v_p.request_id and id <> p_proposal_id and status = 'sent';
  update public.care_requests set status = 'matched', updated_at = now() where id = v_p.request_id;
end;
$$;
revoke all on function public.care_accept(bigint) from public;
grant execute on function public.care_accept(bigint) to authenticated;

-- ---------- 4. 관리자 현황 숫자에 간병 추가 ----------
create or replace function public.admin_stats()
returns json
language plpgsql security definer set search_path = public
as $$
begin
  perform public.admin_guard();
  return json_build_object(
    'reviews',        (select count(*) from public.reviews),
    'reviews_today',  (select count(*) from public.reviews where created_at > now() - interval '1 day'),
    'hidden',         (select count(*) from public.reviews where hidden),
    'reported',       (select count(*) from public.reviews where report_count > 0),
    'users',          (select count(*) from auth.users),
    'users_today',    (select count(*) from auth.users where created_at > now() - interval '1 day'),
    'inquiries_open', (select count(*) from public.inquiries where status = 'open'),
    'inquiries',      (select count(*) from public.inquiries),
    'applications_pending', (select count(*) from public.manager_applications where status = 'pending'),
    'caregivers_pending',   (select count(*) from public.caregivers where status = 'pending'),
    'care_open',            (select count(*) from public.care_requests where status = 'open')
  );
end;
$$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;

-- ---------- 5. 알림 메일 ----------
-- 간병인 등록 신청 → 관리자 / 심사 결과 → 간병인
create or replace function private.notify_caregiver()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    perform private.send_notify(jsonb_build_object(
      'kind', 'cg_apply',
      'to', (select coalesce(jsonb_agg(distinct u.email), '[]'::jsonb) from auth.users u join public.admins a on a.user_id = u.id where u.email is not null),
      'author', new.name
    ));
  elsif tg_op = 'UPDATE' and new.status <> old.status and new.status in ('approved', 'rejected', 'suspended') then
    perform private.send_notify(jsonb_build_object(
      'kind', 'cg_' || new.status,
      'to', jsonb_build_array(new.email),
      'author', new.name,
      'body', coalesce(new.admin_note, '')
    ));
  end if;
  return new;
exception when others then
  raise warning 'caregiver notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_caregiver() from public, anon, authenticated;
drop trigger if exists caregiver_notify on public.caregivers;
create trigger caregiver_notify after insert or update on public.caregivers
  for each row execute function private.notify_caregiver();

-- 새 간병 요청 → 관리자
create or replace function private.notify_care_request()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform private.send_notify(jsonb_build_object(
    'kind', 'care_request',
    'to', (select coalesce(jsonb_agg(distinct u.email), '[]'::jsonb) from auth.users u join public.admins a on a.user_id = u.id where u.email is not null),
    'facility_name', new.region || coalesce(' ' || new.district, ''),
    'author', new.contact_name,
    'body', to_char(new.start_date, 'YYYY-MM-DD') || ' 시작 · ' || case new.care_type when '24h' then '24시간 상주' else '시간제' end
  ));
  return new;
exception when others then
  raise warning 'care request notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_care_request() from public, anon, authenticated;
drop trigger if exists care_request_notify on public.care_requests;
create trigger care_request_notify after insert on public.care_requests
  for each row execute function private.notify_care_request();

-- 새 지원 → 보호자(로그인 이메일) / 선택됨 → 간병인
create or replace function private.notify_care_proposal()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_req public.care_requests;
  v_cg public.caregivers;
begin
  select * into v_req from public.care_requests where id = new.request_id;
  select * into v_cg from public.caregivers where user_id = new.caregiver_id;
  if new.status = 'sent' and (tg_op = 'INSERT' or old.status <> 'sent') then
    perform private.send_notify(jsonb_build_object(
      'kind', 'care_proposal',
      'to', (select coalesce(jsonb_agg(u.email), '[]'::jsonb) from auth.users u where u.id = v_req.user_id and u.email is not null),
      'author', v_req.contact_name,
      'facility_name', v_req.region || coalesce(' ' || v_req.district, ''),
      'body', new.rate::text
    ));
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status <> 'accepted' then
    perform private.send_notify(jsonb_build_object(
      'kind', 'care_matched',
      'to', jsonb_build_array(v_cg.email),
      'author', v_cg.name,
      'facility_name', v_req.region || coalesce(' ' || v_req.district, ''),
      'body', to_char(v_req.start_date, 'YYYY-MM-DD')
    ));
  end if;
  return new;
exception when others then
  raise warning 'care proposal notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_care_proposal() from public, anon, authenticated;
drop trigger if exists care_proposal_notify on public.care_proposals;
create trigger care_proposal_notify after insert or update on public.care_proposals
  for each row execute function private.notify_care_proposal();

select '간병 매칭 준비 완료' as result;
