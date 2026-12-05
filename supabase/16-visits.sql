-- 16단계: 견학 예약 — 문의(inquiries)에 "견학 신청" 종류를 더해요
--   보호자: 시설 상세 > 문의하기 > [견학 신청] 날짜·오전/오후·인원 → 시설 담당자(없으면 관리자)에게 메일
--   시설 담당자·관리자: 마이페이지/관리자 문의에서 [확정](시간 적기) / [어려워요](사유) / [견학 완료]
--   보호자: [견학 취소]. 상태가 바뀔 때마다 대화에 글이 남고, 기존 문의 알림 메일이 그대로 가요
-- 05·06 다음에 실행하세요. 여러 번 실행해도 괜찮아요.

alter table public.inquiries add column if not exists kind text not null default 'ask';
alter table public.inquiries add column if not exists visit_date date;
alter table public.inquiries add column if not exists visit_slot text;
alter table public.inquiries add column if not exists visit_people smallint;
alter table public.inquiries add column if not exists visit_time text;
alter table public.inquiries add column if not exists visit_status text;
do $$
begin
  alter table public.inquiries add constraint inquiries_kind_chk check (kind in ('ask', 'visit'));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.inquiries add constraint inquiries_visit_chk check (
    (kind = 'ask' and visit_status is null)
    or (kind = 'visit' and visit_date is not null
        and visit_slot in ('am', 'pm', 'any')
        and visit_people between 1 and 6
        and (visit_time is null or char_length(visit_time) <= 20)
        and visit_status in ('requested', 'confirmed', 'declined', 'canceled', 'done')));
exception when duplicate_object then null;
end $$;
create index if not exists inquiries_visit_idx on public.inquiries (facility_id, visit_date) where kind = 'visit';

-- (inquiries 는 05에서 읽기만 허용 — 견학 칸도 아래 함수로만 바뀌어요)

create or replace function private.visit_label(p_date date, p_slot text, p_time text default null)
returns text
language sql
immutable
as $$
  select extract(month from p_date)::int || '월 ' || extract(day from p_date)::int || '일('
    || (array['일','월','화','수','목','금','토'])[extract(dow from p_date)::int + 1] || ') '
    || coalesce(nullif(p_time, ''), case p_slot when 'am' then '오전' when 'pm' then '오후' else '시간 상관없음' end);
$$;

