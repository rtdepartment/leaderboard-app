import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balanceTeams, summarizeTeams, MAX_PLAYERS, TIE_POINTS } from '../lib/teamBalancer.js'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)
// The chosen split may give up at most TIE_POINTS for closer goals for/against.
const withinTie = (gap, best) => assert.ok(gap <= best + TIE_POINTS + 1e-6, `gap ${gap} vs best ${best}`)
const p = (id, rating, goalsFor = 8, goalsAgainst = 8) => ({ id, rating, goalsFor, goalsAgainst })
const sum = (ids, byId) => ids.reduce((s, id) => s + byId.get(id).rating, 0)

// Real 12-player line-up from the live page (Dec 2026): ratings and team goals
// for/against per game. The old balancer left these 9.2 points apart.
const realTwelve = [
  p(1, 80.7, 8.3, 6.7), p(2, 56.6, 11.0, 6.0), p(3, 50.4, 7.6, 7.9), p(4, 43.4, 6.0, 11.0),
  p(5, 50.5, 8.3, 8.0), p(6, 31.5, 8.3, 12.3), p(7, 87.5, 8.6, 7.4), p(8, 57.7, 8.3, 8.3),
  p(9, 54, 9.5, 8.0), p(10, 38, 8.5, 11.3), p(11, 35.9, 7.3, 8.3), p(12, 30.8, 7.2, 8.4),
]

// Independent check: smallest possible rating gap over every equal split.
function bestGap(players) {
  const n = players.length; let best = Infinity
  for (let mask = 0; mask < 1 << n; mask++) {
    let count = 0, diff = 0
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) { count++; diff += players[i].rating } else diff -= players[i].rating
    }
    if (count === n / 2) best = Math.min(best, Math.abs(diff))
  }
  return best
}

// Small seeded random generator so the test is the same every run.
function rng(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
}

test('real 6v6 line-up: finds a fairest split by rating', () => {
  const { teamA, teamB } = balanceTeams(realTwelve)
  const byId = new Map(realTwelve.map(x => [x.id, x]))
  assert.equal(teamA.length, 6)
  assert.equal(teamB.length, 6)
  assert.deepEqual([...teamA, ...teamB].sort((a, b) => a - b), realTwelve.map(x => x.id))
  withinTie(Math.abs(sum(teamA, byId) - sum(teamB, byId)), bestGap(realTwelve))
})

test('random 6v6 line-ups: always within the tie margin of the best rating gap', () => {
  const rand = rng(42)
  for (let round = 0; round < 40; round++) {
    const players = Array.from({ length: 12 }, (_, i) =>
      p(i + 1, Math.round((20 + rand() * 70) * 10) / 10, 6 + rand() * 5, 6 + rand() * 5))
    const { teamA, teamB } = balanceTeams(players)
    const byId = new Map(players.map(x => [x.id, x]))
    const gap = Math.abs(sum(teamA, byId) - sum(teamB, byId))
    withinTie(gap, bestGap(players))
    assert.equal(teamA.length, 6)
  }
})

test('near-equal splits: picks the one with closer goals for and against', () => {
  // Both splits below are exactly 0 points apart. Only the second one also
  // evens out goals for and against, so it must win.
  const players = [p(1, 60, 12, 6), p(2, 60, 6, 12), p(3, 40, 12, 6), p(4, 40, 6, 12)]
  const { teamA, teamB } = balanceTeams(players)
  const s = summarizeTeams(players.filter(x => teamA.includes(x.id)), players.filter(x => teamB.includes(x.id)))
  near(s.ratingDiff, 0)
  near(s.a.goalsFor, s.b.goalsFor)
  near(s.a.goalsAgainst, s.b.goalsAgainst)
})

test('odd number of players: refuses instead of making uneven teams', () => {
  assert.throws(() => balanceTeams(realTwelve.slice(0, 11)), /even/)
  assert.throws(() => balanceTeams([p(1, 50)]), /even/)
})

test('too many players: refuses with a clear message', () => {
  const many = Array.from({ length: MAX_PLAYERS + 2 }, (_, i) => p(i + 1, 50))
  assert.throws(() => balanceTeams(many), /at most/)
})

test('summary: totals, averages and expected goal margin (40 points = 1 goal)', () => {
  const s = summarizeTeams([p(1, 70, 9, 7), p(2, 50, 8, 8)], [p(3, 50, 7, 9), p(4, 50, 8, 8)])
  assert.equal(s.a.count, 2)
  near(s.a.total, 120)
  near(s.a.average, 60)
  near(s.b.total, 100)
  near(s.a.goalsFor, 17)
  near(s.b.goalsAgainst, 17)
  near(s.ratingDiff, 20)
  near(s.expectedMargin, 0.5)
  assert.equal(s.favored, 'A')
  assert.equal(summarizeTeams([p(1, 50)], [p(2, 50)]).favored, null)
  assert.equal(summarizeTeams([p(1, 40)], [p(2, 60)]).favored, 'B')
})

test('summary: an extra average player added by hand adds no strength', () => {
  // A 7th player on one side must not count as +50 points.
  const s = summarizeTeams([p(1, 50), p(2, 50), p(3, 50)], [p(4, 50), p(5, 50)])
  near(s.ratingDiff, 0)
  near(s.expectedMargin, 0)
  assert.equal(s.favored, null)
})

test('summary: players without games count as average for goals too', () => {
  const s = summarizeTeams([{ id: 1, rating: 50, goalsFor: null, goalsAgainst: null }, p(2, 50, 6, 10)], [p(3, 50, 10, 6), p(4, 50, 8, 8)])
  near(s.a.total, 100)
  near(s.a.goalsFor, 14) // 8 (average of known players) + 6
  near(s.a.goalsAgainst, 18) // 8 + 10
  const none = summarizeTeams([{ id: 1, rating: 50, goalsFor: null, goalsAgainst: null }], [{ id: 2, rating: 50 }])
  assert.equal(none.a.goalsFor, 0)
})