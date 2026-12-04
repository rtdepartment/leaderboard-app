import { NextResponse } from 'next/server'

// shortcut: password prompt only; the public Supabase key can still write directly. Upgrade to server-side writes + RLS if abuse appears.
export function proxy(request) {
  const expected = process.env.ADMIN_PASSWORD
  const header = request.headers.get('authorization') || ''

  if (expected && header.startsWith('Basic ')) {
    try {
      const decoded = atob(header.slice(6))
      const password = decoded.slice(decoded.indexOf(':') + 1)
      if (password === expected) return NextResponse.next()
    } catch {
      // Malformed header: fall through to the prompt.
    }
  }

  // Fails closed: with no ADMIN_PASSWORD set, nobody gets in.
  return new NextResponse('Admin password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Strikers Admin", charset="UTF-8"' },
  })
}

export const config = {
  matcher: ['/admin', '/admin/:path*'],
}
