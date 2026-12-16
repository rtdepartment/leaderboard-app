'use client'

import { useState } from 'react'
import Flag from './Flag.js'
import { picSrc } from './playerPics.js'

// The small mark in front of a player's name: their custom picture as a
// circle when they have one, otherwise their country flag. The picture uses
// the flag's width (--flag-w), so names and notes stay aligned.
export default function PlayerMark({ id, name, country, width = 24, reserve = false }) {
  const [broken, setBroken] = useState(false)
  const src = broken ? null : picSrc(id)
  if (!src) return <Flag code={country} width={width} reserve={reserve} />
  const w = `var(--flag-w, ${width}px)`
  return (
    <span title={name} style={{
      display: 'inline-block', flex: 'none', width: w, height: w, borderRadius: '50%', overflow: 'hidden',
      verticalAlign: 'middle', boxShadow: '0 0 0 1px rgba(255,255,255,.35)',
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static avatar; the image optimizer adds nothing */}
      <img src={src} alt={name} width={width} height={width} loading="lazy" decoding="async" draggable={false}
        onError={() => setBroken(true)}
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
    </span>
  )
}

// Bigger picture for the opened player card. Nothing when there is no picture.
export function PlayerPhoto({ id, name, size = 96 }) {
  const [broken, setBroken] = useState(false)
  const src = broken ? null : picSrc(id)
  if (!src) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small static avatar
    <img className="pic" src={src} alt={name} width={size} height={size} loading="lazy" decoding="async"
      draggable={false} onError={() => setBroken(true)} />
  )
}
