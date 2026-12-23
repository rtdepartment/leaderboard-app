import { ImageResponse } from 'next/og'
import { fullDate } from '@/lib/dates'
import { loadGame } from '@/lib/gameData'
import { cap } from '@/lib/names'
import { BigScore, C, COND, backdrop, ogFonts, signed } from '@/lib/ogParts'

// The picture people share in the group chat.
export const revalidate = 300
export const generateStaticParams = () => []

const label = { fontSize: 26, letterSpacing: 4, color: C.muted, textTransform: 'uppercase' }

function Team({ title, players, won }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, background: C.surface, border: `1px solid ${C.line}`, borderRadius: 20, padding: '26px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ width: 24, height: 24, borderRadius: 12, marginRight: 14, border: `2px solid ${C.muted}`, background: title === 'White' ? C.text : '#05070D' }} />
        <span style={{ fontFamily: COND, fontWeight: 800, fontSize: 40, textTransform: 'uppercase' }}>{title}</span>
        {won && <span style={{ marginLeft: 16, fontSize: 26, color: C.win }}>Won</span>}
      </div>
      {players.map(p => <span key={p.player_id} style={{ fontSize: 36, lineHeight: 1.5 }}>{cap(p.name)}</span>)}
    </div>
  )
}

export async function GET(_request, { params }) {
  const g = await loadGame((await params).id)
  if (!g) return new Response('Game not found', { status: 404 })
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 60, color: C.text, fontFamily: 'Barlow', background: backdrop }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontFamily: COND, fontWeight: 800, fontSize: 84, lineHeight: 1, textTransform: 'uppercase' }}>Strikers</span>
          <span style={{ background: C.lime, color: C.bg, fontFamily: COND, fontWeight: 800, fontSize: 34, letterSpacing: 2, padding: '8px 20px', textTransform: 'uppercase' }}>{fullDate(g.date)}</span>
        </div>
        <BigScore g={g} size={190} />
        <div style={{ display: 'flex', gap: 28 }}>
          <Team title="White" players={g.whiteLineup} won={g.winner === 'White'} />
          <Team title="Black" players={g.blackLineup} won={g.winner === 'Black'} />
        </div>
        {g.best.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={label}>Player of the match</span>
            <span style={{ fontSize: 40, color: C.lime }}>{g.best.map(p => cap(p.name)).join(' & ')}</span>
          </div>
        )}
        {g.movers.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={label}>Biggest rating moves</span>
            <div style={{ display: 'flex', gap: 20, marginTop: 16 }}>
              {g.movers.map(p => (
                <div key={p.player_id} style={{ display: 'flex', flex: 1, justifyContent: 'space-between', alignItems: 'center', background: C.surface, border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 20px', fontSize: 30 }}>
                  <span>{cap(p.name)}</span>
                  <span style={{ marginLeft: 12, color: p.change > 0 ? C.win : C.loss }}>{signed(p.change)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <span style={{ fontSize: 26, color: C.muted }}>vladdystrikers.vercel.app</span>
      </div>
    ),
    { width: 1080, height: 1350, fonts: await ogFonts() },
  )
}
