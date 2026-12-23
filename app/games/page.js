import Link from 'next/link'
import { cap } from '@/lib/names'
import { longDate } from '@/lib/dates'
import { Page } from '@/lib/matchday'
import { votingOpen, winners } from '@/lib/motm'
import { loadSite } from '@/lib/siteData'

export const revalidate = 300

export default async function GamesPage() {
  const { seasons, players, games, votes } = await loadSite()
  const names = new Map(players.map(p => [p.id, cap(p.name)]))
  const best = id => winners(votes.filter(v => v.game_id === id)).map(p => names.get(p)).join(' & ')
  const newest = [...games].sort((a, b) => b.game_date.localeCompare(a.game_date) || b.id - a.id)

  return (
    <Page title="Games" sub={`${games.length} results. Tap one for the line-ups.`}>
      {seasons.map(season => {
        const list = newest.filter(g => g.season_id === season.id)
        if (!list.length) return null
        return (
          <section key={season.id}>
            <div className="sh prov"><h2>{season.name}</h2><span className="ex">{list.length} games</span></div>
            <div className="board list">
              {list.map(g => (
                <Link key={g.id} href={`/games/${g.id}`} className="glink" prefetch={false}>
                  <span className="when">
                    {longDate(g.game_date)}
                    {best(g.id) && <small>Player of the match: {best(g.id)}</small>}
                    {votingOpen(g) && <small className="lime">Vote for player of the match</small>}
                  </span>
                  <span className="res2">
                    <span className={g.team_a_score >= g.team_b_score ? 'hi' : 'lo'}>White {g.team_a_score}</span>
                    <span className="dash">–</span>
                    <span className={g.team_b_score >= g.team_a_score ? 'hi' : 'lo'}>{g.team_b_score} Black</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
    </Page>
  )
}
