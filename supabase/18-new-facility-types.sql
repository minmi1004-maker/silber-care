-- 18단계: 새 시설 종류 받기 — 복지용구(welfare)·방문목욕(bath)·방문간호(nurse)·단기보호(short) (2026-12-18)
--   사이트에 새로 들어간 종류의 시설도 시설 정보 입력(관리자·담당자), 담당자 지정·신청, 문의, 시설 모으기를
--   다른 시설과 똑같이 쓸 수 있게 "허용하는 종류 목록"을 넓혀요. 빈자리는 이 종류들에는 쓰지 않아서 그대로 둬요.
-- 17 다음에 실행하세요. 여러 번 실행해도 괜찮아요.

-- 1) 표의 종류 검사 바꾸기 (예전 검사를 지우고 새 목록으로 다시 걸어요)
do $do$
declare
  t text;
  c record;
begin
  foreach t in array array['facility_info', 'facility_managers', 'inquiries', 'manager_applications', 'facility_contacts'] loop
    for c in
      select con.conname from pg_constraint con
       where con.conrelid = ('public.' || t)::regclass and con.contype = 'c'
         and pg_get_constraintdef(con.oid) ilike '%facility_type%'
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    execute format('alter table public.%I add constraint %I check (facility_type in (''silver'', ''homecare'', ''daycare'', ''nursing'', ''welfare'', ''bath'', ''nurse'', ''short''))', t, t || '_facility_type_check');
  end loop;
end
$do$;

-- 2) 종류를 저장하는 함수 3개: 새 종류도 그대로 저장 (전에는 모르는 종류면 비워 뒀어요)
--    아래는 06·05·07 의 함수와 같고, 종류 목록만 넓혔어요.

create or replace function public.inquiry_create(
  p_facility_id text, p_facility_name text, p_facility_type text, p_region text,
  p_author text, p_phone text, p_email text, p_body text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_body text := btrim(coalesce(p_body, ''));
  v_author text := left(btrim(coalesce(p_author, '')), 20);
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := nullif(btrim(coalesce(p_email, '')), '');
begin
  if auth.uid() is null then
    raise exception '로그인 후 문의할 수 있어요' using errcode = 'P0001';
  end if;
  if v_author = '' then
    raise exception '작성자를 적어 주세요' using errcode = 'P0001';
  end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 9 then
    raise exception '연락처를 숫자로 정확히 적어 주세요 (예: 010-1234-5678)' using errcode = 'P0001';
  end if;
  if v_email is not null and (char_length(v_email) > 200 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception '이메일 주소를 확인해 주세요' using errcode = 'P0001';
  end if;
  if char_length(v_body) < 5 then
    raise exception '문의 내용을 5자 이상 적어 주세요' using errcode = 'P0001';
  end if;
  if char_length(v_body) > 2000 then
    raise exception '문의 내용은 2000자까지 적을 수 있어요' using errcode = 'P0001';
  end if;
  if (select count(*) from public.inquiries where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception '문의는 하루 10건까지 남길 수 있어요' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.inquiry_messages m join public.inquiries i on i.id = m.inquiry_id
     where i.user_id = auth.uid() and m.user_id = auth.uid() and m.body = v_body and m.created_at > now() - interval '1 day'
  ) then
    raise exception '같은 내용의 문의를 이미 남기셨어요' using errcode = 'P0001';
  end if;
  insert into public.inquiries (facility_id, facility_name, facility_type, region, user_id, author, contact_phone, contact_email)
  values (
    left(btrim(p_facility_id), 40), left(p_facility_name, 100),
    case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing', 'welfare', 'bath', 'nurse', 'short') then p_facility_type end,
    left(p_region, 10), auth.uid(), v_author, v_phone, v_email
  )
  returning id into v_id;
  insert into public.inquiry_messages (inquiry_id, user_id, role, body) values (v_id, auth.uid(), 'customer', v_body);
  return v_id;
end;
$$;

create or replace function public.admin_set_manager(
  p_user_id uuid, p_facility_id text, p_facility_name text, p_facility_type text, p_region text, p_on boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  if p_on then
    if not exists (select 1 from auth.users where id = p_user_id) then
      raise exception '회원을 찾을 수 없어요' using errcode = 'P0001';
    end if;
    insert into public.facility_managers (user_id, facility_id, facility_name, facility_type, region)
    values (p_user_id, p_facility_id, left(p_facility_name, 100),
            case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing', 'welfare', 'bath', 'nurse', 'short') then p_facility_type end, left(p_region, 10))
    on conflict (user_id, facility_id) do update
      set facility_name = excluded.facility_name, facility_type = excluded.facility_type, region = excluded.region;
  else
    delete from public.facility_managers where user_id = p_user_id and facility_id = p_facility_id;
  end if;
end;
$$;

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
    case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing', 'welfare', 'bath', 'nurse', 'short') then p_facility_type end,
    left(p_region, 10), left(btrim(p_name), 30), left(btrim(p_position), 30), v_phone, v_email,
    substr(v_biz, 1, 3) || '-' || substr(v_biz, 4, 2) || '-' || substr(v_biz, 6, 5),
    p_doc_path, nullif(left(btrim(coalesce(p_message, '')), 1000), ''), left(p_terms_version, 20)
  )
  returning id into v_id;
  return v_id;
end;
$$;
