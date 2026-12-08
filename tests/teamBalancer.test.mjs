import { test } from 'node:test'
import assert from 'node:assert/strict'
import { balanceTeams, summarizeTeams, MAX_PLAYERS, TIE_POINTS, NEW_PLAYER_GAMES } from '../lib/teamBalancer.js'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)
// The chosen split may give up at most TIE_POINTS to spread newer players and
// strong/weak players evenly.
const withinTie = (gap, best) => assert.ok(gap <= best + TIE_POINTS + 1e-6, `gap ${gap} vs best ${best}`)
const p = (id, rating, goalsFor = 8, goalsAgainst = 8, games = 20) => ({ id, rating, goalsFor, goalsAgainst, games })
const sd = xs => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length) }
const isNew = x => (x.games ?? 0) < NEW_PLAYER_GAMES
// For one split: rating gap, newer-player imbalance, gap in rating spread.
function measure(A, B) {
  return {
    gap: Math.abs(A.reduce((s, x) => s + x.rating, 0) - B.reduce((s, x) => s + x.rating, 0)),
    newGap: Math.abs(A.filter(isNew).length - B.filter(isNew).length),
    spreadGap: Math.abs(sd(A.map(x => x.rating)) - sd(B.map(x => x.rating))),
  }
}
const sides = (players, { teamA, teamB }) => [players.filter(x => teamA.includes(x.id)), players.filter(x => teamB.includes(x.id))]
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

test('near-equal splits: newer players are split evenly', () => {
  // All four are rated 50, so every split is 0 points apart. Players 1 and 2
  // are new (few games); they must not end up on the same team.
  const players = [p(1, 50, 8, 8, 2), p(2, 50, 8, 8, 3), p(3, 50), p(4, 50)]
  const [A, B] = sides(players, balanceTeams(players))
  assert.equal(measure(A, B).newGap, 0)
})

// Real line-up from Dec 7 2026 (rating, games). The first balancer put the
// best player with the two lowest-rated players and all three newer players
// (ab 2, bereket 5, antonio 6 games) on one team.
const dec7 = [
  ['vlad', 87.5, 33], ['masson', 33.4, 19], ['bereket', 44.3, 5], ['antonio', 43.9, 6],
  ['ab', 61.7, 2], ['big k', 23.5, 16], ['leon', 50.4, 17], ['lil k', 50.1, 16],
  ['tom', 35.9, 21], ['medium k', 58.2, 14], ['denis', 30.8, 12], ['jon', 67.9, 19],
].map(([name, rating, games], i) => ({ ...p(i + 1, rating, 8, 8, games), name }))

test('Dec 7 line-up: newer players split 2-1 and similar spread of strong and weak players', () => {
  const [A, B] = sides(dec7, balanceTeams(dec7))
  const m = measure(A, B)
  withinTie(m.gap, bestGap(dec7))
  assert.equal(m.newGap, 1)
  assert.ok(m.spreadGap < 3, `spread gap ${m.spreadGap}`)
})

test('random line-ups: among near-equal splits, picks the most even mix (checked against every split)', () => {
  const rand = rng(7)
  for (let round = 0; round < 40; round++) {
    const players = Array.from({ length: 12 }, (_, i) =>
      p(i + 1, Math.round((20 + rand() * 70) * 10) / 10, 8, 8, Math.floor(rand() * 25)))
    const chosen = measure(...sides(players, balanceTeams(players)))
    const best = bestGap(players)
    let target = null
    for (let mask = 1; mask < 1 << 12; mask += 2) { // player 1 always on A
      const A = players.filter((_, i) => mask & (1 << i))
      if (A.length !== 6) continue
      const m = measure(A, players.filter((_, i) => !(mask & (1 << i))))
      if (m.gap > best + TIE_POINTS + 1e-6) continue
      if (!target || m.newGap < target.newGap || (m.newGap === target.newGap && m.spreadGap < target.spreadGap)) target = m
    }
    withinTie(chosen.gap, best)
    assert.equal(chosen.newGap, target.newGap)
    near(chosen.spreadGap, target.spreadGap, 1e-6)
  }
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