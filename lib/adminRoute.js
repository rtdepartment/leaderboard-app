import { revalidatePath } from 'next/cache'
import { isAdmin, isOwnRequest, unauthorized } from './adminAuth.js'
import { InputError } from './adminInput.js'
import { supabaseAdmin } from './supabaseAdmin.js'

// Wraps an admin API handler: password, own-site check, JSON body, plain errors.
export function adminRoute(handler) {
  return async request => {
    if (!isAdmin(request.headers.get('authorization'))) return unauthorized()
    const reading = request.method === 'GET'
    if (!reading && !isOwnRequest(request)) return Response.json({ error: 'Request refused' }, { status: 403 })
    try {
      let body = null
      if (!reading) {
        body = await request.json().catch(() => null)
        if (!body || typeof body !== 'object') throw new InputError('Nothing to save')
      }
      const result = await handler(supabaseAdmin(), body)
      return Response.json(result ?? { ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    } catch (error) {
      if (error instanceof InputError) return Response.json({ error: error.message }, { status: error.status })
      console.error('Admin request failed:', error)
      return Response.json({ error: error?.message || 'Could not save. Try again.' }, { status: 500 })
    }
  }
}

// Database errors become thrown errors.
export async function run(query) {
  const { data, error } = await query
  if (error) throw error
  return data
}

// Show the change on the public pages right away.
export const refreshSite = () => revalidatePath('/', 'layout')
