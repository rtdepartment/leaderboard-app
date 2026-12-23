// The admin password check, shared by proxy.js (pages) and the admin API routes.
// The routes check it again themselves, so skipping the proxy gains nothing.
import { createHash, timingSafeEqual } from 'node:crypto'

const digest = s => createHash('sha256').update(s).digest()

// Fails closed: with no ADMIN_PASSWORD set, nobody gets in.
export function isAdmin(authorization, expected = process.env.ADMIN_PASSWORD) {
  if (!expected || !authorization?.startsWith('Basic ')) return false
  const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8')
  const colon = decoded.indexOf(':')
  if (colon < 0) return false
  return timingSafeEqual(digest(decoded.slice(colon + 1)), digest(expected))
}

export const unauthorized = () => new Response('Admin password required', {
  status: 401,
  headers: { 'WWW-Authenticate': 'Basic realm="Strikers Admin", charset="UTF-8"' },
})

// The browser attaches the saved password to every request to this site, so a
// change must also come from one of our own pages and be JSON (which another
// site cannot send without permission).
export function isOwnRequest(request) {
  const type = request.headers.get('content-type') || ''
  if (!type.toLowerCase().startsWith('application/json')) return false
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host === request.headers.get('host')
  } catch {
    return false
  }
}
