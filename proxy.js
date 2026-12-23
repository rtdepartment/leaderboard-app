import { NextResponse } from 'next/server'
import { isAdmin, unauthorized } from './lib/adminAuth.js'

// Password prompt for the admin pages and the admin API. The database itself
// only accepts changes from the server's secret key.
export function proxy(request) {
  return isAdmin(request.headers.get('authorization')) ? NextResponse.next() : unauthorized()
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api/admin/:path*'],
}
