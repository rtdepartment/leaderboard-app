// Limits votes per internet connection without keeping anyone's address.
import { createHmac } from 'node:crypto'

// A home gets a whole block of IPv6 addresses, so only the first half counts.
export function network(ip) {
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i)
  if (v4) return v4[1]
  const [head, tail] = ip.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const gap = tail === undefined ? [] : Array(Math.max(0, 8 - left.length - right.length)).fill('0')
  return [...left, ...gap, ...right].slice(0, 4).map(part => part.replace(/^0+(?=.)/, '')).join(':')
}

// A different code per game, so votes cannot be linked across games.
export function connectionHash(ip, gameId, secret) {
  if (!secret) throw new Error('Missing secret for vote codes')
  return createHmac('sha256', secret).update(`${gameId}|${network(ip)}`).digest('hex').slice(0, 32)
}
