import { createClient } from '@supabase/supabase-js'

// Server only: this key can change the database. Never import it from a
// 'use client' file. (Without the NEXT_PUBLIC_ prefix the key stays out of the
// browser code in any case.)
let client = null

export function supabaseAdmin() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY
    if (!url || !key) throw new Error('Missing SUPABASE_SECRET_KEY')
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  }
  return client
}
