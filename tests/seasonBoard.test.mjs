import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSeasonBoard, powerIndex } from '../lib/seasonStats.js'

// 7 players; team A is White, team B is Black.
const players = [1, 2, 3, 4, 5, 6, 7].map(id => ({ id, name: `p${id}`, nickname: null, country: id === 1 ? 'US' : null }))
const game = (id, date, a, b) => ({ id, game_date: date, team_a_score: a, team_b_score: b })
const games = [game(10, '2026-11-01', 3, 1), game(11, '2026-11-03', 2, 2), game(12, '2026-11-05', 1, 4)]
const lineup = (gameId, white, black) => [
  ...white.map(p => ({ game_id: gameId, player_id: p, team: 'A' })),
  ...black.map(p => ({ game_id: gameId, player_id: p, team: 'B' })),
]
const gamePlayers = [
  ...lineup(10, [1, 2, 3], [4, 5, 6]),
  ...lineup(11, [1, 4, 5], [2, 3, 6]),
  ...lineup(12, [1, 2, 6], [3, 4, 7]),
]

test('board: last game uses team A = White and lists both line-ups', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3 })
  assert.equal(board.gameCount, 3)
  const { date, white, black, whitePlayers, blackPlayers } = board.lastGame
  assert.deepEqual({ date, white, black, whitePlayers, blackPlayers }, {
    date: '2026-11-05', white: 1, black: 4,
    whitePlayers: ['p1', 'p2', 'p6'], blackPlayers: ['p3', 'p4', 'p7'],
  })
  assert.equal(board.previousDate, '2026-11-03')
})

test('board: last game line-ups carry player id and country for flags and links', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3 })
  assert.deepEqual(board.lastGame.whiteLineup, [
    { player_id: 1, name: 'p1', country: 'US' },
    { player_id: 2, name: 'p2', country: null },
    { player_id: 6, name: 'p6', country: null },
  ])
  assert.deepEqual(board.lastGame.blackLineup.map(p => p.player_id), [3, 4, 7])
})

test('board: ranked players first in rating order, others unranked with their games', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3 })
  const ranked = board.rows.filter(r => r.rank != null)
  const unranked = board.rows.filter(r => r.rank == null)
  assert.deepEqual(ranked.map(r => r.name).sort(), ['p1', 'p2', 'p3', 'p4', 'p6'])
  assert.deepEqual(board.rows.slice(0, ranked.length), ranked)
  assert.ok(ranked.every(r => r.games_played >= 3))
  assert.deepEqual(ranked.map(r => r.rank), ranked.map((_, i) => i + 1))
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].rating >= ranked[i].rating)
  assert.ok(unranked.every(r => r.games_played < 3))
  assert.ok(unranked.some(r => r.name === 'p7'))
  assert.equal(board.minGames, 3)
})

test('board: rating change compares with the board before the last game', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3 })
  const before = buildSeasonBoard(players, games.slice(0, 2), gamePlayers.filter(g => g.game_id !== 12), { minGames: 3 })
  for (const r of board.rows) {
    const old = before.rows.find(x => x.player_id === r.player_id)
    if (!old) assert.equal(r.rating_change, null, `${r.name} is new`)
    else assert.equal(r.rating_change, Math.round((r.rating - old.rating) * 10) / 10)
  }
  assert.equal(board.rows.find(r => r.name === 'p7').rating_change, null)
})

test('board: recent games are newest first with the player team colour', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3 })
  const p2 = board.rows.find(r => r.name === 'p2')
  assert.deepEqual(p2.recent.map(g => [g.date, g.team, g.for, g.against, g.result]), [
    ['2026-11-05', 'White', 1, 4, 'L'],
    ['2026-11-03', 'Black', 2, 2, 'D'],
    ['2026-11-01', 'White', 3, 1, 'W'],
  ])
})

test('board: early season lowers the games minimum to the most anyone has played', () => {
  const board = buildSeasonBoard(players, games.slice(0, 1), gamePlayers.filter(g => g.game_id === 10), { minGames: 5 })
  assert.equal(board.minGames, 1)
  assert.ok(board.rows.every(r => r.rank != null))
  assert.ok(board.rows.every(r => r.rating_change === null))
  assert.equal(board.previousDate, null)
})

test('powerIndex: the old formula, unchanged (Jon 2025-26 = 72.0, Vlad = 67.9)', () => {
  assert.equal(powerIndex({ games_played: 15, avg_goal_diff: 1.13, win_percentage: 73.3 }), 72)
  assert.equal(powerIndex({ games_played: 22, avg_goal_diff: 0.95, win_percentage: 59.1 }), 67.9)
  assert.equal(powerIndex({ games_played: 0, avg_goal_diff: 0, win_percentage: 0 }), 45)
})

test('board: rankBy power orders the final table by the old Power Index', () => {
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 3, rankBy: 'power' })
  assert.equal(board.rankedBy, 'power')
  const ranked = board.rows.filter(r => r.rank != null)
  assert.deepEqual(ranked.map(r => r.name).sort(), ['p1', 'p2', 'p3', 'p4', 'p6'])
  for (const r of board.rows) assert.equal(r.power, powerIndex(r))
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1].power >= ranked[i].power)
  assert.ok(board.rows.every(r => r.rating_change === null))
  assert.equal(buildSeasonBoard(players, games, gamePlayers, { minGames: 3 }).rankedBy, 'rating')
})

test('board: empty season', () => {
  const board = buildSeasonBoard(players, [], [], { minGames: 5 })
  assert.deepEqual(board.rows, [])
  assert.equal(board.lastGame, null)
  assert.equal(board.gameCount, 0)
})
