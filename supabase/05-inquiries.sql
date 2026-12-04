-- 5단계: 문의하기 (고객 → 플랫폼 → 시설 담당자가 답변)
-- 04-facility-info.sql 다음에, Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하세요.
-- 여러 번 실행해도 안전합니다.
--
-- 누가 무엇을 볼 수 있나요?
--   고객: 내가 남긴 문의와 답변만
--   시설 담당자: 내가 맡은 시설로 온 문의만 (관리자가 담당자로 지정한 회원)
--   관리자: 모든 문의 (담당자가 없는 시설은 관리자가 대신 답변)
-- 문의 남기기·답변은 아래 함수로만 할 수 있어요 (표에 직접 쓰기 금지).

-- ---------- 1. 시설 담당자 명단 ----------
create table if not exists public.facility_managers (
  user_id       uuid not null references auth.users (id) on delete cascade,
  facility_id   text not null check (char_length(facility_id) between 1 and 40),
  facility_name text check (char_length(facility_name) <= 100),
  facility_type text check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  region        text check (char_length(region) <= 10),
  created_at    timestamptz not null default now(),
  primary key (user_id, facility_id)
);
alter table public.facility_managers enable row level security;

drop policy if exists "managers see own rows" on public.facility_managers;
create policy "managers see own rows"
  on public.facility_managers for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

revoke all on public.facility_managers from anon, authenticated;
grant select on public.facility_managers to authenticated;

-- 지금 로그인한 사람이 이 시설의 담당자인지
create or replace function public.manages(p_facility_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.facility_managers where user_id = auth.uid() and facility_id = p_facility_id);
$$;
revoke all on function public.manages(text) from public;
grant execute on function public.manages(text) to authenticated;

-- 이 시설에 담당자가 있는지 (누가 담당자인지는 알려주지 않아요)
create or replace function public.facility_has_manager(p_facility_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.facility_managers where facility_id = p_facility_id);
$$;
revoke all on function public.facility_has_manager(text) from public;
grant execute on function public.facility_has_manager(text) to anon, authenticated;

