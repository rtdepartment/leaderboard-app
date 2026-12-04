import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeImpactRatings, ratingFromImpact } from '../lib/impactRating.js'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)

test('one game, two players: matches the hand-solved ridge answer', () => {
  const games = [{ id: 1, team_a_score: 5, team_b_score: 3 }]
  const gp = [{ game_id: 1, player_id: 10, team: 'A' }, { game_id: 1, player_id: 20, team: 'B' }]
  const r = computeImpactRatings(games, gp, { lambda: 1 })
  // (X'X + I) b = X'y  ->  [[2,-1],[-1,2]] b = [2,-2]  ->  b = [2/3, -2/3]
  near(r.get(10).impact, 2 / 3)
  near(r.get(20).impact, -2 / 3)
  assert.equal(r.get(10).games, 1)
})

test('credits the player who wins with different teammates, not the teammates', () => {
  // Star (1) wins every game; teammates rotate, so each of them wins only once.
  const games = []; const gp = []
  const others = [2, 3, 4, 5, 6, 7]
  for (let g = 0; g < 6; g++) {
    games.push({ id: g + 1, team_a_score: 6, team_b_score: 4 })
    const mate = others[g]
    const opp = others.filter(p => p !== mate)
    gp.push({ game_id: g + 1, player_id: 1, team: 'A' }, { game_id: g + 1, player_id: mate, team: 'A' })
    for (const p of opp.slice(0, 2)) gp.push({ game_id: g + 1, player_id: p, team: 'B' })
  }
  const r = computeImpactRatings(games, gp)
  const star = r.get(1).impact
  for (const p of others) assert.ok(star > r.get(p).impact, `star should beat player ${p}`)
})

test('few games are pulled toward average more than many games', () => {
  const games = []; const gp = []
  for (let g = 1; g <= 10; g++) {
    games.push({ id: g, team_a_score: 7, team_b_score: 5 })
    gp.push({ game_id: g, player_id: 1, team: 'A' }, { game_id: g, player_id: 99, team: 'B' })
    if (g === 1) gp.push({ game_id: g, player_id: 2, team: 'A' })
  }
  const r = computeImpactRatings(games, gp)
  assert.ok(r.get(1).impact > r.get(2).impact)
  assert.ok(r.get(2).impact > 0)
})

test('players with no games get no rating; empty games are ignored', () => {
  const games = [{ id: 1, team_a_score: 8, team_b_score: 7 }, { id: 2, team_a_score: 3, team_b_score: 3 }]
  const gp = [{ game_id: 2, player_id: 5, team: 'A' }, { game_id: 2, player_id: 6, team: 'B' }]
  const r = computeImpactRatings(games, gp)
  assert.equal(r.size, 2)
  near(r.get(5).impact, 0)
  assert.equal(r.get(5).rating, 50)
})

test('rating scale: 50 is average, 40 points per goal, clamped to 0-100', () => {
  assert.equal(ratingFromImpact(0), 50)
  assert.equal(ratingFromImpact(0.5), 70)
  assert.equal(ratingFromImpact(-0.25), 40)
  assert.equal(ratingFromImpact(5), 100)
  assert.equal(ratingFromImpact(-5), 0)
})
