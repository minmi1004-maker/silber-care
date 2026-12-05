-- 14단계: 빈자리 알림
--   ① 보호자 "자리 나면 알림 받기": 시설이 "입소 가능"으로 바뀌면 메일 (이 시설 / 같은 시·도의 같은 종류 시설)
--   ② 시설 담당자에게 매주 "빈자리 그대로인가요?" 확인 메일 (7일 넘게 확인하지 않은 시설)
--   ③ 6개월 지난 알림 신청은 자동 삭제
-- 13(facility_vacancy), 08(private.send_notify) 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- 매주 메일은 pg_cron(예약 실행)을 써요. 맨 아래에서 자동으로 켜 보고, 안 되면 안내 문구가 나와요.

-- ---------- ① 보호자 알림 신청 ----------
create table if not exists public.vacancy_alerts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  facility_id   text check (char_length(facility_id) between 1 and 40), -- 비어 있으면 지역 알림
  facility_type text not null check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  facility_name text check (char_length(facility_name) <= 100),
  region        text not null check (char_length(region) between 1 and 10),
  email         text check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at    timestamptz not null default now(),
  last_sent_at  timestamptz
);
alter table public.vacancy_alerts enable row level security;
create unique index if not exists vacancy_alerts_fac_uq on public.vacancy_alerts (user_id, facility_id) where facility_id is not null;
create unique index if not exists vacancy_alerts_area_uq on public.vacancy_alerts (user_id, facility_type, region) where facility_id is null;
create index if not exists vacancy_alerts_match_idx on public.vacancy_alerts (facility_type, region);

drop policy if exists "own alerts read" on public.vacancy_alerts;
create policy "own alerts read" on public.vacancy_alerts for select to authenticated using (user_id = auth.uid());
drop policy if exists "own alerts insert" on public.vacancy_alerts;
create policy "own alerts insert" on public.vacancy_alerts for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own alerts delete" on public.vacancy_alerts;
create policy "own alerts delete" on public.vacancy_alerts for delete to authenticated using (user_id = auth.uid());
grant select, insert, delete on public.vacancy_alerts to authenticated;

-- 한 사람 최대 30개
create or replace function public.vacancy_alert_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.vacancy_alerts where user_id = new.user_id) >= 30 then
    raise exception '알림은 한 사람이 30개까지 신청할 수 있어요. 마이페이지에서 필요 없는 알림을 지워 주세요.';
  end if;
  new.created_at := now();
  new.last_sent_at := null;
  return new;
end;
$$;
revoke all on function public.vacancy_alert_limit() from public, anon, authenticated;
drop trigger if exists vacancy_alert_limit on public.vacancy_alerts;
create trigger vacancy_alert_limit before insert on public.vacancy_alerts
  for each row execute function public.vacancy_alert_limit();

-- 시설이 "입소 가능"으로 바뀌면(새로 입력하거나 대기·마감 → 가능) 알림 메일
-- 시설 알림은 바뀔 때마다, 지역 알림은 한 사람에게 하루 1번까지. 한 번에 최대 100명(20명씩 나눠 보냄)
create or replace function private.notify_vacancy_open()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids bigint[];
  v_to text[];
  i int;
begin
  if new.status <> 'open' or (tg_op = 'UPDATE' and old.status = 'open') then return new; end if;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct addr), '{}') into v_ids, v_to from (
    select a.id, coalesce(a.email, u.email::text) as addr
      from public.vacancy_alerts a join auth.users u on u.id = a.user_id
     where (a.facility_id = new.facility_id
            or (a.facility_id is null and a.facility_type = new.facility_type and a.region = new.region
                and (a.last_sent_at is null or a.last_sent_at < now() - interval '1 day')))
       and coalesce(a.email, u.email::text) is not null
     order by a.facility_id nulls last, a.created_at
     limit 100
  ) t;
  if cardinality(v_to) = 0 then return new; end if;
  for i in 0 .. (cardinality(v_to) - 1) / 20 loop
    perform private.send_notify(jsonb_build_object(
      'kind', 'vacancy_open', 'to', to_jsonb(v_to[i * 20 + 1 : i * 20 + 20]),
      'facility_id', new.facility_id, 'facility_name', new.facility_name, 'facility_type', new.facility_type,
      'region', new.region, 'body', coalesce(new.note, '')));
  end loop;
  update public.vacancy_alerts set last_sent_at = now() where id = any (v_ids);
  return new;
