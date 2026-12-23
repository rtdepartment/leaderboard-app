import { cache } from 'react'
import { winners } from './motm.js'
import { gameDetail } from './profile.js'
import { loadSite, pageId } from './siteData.js'

// One game for its page, share card and link preview; null when unknown.
// Rating changes only exist for the current season: the Rating started in
// 2026-27, and a finished season keeps the table players saw then.
export const loadGame = cache(async param => {
  const id = pageId(param)
  const { seasons, players, games, gamePlayers, votes } = await loadSite()
  const row = games.find(g => g.id === id)
  if (!row) return null
  const season = seasons.find(s => s.id === row.season_id) ?? null
  const inSeason = games.filter(g => g.season_id === row.season_id)
  const detail = gameDetail(id, players, inSeason, gamePlayers)
  const rated = !!season?.is_current
  const byDate = [...games].sort((a, b) => a.game_date.localeCompare(b.game_date) || a.id - b.id)
  const at = byDate.findIndex(g => g.id === id)
  const tally = votes.filter(v => v.game_id === id)
  const everyone = [...detail.whiteLineup, ...detail.blackLineup]
  return {
    ...detail, row, season, rated,
    movers: rated ? detail.movers : [],
    best: winners(tally).map(p => everyone.find(x => x.player_id === p)).filter(Boolean)
      .map(p => ({ ...p, votes: tally.find(v => v.player_id === p.player_id).votes })),
    voteTotal: tally.reduce((sum, v) => sum + v.votes, 0),
    previous: byDate[at - 1] ?? null, next: byDate[at + 1] ?? null,
  }
})
