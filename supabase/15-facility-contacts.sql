-- 15단계: 시설 모으기 — 시설 연락처(관리자만) + 담당자 가입 초대 메일
--   ① facility_contacts: 시설 이메일·전화·담당자 이름. 관리자만 보고 쓸 수 있어요 (사이트에는 절대 안 보여요)
--   ② admin_send_invites: 고른 시설에 "무료로 시설 정보를 등록해 주세요" 초대 메일
--      · 광고성 메일이라 받는 분이 미리 동의한 연락처(consent)에만 보내요 (정보통신망법 제50조)
--      · 수신 거부한 곳, 이미 담당자가 있는 곳, 30일 안에 보낸 곳은 건너뛰어요. 한 번에 50곳, 하루 200통까지
--   ③ facility_contact_optout: 메일 아래 [수신 거부] 링크 (로그인 없이)
-- 08(private.send_notify) 다음에 실행하세요. 여러 번 실행해도 괜찮아요.

create table if not exists public.facility_contacts (
  id            bigint generated always as identity primary key,
  facility_id   text not null check (char_length(facility_id) between 1 and 40),
  facility_type text not null check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  facility_name text check (char_length(facility_name) <= 100),
  region        text check (char_length(region) <= 10),
  email         text check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text check (char_length(phone) <= 30),
  contact_name  text check (char_length(contact_name) <= 30),
  source        text not null default 'phone' check (source in ('website', 'phone', 'visit', 'other')),
  consent       boolean not null default false,   -- 광고성 메일 수신 동의를 받았는지
  consent_at    timestamptz,
  note          text check (char_length(note) <= 200),
  invited_at    timestamptz,
  invite_count  int not null default 0,
  opted_out_at  timestamptz,                       -- 수신 거부
  optout_token  uuid not null default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists facility_contacts_uq on public.facility_contacts (facility_id, lower(coalesce(email, '')));
create unique index if not exists facility_contacts_token_uq on public.facility_contacts (optout_token);
alter table public.facility_contacts enable row level security;

drop policy if exists "admins manage contacts" on public.facility_contacts;
create policy "admins manage contacts" on public.facility_contacts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.facility_contacts from anon;
grant select, insert, update, delete on public.facility_contacts to authenticated;

-- 동의 시각·수정 시각 자동 기록, 초대·수신 거부 칸은 화면에서 못 바꿔요
create or replace function public.facility_contact_stamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  new.email := nullif(lower(trim(new.email)), '');
  if tg_op = 'INSERT' then
    new.invited_at := null; new.invite_count := 0; new.opted_out_at := null; new.optout_token := gen_random_uuid();
    new.created_at := now();
    new.consent_at := case when new.consent then now() end;
  else
    if current_setting('sh.invite', true) is distinct from '1' then
      new.invited_at := old.invited_at; new.invite_count := old.invite_count;
      new.opted_out_at := old.opted_out_at;
    end if;
    new.optout_token := old.optout_token; new.created_at := old.created_at;
    if new.consent and not old.consent then new.consent_at := now(); end if;
    if not new.consent then new.consent_at := null; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists facility_contact_stamp on public.facility_contacts;
create trigger facility_contact_stamp before insert or update on public.facility_contacts
  for each row execute function public.facility_contact_stamp();

-- 관리자 목록: 연락처 + 그 시설에 담당자가 있는지 / 담당자 신청이 있는지
create or replace function public.admin_facility_contacts()
returns table (
  id bigint, facility_id text, facility_type text, facility_name text, region text,
  email text, phone text, contact_name text, source text, consent boolean, consent_at timestamptz, note text,
  invited_at timestamptz, invite_count int, opted_out_at timestamptz, created_at timestamptz,
  has_manager boolean, applied boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception '관리자만 볼 수 있어요'; end if;
  return query
    select k.id, k.facility_id, k.facility_type, k.facility_name, k.region,
           k.email, k.phone, k.contact_name, k.source, k.consent, k.consent_at, k.note,
           k.invited_at, k.invite_count, k.opted_out_at, k.created_at,
           exists (select 1 from public.facility_managers m where m.facility_id = k.facility_id),
           exists (select 1 from public.manager_applications a where a.facility_id = k.facility_id and a.status = 'pending')
      from public.facility_contacts k
     order by k.created_at desc;
end;
$$;
revoke all on function public.admin_facility_contacts() from public, anon;
grant execute on function public.admin_facility_contacts() to authenticated;

-- 초대 메일 보내기 (보낸 수, 건너뛴 수)
create or replace function public.admin_send_invites(p_ids bigint[])
returns table (sent int, skipped int)
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n int := 0;
  today int;
begin
  if not public.is_admin() then raise exception '관리자만 보낼 수 있어요'; end if;
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception '보낼 시설을 골라 주세요'; end if;
  if cardinality(p_ids) > 50 then raise exception '한 번에 50곳까지 보낼 수 있어요'; end if;
  select count(*) into today from public.facility_contacts where invited_at > now() - interval '1 day';
  perform set_config('sh.invite', '1', true);
  for r in
    select k.* from public.facility_contacts k
     where k.id = any (p_ids)
       and k.consent and k.opted_out_at is null and k.email is not null
       and (k.invited_at is null or k.invited_at < now() - interval '30 days')
       and not exists (select 1 from public.facility_managers m where m.facility_id = k.facility_id)
     order by k.id
  loop
    exit when today + n >= 200;
    perform private.send_notify(jsonb_build_object(
      'kind', 'facility_invite', 'to', jsonb_build_array(r.email),
      'facility_id', r.facility_id, 'facility_name', r.facility_name, 'facility_type', r.facility_type,
      'region', r.region, 'author', coalesce(r.contact_name, ''), 'token', r.optout_token::text));
    update public.facility_contacts set invited_at = now(), invite_count = invite_count + 1 where id = r.id;
    n := n + 1;
  end loop;
  perform set_config('sh.invite', '', true);
  return query select n, cardinality(p_ids) - n;
end;
$$;
revoke all on function public.admin_send_invites(bigint[]) from public, anon;
grant execute on function public.admin_send_invites(bigint[]) to authenticated;

-- 수신 거부 (메일 링크, 로그인 없이). 같은 이메일의 다른 시설 연락처도 함께 거부해요
create or replace function public.facility_contact_optout(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  select email into v_email from public.facility_contacts where optout_token = p_token;
  if not found then return false; end if;
  perform set_config('sh.invite', '1', true);
  update public.facility_contacts set opted_out_at = coalesce(opted_out_at, now())
   where optout_token = p_token or (v_email is not null and email = v_email);
  perform set_config('sh.invite', '', true);
  return true;
end;
$$;
revoke all on function public.facility_contact_optout(uuid) from public;
grant execute on function public.facility_contact_optout(uuid) to anon, authenticated;

-- 보관 기간: 수신 거부 1년 뒤, 담당자로 등록한 지 1년 뒤 자동 삭제 (매주 월요일 새벽, 개인정보처리방침과 같아요)
create or replace function private.facility_contacts_cleanup()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare n int;
begin
  delete from public.facility_contacts k
   where k.opted_out_at < now() - interval '1 year'
      or exists (select 1 from public.facility_managers m where m.facility_id = k.facility_id and m.created_at < now() - interval '1 year');
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function private.facility_contacts_cleanup() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('facility-contacts-cleanup', '30 18 * * 0', 'select private.facility_contacts_cleanup()');
  raise notice '시설 연락처 자동 정리 예약 완료 (매주 월요일 새벽 3시 30분)';
exception when others then
  raise notice '예약 실행(pg_cron)을 켜지 못했어요: %. Supabase > Database > Extensions 에서 pg_cron 을 켠 뒤 이 파일을 다시 실행해 주세요.', sqlerrm;
end;
$$;
