// Player of the match rules. The motm_results view in supabase/ uses the same
// 48 hours; change both together.
export const VOTE_HOURS = 48
export const MIN_VOTES = 3
// Votes allowed from one internet connection (a household or a shared phone network).
export const MAX_PER_CONNECTION = 6
const LATE_DAYS = 4

const HOUR = 3600 * 1000

export const voteCloses = game => new Date(new Date(game.created_at).getTime() + VOTE_HOURS * HOUR)

// Old games added to the history later do not open a vote.
export function votingOpen(game, now = new Date()) {
  const savedAfter = new Date(game.created_at) - new Date(`${game.game_date}T12:00:00Z`)
  return now < voteCloses(game) && savedAfter < LATE_DAYS * 24 * HOUR
}

// tally: [{ player_id, votes }]. One winner, or two who tie; otherwise none.
export function winners(tally) {
  const total = tally.reduce((sum, t) => sum + t.votes, 0)
  if (total < MIN_VOTES) return []
  const most = Math.max(...tally.map(t => t.votes))
  const top = tally.filter(t => t.votes === most).map(t => t.player_id)
  return top.length <= 2 ? top : []
}
