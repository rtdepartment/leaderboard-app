import Link from 'next/link'
import PlayerMark from '@/lib/PlayerMark'
import { fullDate } from '@/lib/dates'
import { cap } from '@/lib/names'

const LABEL = { fav: 'Favorite opponent', nem: 'Nemesis' }
const BOX = 'M0 44H24V148H0M0 72H9V120H0M24 78a24 24 0 0 1 0 36'

// Eight floodlights in a top corner.
function Lights({ x, dir, glow }) {
  const dots = [0, 1, 2, 3].flatMap(c => [0, 1].map(r => <circle key={`${c}${r}`} cx={x + c * 7 * dir} cy={9 + r * 7} r="2.1" />))
  return <g fill="#fff"><g filter={`url(#${glow})`}>{dots}</g>{dots}</g>
}

// A pitch from above. The light falls on the half of whoever is ahead: this player on
// the left, the opponent on the right. The first drawing may stretch with the
// card, the lines and lamps in the second one keep their shape.
function Pitch({ kind, leftLeads }) {
  const id = name => `${name}-${kind}`
  const url = name => `url(#${id(name)})`
  const aim = leftLeads ? 90 : 268
  const beam = (x, from, to, opacity) => <polygon points={`${x - 9},10 ${x + 9},10 ${to},190 ${from},190`} fill={url('beam')} opacity={opacity} />
  return (
    <>
      <svg className="pitch" viewBox="0 0 358 180" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id('grass')} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#0D1530" /><stop offset="1" stopColor="#203A62" /></linearGradient>
          <linearGradient id={id('beam')} gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="184">
            <stop stopColor="#D9E6FF" stopOpacity=".55" /><stop offset=".45" stopColor="#9DBBFF" stopOpacity=".2" /><stop offset="1" stopColor="#8EA6FF" stopOpacity=".05" />
          </linearGradient>
          <radialGradient id={id('pool')} gradientUnits="userSpaceOnUse" cx={aim} cy="112" r="120" gradientTransform="translate(0 40) scale(1 .64)">
            <stop stopColor="#A9C4FF" stopOpacity=".34" /><stop offset="1" stopColor="#8EA6FF" stopOpacity="0" />
          </radialGradient>
          <filter id={id('soft')} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2" /></filter>
        </defs>
        <rect width="358" height="180" fill={url('grass')} />
        {[0, 2, 4, 6, 8].map(i => <rect key={i} x={i * 35.8} width="35.8" height="180" fill="#fff" opacity=".028" />)}
        <rect width="358" height="180" fill={url('pool')} />
        <g filter={url('soft')}>
          {beam(26, aim - 92, aim + 40, .95)}{beam(332, aim - 40, aim + 92, .95)}
          {beam(26, 139, 299, .28)}{beam(332, 59, 219, .28)}
        </g>
      </svg>
      <svg className="pitch" aria-hidden="true">
        <defs><filter id={id('glow')} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="5" /></filter></defs>
        <g fill="none" stroke="#fff" strokeOpacity=".17" strokeWidth="1.5">
          <svg overflow="visible"><path d={BOX} /></svg>
          <svg x="50%" overflow="visible"><path d="M0 0V64M0 128V180" /><circle cy="96" r="32" /></svg>
          <svg x="100%" overflow="visible"><path d={BOX} transform="scale(-1 1)" /></svg>
        </g>
        <Lights x={15} dir={1} glow={id('glow')} />
        <svg x="100%" overflow="visible"><Lights x={-15} dir={-1} glow={id('glow')} /></svg>
      </svg>
    </>
  )
}

function Side({ player, wins }) {
  return (
    <span className="s">
      <b>{wins}</b>
      <span className={player.name.length > 9 ? 'n long' : 'n'}>
        <PlayerMark id={player.player_id} name={player.name} country={player.country} width={20} /><span className="who">{player.name}</span>
      </span>
    </span>
  )
}

// One rivalry as a match under floodlights. Opens to show every game.
// kind: 'fav' or 'nem'. rival comes from playerProfile.
export default function RivalCard({ kind, player, rival }) {
  const { games, wins, losses, draws } = rival
  return (
    <details className={`rival ${kind}`}>
      <summary>
        <span className="sr">{LABEL[kind]}: {cap(rival.name)}. Wins: {cap(player.name)} {wins}, {cap(rival.name)} {losses}.</span>
        <span className="stage" aria-hidden="true">
          <Pitch kind={kind} leftLeads={wins > losses} />
          <span className="tag">{LABEL[kind]}</span>
          <span className="wins">Wins</span>
          <span className="dash">–</span>
          <Side player={player} wins={wins} />
          <Side player={rival} wins={losses} />
        </span>
        <span className="rfoot">
          <span>{games} games{draws > 0 && ` · ${draws} draw${draws > 1 ? 's' : ''}`}</span>
          <span className="see">
            <span className="o">See every game</span><span className="c">Hide games</span>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </span>
      </summary>
      <div className="led">
        <p><span>Team goals</span><b>{rival.goalsFor}–{rival.goalsAgainst}</b></p>
        {rival.history.map(g => (
          <Link key={g.id} href={`/games/${g.id}`} prefetch={false}>
            <span className={`res ${g.result}`}>{g.result}</span><span>{fullDate(g.date)}</span><b>{g.for}–{g.against}</b>
          </Link>
        ))}
        <Link className="topage" href={`/players/${rival.player_id}`} prefetch={false}>{cap(rival.name)}’s page</Link>
      </div>
    </details>
  )
}