-- 견학 신청
create or replace function public.visit_create(
  p_facility_id text, p_facility_name text, p_facility_type text, p_region text,
  p_author text, p_phone text, p_email text,
  p_date date, p_slot text, p_people int, p_note text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_note text := left(btrim(coalesce(p_note, '')), 500);
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if auth.uid() is null then raise exception '로그인 후 신청할 수 있어요' using errcode = 'P0001'; end if;
  if p_date is null or p_date <= v_today then raise exception '견학 날짜는 내일부터 고를 수 있어요' using errcode = 'P0001'; end if;
  if p_date > v_today + 60 then raise exception '견학 날짜는 60일 안에서 골라 주세요' using errcode = 'P0001'; end if;
  if p_slot is null or p_slot not in ('am', 'pm', 'any') then raise exception '오전·오후를 골라 주세요' using errcode = 'P0001'; end if;
  if p_people is null or p_people not between 1 and 6 then raise exception '인원은 1~6명으로 골라 주세요' using errcode = 'P0001'; end if;
  if exists (select 1 from public.inquiries where user_id = auth.uid() and facility_id = p_facility_id
              and kind = 'visit' and visit_status in ('requested', 'confirmed') and visit_date >= v_today) then
    raise exception '이 시설에 진행 중인 견학 신청이 있어요. 날짜를 바꾸려면 그 신청을 취소하거나 대화로 알려 주세요' using errcode = 'P0001';
  end if;
  v_id := public.inquiry_create(p_facility_id, p_facility_name, p_facility_type, p_region, p_author, p_phone, p_email,
    '[견학 신청] ' || private.visit_label(p_date, p_slot) || ' · ' || p_people || '명'
    || case when v_note <> '' then E'\n요청 사항: ' || v_note else '' end);
  update public.inquiries
     set kind = 'visit', visit_date = p_date, visit_slot = p_slot, visit_people = p_people, visit_status = 'requested'
   where id = v_id;
  return v_id;
end;
$$;
revoke all on function public.visit_create(text, text, text, text, text, text, text, date, text, int, text) from public, anon;
grant execute on function public.visit_create(text, text, text, text, text, text, text, date, text, int, text) to authenticated;

-- 견학 상태 바꾸기
--   시설 담당자·관리자: confirmed(시간 적기, 날짜도 바꿀 수 있어요) / declined(사유 필수) / done
--   신청한 보호자: canceled
create or replace function public.visit_set_status(
  p_inquiry_id bigint, p_status text, p_message text default null, p_time text default null, p_date date default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.inquiries;
  v_role text;
  v_msg text := left(btrim(coalesce(p_message, '')), 1000);
  v_time text := nullif(left(btrim(coalesce(p_time, '')), 20), '');
  v_date date;
  v_body text;
begin
  select * into v from public.inquiries where id = p_inquiry_id for update;
  if not found or v.kind <> 'visit' then raise exception '견학 신청을 찾을 수 없어요' using errcode = 'P0001'; end if;
  if auth.uid() is null then raise exception '로그인이 필요해요' using errcode = '42501';
  elsif public.manages(v.facility_id) then v_role := 'facility';
  elsif public.is_admin() then v_role := 'admin';
  elsif v.user_id = auth.uid() then v_role := 'customer';
  else raise exception '이 견학 신청을 바꿀 수 없어요' using errcode = '42501';
  end if;

  if v_role = 'customer' and p_status <> 'canceled' then raise exception '보호자는 취소만 할 수 있어요' using errcode = 'P0001'; end if;
  if v_role <> 'customer' and p_status not in ('confirmed', 'declined', 'done') then raise exception '바꿀 수 없는 상태예요' using errcode = 'P0001'; end if;
  if v.visit_status in ('canceled', 'done') or (v.visit_status = 'declined' and p_status <> 'confirmed') then
    raise exception '이미 끝난 견학 신청이에요' using errcode = 'P0001';
  end if;
  if p_status = 'done' and v.visit_status <> 'confirmed' then raise exception '확정된 견학만 완료로 바꿀 수 있어요' using errcode = 'P0001'; end if;
  if p_status = 'declined' and char_length(v_msg) < 2 then raise exception '어려운 이유나 가능한 다른 날짜를 적어 주세요' using errcode = 'P0001'; end if;

  v_date := coalesce(p_date, v.visit_date);
  if p_status = 'confirmed' then
    if v_time is null then raise exception '견학 시간을 적어 주세요 (예: 10시 30분)' using errcode = 'P0001'; end if;
    if v_date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 날짜로 확정할 수 없어요' using errcode = 'P0001'; end if;
  end if;

  v_body := case p_status
    when 'confirmed' then '[견학 확정] ' || private.visit_label(v_date, v.visit_slot, v_time) || ' · ' || v.visit_people || '명으로 확정됐어요.'
    when 'declined' then '[견학 어려움] 신청하신 날짜에는 견학이 어려워요.'
    when 'canceled' then '[견학 취소] 보호자가 견학 신청을 취소했어요.'
    else '[견학 완료] 견학을 마쳤어요. 감사합니다.' end
    || case when v_msg <> '' then E'\n' || v_msg else '' end;

  update public.inquiries
     set visit_status = p_status,
         visit_date = case when p_status = 'confirmed' then v_date else visit_date end,
         visit_time = case when p_status = 'confirmed' then v_time else visit_time end,
         status = 'answered', -- 취소 알림은 답변이 필요 없어요
         updated_at = now()
   where id = p_inquiry_id;
  -- 견학 완료는 메일 없이 기록만 (대화 글을 남기지 않아요)
  if p_status <> 'done' then
    insert into public.inquiry_messages (inquiry_id, user_id, role, body) values (p_inquiry_id, auth.uid(), v_role, v_body);
  end if;
end;
$$;
revoke all on function public.visit_set_status(bigint, text, text, text, date) from public, anon;
grant execute on function public.visit_set_status(bigint, text, text, text, date) to authenticated;
