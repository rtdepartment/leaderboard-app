// Team Balancer math. Uses the Impact Rating: 50 is an average player and
// 40 points = 1 goal per game, so the difference between the two teams'
// ratings (each player measured from 50) / 40 is the goal margin the rating
// expects.

import { POINTS_PER_GOAL } from './impactRating.js'

// 24 players = 1.35 million splits, still well under a second.
export const MAX_PLAYERS = 24
// Splits within this many rating points (0.1 goals) of the fairest split
// count as equally fair. The ratings themselves are only accurate to about
// +/-1.6 goals per team, so 0.1 goals is well inside the noise.
export const TIE_POINTS = 4
// Players with fewer games than this have uncertain ratings.
export const NEW_PLAYER_GAMES = 10

// Vlad's own estimate stands in for the rating while a player is new. After
// that his results say more than a guess.
export const ratingForBalancing = ({ rating, games, estimate }) =>
  (estimate != null && games < NEW_PLAYER_GAMES ? estimate : rating)

// Players with no games count as the group's average for goals too.
function fillGoals(players) {
  const avg = key => {
    const known = players.map(p => p[key]).filter(v => v != null)
    return known.length ? known.reduce((s, v) => s + v, 0) / known.length : 0
  }
  const avgFor = avg('goalsFor')
  const avgAgainst = avg('goalsAgainst')
  return players.map(p => ({
    ...p,
    goalsFor: p.goalsFor ?? avgFor,
    goalsAgainst: p.goalsAgainst ?? avgAgainst,
  }))
}

// players: [{ id, rating, games }], an even number.
// Checks every equal split and keeps those within TIE_POINTS of the fairest
// by rating. Among them it picks, in order:
//   1. newer players (under NEW_PLAYER_GAMES games) split as evenly as possible,
//      so no team leans on several uncertain ratings;
//   2. the closest spread of strong and weak players (standard deviation of
//      ratings), so a star plus weak players is not set against six middle ones;
//   3. the smaller rating gap.
// Returns { teamA: [id], teamB: [id] }.
export function balanceTeams(players) {
  const n = players.length
  if (n < 2 || n % 2 !== 0) {
    throw new Error(`Teams must be even (6v6): ${n} player${n === 1 ? '' : 's'} matched. Add or remove one.`)
  }
  if (n > MAX_PLAYERS) {
    throw new Error(`Auto-balance handles at most ${MAX_PLAYERS} players; ${n} matched.`)
  }

  const rating = players.map(p => p.rating)
  const isNew = players.map(p => ((p.games ?? 0) < NEW_PLAYER_GAMES ? 1 : 0))
  const total = rating.reduce((s, v) => s + v, 0)
  const totalSq = rating.reduce((s, v) => s + v * v, 0)
  const totalNew = isNew.reduce((s, v) => s + v, 0)
  const half = n / 2
  const spread = (sum, sumSq) => Math.sqrt(Math.max(0, sumSq / half - (sum / half) ** 2))

  // Calls onSplit(ratingGap, newGap, spreadGap, teamAIndexes) for every equal
  // split. Player 0 always plays for team A; swapping colours is the same split.
  const visit = onSplit => {
    const chosen = [0]
    const walk = (next, sum, sumSq, newCount) => {
      if (chosen.length === half) {
        onSplit(
          Math.abs(2 * sum - total),
          Math.abs(2 * newCount - totalNew),
          Math.abs(spread(sum, sumSq) - spread(total - sum, totalSq - sumSq)),
          chosen,
        )
        return
      }
      for (let i = next; i <= n - (half - chosen.length); i++) {
        chosen.push(i)
        walk(i + 1, sum + rating[i], sumSq + rating[i] ** 2, newCount + isNew[i])
        chosen.pop()
      }
    }
    walk(1, rating[0], rating[0] ** 2, isNew[0])
  }

  let bestGap = Infinity
  visit(gap => { if (gap < bestGap) bestGap = gap })

  const limit = bestGap + TIE_POINTS + 1e-9
  let pick = null
  let best = null
  const EPS = 1e-9
  visit((gap, newGap, spreadGap, chosen) => {
    if (gap > limit) return
    const better = !best
      || newGap < best.newGap
      || (newGap === best.newGap && (spreadGap < best.spreadGap - EPS
        || (Math.abs(spreadGap - best.spreadGap) <= EPS && gap < best.gap - EPS)))
    if (better) {
      best = { gap, newGap, spreadGap }
      pick = [...chosen]
    }
  })

  const onA = new Set(pick)
  return {
    teamA: players.filter((_, i) => onA.has(i)).map(p => p.id),
    teamB: players.filter((_, i) => !onA.has(i)).map(p => p.id),
  }
}

// teamA, teamB: [{ rating, goalsFor, goalsAgainst }] (any sizes, may be empty).
// Each player counts by how far he is above or below average (50), so an
// extra average player adds nothing.
export function summarizeTeams(teamA, teamB) {
  const filled = fillGoals([...teamA, ...teamB])
  const side = players => {
    const total = players.reduce((s, p) => s + p.rating, 0)
    return {
      count: players.length,
      total,
      average: players.length ? total / players.length : 0,
      goalsFor: players.reduce((s, p) => s + p.goalsFor, 0),
      goalsAgainst: players.reduce((s, p) => s + p.goalsAgainst, 0),
      aboveAverage: total - 50 * players.length,
    }
  }
  const a = side(filled.slice(0, teamA.length))
  const b = side(filled.slice(teamA.length))
  const signed = a.aboveAverage - b.aboveAverage
  const ratingDiff = Math.abs(signed)
  return {
    a,
    b,
    ratingDiff,
    expectedMargin: ratingDiff / POINTS_PER_GOAL,
    // Ratings are rounded to 0.1, so smaller gaps are a tie.
    favored: ratingDiff < 0.05 ? null : signed > 0 ? 'A' : 'B',
  }
}
