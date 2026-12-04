-- 12단계: 간병 2단계 — 간병 후기 · 간병 요청 수정 · 새 요청을 그 지역 간병인에게 알림 · 간병인 서류 보관 기간
-- 11-caregiving.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다. ("Run and enable RLS" 를 눌러도 괜찮아요)

-- ---------- 1. 간병 후기 (간병 완료된 요청만, 요청 1건에 후기 1개) ----------
create table if not exists public.care_reviews (
  id           bigint generated always as identity primary key,
  request_id   bigint not null unique references public.care_requests (id) on delete cascade,
  caregiver_id uuid not null references public.caregivers (user_id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  rating       int  not null check (rating between 1 and 5),
  body         text not null check (char_length(body) between 5 and 500),
  hidden       boolean not null default false,  -- 관리자가 숨김
  created_at   timestamptz not null default now()
);
create index if not exists care_reviews_caregiver_idx on public.care_reviews (caregiver_id, created_at desc);
alter table public.care_reviews enable row level security;
drop policy if exists "care review visible to writer, caregiver, admin" on public.care_reviews;
create policy "care review visible to writer, caregiver, admin"
  on public.care_reviews for select to authenticated
  using (user_id = auth.uid() or caregiver_id = auth.uid() or public.is_admin());
revoke all on public.care_reviews from anon, authenticated;
grant select on public.care_reviews to authenticated;

create or replace function public.care_review_create(p_request_id bigint, p_rating int, p_body text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_cg uuid;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if not exists (select 1 from public.care_requests where id = p_request_id and user_id = auth.uid() and status = 'done') then
    raise exception '간병 완료된 내 요청에만 후기를 쓸 수 있어요' using errcode = 'P0001';
  end if;
  select caregiver_id into v_cg from public.care_proposals where request_id = p_request_id and status = 'accepted';
  if v_cg is null then raise exception '선택한 간병인이 없어요' using errcode = 'P0001'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception '별점을 골라 주세요' using errcode = 'P0001'; end if;
  if char_length(v_body) < 5 then raise exception '후기를 5자 이상 적어 주세요' using errcode = 'P0001'; end if;
  if v_body ~ '01[016789][- .]?[0-9]{3,4}[- .]?[0-9]{4}' then
    raise exception '후기에 전화번호는 적을 수 없어요' using errcode = 'P0001';
  end if;
  insert into public.care_reviews (request_id, caregiver_id, user_id, rating, body)
  values (p_request_id, v_cg, auth.uid(), p_rating, left(v_body, 500))
  on conflict (request_id) do nothing;
  if not found then raise exception '이미 후기를 남겼어요' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function public.care_review_create(bigint, int, text) from public;
grant execute on function public.care_review_create(bigint, int, text) to authenticated;

-- 보호자: 지원한 간병인의 후기 보기 (내 요청에 지원한 간병인만)
create or replace function public.care_caregiver_reviews(p_proposal_id bigint)
returns table (rating int, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_cg uuid;
begin
  select p.caregiver_id into v_cg
    from public.care_proposals p join public.care_requests r on r.id = p.request_id
   where p.id = p_proposal_id and (r.user_id = auth.uid() or public.is_admin());
  if v_cg is null then raise exception '볼 수 없는 간병인이에요' using errcode = 'P0001'; end if;
  return query
    select v.rating, v.body, v.created_at from public.care_reviews v
     where v.caregiver_id = v_cg and not v.hidden
     order by v.created_at desc limit 20;
end;
$$;
revoke all on function public.care_caregiver_reviews(bigint) from public;
grant execute on function public.care_caregiver_reviews(bigint) to authenticated;

-- 관리자: 후기 숨기기·다시 보이기·삭제
create or replace function public.admin_care_review_action(p_id bigint, p_action text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.admin_guard();
  if p_action = 'hide' then update public.care_reviews set hidden = true where id = p_id;
  elsif p_action = 'show' then update public.care_reviews set hidden = false where id = p_id;
  elsif p_action = 'delete' then delete from public.care_reviews where id = p_id;
  else raise exception '알 수 없는 처리예요' using errcode = 'P0001';
  end if;
end;
$$;
revoke all on function public.admin_care_review_action(bigint, text) from public;
grant execute on function public.admin_care_review_action(bigint, text) to authenticated;

-- 보호자가 보는 지원 목록에 간병인 평점 추가 (돌려주는 칸이 바뀌어서 지우고 다시 만들어요)
drop function if exists public.care_request_proposals(bigint);
create function public.care_request_proposals(p_request_id bigint)
returns table (
  proposal_id bigint, rate int, message text, status text, created_at timestamptz,
  caregiver_name text, gender text, age_band text, career_years int, licenses text[], skills text[], work_types text[],
  intro text, phone text, rating_avg numeric, rating_count int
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
           case when p.status = 'accepted' or public.is_admin() then c.phone end,
           (select round(avg(v.rating), 1) from public.care_reviews v where v.caregiver_id = c.user_id and not v.hidden),
           (select count(*)::int from public.care_reviews v where v.caregiver_id = c.user_id and not v.hidden)
      from public.care_proposals p join public.caregivers c on c.user_id = p.caregiver_id
     where p.request_id = p_request_id and p.status in ('sent', 'accepted')
     order by (p.status = 'accepted') desc, p.created_at;
end;
$$;
revoke all on function public.care_request_proposals(bigint) from public;
grant execute on function public.care_request_proposals(bigint) to authenticated;

-- ---------- 2. 간병 요청 수정 (간병인을 찾는 중일 때만) ----------
create or replace function public.care_request_update(
  p_id bigint, p_place_type text, p_region text, p_district text, p_place_name text, p_care_type text, p_hours text,
  p_start_date date, p_end_date date, p_patient_gender text, p_patient_age int, p_mobility text, p_dementia text,
  p_needs text[], p_condition text, p_pref_gender text, p_budget int, p_message text,
  p_contact_name text, p_contact_phone text
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_phone text := btrim(coalesce(p_contact_phone, ''));
begin
  if not exists (select 1 from public.care_requests where id = p_id and user_id = auth.uid() and status = 'open') then
    raise exception '간병인을 찾는 중인 내 요청만 고칠 수 있어요' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_contact_name), '') = '' then raise exception '보호자 이름을 적어 주세요' using errcode = 'P0001'; end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요 (예: 010-1234-5678)' using errcode = 'P0001';
  end if;
  if p_start_date is null then raise exception '시작일을 골라 주세요' using errcode = 'P0001'; end if;
  if p_end_date is not null and p_end_date < p_start_date then
    raise exception '종료일이 시작일보다 빨라요' using errcode = 'P0001';
  end if;
  update public.care_requests set
    place_type = p_place_type, region = left(p_region, 10), district = nullif(left(btrim(coalesce(p_district, '')), 30), ''),
    place_name = nullif(left(btrim(coalesce(p_place_name, '')), 100), ''), care_type = p_care_type,
    hours = case when p_care_type = 'hourly' then nullif(left(btrim(coalesce(p_hours, '')), 60), '') end,
    start_date = p_start_date, end_date = p_end_date, patient_gender = p_patient_gender, patient_age = p_patient_age,
    mobility = p_mobility, dementia = p_dementia, needs = coalesce(p_needs, '{}'),
    condition = nullif(left(btrim(coalesce(p_condition, '')), 500), ''), pref_gender = coalesce(p_pref_gender, 'any'),
    budget = p_budget, message = nullif(left(btrim(coalesce(p_message, '')), 1000), ''),
    contact_name = left(btrim(p_contact_name), 20), contact_phone = v_phone, updated_at = now()
  where id = p_id;
end;
$$;
revoke all on function public.care_request_update(bigint, text, text, text, text, text, text, date, date, text, int, text, text, text[], text, text, int, text, text, text) from public;
grant execute on function public.care_request_update(bigint, text, text, text, text, text, text, date, date, text, int, text, text, text[], text, text, int, text, text, text) to authenticated;

-- ---------- 3. 새 간병 요청 → 그 지역 간병인에게 알림 ----------
-- 간병인이 내 정보에서 끌 수 있어요. Gmail 하루 발송 한도(약 500명)를 생각해 요청 1건당 최대 30명에게만 보내요.
alter table public.caregivers add column if not exists notify_jobs boolean not null default true;

drop function if exists public.caregiver_update(text, text, text[], int, text[], text[], text);
create or replace function public.caregiver_update(
  p_phone text, p_email text, p_regions text[], p_career_years int, p_skills text[], p_work_types text[], p_intro text,
  p_notify_jobs boolean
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
         intro = nullif(left(btrim(coalesce(p_intro, '')), 1000), ''), notify_jobs = coalesce(p_notify_jobs, true), updated_at = now()
   where user_id = auth.uid() and status = 'approved';
  if not found then raise exception '승인된 간병인만 고칠 수 있어요' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function public.caregiver_update(text, text, text[], int, text[], text[], text, boolean) from public;
grant execute on function public.caregiver_update(text, text, text[], int, text[], text[], text, boolean) to authenticated;

create or replace function private.notify_care_request()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_where text := new.region || coalesce(' ' || new.district, '');
  v_what text := to_char(new.start_date, 'YYYY-MM-DD') || ' 시작 · ' || case new.care_type when '24h' then '24시간 상주' else '시간제' end;
begin
  -- 관리자
  perform private.send_notify(jsonb_build_object(
    'kind', 'care_request',
    'to', (select coalesce(jsonb_agg(distinct u.email), '[]'::jsonb) from auth.users u join public.admins a on a.user_id = u.id where u.email is not null),
    'facility_name', v_where, 'author', new.contact_name, 'body', v_what
  ));
  -- 그 지역·근무 형태·희망 성별이 맞는 간병인 (최대 30명, 숨은 참조)
  perform private.send_notify(jsonb_build_object(
    'kind', 'care_new_job',
    'to', (select coalesce(jsonb_agg(x.email), '[]'::jsonb) from (
             select c.email from public.caregivers c
              where c.status = 'approved' and c.notify_jobs and c.user_id <> new.user_id
                and new.region = any (c.regions) and new.care_type = any (c.work_types)
                and (new.pref_gender = 'any' or c.gender = new.pref_gender)
              order by random() limit 30) x),
    'facility_name', v_where, 'body', v_what
  ));
  return new;
exception when others then
  raise warning 'care request notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_care_request() from public, anon, authenticated;

-- ---------- 4. 간병인 서류 보관 기간 ----------
-- 반려된 간병인 신청: 반려 후 1년 뒤 신청 정보·서류 파기 / 승인·정지된 간병인: 회원 탈퇴 시까지 / 주인 없는 서류 파일: 정리
-- (담당자 신청 서류와 같은 방식: 관리자가 /admin 을 열 때 화면이 파일을 지우고 → 신청 정보를 지워요)
create or replace function public.admin_caregiver_retention_targets()
returns table (user_id uuid, doc_path text, kind text)
language plpgsql security definer set search_path = public
as $$
begin
  perform public.admin_guard();
  return query
    select c.user_id, c.doc_path, 'expired'::text
      from public.caregivers c
     where c.status = 'rejected' and c.decided_at < now() - interval '1 year'
    union all
    select null::uuid, o.name, 'orphan'::text
      from storage.objects o
     where o.bucket_id = 'caregiver-docs'
       and o.created_at < now() - interval '1 day'
       and not exists (select 1 from public.caregivers c where c.doc_path = o.name);
end;
$$;
revoke all on function public.admin_caregiver_retention_targets() from public;
grant execute on function public.admin_caregiver_retention_targets() to authenticated;

create or replace function public.admin_purge_caregivers(p_ids uuid[])
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
begin
  perform public.admin_guard();
  delete from public.caregivers c
   where c.user_id = any (p_ids) and c.status = 'rejected' and c.decided_at < now() - interval '1 year';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.admin_purge_caregivers(uuid[]) from public;
grant execute on function public.admin_purge_caregivers(uuid[]) to authenticated;

select '간병 2단계 준비 완료' as result;
