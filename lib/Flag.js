'use client'

import { useState } from 'react'
import { flagSrc, countryName } from './flags.js'

// 4:3 flag image with a faint inset edge so dark and white flags read on any
// background. Hover shows the country name.
// With reserve, a player without a country keeps an empty slot of the same
// size, so names stay aligned. A broken image also leaves the empty slot.
export default function Flag({ code, width = 24, reserve = false, className = '', style }) {
  const [broken, setBroken] = useState(false)
  const height = Math.round(width * 3 / 4)
  const src = broken ? null : flagSrc(code)
  // --flag-w lets a stylesheet resize the flag per screen size.
  const w = `var(--flag-w, ${width}px)`
  const box = {
    display: 'inline-block', flex: 'none', position: 'relative', width: w, height: `calc(${w} * 0.75)`,
    borderRadius: 2, overflow: 'hidden', verticalAlign: 'middle', ...style,
  }
  if (!src) {
    return reserve ? <span className={className} style={box} aria-hidden="true" /> : null
  }
  const name = countryName(code)
  return (
    <span className={className} style={box} title={name}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG; the image optimizer adds nothing */}
      <img src={src} alt={name} width={width} height={height} loading="lazy" decoding="async" draggable={false}
        onError={() => setBroken(true)}
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
      <span aria-hidden="true" style={{
        position: 'absolute', inset: 0, borderRadius: 2, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.2)', pointerEvents: 'none',
      }} />
    </span>
  )
}
