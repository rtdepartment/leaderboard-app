import { cookies } from 'next/headers'
import { isOwnRequest } from '@/lib/adminAuth'
import { MAX_PER_CONNECTION, voteCloses, votingOpen } from '@/lib/motm'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { connectionHash } from '@/lib/voter'

// Player of the match. One vote per device per game; it can be changed until
// the vote closes. Who is ahead stays hidden until then.
const COOKIE = 'strikers_voter'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const refuse = (error, status = 400) => reply({ error }, status)
const isId = v => Number.isInteger(v) && v > 0

async function run(query) {
  const { data, error, count } = await query
  if (error) throw error
  return count ?? data
}

async function voterId() {
  const value = (await cookies()).get(COOKIE)?.value
  return value && UUID.test(value) ? value : null
}

async function voteState(db, game) {
  const voter = await voterId()
  const total = await run(db.from('motm_votes').select('id', { count: 'exact', head: true }).eq('game_id', game.id))
  const mine = voter
    ? await run(db.from('motm_votes').select('player_id').eq('game_id', game.id).eq('voter', voter).maybeSingle())
    : null
  return { open: votingOpen(game), closes: voteCloses(game).toISOString(), total: total ?? 0, mine: mine?.player_id ?? null }
}

const findGame = (db, id) => run(db.from('games').select('id, game_date, created_at').eq('id', id).maybeSingle())

export async function GET(request) {
  try {
    const id = Number(new URL(request.url).searchParams.get('game'))
    const db = supabaseAdmin()
    const game = isId(id) ? await findGame(db, id) : null
    return game ? reply(await voteState(db, game)) : refuse('Unknown game', 404)
  } catch (error) {
    console.error('Vote lookup failed:', error)
    return refuse('Could not load the vote', 500)
  }
}

export async function POST(request) {
  if (!isOwnRequest(request)) return refuse('Request refused', 403)
  try {
    const body = await request.json().catch(() => null)
    if (!isId(body?.gameId) || !isId(body?.playerId)) return refuse('Pick a player')
    const db = supabaseAdmin()
    const game = await findGame(db, body.gameId)
    if (!game) return refuse('Unknown game', 404)
    if (!votingOpen(game)) return refuse('Voting has closed', 409)
    const played = await run(db.from('game_players').select('id').eq('game_id', game.id).eq('player_id', body.playerId).maybeSingle())
    if (!played) return refuse('He did not play in this game')

    const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
    const ipHash = connectionHash(ip, game.id, process.env.SUPABASE_SECRET_KEY)
    const known = await voterId()
    const changed = known
      ? await run(db.from('motm_votes').update({ player_id: body.playerId }).eq('game_id', game.id).eq('voter', known).select('id'))
      : []
    if (!changed.length) {
      const used = await run(db.from('motm_votes').select('id', { count: 'exact', head: true }).eq('game_id', game.id).eq('ip_hash', ipHash))
      if (used >= MAX_PER_CONNECTION) return refuse('Too many votes from this connection. Try again on mobile data.', 429)
      const voter = known ?? crypto.randomUUID()
      await run(db.from('motm_votes').insert({ game_id: game.id, player_id: body.playerId, voter, ip_hash: ipHash }))
      if (!known) {
        (await cookies()).set(COOKIE, voter, {
          httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 365 * 24 * 3600,
        })
      }
    }
    const total = await run(db.from('motm_votes').select('id', { count: 'exact', head: true }).eq('game_id', game.id))
    return reply({ open: true, closes: voteCloses(game).toISOString(), total, mine: body.playerId })
  } catch (error) {
    console.error('Vote failed:', error)
    return refuse('Could not save your vote. Try again.', 500)
  }
}
