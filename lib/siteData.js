import { cache } from 'react'
import { supabase } from './supabase.js'
import { fetchAll, fetchSeasons } from './seasonStats.js'

// Everything the game and player pages need, read once per page build.
export const loadSite = cache(async () => {
  const [seasons, players, games, gamePlayers, votes] = await Promise.all([
    fetchSeasons(supabase),
    fetchAll(() => supabase.from('players').select('id, name, nickname, country').order('id')),
    fetchAll(() => supabase.from('games').select('id, season_id, game_date, team_a_score, team_b_score, created_at').order('id')),
    fetchAll(() => supabase.from('game_players').select('game_id, player_id, team').order('id')),
    fetchAll(() => supabase.from('motm_results').select('game_id, player_id, votes').order('game_id').order('player_id')),
  ])
  return { seasons, players, games, gamePlayers, votes }
})

// "44" -> 44; anything else -> null.
export const pageId = value => (/^[1-9]\d{0,8}$/.test(value) ? Number(value) : null)