end;
$$;
revoke all on function private.notify_vacancy_open() from public, anon, authenticated;
drop trigger if exists notify_vacancy_open on public.facility_vacancy;
create trigger notify_vacancy_open after insert or update of status on public.facility_vacancy
  for each row execute function private.notify_vacancy_open();

-- 시설 담당자·관리자용: 이 시설을 기다리는 알림 수 (누가 신청했는지는 알려주지 않아요)
create or replace function public.vacancy_alert_counts(p_facility_id text)
returns table (facility_count int, area_count int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_type text; v_region text;
begin
  if not (public.is_admin() or public.manages(p_facility_id)) then raise exception '권한이 없어요'; end if;
  select facility_type, region into v_type, v_region from public.facility_vacancy where facility_id = p_facility_id;
  if v_region is null then
    select facility_type, region into v_type, v_region from public.facility_managers where facility_id = p_facility_id and region is not null limit 1;
  end if;
  return query select
    (select count(*)::int from public.vacancy_alerts where facility_id = p_facility_id),
    (select count(*)::int from public.vacancy_alerts where facility_id is null and facility_type = v_type and region = v_region);
end;
$$;
revoke all on function public.vacancy_alert_counts(text) from public, anon;
grant execute on function public.vacancy_alert_counts(text) to authenticated;

-- ---------- ② 시설 담당자 매주 확인 메일 ----------
alter table public.facility_managers add column if not exists notify_vacancy boolean not null default true;

-- 담당자가 메일 받기를 켜고 끄기 (자기 담당 시설 전체)
create or replace function public.manager_set_notify_vacancy(p_on boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.facility_managers set notify_vacancy = coalesce(p_on, true) where user_id = auth.uid();
$$;
revoke all on function public.manager_set_notify_vacancy(boolean) from public, anon;
grant execute on function public.manager_set_notify_vacancy(boolean) to authenticated;

-- 매주 실행: 7일 넘게 빈자리를 확인하지 않은(또는 한 번도 입력하지 않은) 시설의 담당자에게 한 통씩
create or replace function private.vacancy_weekly()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n int := 0;
begin
  delete from public.vacancy_alerts where created_at < now() - interval '6 months';
  for r in
    select u.email::text as email, string_agg(coalesce(m.facility_name, m.facility_id), ', ' order by m.facility_name) as names
      from public.facility_managers m
      join auth.users u on u.id = m.user_id
      left join public.facility_vacancy v on v.facility_id = m.facility_id
     where m.notify_vacancy and u.email is not null
       and (v.facility_id is null or v.checked_at < now() - interval '7 days')
     group by u.email
     limit 200
  loop
    perform private.send_notify(jsonb_build_object('kind', 'vacancy_remind', 'to', jsonb_build_array(r.email), 'facility_name', r.names));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function private.vacancy_weekly() from public, anon, authenticated;

-- ---------- ③ 매주 월요일 오전 10시(한국 시간 = UTC 01:00) 자동 실행 ----------
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('vacancy-weekly', '0 1 * * 1', 'select private.vacancy_weekly()');
  raise notice '매주 확인 메일 예약 완료 (매주 월요일 오전 10시)';
exception when others then
  raise notice '예약 실행(pg_cron)을 켜지 못했어요: %. Supabase > Database > Extensions 에서 pg_cron 을 켠 뒤 이 파일을 다시 실행해 주세요.', sqlerrm;
end;
$$;
