import Link from 'next/link'
import { notFound } from 'next/navigation'
import PlayerMark, { PlayerPhoto } from '@/lib/PlayerMark'
import { shortDate, fullDate } from '@/lib/dates'
import { countryName } from '@/lib/flags'
import { Page } from '@/lib/matchday'
import { winners } from '@/lib/motm'
import { cap } from '@/lib/names'
import { MIN_RIVAL_GAMES, MIN_TOGETHER, playerProfile, ratingTimeline } from '@/lib/profile'
import { buildSeasonBoard, MIN_RANKED_GAMES } from '@/lib/seasonStats'
import { loadSite, pageId } from '@/lib/siteData'
import RatingChart from './RatingChart'
import RivalCard from './RivalCard'

export const revalidate = 300
export const generateStaticParams = () => []

const record = r => `${r.wins}-${r.losses}-${r.draws}`
const perGame = r => {
  const n = r.goalDiff / r.games
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}`
}

async function loadPlayer(param) {
  const id = pageId(param)
  const site = await loadSite()
  return { ...site, player: site.players.find(p => p.id === id) ?? null }
}

export async function generateMetadata({ params }) {
  const { player } = await loadPlayer((await params).id)
  if (!player) return { title: 'Player not found' }
  const title = `${cap(player.name)} · Strikers`
  const description = 'Rating, record, rivals and every game'
  return {
    title, description,
    openGraph: { title, description, url: `/players/${player.id}`, siteName: 'Strikers', type: 'website', images: '/leaderboard/opengraph-image' },
  }
}

export default async function PlayerPage({ params }) {
  const { player, players, seasons, games, gamePlayers, votes } = await loadPlayer((await params).id)
  if (!player) notFound()

  const me = playerProfile(player.id, players, games, gamePlayers)
  const season = seasons.find(s => s.is_current)
  const seasonGames = games.filter(g => g.season_id === season?.id)
  const board = buildSeasonBoard(players, seasonGames, gamePlayers, { minGames: MIN_RANKED_GAMES })
  const row = board.rows.find(r => r.player_id === player.id)
  const timeline = row ? ratingTimeline(player.id, seasonGames, gamePlayers) : []
  const rivals = [['fav', me.favoriteOpponent], ['nem', me.nemesis]].filter(([, rival]) => rival)
  const awards = games.filter(g => winners(votes.filter(v => v.game_id === g.id)).includes(player.id)).length

  return (
    <Page
      title={<><PlayerMark id={player.id} name={player.name} country={player.country} width={32} />{player.name}</>}
      sub={[player.country && countryName(player.country), me.total.games ? `${me.total.games} games` : 'No games yet'].filter(Boolean).join(' · ')}
    >
      <PlayerPhoto id={player.id} name={player.name} size={112} />

      {row && (
        <section className="card">
          <div className="rate">
            <div><span className="lbl">Rating · {season.name}</span><b>{row.rating.toFixed(1)}</b></div>
            <span className="ex">
              {row.rank != null
                ? `#${row.rank} in the table`
                : `Not ranked yet · ${row.games_played} of ${board.minGames} games. This number can still move a lot.`}
            </span>
          </div>
          {timeline.length > 1 && <RatingChart points={timeline} />}
        </section>
      )}

      {me.total.games > 0 && (
        <>
          <div className="sh prov"><h2>All games</h2><span className="ex">Won-Lost-Drawn</span></div>
          <div className="card tiles">
            <div className="tile"><span className="lbl">Record</span><b>{record(me.total)}</b><span className="ex">{perGame(me.total)} goals a game</span></div>
            {[['In White', me.white], ['In Black', me.black]].map(([title, r]) => (
              <div className="tile" key={title}>
                <span className="lbl">{title}</span><b>{r.games ? record(r) : '–'}</b>
                <span className="ex">{r.games ? `${perGame(r)} goals a game` : 'No games'}</span>
              </div>
            ))}
            {awards > 0 && <div className="tile"><span className="lbl">Player of the match</span><b>{awards}×</b></div>}
          </div>

          {me.bestTeammate && (
            <Link className="card mate" href={`/players/${me.bestTeammate.player_id}`} prefetch={false}>
              <span>
                <span className="lbl">Best teammate</span>
                <b><PlayerMark id={me.bestTeammate.player_id} name={me.bestTeammate.name} country={me.bestTeammate.country} width={20} /><span className="who">{me.bestTeammate.name}</span></b>
              </span>
              <span className="r"><b>{record(me.bestTeammate)}</b><span className="ex">together · {perGame(me.bestTeammate)} a game</span></span>
            </Link>
          )}

          {rivals.length > 0 && (
            <>
              <div className="sh prov"><h2>Rivals</h2></div>
              <div className="rivals">
                {rivals.map(([kind, rival]) => <RivalCard key={kind} kind={kind} player={{ ...player, player_id: player.id }} rival={rival} />)}
              </div>
            </>
          )}

          <div className="sh prov"><h2>History</h2><span className="ex">{me.games.length} games</span></div>
          <div className="games all">
            {me.games.map(g => (
              <Link className="g" key={g.id} href={`/games/${g.id}`} prefetch={false}>
                <span className={`res ${g.result}`}>{g.result}</span>
                <span className="when">{g.season_id === season?.id ? shortDate(g.date) : fullDate(g.date)}<small>Played {g.team}</small></span>
                <span className="sc">{g.for}–{g.against}</span>
              </Link>
            ))}
          </div>
          <p className="foot">
            Best teammate needs at least {MIN_TOGETHER} games together and goes by average goal difference.
            {rivals.length > 0 && ` Favorite opponent and nemesis are the best and worst records against one player, after at least ${MIN_RIVAL_GAMES} games. Longer records count for more.`}
          </p>
        </>
      )}
    </Page>
  )
}
