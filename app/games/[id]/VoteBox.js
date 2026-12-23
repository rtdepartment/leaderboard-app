'use client'

import { useEffect, useState } from 'react'

// Player of the match vote. The running order stays hidden until voting ends.
export default function VoteBox({ gameId, closes, teams }) {
  const [state, setState] = useState(null)
  const [closesAt, setClosesAt] = useState('')
  const [saving, setSaving] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    fetch(`/api/vote?game=${gameId}`)
      .then(res => (res.ok ? res.json() : Promise.reject(new Error('vote'))))
      .then(data => {
        if (!live) return
        setState(data)
        // In the visitor's own time zone, so only after the page has loaded.
        setClosesAt(new Date(closes).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }))
      })
      .catch(() => { if (live) setError('Could not load the vote. Refresh to try again.') })
    return () => { live = false }
  }, [gameId, closes])

  const vote = async playerId => {
    setSaving(playerId)
    setError('')
    try {
      const res = await fetch('/api/vote', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId, playerId }),
      })
      const data = await res.json()
      if (res.ok) setState(data)
      else setError(data.error)
    } catch {
      setError('Could not save your vote. Try again.')
    }
    setSaving(null)
  }

  if (state && !state.open) return null
  return (
    <section className="card vote" aria-labelledby="vote-title">
      <h2 id="vote-title">Player of the match</h2>
      <p>{state?.mine ? 'Your vote is in. Tap another name to change it.' : 'Who was the best player? Tap a name.'}</p>
      <div className="cols">
        {teams.map(([team, players]) => (
          <div key={team} role="group" aria-label={`${team} team`}>
            {players.map(p => (
              <button key={p.id} type="button" aria-pressed={state?.mine === p.id} disabled={!state || saving != null}
                onClick={() => vote(p.id)}>
                {p.name}{state?.mine === p.id && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="ex" aria-live="polite">
        {error ? <span className="err">{error}</span>
          : state && `${state.total} vote${state.total === 1 ? '' : 's'} so far · closes ${closesAt}`}
      </p>
    </section>
  )
}
