import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { flagSrc, countryName } from '../lib/flags.js'

const root = new URL('../', import.meta.url)

test('flagSrc: valid codes map to a self-hosted SVG, case-insensitive', () => {
  assert.equal(flagSrc('UZ'), '/flags/uz.svg')
  assert.equal(flagSrc('us'), '/flags/us.svg')
})

test('flagSrc: missing or malformed codes give null (empty slot, never emoji)', () => {
  for (const bad of [null, undefined, '', 'U', 'USA', '1A', '../x', 'ZZ']) {
    assert.equal(flagSrc(bad), null, String(bad))
  }
})

test('countryName: full English name for the hover text', () => {
  assert.equal(countryName('UZ'), 'Uzbekistan')
  assert.equal(countryName('et'), 'Ethiopia')
  assert.equal(countryName(null), '')
})

test('every country the admin page offers has a flag file', () => {
  const admin = readFileSync(new URL('app/admin/page.js', root), 'utf8')
  const codes = [...admin.matchAll(/code: '([A-Z]{2})'/g)].map(m => m[1])
  assert.ok(codes.length > 200)
  for (const code of codes) {
    const src = flagSrc(code)
    assert.ok(src, code)
    assert.ok(existsSync(new URL(`public${src}`, root)), `${code} file`)
  }
})
