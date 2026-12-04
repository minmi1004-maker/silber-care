-- 6단계: 문의 연락처·이메일 칸 + 메일 알림
-- 05-inquiries.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다. 마지막에 나오는 "알림 비밀번호"를 Vercel 환경변수 NOTIFY_SECRET 에 넣어 주세요.
--
-- 알림 흐름: 문의·답변이 저장되면 → 데이터베이스가 받는 사람 메일 주소를 골라 → 우리 사이트의 /api/notify 로 보냄
--            → Vercel 서버가 Gmail로 메일 발송 (GMAIL_USER, GMAIL_APP_PASSWORD 환경변수)
--   새 문의·고객 추가 질문 → 그 시설 담당자 + 관리자에게
--   시설 담당자·관리자 답변 → 문의한 고객에게 (문의할 때 적은 이메일, 없으면 로그인 이메일)

-- ---------- 1. 문의에 연락처·이메일 칸 ----------
alter table public.inquiries add column if not exists contact_phone text check (char_length(contact_phone) <= 30);
alter table public.inquiries add column if not exists contact_email text
  check (char_length(contact_email) <= 200 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- 작성자 · 연락처 · 이메일 · 문의내용 (예전 6칸짜리 함수는 지워요)
drop function if exists public.inquiry_create(text, text, text, text, text, text);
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
    case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing') then p_facility_type end,
    left(p_region, 10), auth.uid(), v_author, v_phone, v_email
  )
  returning id into v_id;
  insert into public.inquiry_messages (inquiry_id, user_id, role, body) values (v_id, auth.uid(), 'customer', v_body);
  return v_id;
end;
$$;
revoke all on function public.inquiry_create(text, text, text, text, text, text, text, text) from public;
grant execute on function public.inquiry_create(text, text, text, text, text, text, text, text) to authenticated;

-- ---------- 2. 알림 설정 (사이트 밖에서는 볼 수 없는 곳에 보관) ----------
create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.settings (
  key   text primary key,
  value text not null
);
revoke all on private.settings from public, anon, authenticated;

insert into private.settings (key, value) values
  ('notify_url', 'https://silber-care-theta.vercel.app/api/notify'),
  ('notify_secret', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- ---------- 3. 문의·답변이 저장되면 알림 메일 요청 ----------
create or replace function private.notify_inquiry_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inq public.inquiries;
  v_to text[];
  v_url text;
  v_secret text;
  v_first boolean;
begin
  select * into v_inq from public.inquiries where id = new.inquiry_id;
  if not found then return new; end if;

  if new.role = 'customer' then
    -- 시설 담당자 + 관리자
    select coalesce(array_agg(distinct u.email::text), '{}') into v_to
      from auth.users u
     where u.email is not null
       and (u.id in (select user_id from public.facility_managers where facility_id = v_inq.facility_id)
            or u.id in (select user_id from public.admins));
  else
    -- 문의한 고객
    select array_remove(array[coalesce(v_inq.contact_email, (select email::text from auth.users where id = v_inq.user_id))], null) into v_to;
  end if;
  if coalesce(array_length(v_to, 1), 0) = 0 then return new; end if;

  select value into v_url from private.settings where key = 'notify_url';
  select value into v_secret from private.settings where key = 'notify_secret';
  if v_url is null or v_secret is null then return new; end if;

  v_first := not exists (select 1 from public.inquiry_messages where inquiry_id = new.inquiry_id and id <> new.id);

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'kind', case when new.role <> 'customer' then 'answer' when v_first then 'new' else 'followup' end,
      'to', to_jsonb(v_to),
      'inquiry_id', v_inq.id,
      'facility_name', coalesce(v_inq.facility_name, v_inq.facility_id),
      'author', v_inq.author,
      'contact_phone', case when new.role = 'customer' then v_inq.contact_phone end,
      'contact_email', case when new.role = 'customer' then v_inq.contact_email end,
      'from_role', new.role,
      'body', left(new.body, 1000)
    ),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret),
    timeout_milliseconds := 20000
  );
  return new;
exception when others then
  -- 알림이 실패해도 문의·답변 저장은 그대로 돼요
  raise warning 'inquiry notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_inquiry_message() from public, anon, authenticated;

drop trigger if exists inquiry_message_notify on public.inquiry_messages;
create trigger inquiry_message_notify
  after insert on public.inquiry_messages
  for each row execute function private.notify_inquiry_message();

-- ---------- 4. Vercel 에 넣을 알림 비밀번호 ----------
-- 아래 결과(긴 영어·숫자)를 복사해서 Vercel > Settings > Environment Variables 의 NOTIFY_SECRET 값으로 넣으세요.
select value as "NOTIFY_SECRET (Vercel에 넣을 값)" from private.settings where key = 'notify_secret';
