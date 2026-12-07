-- 17단계: 빈자리 알림 보완
--   전에는 상태가 "가능"으로 "바뀔 때"만 메일이 갔어요. 이미 "가능"인 시설이 빈자리 숫자를 늘려도 메일이 안 갔어요.
--   이제: ① 상태가 가능으로 바뀔 때  ② 이미 가능인데 빈자리 숫자가 늘어날 때 (예: 0 → 1, 1 → 2) 메일을 보내요.
--   같은 사람에게 너무 자주 가지 않게: 시설 알림은 6시간, 지역 알림은 하루에 한 번까지.
-- 14 다음에 실행하세요. 여러 번 실행해도 괜찮아요.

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
  v_new int := coalesce(new.female, 0) + coalesce(new.male, 0) + coalesce(new.seats, 0) + coalesce(new.single_units, 0) + coalesce(new.couple_units, 0);
  v_old int := 0;
begin
  if new.status <> 'open' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'open' then
    v_old := coalesce(old.female, 0) + coalesce(old.male, 0) + coalesce(old.seats, 0) + coalesce(old.single_units, 0) + coalesce(old.couple_units, 0);
    if v_new <= v_old then return new; end if; -- 이미 가능이고 빈자리가 늘지 않았으면 보내지 않아요
  end if;
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct addr), '{}') into v_ids, v_to from (
    select a.id, coalesce(a.email, u.email::text) as addr
      from public.vacancy_alerts a join auth.users u on u.id = a.user_id
     where ((a.facility_id = new.facility_id
             and (a.last_sent_at is null or a.last_sent_at < now() - interval '6 hours'))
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
create trigger notify_vacancy_open after insert or update of status, female, male, seats, single_units, couple_units on public.facility_vacancy
  for each row execute function private.notify_vacancy_open();
