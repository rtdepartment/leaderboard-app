import { supabase } from '@/lib/supabase'

// Supabase pauses free projects after 7 days without activity.
// A daily Vercel cron (vercel.json) calls this read-only route to keep it active.
export const dynamic = 'force-dynamic'

export async function GET() {
  const { count, error } = await supabase
    .from('players')
    .select('id', { count: 'exact', head: true })

  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 502 })
  }
  return Response.json({ ok: true, players: count, checkedAt: new Date().toISOString() })
}
