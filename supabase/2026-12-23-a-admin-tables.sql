-- Step 1 of 2: tables and the save function the server uses. Safe to run while
-- the old site is live: it changes nothing that already exists.
begin;

-- Teams picked in the Team Balancer, waiting for a score.
create table if not exists public.game_plans (
  id integer generated always as identity primary key,
  game_date date not null,
  white_ids integer[] not null,
  black_ids integer[] not null,
  expected_margin numeric(5, 2) not null, -- White minus Black, in goals
  game_id integer unique references public.games (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Vlad's own rating guess for a newer player. Private: never public.
create table if not exists public.player_estimates (
  player_id integer primary key references public.players (id) on delete cascade,
  rating numeric(4, 1) not null check (rating between 0 and 100),
  updated_at timestamptz not null default now()
);

-- Player of the match votes, one per device per game.
create table if not exists public.motm_votes (
  id bigint generated always as identity primary key,
  game_id integer not null references public.games (id) on delete cascade,
  player_id integer not null references public.players (id) on delete cascade,
  voter text not null,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  unique (game_id, voter)
);

-- No policies: only the server's secret key can touch these.
alter table public.game_plans enable row level security;
alter table public.player_estimates enable row level security;
alter table public.motm_votes enable row level security;
revoke all on public.game_plans, public.player_estimates, public.motm_votes from anon, authenticated;
grant all on public.game_plans, public.player_estimates, public.motm_votes to service_role;

-- Public vote totals, only once voting has closed (48 hours after the game is
-- saved; keep in step with VOTE_HOURS in lib/motm.js). No voter details.
create or replace view public.motm_results as
  select v.game_id, v.player_id, count(*)::integer as votes
  from public.motm_votes v
  join public.games g on g.id = v.game_id
  where g.created_at < now() - interval '48 hours'
  group by v.game_id, v.player_id;
revoke all on public.motm_results from anon, authenticated;
grant select on public.motm_results to anon, authenticated, service_role;

-- Saves a game and its line-ups together: either everything is saved or nothing.
create or replace function public.save_game(
  p_date date, p_white integer, p_black integer,
  p_white_ids integer[], p_black_ids integer[], p_plan_id integer default null
) returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_season integer;
  v_game integer;
begin
  if p_plan_id is not null then
    perform 1 from public.game_plans where id = p_plan_id and game_id is null for update;
    if not found then
      raise exception 'These saved teams already have a score';
    end if;
  end if;

  select id into v_season from public.seasons where is_current order by start_date desc limit 1;
  if v_season is null then
    raise exception 'No current season';
  end if;

  insert into public.games (season_id, game_date, team_a_score, team_b_score)
  values (v_season, p_date, p_white, p_black)
  returning id into v_game;

  -- Team A is White, team B is Black.
  insert into public.game_players (game_id, player_id, team)
  select v_game, x, 'A' from unnest(p_white_ids) as x
  union all
  select v_game, x, 'B' from unnest(p_black_ids) as x;

  if p_plan_id is not null then
    update public.game_plans set game_id = v_game where id = p_plan_id;
  end if;
  return v_game;
end;
$$;
revoke all on function public.save_game(date, integer, integer, integer[], integer[], integer) from public, anon, authenticated;
grant execute on function public.save_game(date, integer, integer, integer[], integer[], integer) to service_role;

commit;
