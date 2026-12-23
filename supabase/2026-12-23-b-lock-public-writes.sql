-- Step 2 of 2: make the public key read-only. Run only after the site version
-- that saves through /api/admin is live, or the old admin page stops saving.
begin;

drop policy if exists "Allow insert games" on public.games;
drop policy if exists "Allow update games" on public.games;
drop policy if exists "Allow delete games" on public.games;
drop policy if exists "Allow insert game_players" on public.game_players;
drop policy if exists "Allow update game_players" on public.game_players;
drop policy if exists "Allow delete game_players" on public.game_players;
drop policy if exists "Allow insert players" on public.players;
drop policy if exists "Allow update players" on public.players;
drop policy if exists "Allow delete players" on public.players;
drop policy if exists "Allow insert seasons" on public.seasons;

-- Second layer: take the write permissions away as well.
revoke insert, update, delete, truncate, references, trigger
  on public.games, public.game_players, public.players, public.seasons, public.player_stats
  from anon, authenticated;
revoke usage, update on all sequences in schema public from anon, authenticated;

-- Tables added later start closed to the public key.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

commit;
