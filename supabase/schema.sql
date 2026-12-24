-- CardRoom 전용 테이블/함수. Supabase SQL Editor에서 전체를 한 번 실행합니다.
-- 모두 cardroom_ 접두사이며 다른 테이블은 읽거나 바꾸지 않습니다.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.cardroom_users (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  pass_hash text not null,
  fail_count int not null default 0,
  locked_until timestamptz,
  ip text,
  created_at timestamptz not null default now()
);
create unique index if not exists cardroom_users_nick on public.cardroom_users (lower(nickname));
-- 기기마다 따로 로그인 유지 (계정당 최근 5곳)
create table if not exists public.cardroom_sessions (
  user_id uuid not null references public.cardroom_users(id) on delete cascade,
  token_hash bytea not null,
  expires_at timestamptz not null
);
alter table public.cardroom_sessions drop constraint if exists cardroom_sessions_pkey;
alter table public.cardroom_sessions drop constraint if exists cardroom_sessions_token_hash_key;
alter table public.cardroom_sessions add constraint cardroom_sessions_pkey primary key (token_hash);
create index if not exists cardroom_sessions_user on public.cardroom_sessions (user_id);
create table if not exists public.cardroom_records (
  user_id uuid not null references public.cardroom_users(id) on delete cascade,
  game text not null check (game in ('poker','blackjack','doubt','color','onecard')),
  wins int not null default 0,
  losses int not null default 0,
  primary key (user_id, game)
);
create table if not exists public.cardroom_rooms (
  code text primary key,
  data jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.cardroom_users enable row level security;
alter table public.cardroom_sessions enable row level security;
alter table public.cardroom_records enable row level security;
alter table public.cardroom_rooms enable row level security;
revoke all on table public.cardroom_users, public.cardroom_sessions, public.cardroom_records, public.cardroom_rooms from anon, authenticated;

create or replace function public.cardroom_session(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into public.cardroom_sessions (user_id, token_hash, expires_at)
  values (p_user, sha256(convert_to(v_token, 'utf8')), now() + interval '90 days');
  delete from public.cardroom_sessions where user_id = p_user and token_hash not in
    (select token_hash from public.cardroom_sessions where user_id = p_user and expires_at > now() order by expires_at desc limit 5);
  return v_token;
end; $$;

create or replace function public.cardroom_register(p_nickname text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_ip text;
  v_id uuid;
begin
  if v_nick !~ '^[0-9A-Za-z가-힣_]{2,10}$' or v_nick ~* '^ai[0-9]*$' or v_nick = '나' then
    return jsonb_build_object('ok', false, 'error', 'bad_nickname');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,12}$' then
    return jsonb_build_object('ok', false, 'error', 'bad_password');
  end if;
  begin
    v_ip := split_part(coalesce(current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for', ''), ',', 1);
  exception when others then v_ip := '';
  end;
  if v_ip <> '' and (select count(*) from public.cardroom_users where ip = v_ip and created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  begin
    insert into public.cardroom_users (nickname, pass_hash, ip)
    values (v_nick, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), nullif(v_ip, ''))
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'nickname_taken');
  end;
  return jsonb_build_object('ok', true, 'token', public.cardroom_session(v_id), 'nickname', v_nick);
end; $$;

create or replace function public.cardroom_login(p_nickname text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  select * into a from public.cardroom_users where lower(nickname) = lower(btrim(coalesce(p_nickname, ''))) for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalid'); end if;
  if a.locked_until is not null and a.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  if a.pass_hash <> extensions.crypt(left(coalesce(p_pin, ''), 12), a.pass_hash) then
    -- 숫자 비밀번호라 5번 틀리면 5분 잠금
    update public.cardroom_users set
      fail_count = case when fail_count >= 4 then 0 else fail_count + 1 end,
      locked_until = case when fail_count >= 4 then now() + interval '5 minutes' else locked_until end
    where id = a.id;
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.cardroom_users set fail_count = 0, locked_until = null where id = a.id;
  return jsonb_build_object('ok', true, 'token', public.cardroom_session(a.id), 'nickname', a.nickname);
end; $$;

create or replace function public.cardroom_logout(p_token text)
returns boolean language sql security definer set search_path = '' as $$
  delete from public.cardroom_sessions where token_hash = sha256(convert_to(coalesce(p_token, ''), 'utf8'));
  select true;
$$;

create or replace function public.cardroom_ranking(p_game text default null, p_nickname text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with t as (
    select u.nickname, sum(s.wins)::int as wins, sum(s.losses)::int as losses
    from public.cardroom_records s join public.cardroom_users u on u.id = s.user_id
    where p_game is null or s.game = p_game
    group by u.id, u.nickname
  ), r as (
    select row_number() over (order by wins desc, losses asc, nickname)::int as rank, nickname, wins, losses from t
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(to_jsonb(r) order by r.rank) from r where r.rank <= 30), '[]'::jsonb),
    'me', (select to_jsonb(r) from r where lower(r.nickname) = lower(p_nickname))
  );
$$;

-- ───── 아래는 게임 서버(Edge Function, service_role) 전용 ─────
create or replace function public.cardroom_me(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'nickname', u.nickname)
  from public.cardroom_sessions s join public.cardroom_users u on u.id = s.user_id
  where s.token_hash = sha256(convert_to(coalesce(p_token, ''), 'utf8')) and s.expires_at > now();
$$;

create or replace function public.cardroom_room_get(p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', data, 'version', version) from public.cardroom_rooms where code = p_code;
$$;

create or replace function public.cardroom_room_find(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select code from public.cardroom_rooms
  where data -> 'seats' @> jsonb_build_array(jsonb_build_object('uid', p_user))
  order by updated_at desc limit 1;
$$;

-- p_version = 0 이면 새 방. 다른 요청이 먼저 저장했으면 false (다시 읽고 시도)
create or replace function public.cardroom_room_save(p_code text, p_data jsonb, p_version int)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_version = 0 then
    delete from public.cardroom_rooms where updated_at < now() - interval '6 hours';
    insert into public.cardroom_rooms (code, data) values (p_code, p_data) on conflict do nothing;
  elsif p_data is null then
    delete from public.cardroom_rooms where code = p_code and version = p_version;
  else
    update public.cardroom_rooms set data = p_data, version = version + 1, updated_at = now()
    where code = p_code and version = p_version;
  end if;
  return found;
end; $$;

create or replace function public.cardroom_record(p_game text, p_winners uuid[], p_losers uuid[])
returns void language sql security definer set search_path = '' as $$
  insert into public.cardroom_records as s (user_id, game, wins, losses)
  select u.id, p_game, (u.id = any (p_winners))::int, (u.id = any (p_losers))::int
  from public.cardroom_users u where u.id = any (p_winners || p_losers)
  on conflict (user_id, game) do update set wins = s.wins + excluded.wins, losses = s.losses + excluded.losses;
$$;

revoke all on function
  public.cardroom_session(uuid), public.cardroom_me(text), public.cardroom_room_get(text), public.cardroom_room_find(uuid),
  public.cardroom_room_save(text, jsonb, int), public.cardroom_record(text, uuid[], uuid[])
  from public, anon, authenticated;
grant execute on function
  public.cardroom_me(text), public.cardroom_room_get(text), public.cardroom_room_find(uuid),
  public.cardroom_room_save(text, jsonb, int), public.cardroom_record(text, uuid[], uuid[])
  to service_role;
grant execute on function
  public.cardroom_register(text, text), public.cardroom_login(text, text), public.cardroom_logout(text), public.cardroom_ranking(text, text)
  to anon, authenticated;
