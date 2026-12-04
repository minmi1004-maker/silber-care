-- 8단계: 알림 메일 요청의 기다리는 시간을 5초 → 20초로 늘려요
-- (메일 서버가 쉬다가 처음 깨어날 때 5초를 넘겨 메일이 안 가는 문제 해결)
-- 07-manager-applications.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요. 여러 번 실행해도 안전합니다.

-- 알림 보내기 (공통)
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

-- 문의·답변 알림도 같은 함수를 쓰도록 바꿔요
create or replace function private.notify_inquiry_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inq public.inquiries;
  v_to text[];
  v_first boolean;
begin
  select * into v_inq from public.inquiries where id = new.inquiry_id;
  if not found then return new; end if;

  if new.role = 'customer' then
    select coalesce(array_agg(distinct u.email::text), '{}') into v_to
      from auth.users u
     where u.email is not null
       and (u.id in (select user_id from public.facility_managers where facility_id = v_inq.facility_id)
            or u.id in (select user_id from public.admins));
  else
    select array_remove(array[coalesce(v_inq.contact_email, (select email::text from auth.users where id = v_inq.user_id))], null) into v_to;
  end if;

  v_first := not exists (select 1 from public.inquiry_messages where inquiry_id = new.inquiry_id and id <> new.id);

  perform private.send_notify(jsonb_build_object(
    'kind', case when new.role <> 'customer' then 'answer' when v_first then 'new' else 'followup' end,
    'to', to_jsonb(coalesce(v_to, '{}')),
    'inquiry_id', v_inq.id,
    'facility_name', coalesce(v_inq.facility_name, v_inq.facility_id),
    'author', v_inq.author,
    'contact_phone', case when new.role = 'customer' then v_inq.contact_phone end,
    'contact_email', case when new.role = 'customer' then v_inq.contact_email end,
    'from_role', new.role,
    'body', left(new.body, 1000)
  ));
  return new;
exception when others then
  raise warning 'inquiry notify failed: %', sqlerrm;
  return new;
end;
$$;
revoke all on function private.notify_inquiry_message() from public, anon, authenticated;
