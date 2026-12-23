'use client'

import { useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { longDate, nextGameDay } from '@/lib/dates'
import { NEW_PLAYER_GAMES } from '@/lib/teamBalancer'

const box = {
  background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%)',
  border: '1px solid rgba(255,255,255,0.1)',
}
const field = { background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', colorScheme: 'dark' }

function EstimateRow({ player, onSaved }) {
  const saved = player.estimate ?? null
  const [value, setValue] = useState(saved == null ? '' : String(saved))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const wanted = value.trim() === '' ? null : Number(value)
  const games = player.stats?.games_played ?? 0

  const save = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { rating } = await adminApi('estimates', 'PUT', { playerId: player.id, rating: wanted })
      setValue(rating == null ? '' : String(rating))
      onSaved(player.id, rating)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <form onSubmit={save} className="py-2 border-t border-white/10">
      <div className="flex items-center gap-2">
        <label htmlFor={`estimate-${player.id}`} className="flex-1 min-w-0 text-sm text-white">
          {player.name}
          <span className="block text-xs text-neutral-400">
            {games === 0 ? 'No games yet' : `Site says ${player.site_rating} after ${games} game${games === 1 ? '' : 's'}`}
          </span>
        </label>
        <input id={`estimate-${player.id}`} type="number" inputMode="decimal" min="0" max="100" step="any" placeholder="–"
          value={value} onChange={e => setValue(e.target.value)} className="w-20 h-11 px-2 rounded-lg text-base text-right" style={field} />
        <button type="submit" disabled={busy || wanted === saved}
          className="h-11 px-3 rounded-lg text-sm font-semibold disabled:opacity-40" style={{ background: '#fbbf24', color: '#000' }}>
          {wanted == null && saved != null ? 'Clear' : 'Save'}
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-300 mt-1">{error}</p>}
    </form>
  )
}

export function Estimates({ players, onSaved }) {
  const newer = players.filter(p => (p.stats?.games_played ?? 0) < NEW_PLAYER_GAMES)
  if (!newer.length) return null
  return (
    <section className="mt-6 rounded-xl p-5" style={box}>
      <h2 className="text-lg font-semibold text-white">Newer players</h2>
      <p className="text-xs text-neutral-400 mt-1 mb-3">
        Your own guess, 0 to 100. 50 is average, 90 adds a goal a game. Used only here to make teams, until he has {NEW_PLAYER_GAMES} games. Only you can see it.
      </p>
      {newer.map(p => <EstimateRow key={p.id} player={p} onSaved={onSaved} />)}
    </section>
  )
}

// expectedMargin: goals, White minus Black.
export function UseTeams({ whiteIds, blackIds, expectedMargin }) {
  const [date, setDate] = useState(() => nextGameDay())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const ready = whiteIds.length === 6 && blackIds.length === 6
  const key = `${date}|${whiteIds}|${blackIds}`

  const save = async () => {
    setBusy(true)
    try {
      const { replaced } = await adminApi('plans', 'POST', { date, whiteIds, blackIds, expectedMargin })
      setNote({ key, ok: true, text: `Saved for ${longDate(date)}${replaced ? ' (replaced the earlier teams)' : ''}. After the game, only the score is needed.` })
    } catch (error) {
      setNote({ key, ok: false, text: error.message })
    }
    setBusy(false)
  }

  return (
    <section className="rounded-xl p-4" style={box} aria-label="Save teams">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-neutral-300">
          Game day{' '}
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="h-11 px-3 ml-1 rounded-lg text-base" style={field} />
        </label>
        <button type="button" onClick={save} disabled={!ready || busy}
          className="h-11 px-5 rounded-lg font-semibold text-sm disabled:opacity-40" style={{ background: '#22c55e', color: '#052e16' }}>
          Use these teams
        </button>
        {!ready && <span className="text-xs text-neutral-400">Needs 6 against 6</span>}
      </div>
      {note?.key === key && <p role="status" className={`text-sm mt-3 ${note.ok ? 'text-green-400' : 'text-red-300'}`}>{note.text}</p>}
    </section>
  )
}

export function BalanceCheck({ check }) {
  if (!check) return null
  const { saved, other } = check
  const line = s => `${s.averageMargin} goals apart on average, ${s.close} of ${s.games} within 2`
  return (
    <section className="mt-6 rounded-xl p-5" style={box}>
      <h2 className="text-lg font-semibold text-white">Are the teams fair?</h2>
      <p className="text-sm text-neutral-300 mt-2">Saved teams: {saved.games ? line(saved) : 'no games yet'}</p>
      <p className="text-sm text-neutral-400 mt-1">All other games: {other.games ? line(other) : 'none'}</p>
    </section>
  )
}
