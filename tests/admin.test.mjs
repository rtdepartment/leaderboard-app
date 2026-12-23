import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isAdmin, isOwnRequest } from '../lib/adminAuth.js'
import { cleanCountry, cleanDate, cleanEstimate, cleanName, cleanScore, cleanTeams } from '../lib/adminInput.js'
import { localToday, nextGameDay } from '../lib/dates.js'

const basic = s => `Basic ${Buffer.from(s).toString('base64')}`

test('admin: only the right password gets in', () => {
  assert.equal(isAdmin(basic('vlad:goal'), 'goal'), true)
  assert.equal(isAdmin(basic(':goal'), 'goal'), true)
  assert.equal(isAdmin(basic('vlad:a:b'), 'a:b'), true)
  assert.equal(isAdmin(basic('vlad:wrong'), 'goal'), false)
  assert.equal(isAdmin(basic('goal'), 'goal'), false)
  assert.equal(isAdmin(null, 'goal'), false)
  assert.equal(isAdmin('Bearer goal', 'goal'), false)
})

test('admin: with no password set nobody gets in', () => {
  assert.equal(isAdmin(basic('vlad:'), ''), false)
  assert.equal(isAdmin(basic('vlad:undefined'), undefined), false)
})

test('admin: changes must come from our own page as JSON', () => {
  const req = headers => ({ headers: new Headers({ host: 'strikers.test', ...headers }) })
  const json = { 'content-type': 'application/json' }
  assert.equal(isOwnRequest(req({ ...json, origin: 'https://strikers.test' })), true)
  assert.equal(isOwnRequest(req({ ...json, origin: 'https://evil.test' })), false)
  assert.equal(isOwnRequest(req({ ...json, origin: 'null' })), false)
  assert.equal(isOwnRequest(req(json)), false)
  assert.equal(isOwnRequest(req({ 'content-type': 'text/plain', origin: 'https://strikers.test' })), false)
})

test('admin input: teams need 6 different players each', () => {
  const white = [1, 2, 3, 4, 5, 6]
  const black = [7, 8, 9, 10, 11, 12]
  assert.deepEqual(cleanTeams(white, black), { whiteIds: white, blackIds: black })
  assert.throws(() => cleanTeams(white.slice(1), black), /White must have exactly 6/)
  assert.throws(() => cleanTeams(white, [7, 8, 9, 10, 11, 1]), /listed twice/)
  assert.throws(() => cleanTeams(white, [7, 8, 9, 10, 11, '12']), /Black must have exactly 6/)
  assert.throws(() => cleanTeams(null, black), /White/)
})

test('admin input: dates, scores, names, countries and estimates', () => {
  assert.equal(cleanDate('2026-12-22'), '2026-12-22')
  for (const bad of ['2026-02-30', '12/22/2026', '', null]) assert.throws(() => cleanDate(bad), /date/)
  assert.equal(cleanScore(0, 'White'), 0)
  for (const bad of [-1, 2.5, '4', null, NaN, 100]) assert.throws(() => cleanScore(bad, 'White'), /White/)
  assert.equal(cleanName('  dank   bowls '), 'dank bowls')
  assert.throws(() => cleanName('   '), /name/)
  assert.equal(cleanCountry(''), null)
  assert.equal(cleanCountry('CI'), 'CI')
  assert.throws(() => cleanCountry('<b>'), /country/)
  assert.equal(cleanEstimate(null), null)
  assert.equal(cleanEstimate(42.26), 42.3)
  for (const bad of [-1, 101, NaN, '50']) assert.throws(() => cleanEstimate(bad), /0 to 100/)
})

test('dates: an evening game is saved on the local day, not tomorrow', () => {
  const evening = new Date('2026-12-23T01:30:00Z') // Tue Dec 22, 8:30 pm in Huntersville
  assert.equal(localToday(evening), '2026-12-22')
  assert.equal(nextGameDay(evening), '2026-12-22')
  assert.equal(nextGameDay(new Date('2026-12-23T17:00:00Z')), '2026-12-24')
  assert.equal(nextGameDay(new Date('2026-12-25T17:00:00Z')), '2026-12-29')
})
