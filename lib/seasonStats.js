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
export async function fetchAll(buildQuery) {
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

// Raw season data: { players, games, gamePlayers }.
export async function fetchSeasonData(supabase, seasonId) {
  const games = await fetchAll(() =>
    supabase
      .from('games')
      .select('id, game_date, team_a_score, team_b_score, created_at')
      .eq('season_id', seasonId)
      .order('id')
  )
  if (games.length === 0) return { players: [], games, gamePlayers: [] }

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
  return { players, games, gamePlayers }
}

// Season stats plus the season-only Impact Rating (everyone starts at average).
function statsWithRatings(players, games, gamePlayers) {
  const ratings = computeImpactRatings(games, gamePlayers)
  return computePlayerStats(players, games, gamePlayers).map(row => ({
    ...row,
    impact: ratings.get(row.player_id)?.impact ?? 0,
    rating: ratings.get(row.player_id)?.rating ?? 50,
  }))
}

export async function fetchSeasonStats(supabase, seasonId) {
  const { players, games, gamePlayers } = await fetchSeasonData(supabase, seasonId)
  if (games.length === 0) return []
  return statsWithRatings(players, games, gamePlayers)
}

// Team A is White, team B is Black (as saved by the admin page).
const TEAM_COLOR = { A: 'White', B: 'Black' }

// The Power Index the leaderboard used before the Impact Rating (Dec 2026).
// Kept unchanged so finished seasons keep the final order players saw.
export function powerIndex(player) {
  const GP = player.games_played || 0
  const NET = player.avg_goal_diff || 0
  const WIN_PCT = player.win_percentage || 0
  const K = 8 // prior: K games of average play
  const adjNET = (NET * GP) / (GP + K)
  const adjWinPct = ((WIN_PCT * GP) + (50 * K)) / (GP + K)
  const skillScore = Math.max(0, Math.min(70, 35 + (adjNET * 17.5)))
  const winScore = Math.max(0, Math.min(20, (adjWinPct - 30) * 0.5))
  const confidence = (GP / (GP + K)) * 10
  return Math.round((skillScore + winScore + confidence) * 10) / 10
}

// Games needed before a player gets a place in the table.
export const MIN_RANKED_GAMES = 5

const byNewest = (a, b) => b.game_date.localeCompare(a.game_date) || b.id - a.id

// Everything the leaderboard shows for one season.
// Players with fewer than minGames are listed after the ranked players, with rank null.
// Early in a season the minimum drops to the most games anyone has played.
// rankBy 'power' ranks a finished season by the old Power Index (no rating change shown).
export function buildSeasonBoard(players, games, gamePlayers, { minGames = 5, rankBy = 'rating' } = {}) {
  if (games.length === 0) {
    return { rows: [], lastGame: null, previousDate: null, gameCount: 0, minGames, rankedBy: rankBy }
  }
  const byPower = rankBy === 'power'
  const newest = [...games].sort(byNewest)
  const last = newest[0]
  const earlier = newest.slice(1)
  const earlierIds = new Set(earlier.map(g => g.id))

  const rows = statsWithRatings(players, games, gamePlayers).map(r => ({ ...r, power: powerIndex(r) }))
  const score = byPower ? r => r.power : r => r.rating
  const before = earlier.length && !byPower
    ? new Map(statsWithRatings(players, earlier, gamePlayers.filter(gp => earlierIds.has(gp.game_id)))
      .map(r => [r.player_id, r.rating]))
    : new Map()

  const gamesById = new Map(games.map(g => [g.id, g]))
  const recentByPlayer = new Map()
  for (const gp of gamePlayers) {
    const g = gamesById.get(gp.game_id)
    if (!g) continue
    const goalsFor = gp.team === 'A' ? g.team_a_score : g.team_b_score
    const goalsAgainst = gp.team === 'A' ? g.team_b_score : g.team_a_score
    if (!recentByPlayer.has(gp.player_id)) recentByPlayer.set(gp.player_id, [])
    recentByPlayer.get(gp.player_id).push({
      id: g.id, game_date: g.game_date, date: g.game_date, team: TEAM_COLOR[gp.team],
      for: goalsFor, against: goalsAgainst,
      result: goalsFor > goalsAgainst ? 'W' : goalsFor < goalsAgainst ? 'L' : 'D',
    })
  }

  const mostGames = Math.max(...rows.map(r => r.games_played))
  const effectiveMin = Math.min(minGames, mostGames)
  const ranked = rows.filter(r => r.games_played >= effectiveMin).sort((a, b) => score(b) - score(a))
  const unranked = rows.filter(r => r.games_played < effectiveMin)
    .sort((a, b) => b.games_played - a.games_played || score(b) - score(a))

  const finish = (r, rank) => {
    const old = before.get(r.player_id)
    return {
      ...r,
      rank,
      rating_change: old == null ? null : Math.round((r.rating - old) * 10) / 10,
      recent: (recentByPlayer.get(r.player_id) || []).sort(byNewest).slice(0, 5)
        .map(({ id, game_date, ...rest }) => rest),
    }
  }

  const lineupOn = team => gamePlayers
    .filter(gp => gp.game_id === last.id && gp.team === team)
    .map(gp => players.find(p => p.id === gp.player_id))
    .filter(Boolean)
    .map(p => ({ player_id: p.id, name: p.name, country: p.country ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const whiteLineup = lineupOn('A')
  const blackLineup = lineupOn('B')

  return {
    rows: [...ranked.map((r, i) => finish(r, i + 1)), ...unranked.map(r => finish(r, null))],
    lastGame: {
      id: last.id, game_date: last.game_date, created_at: last.created_at,
      date: last.game_date, white: last.team_a_score, black: last.team_b_score,
      whitePlayers: whiteLineup.map(p => p.name), blackPlayers: blackLineup.map(p => p.name),
      whiteLineup, blackLineup,
    },
    previousDate: earlier[0]?.game_date ?? null,
    gameCount: games.length,
    minGames: effectiveMin,
    rankedBy: rankBy,
  }
}