-- ---------- 2. 문의 · 답변 ----------
create table if not exists public.inquiries (
  id            bigint generated always as identity primary key,
  facility_id   text not null check (char_length(facility_id) between 1 and 40),
  facility_name text check (char_length(facility_name) <= 100),
  facility_type text check (facility_type in ('silver', 'homecare', 'daycare', 'nursing')),
  region        text check (char_length(region) <= 10),
  user_id       uuid not null references auth.users (id) on delete cascade,
  author        text not null check (char_length(author) between 1 and 20),
  status        text not null default 'open' check (status in ('open', 'answered')), -- open: 답변 기다리는 중
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists inquiries_facility_idx on public.inquiries (facility_id, updated_at desc);
create index if not exists inquiries_user_idx on public.inquiries (user_id, updated_at desc);

create table if not exists public.inquiry_messages (
  id          bigint generated always as identity primary key,
  inquiry_id  bigint not null references public.inquiries (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete set null,
  role        text not null check (role in ('customer', 'facility', 'admin')),
  body        text not null check (char_length(body) between 2 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists inquiry_messages_idx on public.inquiry_messages (inquiry_id, created_at);

alter table public.inquiries enable row level security;
alter table public.inquiry_messages enable row level security;

drop policy if exists "inquiry visible to owner, manager, admin" on public.inquiries;
create policy "inquiry visible to owner, manager, admin"
  on public.inquiries for select
  to authenticated
  using (user_id = auth.uid() or public.manages(facility_id) or public.is_admin());

drop policy if exists "messages visible with inquiry" on public.inquiry_messages;
create policy "messages visible with inquiry"
  on public.inquiry_messages for select
  to authenticated
  using (exists (select 1 from public.inquiries i where i.id = inquiry_id));  -- 위 규칙으로 볼 수 있는 문의의 메시지만

revoke all on public.inquiries from anon, authenticated;
revoke all on public.inquiry_messages from anon, authenticated;
grant select on public.inquiries to authenticated;
grant select on public.inquiry_messages to authenticated;

-- 문의 남기기 (로그인한 사람만, 하루 10건까지)
create or replace function public.inquiry_create(
  p_facility_id text, p_facility_name text, p_facility_type text, p_region text, p_author text, p_body text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null then
    raise exception '로그인 후 문의할 수 있어요' using errcode = 'P0001';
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
  insert into public.inquiries (facility_id, facility_name, facility_type, region, user_id, author)
  values (
    left(btrim(p_facility_id), 40), left(p_facility_name, 100),
    case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing') then p_facility_type end,
    left(p_region, 10), auth.uid(),
    coalesce(nullif(left(btrim(coalesce(p_author, '')), 20), ''), '고객')
  )
  returning id into v_id;
  insert into public.inquiry_messages (inquiry_id, user_id, role, body) values (v_id, auth.uid(), 'customer', v_body);
  return v_id;
end;
$$;

-- 답변·추가 문의 (문의한 고객, 그 시설 담당자, 관리자만)
create or replace function public.inquiry_reply(p_inquiry_id bigint, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inq public.inquiries;
  v_role text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into v_inq from public.inquiries where id = p_inquiry_id;
  if not found then
    raise exception '문의를 찾을 수 없어요' using errcode = 'P0001';
  end if;
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  elsif public.manages(v_inq.facility_id) then
    v_role := 'facility';
  elsif public.is_admin() then
    v_role := 'admin';
  elsif v_inq.user_id = auth.uid() then
    v_role := 'customer';
  else
    raise exception '이 문의에 답변할 수 없어요' using errcode = '42501';
  end if;
  if char_length(v_body) < 2 then
    raise exception '내용을 적어 주세요' using errcode = 'P0001';
  end if;
  if char_length(v_body) > 2000 then
    raise exception '2000자까지 적을 수 있어요' using errcode = 'P0001';
  end if;
  if v_role = 'customer' and (
    select count(*) from public.inquiry_messages where user_id = auth.uid() and created_at > now() - interval '1 day'
  ) >= 30 then
    raise exception '오늘은 더 이상 글을 남길 수 없어요. 내일 다시 시도해 주세요' using errcode = 'P0001';
  end if;
  insert into public.inquiry_messages (inquiry_id, user_id, role, body) values (p_inquiry_id, auth.uid(), v_role, v_body);
  update public.inquiries
     set status = case when v_role = 'customer' then 'open' else 'answered' end,
         updated_at = now()
   where id = p_inquiry_id;
end;
$$;

revoke all on function public.inquiry_create(text, text, text, text, text, text) from public;
revoke all on function public.inquiry_reply(bigint, text) from public;
grant execute on function public.inquiry_create(text, text, text, text, text, text) to authenticated;
grant execute on function public.inquiry_reply(bigint, text) to authenticated;

-- ---------- 3. 관리자: 시설 담당자 지정 · 해제 ----------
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
            case when p_facility_type in ('silver', 'homecare', 'daycare', 'nursing') then p_facility_type end, left(p_region, 10))
    on conflict (user_id, facility_id) do update
      set facility_name = excluded.facility_name, facility_type = excluded.facility_type, region = excluded.region;
  else
    delete from public.facility_managers where user_id = p_user_id and facility_id = p_facility_id;
  end if;
end;
$$;

-- 한 시설의 담당자 목록 (이메일·이름 포함, 관리자만)
create or replace function public.admin_list_managers(p_facility_id text)
returns table (user_id uuid, email text, name text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.admin_guard();
  return query
    select m.user_id, u.email::text,
           coalesce(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'nickname')::text,
           m.created_at
      from public.facility_managers m join auth.users u on u.id = m.user_id
     where m.facility_id = p_facility_id
     order by m.created_at;
end;
$$;

-- 현황 숫자에 "답변 기다리는 문의" 추가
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
    'inquiries',      (select count(*) from public.inquiries)
  );
end;
$$;

revoke all on function public.admin_set_manager(uuid, text, text, text, text, boolean) from public;
revoke all on function public.admin_list_managers(text) from public;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_set_manager(uuid, text, text, text, text, boolean) to authenticated;
grant execute on function public.admin_list_managers(text) to authenticated;
grant execute on function public.admin_stats() to authenticated;
