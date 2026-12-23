import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameDetail, playerProfile, ratingTimeline } from '../lib/profile.js'
import { computeImpactRatings } from '../lib/impactRating.js'
import { buildSeasonBoard } from '../lib/seasonStats.js'

const players = [1, 2, 3, 4, 5, 6].map(id => ({ id, name: `p${id}`, nickname: null, country: null }))
const game = (id, date, a, b) => ({ id, season_id: 1, game_date: date, team_a_score: a, team_b_score: b })
const lineup = (gameId, white, black) => [
  ...white.map(p => ({ game_id: gameId, player_id: p, team: 'A' })),
  ...black.map(p => ({ game_id: gameId, player_id: p, team: 'B' })),
]
// Saved out of order on purpose: game 9 was played first.
const games = [game(10, '2026-11-03', 5, 1), game(9, '2026-11-01', 2, 4), game(11, '2026-11-05', 3, 3), game(12, '2026-11-10', 0, 6)]
const gamePlayers = [
  ...lineup(9, [1, 3], [2, 4]),
  ...lineup(10, [1, 2], [3, 4]),
  ...lineup(11, [1, 2], [3, 5]),
  ...lineup(12, [3, 4], [1, 2]),
]

test('profile: totals, colours and newest game first', () => {
  const p = playerProfile(1, players, games, gamePlayers)
  assert.deepEqual(p.total, { games: 4, wins: 2, losses: 1, draws: 1, goalDiff: 8 })
  assert.deepEqual(p.white, { games: 3, wins: 1, losses: 1, draws: 1, goalDiff: 2 })
  assert.deepEqual(p.black, { games: 1, wins: 1, losses: 0, draws: 0, goalDiff: 6 })
  assert.deepEqual(p.games.map(g => [g.id, g.team, g.for, g.against, g.result]), [
    [12, 'Black', 6, 0, 'W'], [11, 'White', 3, 3, 'D'], [10, 'White', 5, 1, 'W'], [9, 'White', 2, 4, 'L'],
  ])
})

test('profile: best teammate needs 3 games together', () => {
  const p = playerProfile(1, players, games, gamePlayers)
  assert.deepEqual(p.bestTeammate, { player_id: 2, name: 'p2', country: null, games: 3, wins: 2, losses: 0, draws: 1, goalDiff: 10 })
  assert.equal(playerProfile(5, players, games, gamePlayers).bestTeammate, null)
})

// Player 1 in White against one opponent per entry: { 2: 'WWL' } is three games.
function season(results) {
  const gs = [], gps = []
  let id = 0
  for (const [opponent, letters] of Object.entries(results)) {
    for (const r of letters) {
      id++
      gs.push(game(id, `2026-11-${String(id).padStart(2, '0')}`, r === 'W' ? 5 : 3, r === 'L' ? 6 : 3))
      gps.push(...lineup(id, [1], [Number(opponent)]))
    }
  }
  return playerProfile(1, players, gs, gps)
}

test('rivals: need 5 games against each other', () => {
  const p = season({ 2: 'WWWW', 3: 'LLLL' })
  assert.equal(p.favoriteOpponent, null)
  assert.equal(p.nemesis, null)
  assert.equal(season({ 2: 'WWWWW' }).favoriteOpponent.player_id, 2)
  assert.equal(season({ 2: 'WWWWW', 3: 'LLLLL' }).nemesis.player_id, 3)
})

test('rivals: a longer record beats a short perfect one', () => {
  const p = season({ 2: 'WWWWW', 3: 'WWWWWWWWWWWLD' })
  assert.equal(p.favoriteOpponent.player_id, 3)
  assert.equal(season({ 2: 'LLLLL', 3: 'LLLLLLLLLLLWD', 4: 'WWWWW' }).nemesis.player_id, 3)
})

test('rivals: a favorite needs a winning record and a nemesis a losing one', () => {
  const even = season({ 2: 'WWLLD' })
  assert.equal(even.favoriteOpponent, null)
  assert.equal(even.nemesis, null)
  const winner = season({ 2: 'WWWLL', 3: 'WWWWW' })
  assert.equal(winner.favoriteOpponent.player_id, 3)
  assert.equal(winner.nemesis, null)
})

test('rivals: no nemesis for a player without a favorite opponent', () => {
  const p = season({ 2: 'WWWW', 3: 'LLLLL' })
  assert.equal(p.favoriteOpponent, null)
  assert.equal(p.nemesis, null)
})

test('rivals: carry the record, team goals and every game, newest first', () => {
  const p = season({ 3: 'LLWLD', 2: 'WWWWW' }).nemesis
  assert.deepEqual([p.name, p.games, p.wins, p.losses, p.draws], ['p3', 5, 1, 3, 1])
  assert.deepEqual([p.goalsFor, p.goalsAgainst], [17, 24])
  assert.deepEqual(p.history.map(g => g.result).join(''), 'DLWLL')
  const [last] = p.history
  assert.deepEqual([last.date, last.for, last.against], ['2026-11-10', 3, 3])
})

test('rivals: games on the same team do not count', () => {
  const gs = [], gps = []
  for (let id = 1; id <= 6; id++) { gs.push(game(id, `2026-11-0${id}`, 5, 1)); gps.push(...lineup(id, [1, 2], [3])) }
  const p = playerProfile(1, players, gs, gps)
  assert.equal(p.favoriteOpponent.player_id, 3)
  assert.equal(playerProfile(3, players, gs, gps).favoriteOpponent, null)
})

test('profile: a player with no games has empty totals', () => {
  const p = playerProfile(6, players, games, gamePlayers)
  assert.equal(p.total.games, 0)
  assert.deepEqual(p.games, [])
})

test('timeline: one point per season game from the first one played, by date', () => {
  const t = ratingTimeline(5, games, gamePlayers)
  assert.deepEqual(t.map(x => [x.id, x.played]), [[11, true], [12, false]])
  const all = ratingTimeline(1, games, gamePlayers)
  assert.deepEqual(all.map(x => x.id), [9, 10, 11, 12])
  assert.equal(all.at(-1).rating, computeImpactRatings(games, gamePlayers).get(1).rating)
})

test('game: rating changes match the table right after that game', () => {
  const d = gameDetail(12, players, games, gamePlayers)
  assert.deepEqual([d.white, d.black, d.winner], [0, 6, 'Black'])
  assert.deepEqual(d.blackLineup.map(p => p.name), ['p1', 'p2'])
  const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 1 })
  for (const p of [...d.whiteLineup, ...d.blackLineup]) {
    assert.equal(p.change, board.rows.find(r => r.player_id === p.player_id).rating_change)
  }
})

test('game: later games do not change an older result, and first-timers have no change', () => {
  const d = gameDetail(11, players, games, gamePlayers)
  const upTo = games.filter(g => g.id !== 12)
  assert.deepEqual(d, gameDetail(11, players, upTo, gamePlayers))
  assert.equal(d.blackLineup.find(p => p.player_id === 5).change, null)
  assert.ok(d.movers.every(m => m.player_id !== 5))
  assert.equal(d.winner, null)
  assert.equal(gameDetail(999, players, games, gamePlayers), null)
})

test('game: movers are the three biggest changes, biggest first', () => {
  const { movers } = gameDetail(12, players, games, gamePlayers)
  assert.equal(movers.length, 3)
  const sizes = movers.map(m => Math.abs(m.change))
  assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a))
})
