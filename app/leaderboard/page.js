'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import Link from 'next/link'
import { fetchSeasons, fetchSeasonData, buildSeasonBoard, MIN_RANKED_GAMES as MIN_GAMES } from '@/lib/seasonStats'
import { countryName } from '@/lib/flags'
import PlayerMark, { PlayerPhoto } from '@/lib/PlayerMark'
import { longDate, shortDate } from '@/lib/dates'
import { Shirt } from '@/lib/matchday'
import { votingOpen } from '@/lib/motm'
import { cap } from '@/lib/names'

const signed = n => (n > 0 ? '+' : '') + n
const streakText = s => {
  if (!s || s === '-') return '–'
  const word = { W: 'Won', L: 'Lost', T: 'Drew', D: 'Drew' }[s[0]] || s[0]
  return `${word} ${s.slice(1)}`
}
const record = p => `${p.wins}-${p.losses}-${p.ties}`

function PlayerRow({ p, lead, minGames, since, final, open, onToggle }) {
  const change = p.rating_change
  const needed = minGames - p.games_played
  let note = null
  if (p.rank == null) {
    note = final
      ? <span className="d">Not ranked · {p.games_played} of {minGames} games</span>
      : <span className="d">Not ranked yet · {p.games_played} of {minGames} games · {needed} more to get ranked</span>
  } else if (final) {
    note = null
  } else if (change == null) {
    note = <span className="d">New to the table</span>
  } else if (since) {
    note = (
      <span className={`d ${change > 0 ? 'up' : change < 0 ? 'dn' : ''}`}>
        Rating {change > 0 ? '+' : ''}{change.toFixed(1)} since {shortDate(since)}
      </span>
    )
  }
  const cells = [
    ['Games', p.games_played],
    ['W-L-D', record(p)],
    ['Win %', `${Math.round(p.win_percentage)}%`],
    ['+/-', signed(p.goal_differential)],
    ['Streak', streakText(p.current_streak), p.current_streak?.[0]],
  ]
  return (
    <div className={`item${lead ? ' lead' : ''}`}>
      <button type="button" className="row" aria-expanded={open} onClick={onToggle}>
        <span className="top">
          <span className="rk">{p.rank ?? '–'}</span>
          <span className="nm">
            <PlayerMark id={p.player_id} name={p.name} country={p.country} reserve />
            <span className="who">{p.name}</span>
            {note}
          </span>
          <span className="rt">{(final ? p.power : p.rating).toFixed(1)}<small>{final ? 'POWER' : 'RATING'}</small></span>
        </span>
        <span className="cells">
          {cells.map(([label, value, tone]) => (
            <span className="c" key={label}><span>{label}</span><b className={tone === 'W' || tone === 'L' ? tone : ''}>{value}</b></span>
          ))}
          <span className="c lp"><b>{shortDate(p.last_played)}</b></span>
        </span>
      </button>
      {open && (
        <div className="more">
          <PlayerPhoto id={p.player_id} name={p.name} />
          <h3>Last {p.recent.length} game{p.recent.length === 1 ? '' : 's'}</h3>
          <div className="games">
            {p.recent.map((g, i) => (
              <div className="g" key={`${g.date}-${i}`}>
                <span className={`res ${g.result}`}>{g.result}</span>
                <span className="when">{shortDate(g.date)}<small>Played {g.team}</small></span>
                <span className="sc">{g.for}–{g.against}</span>
              </div>
            ))}
          </div>
          <div className="avgs">
            <span>Team goals per game <b>{p.avg_goals_for.toFixed(2)}</b></span>
            <span>Conceded per game <b>{p.avg_goals_against.toFixed(2)}</b></span>
            <span>Last played <b>{longDate(p.last_played)}</b></span>
            {p.country && <span>Country <b>{countryName(p.country)}</b></span>}
          </div>
          <Link className="full" href={`/players/${p.player_id}`}>Full profile →</Link>
        </div>
      )}
    </div>
  )
}

