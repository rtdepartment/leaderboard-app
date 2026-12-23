import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Colours and fonts for the generated result pictures.
export const C = {
  bg: '#0B1020', surface: '#151D30', line: '#24304A', text: '#F5F7FA', muted: '#AAB5C7',
  lime: '#D6FF3F', dim: '#6B7891', win: '#5EE2A0', loss: '#FF8F89',
}
export const COND = 'Barlow Condensed'

export async function ogFonts() {
  const [extraBold, bold, semiBold] = await Promise.all([
    readFile(join(process.cwd(), 'assets/og/BarlowCondensed-ExtraBold.ttf')),
    readFile(join(process.cwd(), 'assets/og/BarlowCondensed-Bold.ttf')),
    readFile(join(process.cwd(), 'assets/og/Barlow-SemiBold.ttf')),
  ])
  return [
    { name: COND, data: extraBold, weight: 800, style: 'normal' },
    { name: COND, data: bold, weight: 700, style: 'normal' },
    { name: 'Barlow', data: semiBold, weight: 600, style: 'normal' },
  ]
}

export const backdrop = `radial-gradient(circle at 18% 0%, #1A2A55 0%, ${C.bg} 62%)`
export const signed = n => `${n > 0 ? '+' : ''}${n.toFixed(1)}`

export function BigScore({ g, size }) {
  const side = { fontSize: size * 0.36, color: C.muted }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: COND, fontWeight: 800, lineHeight: 1 }}>
      <span style={side}>WHITE</span>
      <span style={{ fontSize: size, margin: '0 28px', color: g.white >= g.black ? C.text : C.dim }}>{g.white}</span>
      <span style={{ fontSize: size * 0.7, color: C.dim }}>–</span>
      <span style={{ fontSize: size, margin: '0 28px', color: g.black >= g.white ? C.text : C.dim }}>{g.black}</span>
      <span style={side}>BLACK</span>
    </div>
  )
}
