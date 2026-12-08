// Impact Rating: how many net goals per game (scored minus conceded) a
// player adds, adjusted for who was on each team (ridge-regressed
// plus-minus, "RAPM"). Scoring and preventing goals count equally.
//
// Every game says: (sum of White players' impact) - (sum of Black players'
// impact) ≈ White score - Black score. Solving all games together splits the
// credit among the 12 players on the field. LAMBDA pulls players with few
// games toward average (0) until their results say otherwise.
//
// LAMBDA = 20 was chosen from the data (Dec 2026 audit, 36 games): it had the
// best marginal likelihood and predicted held-out results about twice as well
// as the old Power Index.

export const LAMBDA = 20
export const POINTS_PER_GOAL = 40

// 50 = average player; +1 goal per game = +40 points. Clamped to 0-100.
export function ratingFromImpact(impact) {
  const r = 50 + POINTS_PER_GOAL * impact
  return Math.round(Math.max(0, Math.min(100, r)) * 10) / 10
}

// games: [{ id, team_a_score, team_b_score }]
// gamePlayers: [{ game_id, player_id, team: 'A' | 'B' }]
// Returns Map(player_id -> { impact, rating, games })
export function computeImpactRatings(games, gamePlayers, { lambda = LAMBDA } = {}) {
  const margin = new Map(games.map(g => [g.id, g.team_a_score - g.team_b_score]))
  const byGame = new Map()
  for (const gp of gamePlayers) {
    if (!margin.has(gp.game_id)) continue
    if (!byGame.has(gp.game_id)) byGame.set(gp.game_id, [])
    byGame.get(gp.game_id).push(gp)
  }

  const index = new Map()
  for (const rows of byGame.values()) {
    for (const { player_id } of rows) if (!index.has(player_id)) index.set(player_id, index.size)
  }
  const n = index.size
  if (n === 0) return new Map()

  // Normal equations: (X'X + lambda*I) b = X'y, with x = +1 White, -1 Black.
  const A = Array.from({ length: n }, (_, i) => {
    const row = new Float64Array(n)
    row[i] = lambda
    return row
  })
  const rhs = new Float64Array(n)
  const games_ = new Int32Array(n)
  for (const [gameId, rows] of byGame) {
    const y = margin.get(gameId)
    const xs = rows.map(r => [index.get(r.player_id), r.team === 'A' ? 1 : -1])
    for (const [i, xi] of xs) {
      rhs[i] += xi * y
      games_[i] += 1
      for (const [j, xj] of xs) A[i][j] += xi * xj
    }
  }

  const b = solveSymmetricPositive(A, rhs)
  const out = new Map()
  for (const [playerId, i] of index) {
    out.set(playerId, { impact: b[i], rating: ratingFromImpact(b[i]), games: games_[i] })
  }
  return out
}

// Cholesky solve; A is symmetric positive definite because lambda > 0.
function solveSymmetricPositive(A, rhs) {
  const n = rhs.length
  const L = Array.from({ length: n }, () => new Float64Array(n))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j]
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]
    }
  }
  const z = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let s = rhs[i]
    for (let k = 0; k < i; k++) s -= L[i][k] * z[k]
    z[i] = s / L[i][i]
  }
  const x = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i]
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]
    x[i] = s / L[i][i]
  }
  return x
}

// Supabase returns at most 1000 rows per request, so page through.
async function fetchAll(buildQuery) {
  const pageSize = 1000
  const rows = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) return rows
  }
}

// All seasons together: used by the Team Builder, where the best
// prediction matters more than a fresh start each season.
export async function fetchAllTimeImpactRatings(supabase) {
  const games = await fetchAll(() =>
    supabase.from('games').select('id, team_a_score, team_b_score').order('id')
  )
  const gamePlayers = await fetchAll(() =>
    supabase.from('game_players').select('game_id, player_id, team').order('id')
  )
  return computeImpactRatings(games, gamePlayers)
}