const TableHead = ({ final }) => (
  <div className="thead" aria-hidden="true">
    <span>#</span><span>Player</span><span>Games</span><span>W-L-D</span><span>Win %</span>
    <span>+/-</span><span>Streak</span><span>Last played</span><span>{final ? 'Power' : 'Rating'}</span>
  </div>
)

export default function LeaderboardPage() {
  const [seasons, setSeasons] = useState([])
  const [seasonId, setSeasonId] = useState(null)
  const [board, setBoard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [lineupsOpen, setLineupsOpen] = useState(false)

  // A finished season keeps the order players saw then: the old Power Index.
  // The Rating ranks the current season.
  const loadBoard = async (id, list) => {
    const finished = list.find(s => s.id === id)?.is_current === false
    setLoading(true)
    setFailed(false)
    setOpenId(null)
    setLineupsOpen(false)
    try {
      const { players, games, gamePlayers } = await fetchSeasonData(supabase, id)
      setBoard(buildSeasonBoard(players, games, gamePlayers, { minGames: MIN_GAMES, rankBy: finished ? 'power' : 'rating' }))
    } catch (error) {
      console.error('Error loading leaderboard:', error)
      setBoard(null)
      setFailed(true)
    }
    setLoading(false)
  }

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchSeasons(supabase)
        setSeasons(list)
        const current = list.find(s => s.is_current) || list[0]
        if (!current) { setLoading(false); return }
        setSeasonId(current.id)
        await loadBoard(current.id, list)
      } catch (error) {
        console.error('Error loading seasons:', error)
        setFailed(true)
        setLoading(false)
      }
    })()
  }, [])

  const season = seasons.find(s => s.id === seasonId)
  const seasonName = season?.name ?? ''
  const q = query.trim().toLowerCase()
  const allRows = board?.rows ?? []
  const visible = allRows.filter(p => !q || p.name.toLowerCase().includes(q) || (p.nickname || '').toLowerCase().includes(q))
  const ranked = visible.filter(p => p.rank != null)
  const unranked = visible.filter(p => p.rank == null)
  const totalUnranked = allRows.filter(p => p.rank == null).length
  const last = board?.lastGame
  const final = board?.rankedBy === 'power'

  const rowProps = p => ({
    p,
    minGames: board.minGames,
    since: board.previousDate,
    final,
    open: openId === p.player_id,
    onToggle: () => setOpenId(openId === p.player_id ? null : p.player_id),
  })

  return (
    <div className="mdb">
      <div className="wrap">
        <div className="mtop">
          <div className="mast">
            <div>
              <h1>Strikers <b>/</b> Table</h1>
              <div className="sub">Huntersville · Tue &amp; Thu 7pm{seasonName && ` · ${seasonName}`}</div>
            </div>
            <nav className="mnav" aria-label="Site">
              <Link className="tb" href="/games">All games →</Link>
              <Link className="tb" href="/team-builder">Team Balancer →</Link>
            </nav>
          </div>
          <div className="util">
            <label className="sel">
              <select aria-label="Season" value={seasonId ?? ''} onChange={e => { const id = Number(e.target.value); setSeasonId(id); loadBoard(id, seasons) }}>
                {seasons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <input className="search" type="search" placeholder="Find your name" aria-label="Find your name"
              value={query} onChange={e => setQuery(e.target.value)} />
            <Link className="tb dk" href="/games">All games →</Link>
            <Link className="tb dk" href="/team-builder">Team Balancer →</Link>
          </div>
        </div>

        {!loading && last && (
          <section className={`final${lineupsOpen ? ' open' : ''}`} aria-label="Last result">
            <button type="button" className="hit" aria-expanded={lineupsOpen} aria-controls="lineups"
              onClick={() => setLineupsOpen(!lineupsOpen)}>
              <span className="tag">Final · {longDate(last.date)}</span>
              <span className="score">
                <span className="team"><Shirt />White</span>
                <span className={last.white >= last.black ? 'hi' : 'lo'}>{last.white}</span>
                <span className="dash">–</span>
                <span className={last.black >= last.white ? 'hi' : 'lo'}>{last.black}</span>
                <span className="team">Black<Shirt dark /></span>
              </span>
              <span className="see">
                <span>{lineupsOpen ? 'Hide who played' : 'See who played'}</span>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            <div className="lines">
              <b>White:</b> {last.whitePlayers.map(cap).join(', ')}<br />
              <b>Black:</b> {last.blackPlayers.map(cap).join(', ')}
            </div>
            <div className="roster" id="lineups" aria-hidden={!lineupsOpen}>
              <div className="roster-in">
                <div className="cols">
                  {[['White', last.whiteLineup, last.white > last.black], ['Black', last.blackLineup, last.black > last.white]].map(([team, lineup, won]) => (
                    <div className="col" key={team}>
                      <h3><Shirt dark={team === 'Black'} />{team}{won && <span className="won">Won</span>}</h3>
                      <ul>
                        {lineup.map(pl => (
                          <li key={pl.player_id}><span className="who">{pl.name}</span><PlayerMark id={pl.player_id} name={pl.name} country={pl.country} width={20} /></li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="tolinks">
              {votingOpen(last) && <Link className="lime" href={`/games/${last.id}`}>Vote for player of the match →</Link>}
              <Link href={`/games/${last.id}`}>Full result and share card →</Link>
            </div>
          </section>
        )}

        <div className="sh">
          <h2>{final ? 'Final table' : 'Standings'}</h2>
          {final
            ? <span className="ex">Season over · ranked by <b>Power Index</b>{` · min ${board.minGames} games`}</span>
            : <span className="ex">Ranked by <b>Rating</b> · 50 = average{board?.gameCount > 0 && ` · min ${board.minGames} game${board.minGames === 1 ? '' : 's'}`}</span>}
        </div>
        <div className="board">
          <TableHead final={final} />
          {loading && [0, 1, 2, 3, 4].map(i => <div className="skel" key={i} />)}
          {!loading && failed && <div className="empty">Could not load the standings. Refresh to try again.</div>}
          {!loading && !failed && allRows.length === 0 && <div className="empty">No games recorded for {seasonName || 'this season'} yet.</div>}
          {!loading && allRows.length > 0 && ranked.length === 0 && <div className="empty">No ranked player matches “{query}”.</div>}
          {!loading && ranked.map(p => <PlayerRow key={p.player_id} lead={p.rank === 1} {...rowProps(p)} />)}
        </div>

        {!loading && totalUnranked > 0 && (
          <>
            <div className="sh prov">
              <h2>{final ? 'Not ranked' : 'Not ranked yet'}</h2>
              <span className="ex">{totalUnranked} player{totalUnranked === 1 ? '' : 's'} · {final ? `under ${board.minGames} games` : `every game counts · ranked at ${board.minGames} games`}</span>
            </div>
            <div className="board unranked">
              <TableHead final={final} />
              {unranked.length === 0 && <div className="empty">No unranked player matches “{query}”.</div>}
              {unranked.map(p => <PlayerRow key={p.player_id} {...rowProps(p)} />)}
            </div>
          </>
        )}

        <p className="foot">
          {final
            ? 'Final table, ranked by the Power Index used during this season (goal difference per game, win % and games played). The Rating started in 2026-27. Tap a player to see their last games.'
            : 'Rating = net goals per game a player adds (team goals scored minus conceded), adjusted for teammates and opponents. Scoring and stopping goals count the same. 50 is average. Tap a player to see their last games.'}
          {!loading && last && ` Through ${longDate(last.date)} · ${board.gameCount} game${board.gameCount === 1 ? '' : 's'}.`}
        </p>
      </div>
    </div>
  )
}
