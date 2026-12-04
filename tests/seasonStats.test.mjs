import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { computePlayerStats } from '../lib/seasonStats.js'

const players = [
  { id: 1, name: 'ann', nickname: null, country: 'US' },
  { id: 2, name: 'bob', nickname: null, country: null },
  { id: 3, name: 'cal', nickname: null, country: 'FR' },
]

test('counts wins, losses, ties, goals and half-credit ties', () => {
  const games = [
    { id: 1, game_date: '2026-09-01', team_a_score: 5, team_b_score: 3 },
    { id: 2, game_date: '2026-09-03', team_a_score: 4, team_b_score: 4 },
    { id: 3, game_date: '2026-09-05', team_a_score: 2, team_b_score: 6 },
  ]
  const gp = [
    { game_id: 1, player_id: 1, team: 'A' }, { game_id: 1, player_id: 2, team: 'B' },
    { game_id: 2, player_id: 1, team: 'A' }, { game_id: 2, player_id: 2, team: 'B' },
    { game_id: 3, player_id: 1, team: 'A' }, { game_id: 3, player_id: 2, team: 'B' },
  ]
  const [ann, bob] = computePlayerStats(players, games, gp)
  assert.equal(ann.wins, 1); assert.equal(ann.losses, 1); assert.equal(ann.ties, 1)
  assert.equal(ann.win_percentage, 50)
  assert.equal(ann.total_goals_for, 11); assert.equal(ann.total_goals_against, 13)
  assert.equal(ann.goal_differential, -2); assert.equal(ann.avg_goal_diff, -0.67)
  assert.equal(ann.current_streak, 'L1'); assert.equal(bob.current_streak, 'W1')
  assert.equal(ann.last_played, '2026-09-05')
})

test('players without games in the season are left out', () => {
  const games = [{ id: 1, game_date: '2026-09-01', team_a_score: 1, team_b_score: 0 }]
  const rows = computePlayerStats(players, games, [{ game_id: 1, player_id: 3, team: 'B' }])
  assert.deepEqual(rows.map(r => r.name), ['cal'])
})

test('game links to games outside the season are ignored', () => {
  const games = [{ id: 1, game_date: '2026-09-01', team_a_score: 1, team_b_score: 0 }]
  const gp = [{ game_id: 1, player_id: 1, team: 'A' }, { game_id: 99, player_id: 1, team: 'A' }]
  assert.equal(computePlayerStats(players, games, gp)[0].games_played, 1)
})

test('streak counts consecutive results, newest first', () => {
  const games = [
    { id: 1, game_date: '2026-09-01', team_a_score: 0, team_b_score: 1 },
    { id: 2, game_date: '2026-09-02', team_a_score: 3, team_b_score: 1 },
    { id: 3, game_date: '2026-09-03', team_a_score: 2, team_b_score: 1 },
  ]
  const gp = games.map(g => ({ game_id: g.id, player_id: 1, team: 'A' }))
  assert.equal(computePlayerStats(players, games, gp)[0].current_streak, 'W2')
})

// Real-data check: run on a saved copy of the database, the result must equal
// the all-time `player_stats` view (all games are in one season today).
const snap = process.env.SEASON_SNAPSHOT_DIR
test('matches the player_stats database view on real data', { skip: !snap || !existsSync(`${snap}/player_stats.json`) }, () => {
  const load = name => JSON.parse(readFileSync(`${snap}/${name}.json`, 'utf8'))
  const view = load('player_stats')
  const rows = computePlayerStats(load('players'), load('games'), load('game_players'))
  const byId = new Map(rows.map(r => [r.player_id, r]))
  assert.equal(rows.length, view.length)
  for (const v of view) {
    const r = byId.get(v.player_id)
    for (const key of Object.keys(v)) {
      assert.deepEqual(r[key], v[key], `player ${v.player_id} (${v.name}) field ${key}`)
    }
  }
})
