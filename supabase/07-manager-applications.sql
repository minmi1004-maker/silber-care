-- 7단계: 시설 담당자 신청 (신청 양식 + 사업자등록증 첨부 + 책임 동의 → 관리자 심사 → 승인하면 담당자 지정)
-- 06-inquiry-contact-notify.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다. ("Run and enable RLS" 를 눌러도 괜찮아요)

-- ---------- 1. 신청서 ----------
create table if not exists public.manager_applications (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  facility_id    text not null check (char_length(facility_id) between 1 and 40),
  facility_name  text check (char_length(facility_name) <= 100),
  facility_type  text check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  region         text check (char_length(region) <= 10),
  applicant_name text not null check (char_length(applicant_name) between 1 and 30),
  position       text not null check (char_length(position) between 1 and 30),
  phone          text not null check (char_length(phone) <= 20),
  email          text not null check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  biz_no         text not null check (biz_no ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$'),
  doc_path       text not null check (char_length(doc_path) <= 300),  -- 비공개 보관함(manager-docs) 안의 사업자등록증 파일
  message        text check (char_length(message) <= 1000),
  terms_version  text not null,                                       -- 동의한 시설 담당자 약관 버전
  agreed_at      timestamptz not null default now(),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note     text check (char_length(admin_note) <= 500),         -- 반려 사유 등 (신청자에게 보여요)
  decided_at     timestamptz,
  decided_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists manager_applications_status_idx on public.manager_applications (status, created_at desc);

alter table public.manager_applications enable row level security;
drop policy if exists "applicant or admin can read" on public.manager_applications;
create policy "applicant or admin can read"
  on public.manager_applications for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

revoke all on public.manager_applications from anon, authenticated;
grant select on public.manager_applications to authenticated;

-- ---------- 2. 사업자등록증 보관함 (비공개: 올린 본인과 관리자만 볼 수 있어요) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('manager-docs', 'manager-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 파일은 "회원번호/파일이름" 으로 저장해요. 내 폴더에만 올릴 수 있어요.
drop policy if exists "applicants upload own docs" on storage.objects;
create policy "applicants upload own docs"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'manager-docs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "applicants and admins read docs" on storage.objects;
create policy "applicants and admins read docs"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'manager-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

drop policy if exists "applicants and admins delete docs" on storage.objects;
create policy "applicants and admins delete docs"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'manager-docs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------- 3. 신청하기 ----------
create or replace function public.manager_apply(
  p_facility_id text, p_facility_name text, p_facility_type text, p_region text,
  p_name text, p_position text, p_phone text, p_email text, p_biz_no text,
  p_doc_path text, p_message text, p_terms_version text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := btrim(coalesce(p_email, ''));
  v_biz text := regexp_replace(coalesce(p_biz_no, ''), '[^0-9]', '', 'g');
begin
  if auth.uid() is null then
    raise exception '로그인 후 신청할 수 있어요' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_facility_id), '') = '' then
    raise exception '담당할 시설을 골라 주세요' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_name), '') = '' or coalesce(btrim(p_position), '') = '' then
    raise exception '신청자 이름과 직책을 적어 주세요' using errcode = 'P0001';
  end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요 (예: 010-1234-5678)' using errcode = 'P0001';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception '이메일 주소를 확인해 주세요' using errcode = 'P0001';
  end if;
  if char_length(v_biz) <> 10 then
    raise exception '사업자등록번호 10자리를 적어 주세요' using errcode = 'P0001';
  end if;
  if coalesce(p_doc_path, '') !~ ('^' || auth.uid()::text || '/[^/]+$') then
    raise exception '사업자등록증 파일을 첨부해 주세요' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'manager-docs' and name = p_doc_path) then
    raise exception '사업자등록증 파일이 올라가지 않았어요. 다시 첨부해 주세요' using errcode = 'P0001';
  end if;
  if coalesce(p_terms_version, '') = '' then
    raise exception '약관에 동의해 주세요' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.facility_managers where user_id = auth.uid() and facility_id = p_facility_id) then
    raise exception '이미 이 시설의 담당자예요' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.manager_applications where user_id = auth.uid() and facility_id = p_facility_id and status = 'pending') then
    raise exception '이 시설은 이미 신청해서 심사 중이에요' using errcode = 'P0001';
  end if;
  if (select count(*) from public.manager_applications where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
    raise exception '신청은 하루 5건까지 할 수 있어요' using errcode = 'P0001';
  end if;
  insert into public.manager_applications (
    user_id, facility_id, facility_name, facility_type, region,
    applicant_name, position, phone, email, biz_no, doc_path, message, terms_version
  ) values (
    auth.uid(), left(btrim(p_facility_id), 40), left(p_facility_name, 100),
    case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing') then p_facility_type end,
    left(p_region, 10), left(btrim(p_name), 30), left(btrim(p_position), 30), v_phone, v_email,
    substr(v_biz, 1, 3) || '-' || substr(v_biz, 4, 2) || '-' || substr(v_biz, 6, 5),
    p_doc_path, nullif(left(btrim(coalesce(p_message, '')), 1000), ''), left(p_terms_version, 20)
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.manager_apply(text, text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.manager_apply(text, text, text, text, text, text, text, text, text, text, text, text) to authenticated;

-- ---------- 4. 관리자 심사: 승인하면 담당자로 지정, 반려하면 사유 남김 ----------
create or replace function public.admin_decide_application(p_id bigint, p_approve boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.manager_applications;
begin
  perform public.admin_guard();
  select * into v_app from public.manager_applications where id = p_id;
  if not found then
    raise exception '신청서를 찾을 수 없어요' using errcode = 'P0001';
  end if;
  if not p_approve and coalesce(btrim(p_note), '') = '' then
    raise exception '반려 사유를 적어 주세요 (신청자에게 보여요)' using errcode = 'P0001';
  end if;
  update public.manager_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         admin_note = nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         decided_at = now(), decided_by = auth.uid()
   where id = p_id;
  if p_approve then
    insert into public.facility_managers (user_id, facility_id, facility_name, facility_type, region)
    values (v_app.user_id, v_app.facility_id, v_app.facility_name, v_app.facility_type, v_app.region)
    on conflict (user_id, facility_id) do nothing;
  else
    delete from public.facility_managers where user_id = v_app.user_id and facility_id = v_app.facility_id;
  end if;
end;
$$;
revoke all on function public.admin_decide_application(bigint, boolean, text) from public;
grant execute on function public.admin_decide_application(bigint, boolean, text) to authenticated;

-- 현황 숫자에 "심사 기다리는 담당자 신청" 추가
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
    'users_today',    (select count(*) from auth.users where created_at > now() - interval '1 day'),
    'inquiries_open', (select count(*) from public.inquiries where status = 'open'),
    'inquiries',      (select count(*) from public.inquiries),
    'applications_pending', (select count(*) from public.manager_applications where status = 'pending')
  );
end;
$$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;

-- ---------- 5. 알림 메일: 새 신청 → 관리자, 심사 결과 → 신청자 ----------
create or replace function private.send_notify(p_body jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  if coalesce(jsonb_array_length(p_body->'to'), 0) = 0 then return; end if;
  select value into v_url from private.settings where key = 'notify_url';
  select value into v_secret from private.settings where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url, body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret),
    timeout_milliseconds := 20000
  );
exception when others then
  raise warning 'notify failed: %', sqlerrm;
end;
$$;
revoke all on function private.send_notify(jsonb) from public, anon, authenticated;

create or replace function private.notify_manager_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform private.send_notify(jsonb_build_object(
      'kind', 'application',
      'to', (select coalesce(jsonb_agg(distinct u.email), '[]'::jsonb) from auth.users u join public.admins a on a.user_id = u.id where u.email is not null),
      'facility_name', coalesce(new.facility_name, new.facility_id),
      'author', new.applicant_name,
      'position', new.position
    ));
  elsif tg_op = 'UPDATE' and new.status <> old.status and new.status in ('approved', 'rejected') then
    perform private.send_notify(jsonb_build_object(
      'kind', case when new.status = 'approved' then 'approved' else 'rejected' end,
      'to', jsonb_build_array(new.email),
      'facility_name', coalesce(new.facility_name, new.facility_id),
      'author', new.applicant_name,
      'body', coalesce(new.admin_note, '')
    ));
  end if;
  return new;
exception when others then
  raise warning 'application notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_manager_application() from public, anon, authenticated;

drop trigger if exists manager_application_notify on public.manager_applications;
create trigger manager_application_notify
  after insert or update on public.manager_applications
  for each row execute function private.notify_manager_application();
