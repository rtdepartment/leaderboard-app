// Are games closer when the saved Team Balancer teams are used? Only counts a
// plan when exactly those teams played.
export const CLOSE_MARGIN = 2

const sameIds = (a, b) => a.length === b.length && a.every(id => b.includes(id))

function summary(games) {
  const margins = games.map(g => Math.abs(g.team_a_score - g.team_b_score))
  return {
    games: games.length,
    averageMargin: games.length ? Math.round(margins.reduce((s, m) => s + m, 0) / games.length * 10) / 10 : null,
    close: margins.filter(m => m <= CLOSE_MARGIN).length,
  }
}

export function balanceCheck(plans, games, gamePlayers) {
  const lineup = (gameId, team) => gamePlayers.filter(gp => gp.game_id === gameId && gp.team === team).map(gp => gp.player_id)
  const used = new Set(plans.filter(p => p.game_id != null
    && sameIds(p.white_ids, lineup(p.game_id, 'A')) && sameIds(p.black_ids, lineup(p.game_id, 'B'))).map(p => p.game_id))
  return { saved: summary(games.filter(g => used.has(g.id))), other: summary(games.filter(g => !used.has(g.id))) }
}
