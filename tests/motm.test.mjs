import { test } from 'node:test'
import assert from 'node:assert/strict'
import { voteCloses, votingOpen, winners } from '../lib/motm.js'
import { connectionHash, network } from '../lib/voter.js'

const game = { id: 44, game_date: '2026-12-22', created_at: '2026-12-23T20:04:36.817646+00:00' }

test('vote: open for 48 hours after the score is saved', () => {
  assert.equal(votingOpen(game, new Date('2026-12-23T20:05:00Z')), true)
  assert.equal(votingOpen(game, new Date('2026-12-25T20:04:00Z')), true)
  assert.equal(votingOpen(game, new Date('2026-12-25T20:05:00Z')), false)
  assert.equal(voteCloses(game).toISOString(), '2026-12-25T20:04:36.817Z')
})

test('vote: an old game added late does not open a vote', () => {
  assert.equal(votingOpen({ ...game, game_date: '2026-10-20' }, new Date('2026-12-23T21:00:00Z')), false)
})

test('vote: a winner needs 3 votes in total, and a big tie has no winner', () => {
  const t = (...v) => v.map((votes, i) => ({ player_id: i + 1, votes }))
  assert.deepEqual(winners(t(2)), [])
  assert.deepEqual(winners(t(2, 1)), [1])
  assert.deepEqual(winners(t(2, 2)), [1, 2])
  assert.deepEqual(winners(t(1, 1, 1)), [])
  assert.deepEqual(winners([]), [])
})

test('vote: one IPv6 home counts as one connection', () => {
  assert.equal(network('203.0.113.9'), '203.0.113.9')
  assert.equal(network('::ffff:203.0.113.9'), '203.0.113.9')
  assert.equal(network('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), network('2001:0db8:0001:0002::1'))
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'))
  assert.equal(network('2001:db8::1'), network('2001:db8:0:0:9::'))
})

test('vote: the stored connection code hides the address and differs per game', () => {
  const a = connectionHash('203.0.113.9', 44, 'secret')
  assert.equal(a, connectionHash('203.0.113.9', 44, 'secret'))
  assert.notEqual(a, connectionHash('203.0.113.9', 45, 'secret'))
  assert.notEqual(a, connectionHash('203.0.113.9', 44, 'other'))
  assert.ok(!a.includes('203'))
  assert.throws(() => connectionHash('203.0.113.9', 44, ''), /secret/)
})
