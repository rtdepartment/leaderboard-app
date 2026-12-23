import { adminRoute, run } from '@/lib/adminRoute'
import { cleanEstimate, cleanId } from '@/lib/adminInput'

export const GET = adminRoute(async db => ({
  estimates: await run(db.from('player_estimates').select('player_id, rating')),
}))

// rating null removes the estimate.
export const PUT = adminRoute(async (db, body) => {
  const playerId = cleanId(body.playerId)
  const rating = cleanEstimate(body.rating)
  if (rating == null) await run(db.from('player_estimates').delete().eq('player_id', playerId))
  else await run(db.from('player_estimates').upsert({ player_id: playerId, rating, updated_at: new Date().toISOString() }))
  return { playerId, rating }
})
