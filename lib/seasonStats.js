// Per-season player stats. Produces the same row shape as the all-time
// `player_stats` database view, but counts only the games passed in.
import { computeImpactRatings } from './impactRating.js'

// Rounds num/den exactly, half away from zero, like Postgres round(numeric).
const roundRatio = (num, den, places) => {
  const f = 10 ** places
  const scaled = Math.abs(num) * f
  const rounded = Math.floor((2 * scaled + den) / (2 * den))
  return (Math.sign(num) * rounded) / f || 0
}

// players: [{ id, name, nickname, country }]
// games: [{ id, game_date, team_a_score, team_b_score }]
// gamePlayers: [{ game_id, player_id, team: 'A' | 'B' }]
export function computePlayerStats(players, games, gamePlayers) {
  const gamesById = new Map(games.map(g => [g.id, g]))
  const resultsByPlayer = new Map()

  for (const gp of gamePlayers) {
    const game = gamesById.get(gp.game_id)
    if (!game) continue
    const goalsFor = gp.team === 'A' ? game.team_a_score : game.team_b_score
    const goalsAgainst = gp.team === 'A' ? game.team_b_score : game.team_a_score
    const result = goalsFor > goalsAgainst ? 'W' : goalsFor < goalsAgainst ? 'L' : 'T'
    if (!resultsByPlayer.has(gp.player_id)) resultsByPlayer.set(gp.player_id, [])
    resultsByPlayer.get(gp.player_id).push({ game, goalsFor, goalsAgainst, result })
  }

  const rows = []
  for (const player of players) {
    const results = resultsByPlayer.get(player.id)
    if (!results || results.length === 0) continue

    // Newest first; same-day games fall back to id order.
    results.sort((a, b) =>
      b.game.game_date.localeCompare(a.game.game_date) || b.game.id - a.game.id
    )

    const gp = results.length
    const wins = results.filter(r => r.result === 'W').length
    const losses = results.filter(r => r.result === 'L').length
    const ties = gp - wins - losses
    const goalsFor = results.reduce((sum, r) => sum + r.goalsFor, 0)
    const goalsAgainst = results.reduce((sum, r) => sum + r.goalsAgainst, 0)

    let streakCount = 0
    for (const r of results) {
      if (r.result !== results[0].result) break
      streakCount++
    }

    rows.push({
      player_id: player.id,
      name: player.name,
      nickname: player.nickname ?? null,
      country: player.country ?? null,
      games_played: gp,
      wins,
      losses,
      ties,
      win_percentage: roundRatio((2 * wins + ties) * 100, 2 * gp, 1),
      total_goals_for: goalsFor,
      total_goals_against: goalsAgainst,
      goal_differential: goalsFor - goalsAgainst,
      avg_goals_for: roundRatio(goalsFor, gp, 2),
      avg_goals_against: roundRatio(goalsAgainst, gp, 2),
      avg_goal_diff: roundRatio(goalsFor - goalsAgainst, gp, 2),
      last_played: results[0].game.game_date,
      current_streak: `${results[0].result}${streakCount}`,
    })
  }
  return rows
}

// Supabase returns at most 1000 rows per request, so page through.
async function fetchAll(buildQuery) {
  const pageSize = 1000
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) return rows
  }
}

export async function fetchSeasons(supabase) {
  const { data, error } = await supabase
    .from('seasons')
    .select('id, name, start_date, end_date, is_current')
    .order('start_date', { ascending: false })
  if (error) throw error
  return data || []
}

export async function fetchSeasonStats(supabase, seasonId) {
  const games = await fetchAll(() =>
    supabase
      .from('games')
      .select('id, game_date, team_a_score, team_b_score')
      .eq('season_id', seasonId)
      .order('id')
  )
  if (games.length === 0) return []

  const gameIds = games.map(g => g.id)
  const gamePlayers = []
  // Keep each id list short enough for the request URL.
  for (let i = 0; i < gameIds.length; i += 100) {
    const chunk = gameIds.slice(i, i + 100)
    gamePlayers.push(...await fetchAll(() =>
      supabase
        .from('game_players')
        .select('game_id, player_id, team')
        .in('game_id', chunk)
        .order('id')
    ))
  }

  const players = await fetchAll(() =>
    supabase.from('players').select('id, name, nickname, country').order('id')
  )
  // Season-only Impact Rating: everyone starts the season at average.
  const ratings = computeImpactRatings(games, gamePlayers)
  return computePlayerStats(players, games, gamePlayers).map(row => ({
    ...row,
    impact: ratings.get(row.player_id)?.impact ?? 0,
    rating: ratings.get(row.player_id)?.rating ?? 50,
  }))
}
