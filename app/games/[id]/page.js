import Link from 'next/link'
import { notFound } from 'next/navigation'
import PlayerMark from '@/lib/PlayerMark'
import { fullDate, shortDate } from '@/lib/dates'
import { loadGame } from '@/lib/gameData'
import { cap } from '@/lib/names'
import { Change, Page, Score, Shirt } from '@/lib/matchday'
import { voteCloses, votingOpen } from '@/lib/motm'
import ShareResult from './ShareResult'
import VoteBox from './VoteBox'

export const revalidate = 300
export const generateStaticParams = () => []

const headline = g => `White ${g.white}–${g.black} Black`

export async function generateMetadata({ params }) {
  const g = await loadGame((await params).id)
  if (!g) return { title: 'Game not found' }
  const title = `${headline(g)} · ${fullDate(g.date)}`
  return {
    title,
    description: 'Line-ups, rating changes and player of the match',
    openGraph: { title, description: 'Line-ups, rating changes and player of the match', url: `/games/${g.id}`, siteName: 'Strikers', type: 'website' },
  }
}

export default async function GamePage({ params }) {
  const g = await loadGame((await params).id)
  if (!g) notFound()
  const teams = [['White', g.whiteLineup], ['Black', g.blackLineup]]
  const voting = votingOpen(g.row)

  return (
    <Page title={g.winner ? `${g.winner} won` : 'Draw'} sub={`${fullDate(g.date)}${g.season ? ` · ${g.season.name}` : ''}`}>
      <section className="card"><Score white={g.white} black={g.black} /></section>

      <ShareResult id={g.id} text={`Strikers, ${shortDate(g.date)}: ${headline(g)}`} />

      {voting && (
        <VoteBox gameId={g.id} closes={voteCloses(g.row).toISOString()}
          teams={teams.map(([team, lineup]) => [team, lineup.map(p => ({ id: p.player_id, name: p.name }))])} />
      )}
      {!voting && g.best.length > 0 && (
        <section className="card motm">
          <span className="lbl">Player of the match</span>
          <b>{g.best.map(p => cap(p.name)).join(' & ')}</b>
          <span className="ex">{g.best[0].votes} of {g.voteTotal} votes{g.best.length > 1 && ' each'}</span>
        </section>
      )}

      <div className="sh prov">
        <h2>Line-ups</h2>
        {g.rated && <span className="ex">Rating change from this game</span>}
      </div>
      <div className="card cols">
        {teams.map(([team, lineup]) => (
          <div key={team}>
            <h3><Shirt dark={team === 'Black'} />{team}{g.winner === team && <span className="won">Won</span>}</h3>
            <ul>
              {lineup.map(p => (
                <li key={p.player_id}>
                  <Link href={`/players/${p.player_id}`} prefetch={false}>
                    <PlayerMark id={p.player_id} name={p.name} country={p.country} width={20} reserve />
                    <span className="who">{p.name}</span>
                  </Link>
                  {g.rated && <Change value={p.change} />}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {g.movers.length > 0 && (
        <>
          <div className="sh prov"><h2>Biggest movers</h2></div>
          <div className="card tiles three">
            {g.movers.map(p => (
              <Link key={p.player_id} className="tile" href={`/players/${p.player_id}`} prefetch={false}>
                <span className="who">{p.name}</span><Change value={p.change} />
              </Link>
            ))}
          </div>
        </>
      )}

      <nav className="pn" aria-label="Other games">
        {g.previous ? <Link href={`/games/${g.previous.id}`}>← {shortDate(g.previous.game_date)}</Link> : <span />}
        {g.next ? <Link href={`/games/${g.next.id}`}>{shortDate(g.next.game_date)} →</Link> : <span />}
      </nav>
      {g.rated && <p className="foot">Rating changes are for the {g.season.name} table. 50 is average. “New” means it was his first game of the season.</p>}
    </Page>
  )
}
