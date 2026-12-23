import { adminRoute, run } from '@/lib/adminRoute'
import { cleanDate, cleanMargin, cleanTeams, InputError } from '@/lib/adminInput'
import { balanceCheck } from '@/lib/balanceCheck'
import { localToday } from '@/lib/dates'
import { fetchAll } from '@/lib/seasonStats'

const WEEK = 7 * 24 * 3600 * 1000

// Teams still waiting for a score, and how close games with saved teams were.
export const GET = adminRoute(async db => {
  const [plans, games, gamePlayers] = await Promise.all([
    fetchAll(() => db.from('game_plans').select('*').order('id')),
    fetchAll(() => db.from('games').select('id, team_a_score, team_b_score').order('id')),
    fetchAll(() => db.from('game_players').select('game_id, player_id, team').order('id')),
  ])
  const since = localToday(new Date(Date.now() - WEEK))
  return {
    open: plans.filter(p => p.game_id == null && p.game_date >= since)
      .sort((a, b) => a.game_date.localeCompare(b.game_date)),
    check: balanceCheck(plans, games, gamePlayers),
  }
})

// Saving again for the same day replaces the teams that have no score yet.
export const POST = adminRoute(async (db, body) => {
  const { whiteIds, blackIds } = cleanTeams(body.whiteIds, body.blackIds)
  const date = cleanDate(body.date)
  if (date < localToday()) throw new InputError('Pick today or a later date')
  const plan = {
    game_date: date, white_ids: whiteIds, black_ids: blackIds, expected_margin: cleanMargin(body.expectedMargin),
  }
  const replaced = await run(db.from('game_plans').update(plan).eq('game_date', date).is('game_id', null).select())
  if (replaced.length) return { plan: replaced[0], replaced: true }
  return { plan: await run(db.from('game_plans').insert(plan).select().single()), replaced: false }
})
