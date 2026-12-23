-- CardRoom 전적/랭킹. Rift-Hub 프로젝트의 SQL Editor 에서 전체를 한 번 실행하세요.
-- 계정은 허브의 hub_accounts 를 그대로 씁니다. 기존 테이블/함수는 바꾸지 않습니다.
create table if not exists public.cardroom_config (
  id boolean primary key default true check (id),
  secret_hash bytea not null
);
create table if not exists public.cardroom_stats (
  account_id uuid not null references public.hub_accounts(id) on delete cascade,
  game text not null check (game in ('poker','blackjack','doubt','color','onecard')),
  wins int not null default 0,
  losses int not null default 0,
  primary key (account_id, game)
);
alter table public.cardroom_config enable row level security;
alter table public.cardroom_stats enable row level security;

-- 게임 서버만 아는 비밀값의 해시 (원문은 Render 환경변수 CARDROOM_SECRET)
insert into public.cardroom_config (secret_hash) values (decode('cb230e3edb934fe7e22dbf517df018f9c1be7e1f9af5ddb0caebeafba8695e15', 'hex'))
on conflict (id) do update set secret_hash = excluded.secret_hash;

-- 전적 기록: 게임 서버 전용 (비밀값이 맞아야 함)
create or replace function public.cardroom_record(p_secret text, p_game text, p_winners text[], p_losers text[])
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.cardroom_config where secret_hash = sha256(convert_to(coalesce(p_secret, ''), 'utf8'))) then
    return false;
  end if;
  insert into public.cardroom_stats as s (account_id, game, wins, losses)
  select a.id, p_game,
         case when lower(a.nickname) = any (select lower(x) from unnest(p_winners) x) then 1 else 0 end,
         case when lower(a.nickname) = any (select lower(x) from unnest(p_losers) x) then 1 else 0 end
  from public.hub_accounts a
  where lower(a.nickname) = any (select lower(x) from unnest(p_winners || p_losers) x)
  on conflict (account_id, game) do update set wins = s.wins + excluded.wins, losses = s.losses + excluded.losses;
  return true;
end;
$$;

-- 랭킹: 누구나 조회. p_game 이 null 이면 전체 합산. 상위 30명 + 내 순위
create or replace function public.cardroom_ranking(p_game text default null, p_nickname text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with t as (
    select a.nickname, sum(s.wins)::int as wins, sum(s.losses)::int as losses
    from public.cardroom_stats s join public.hub_accounts a on a.id = s.account_id
    where p_game is null or s.game = p_game
    group by a.id, a.nickname
  ), r as (
    select row_number() over (order by wins desc, losses asc, nickname)::int as rank, nickname, wins, losses from t
  )
  select jsonb_build_object(
    'top', coalesce((select jsonb_agg(to_jsonb(r) order by r.rank) from r where r.rank <= 30), '[]'::jsonb),
    'me', (select to_jsonb(r) from r where lower(r.nickname) = lower(p_nickname))
  );
$$;

revoke all on table public.cardroom_config, public.cardroom_stats from anon, authenticated;
revoke all on function public.cardroom_record(text, text, text[], text[]) from public;
revoke all on function public.cardroom_ranking(text, text) from public;
grant execute on function public.cardroom_record(text, text, text[], text[]) to anon, authenticated;
grant execute on function public.cardroom_ranking(text, text) to anon, authenticated;
