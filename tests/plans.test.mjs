import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ratingForBalancing } from '../lib/teamBalancer.js'
import { balanceCheck } from '../lib/balanceCheck.js'
import { cleanMargin } from '../lib/adminInput.js'

test('estimate: replaces the site rating only while the player is new', () => {
  assert.equal(ratingForBalancing({ rating: 71.6, games: 4, estimate: 40 }), 40)
  assert.equal(ratingForBalancing({ rating: 71.6, games: 4, estimate: null }), 71.6)
  assert.equal(ratingForBalancing({ rating: 71.6, games: 4 }), 71.6)
  assert.equal(ratingForBalancing({ rating: 58, games: 10, estimate: 40 }), 58)
  assert.equal(ratingForBalancing({ rating: 50, games: 0, estimate: 0 }), 0)
})

const g = (id, a, b) => ({ id, team_a_score: a, team_b_score: b })
const teams = (id, white, black) => [
  ...white.map(p => ({ game_id: id, player_id: p, team: 'A' })), ...black.map(p => ({ game_id: id, player_id: p, team: 'B' })),
]

test('balance check: compares games played with the saved teams to the others', () => {
  const games = [g(1, 5, 4), g(2, 2, 8), g(3, 3, 3), g(4, 1, 9)]
  const rows = [...teams(1, [1, 2], [3, 4]), ...teams(2, [1, 2], [3, 4]), ...teams(3, [1, 4], [3, 2]), ...teams(4, [1, 2], [3, 4])]
  const plans = [
    { game_id: 1, white_ids: [2, 1], black_ids: [4, 3], expected_margin: 0.1 },
    { game_id: 3, white_ids: [1, 4], black_ids: [2, 3], expected_margin: -0.3 },
    { game_id: 4, white_ids: [1, 3], black_ids: [2, 4], expected_margin: 0 }, // teams changed before kickoff
    { game_id: null, white_ids: [1, 2], black_ids: [3, 4], expected_margin: 0 },
  ]
  assert.deepEqual(balanceCheck(plans, games, rows), {
    saved: { games: 2, averageMargin: 0.5, close: 2 },
    other: { games: 2, averageMargin: 7, close: 0 },
  })
})

test('balance check: no games yet', () => {
  assert.deepEqual(balanceCheck([], [], []), {
    saved: { games: 0, averageMargin: null, close: 0 }, other: { games: 0, averageMargin: null, close: 0 },
  })
})

test('plan input: the expected margin is a sane number', () => {
  assert.equal(cleanMargin(-0.126), -0.13)
  assert.equal(cleanMargin(0), 0)
  for (const bad of [null, '1', NaN, Infinity, 51]) assert.throws(() => cleanMargin(bad), /margin/)
})
