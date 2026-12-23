import { adminRoute, run, refreshSite } from '@/lib/adminRoute'
import { cleanDate, cleanId, cleanScore, cleanTeams, InputError } from '@/lib/adminInput'

export const POST = adminRoute(async (db, body) => {
  const date = cleanDate(body.date)
  const white = cleanScore(body.whiteScore, 'White')
  const black = cleanScore(body.blackScore, 'Black')
  const { whiteIds, blackIds } = cleanTeams(body.whiteIds, body.blackIds)
  const planId = body.planId == null ? null : cleanId(body.planId, 'saved teams')

  // Stops the same game being saved twice; the page asks before saving a second one.
  if (!body.secondGame) {
    const sameDay = await run(db.from('games').select('id, team_a_score, team_b_score').eq('game_date', date))
    if (sameDay.length) {
      const g = sameDay[0]
      throw new InputError(`A game on this date is already saved (White ${g.team_a_score}–${g.team_b_score} Black)`, 409)
    }
  }

  const gameId = await run(db.rpc('save_game', {
    p_date: date, p_white: white, p_black: black, p_white_ids: whiteIds, p_black_ids: blackIds, p_plan_id: planId,
  }))
  refreshSite()
  return { gameId }
})
