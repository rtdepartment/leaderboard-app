import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { supabase } from '@/lib/supabase'
import { fetchSeasons, fetchSeasonData, buildSeasonBoard } from '@/lib/seasonStats'
import { flagSrc } from '@/lib/flags'

// Link preview card (WhatsApp, iMessage, X): current top 3 and the last score.
export const alt = 'Strikers Table: pickup soccer standings'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 600

const C = {
  bg: '#0B1020', surface: '#151D30', line: '#24304A', text: '#F5F7FA', muted: '#AAB5C7',
  lime: '#D6FF3F', dim: '#6B7891',
}

const cap = s => (s || '').replace(/\b\w/g, c => c.toUpperCase())

const shortDate = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
  weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York',
}).toUpperCase()

async function flagData(code) {
  const src = flagSrc(code)
  if (!src) return null
  try {
    const svg = await readFile(join(process.cwd(), 'public', src))
    return `data:image/svg+xml;base64,${svg.toString('base64')}`
  } catch {
    // shortcut: public/ may not ship with the server function; fetch the live copy instead.
    try {
      const res = await fetch(`https://vladdystrikers.vercel.app${src}`)
      if (!res.ok) return null
      return `data:image/svg+xml;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
    } catch {
      return null
    }
  }
}

async function loadPreview() {
  try {
    const seasons = await fetchSeasons(supabase)
    const season = seasons.find(s => s.is_current) || seasons[0]
    if (!season) return null
    const { players, games, gamePlayers } = await fetchSeasonData(supabase, season.id)
    const board = buildSeasonBoard(players, games, gamePlayers, { minGames: 5 })
    const top = await Promise.all(board.rows.filter(r => r.rank != null).slice(0, 3)
      .map(async r => ({ rank: r.rank, name: cap(r.name), rating: r.rating, flag: await flagData(r.country) })))
    return { season: season.name, top, last: board.lastGame }
  } catch (error) {
    console.error('Preview card data failed:', error)
    return null
  }
}

export default async function Image() {
  const [extraBold, bold, semiBold, data] = await Promise.all([
    readFile(join(process.cwd(), 'assets/og/BarlowCondensed-ExtraBold.ttf')),
    readFile(join(process.cwd(), 'assets/og/BarlowCondensed-Bold.ttf')),
    readFile(join(process.cwd(), 'assets/og/Barlow-SemiBold.ttf')),
    loadPreview(),
  ])
  const last = data?.last
  const cond = 'Barlow Condensed'

  return new ImageResponse(
    (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        padding: '56px 64px', color: C.text, fontFamily: 'Barlow',
        background: `radial-gradient(circle at 18% 0%, #1A2A55 0%, ${C.bg} 62%)`,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontFamily: cond, fontWeight: 800, fontSize: 112, lineHeight: 0.9, letterSpacing: -1, textTransform: 'uppercase' }}>
              Strikers<span style={{ color: C.lime, margin: '0 22px' }}>/</span>Table
            </div>
            <div style={{ display: 'flex', marginTop: 18, fontSize: 24, letterSpacing: 4, color: C.muted, textTransform: 'uppercase' }}>
              {`Huntersville pickup${data?.season ? ` · ${data.season}` : ''}`}
            </div>
          </div>
          {last && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <div style={{ display: 'flex', background: C.lime, color: C.bg, fontFamily: cond, fontWeight: 800, fontSize: 22, letterSpacing: 2, padding: '4px 14px' }}>
                {`FINAL · ${shortDate(last.date)}`}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', marginTop: 10, fontFamily: cond, fontWeight: 800 }}>
                <span style={{ fontSize: 30, color: C.muted, marginRight: 16 }}>WHITE</span>
                <span style={{ fontSize: 72, color: last.white >= last.black ? C.text : C.dim }}>{last.white}</span>
                <span style={{ fontSize: 56, color: C.dim, margin: '0 12px' }}>–</span>
                <span style={{ fontSize: 72, color: last.black >= last.white ? C.text : C.dim }}>{last.black}</span>
                <span style={{ fontSize: 30, color: C.muted, marginLeft: 16 }}>BLACK</span>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', background: C.surface, border: `1px solid ${C.line}`, borderRadius: 18, overflow: 'hidden' }}>
          {(data?.top ?? []).map((p, i) => (
            <div key={p.rank} style={{
              position: 'relative', display: 'flex', alignItems: 'center', height: 100, padding: '0 36px 0 40px',
              borderTop: i ? `1px solid ${C.line}` : 'none',
              background: i === 0 ? 'linear-gradient(90deg, rgba(214,255,63,0.12), rgba(214,255,63,0) 60%)' : 'transparent',
            }}>
              {i === 0 && <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: C.lime }} />}
              <span style={{ width: 70, fontFamily: cond, fontWeight: 700, fontSize: 56, color: i === 0 ? C.lime : C.muted }}>{p.rank}</span>
              {p.flag
                ? <img src={p.flag} alt="" width={48} height={36} style={{ borderRadius: 3, marginRight: 22 }} />
                : <span style={{ width: 48, marginRight: 22 }} />}
              <span style={{ flex: 1, fontSize: 46 }}>{p.name}</span>
              <span style={{ fontFamily: cond, fontWeight: 700, fontSize: 68, color: i === 0 ? C.lime : C.text }}>{p.rating.toFixed(1)}</span>
              <span style={{ marginLeft: 14, fontSize: 18, letterSpacing: 2, color: C.muted }}>RATING</span>
            </div>
          ))}
          {!data?.top?.length && (
            <div style={{ display: 'flex', height: 300, alignItems: 'center', justifyContent: 'center', fontSize: 40, color: C.muted }}>
              Standings, ratings and every result
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: cond, data: extraBold, weight: 800, style: 'normal' },
        { name: cond, data: bold, weight: 700, style: 'normal' },
        { name: 'Barlow', data: semiBold, weight: 600, style: 'normal' },
      ],
    },
  )
}
