import { shortDate } from '@/lib/dates'

const W = 640
const H = 200
const PAD = { left: 40, right: 14, top: 14, bottom: 26 }

// Rating after each game of the season. Filled dots are games he played.
export default function RatingChart({ points }) {
  const ratings = points.map(p => p.rating)
  const low = Math.floor((Math.min(50, ...ratings) - 2) / 5) * 5
  const high = Math.ceil((Math.max(50, ...ratings) + 2) / 5) * 5
  const x = i => PAD.left + (i * (W - PAD.left - PAD.right)) / (points.length - 1)
  const y = v => PAD.top + ((high - v) * (H - PAD.top - PAD.bottom)) / (high - low)
  const lines = [...new Set([low, 50, high])]
  const first = points[0]
  const last = points.at(-1)

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Rating from ${first.rating.toFixed(1)} on ${shortDate(first.date)} to ${last.rating.toFixed(1)} on ${shortDate(last.date)}`}>
      {lines.map(v => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#24304A" strokeDasharray={v === 50 ? '5 5' : undefined} />
          <text x={PAD.left - 8} y={y(v) + 5} textAnchor="end">{v}</text>
        </g>
      ))}
      <polyline fill="none" stroke="#D6FF3F" strokeWidth="3" strokeLinejoin="round"
        points={points.map((p, i) => `${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(' ')} />
      {points.map((p, i) => p.played && (
        <circle key={p.id} cx={x(i)} cy={y(p.rating)} r="5" fill="#D6FF3F">
          <title>{`${shortDate(p.date)}: ${p.rating.toFixed(1)}`}</title>
        </circle>
      ))}
      <text x={PAD.left} y={H - 6}>{shortDate(first.date)}</text>
      <text x={W - PAD.right} y={H - 6} textAnchor="end">{shortDate(last.date)}</text>
    </svg>
  )
}
