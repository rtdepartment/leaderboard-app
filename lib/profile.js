// Player pages and game pages: records, best teammate, rivals, rating over time.
import { computeImpactRatings } from './impactRating.js'

// Fewer games together than this says little about two players.
export const MIN_TOGETHER = 3
// Favorite opponent and nemesis need more, so one bad week does not decide it.
export const MIN_RIVAL_GAMES = 5

const TEAM = { A: 'White', B: 'Black' }
const oldestFirst = (a, b) => a.game_date.localeCompare(b.game_date) || a.id - b.id
const round1 = n => Math.round(n * 10) / 10 || 0

const emptyRecord = () => ({ games: 0, wins: 0, losses: 0, draws: 0, goalDiff: 0 })
function addResult(record, margin) {
  record.games++
  record.goalDiff += margin
  if (margin > 0) record.wins++
  else if (margin < 0) record.losses++
  else record.draws++
}

// games and gamePlayers can span any number of seasons.
export function playerProfile(playerId, players, games, gamePlayers) {
  const names = new Map(players.map(p => [p.id, p]))
  const lineups = new Map()
  for (const gp of gamePlayers) {
    if (!lineups.has(gp.game_id)) lineups.set(gp.game_id, [])
    lineups.get(gp.game_id).push(gp)
  }

  const total = emptyRecord()
  const colours = { A: emptyRecord(), B: emptyRecord() }
  const together = { with: new Map(), against: new Map() }
  const played = []

  for (const g of [...games].sort(oldestFirst).reverse()) {
    const lineup = lineups.get(g.id) || []
    const me = lineup.find(gp => gp.player_id === playerId)
    if (!me) continue
    const goalsFor = me.team === 'A' ? g.team_a_score : g.team_b_score
    const goalsAgainst = me.team === 'A' ? g.team_b_score : g.team_a_score
    const margin = goalsFor - goalsAgainst
    addResult(total, margin)
    addResult(colours[me.team], margin)
    for (const other of lineup) {
      if (other.player_id === playerId) continue
      const side = other.team === me.team ? together.with : together.against
      if (!side.has(other.player_id)) side.set(other.player_id, emptyRecord())
      addResult(side.get(other.player_id), margin)
    }
    played.push({
      id: g.id, season_id: g.season_id, date: g.game_date, team: TEAM[me.team], for: goalsFor, against: goalsAgainst,
      result: margin > 0 ? 'W' : margin < 0 ? 'L' : 'D',
    })
  }

  const describe = ([id, record]) => {
    const p = names.get(id)
    return { player_id: id, name: p?.name ?? 'Unknown', country: p?.country ?? null, ...record }
  }

  // Best average result. More games together wins a tie.
  const [mate] = [...together.with].filter(([, r]) => r.games >= MIN_TOGETHER)
    .sort(([, a], [, b]) => b.goalDiff / b.games - a.goalDiff / a.games || b.games - a.games)

  // sign 1: best record against, sign -1: worst. It must really be a winning or
  // a losing record. Counting 4 extra even games makes 11-1 beat 5-0.
  const share = r => (r.wins + r.draws / 2 + 2) / (r.games + 4)
  const rival = sign => {
    const [found] = [...together.against].filter(([, r]) => r.games >= MIN_RIVAL_GAMES && sign * (r.wins - r.losses) > 0)
      .sort(([, a], [, b]) => sign * (share(b) - share(a)) || b.games - a.games)
    if (!found) return null
    const history = played.filter(g => lineups.get(g.id).some(gp => gp.player_id === found[0] && TEAM[gp.team] !== g.team))
    const sum = key => history.reduce((n, g) => n + g[key], 0)
    return { ...describe(found), goalsFor: sum('for'), goalsAgainst: sum('against'), history }
  }

  // Profiles stay friendly: no nemesis on a page with no favorite opponent.
  const favoriteOpponent = rival(1)
  return {
    total, white: colours.A, black: colours.B, games: played,
    bestTeammate: mate ? describe(mate) : null,
    favoriteOpponent,
    nemesis: favoriteOpponent && rival(-1),
  }
}

// One season: the player's rating after each game since his first one. Ratings
// also move when he does not play, because they are solved for everyone at once.
export function ratingTimeline(playerId, games, gamePlayers) {
  const ordered = [...games].sort(oldestFirst)
  const playedIn = new Set(gamePlayers.filter(gp => gp.player_id === playerId).map(gp => gp.game_id))
  const first = ordered.findIndex(g => playedIn.has(g.id))
  if (first < 0) return []
  return ordered.slice(first).map((g, i) => ({
    id: g.id, date: g.game_date, played: playedIn.has(g.id),
    rating: computeImpactRatings(ordered.slice(0, first + i + 1), gamePlayers).get(playerId).rating,
  }))
}

// One game with both line-ups and what it did to each player's season rating.
// games: all games of that season; later ones are ignored.
export function gameDetail(gameId, players, games, gamePlayers) {
  const ordered = [...games].sort(oldestFirst)
  const at = ordered.findIndex(g => g.id === gameId)
  if (at < 0) return null
  const g = ordered[at]
  const before = computeImpactRatings(ordered.slice(0, at), gamePlayers)
  const after = computeImpactRatings(ordered.slice(0, at + 1), gamePlayers)
  const names = new Map(players.map(p => [p.id, p]))

  const lineup = team => gamePlayers.filter(gp => gp.game_id === gameId && gp.team === team).map(gp => {
    const p = names.get(gp.player_id)
    const old = before.get(gp.player_id)?.rating
    const rating = after.get(gp.player_id).rating
    return {
      player_id: gp.player_id, name: p?.name ?? 'Unknown', country: p?.country ?? null,
      rating, change: old == null ? null : round1(rating - old),
    }
  }).sort((a, b) => a.name.localeCompare(b.name))

  const whiteLineup = lineup('A')
  const blackLineup = lineup('B')
  return {
    id: g.id, season_id: g.season_id, date: g.game_date, white: g.team_a_score, black: g.team_b_score,
    winner: g.team_a_score > g.team_b_score ? 'White' : g.team_a_score < g.team_b_score ? 'Black' : null,
    whiteLineup, blackLineup,
    movers: [...whiteLineup, ...blackLineup].filter(p => p.change)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.change - a.change).slice(0, 3),
  }
}
