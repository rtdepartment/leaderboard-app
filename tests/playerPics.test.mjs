import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { picSrc, PIC_FILES } from '../lib/playerPics.js'

const root = new URL('../', import.meta.url)

test('picSrc: players with a picture get its public path', () => {
  assert.equal(picSrc(59), '/players/dank-bowls.jpg')
})

test('picSrc: players without a picture get null (flag shows instead)', () => {
  for (const id of [3, 58, null, undefined, '59x']) assert.equal(picSrc(id), null, String(id))
})

test('every mapped picture has a file in public/players', () => {
  assert.ok(PIC_FILES.length > 0)
  for (const file of PIC_FILES) assert.ok(existsSync(new URL(`public/players/${file}`, root)), file)
})
