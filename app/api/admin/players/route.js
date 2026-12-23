import { adminRoute, run, refreshSite } from '@/lib/adminRoute'
import { cleanCountry, cleanId, cleanName, InputError } from '@/lib/adminInput'

export const POST = adminRoute(async (db, body) => {
  const name = cleanName(body.name)
  const country = cleanCountry(body.country)
  // "Leo" and "leo" are the same player; the database only blocks exact copies.
  const names = await run(db.from('players').select('name'))
  if (names.some(p => p.name.toLowerCase() === name.toLowerCase())) throw new InputError(`${name} is already a player`, 409)
  const player = await run(db.from('players').insert({ name, country }).select().single())
  refreshSite()
  return { player }
})

export const PATCH = adminRoute(async (db, body) => {
  const id = cleanId(body.id)
  const rows = await run(db.from('players').update({ country: cleanCountry(body.country) }).eq('id', id).select())
  if (!rows.length) throw new InputError('Unknown player', 404)
  refreshSite()
  return { player: rows[0] }
})
