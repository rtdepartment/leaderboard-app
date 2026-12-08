// Team Balancer math. Uses the Impact Rating: 50 is an average player and
// 40 points = 1 goal per game, so the difference between the two teams'
// ratings (each player measured from 50) / 40 is the goal margin the rating
// expects.

import { POINTS_PER_GOAL } from './impactRating.js'

// 24 players = 1.35 million splits, still well under a second.
export const MAX_PLAYERS = 24
// Splits within this many rating points (0.025 goals) of the fairest split
// count as equally fair; team goals for/against then pick between them.
export const TIE_POINTS = 1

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

// players: [{ id, rating, goalsFor, goalsAgainst }], an even number.
// Checks every equal split. The fairest by rating wins; among splits within
// TIE_POINTS of it, the one with the closest team goals for and against wins.
// Returns { teamA: [id], teamB: [id] }.
export function balanceTeams(input) {
  const n = input.length
  if (n < 2 || n % 2 !== 0) {
    throw new Error(`Teams must be even (6v6): ${n} player${n === 1 ? '' : 's'} matched. Add or remove one.`)
  }
  if (n > MAX_PLAYERS) {
    throw new Error(`Auto-balance handles at most ${MAX_PLAYERS} players; ${n} matched.`)
  }

  const players = fillGoals(input)
  const rating = players.map(p => p.rating)
  const goalsFor = players.map(p => p.goalsFor)
  const goalsAgainst = players.map(p => p.goalsAgainst)
  const total = rating.reduce((s, v) => s + v, 0)
  const totalFor = goalsFor.reduce((s, v) => s + v, 0)
  const totalAgainst = goalsAgainst.reduce((s, v) => s + v, 0)
  const half = n / 2

  // Calls onSplit(ratingGap, goalsGap, teamAIndexes) for every equal split.
  // Player 0 always plays for team A; swapping the colours is the same split.
  const visit = onSplit => {
    const chosen = [0]
    const walk = (next, sum, sumFor, sumAgainst) => {
      if (chosen.length === half) {
        const goalsGap = Math.abs(2 * sumFor - totalFor) + Math.abs(2 * sumAgainst - totalAgainst)
        onSplit(Math.abs(2 * sum - total), goalsGap, chosen)
        return
      }
      for (let i = next; i <= n - (half - chosen.length); i++) {
        chosen.push(i)
        walk(i + 1, sum + rating[i], sumFor + goalsFor[i], sumAgainst + goalsAgainst[i])
        chosen.pop()
      }
    }
    walk(1, rating[0], goalsFor[0], goalsAgainst[0])
  }

  let bestGap = Infinity
  visit(gap => { if (gap < bestGap) bestGap = gap })

  const limit = bestGap + TIE_POINTS + 1e-9
  let bestGoals = Infinity
  let pick = null
  visit((gap, goalsGap, chosen) => {
    if (gap <= limit && goalsGap < bestGoals - 1e-9) {
      bestGoals = goalsGap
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
