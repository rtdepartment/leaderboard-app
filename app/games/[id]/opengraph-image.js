import { ImageResponse } from 'next/og'
import { fullDate } from '@/lib/dates'
import { loadGame } from '@/lib/gameData'
import { cap } from '@/lib/names'
import { BigScore, C, COND, backdrop, ogFonts } from '@/lib/ogParts'

// Link preview for one game.
export const alt = 'Strikers pickup result'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 300

const names = lineup => lineup.map(p => cap(p.name)).join(', ')

export default async function Image({ params }) {
  const g = await loadGame((await params).id)
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '52px 64px', color: C.text, fontFamily: 'Barlow', background: backdrop }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontFamily: COND, fontWeight: 800, fontSize: 72, lineHeight: 1, textTransform: 'uppercase' }}>Strikers</span>
          {g && <span style={{ background: C.lime, color: C.bg, fontFamily: COND, fontWeight: 800, fontSize: 30, letterSpacing: 2, padding: '6px 18px', textTransform: 'uppercase' }}>{fullDate(g.date)}</span>}
        </div>
        {g ? <BigScore g={g} size={210} /> : <span style={{ fontSize: 48, color: C.muted }}>Pickup soccer results</span>}
        <div style={{ display: 'flex', gap: 48, fontSize: 28, lineHeight: 1.4, color: C.muted }}>
          <span style={{ flex: 1 }}>{g ? names(g.whiteLineup) : ''}</span>
          <span style={{ flex: 1 }}>{g ? names(g.blackLineup) : ''}</span>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  )
}
