import { createClient } from 'npm:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const MIN_WRITE_INTERVAL_MS = 6 * 60 * 60 * 1000

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405)
  }

  try {
    const url = new URL(req.url)
    const rawSource = url.searchParams.get('source') ?? 'external'
    const source =
      rawSource
        .replace(/[^a-zA-Z0-9._-]/g, '')
        .slice(0, 40) || 'external'

    const supabaseAdmin = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    )

    const { data: row, error: readErr } = await supabaseAdmin
      .from('app_keepalive')
      .select('id, last_ping, ping_count')
      .eq('id', 1)
      .maybeSingle()

    if (readErr) {
      return json({ ok: false, error: readErr.message }, 500)
    }

    const nowMs = Date.now()
    const lastMs = row?.last_ping ? new Date(row.last_ping as string).getTime() : 0
    const shouldWrite = !row || nowMs - lastMs >= MIN_WRITE_INTERVAL_MS

    if (!shouldWrite) {
      return json({
        ok: true,
        wrote: false,
        last_ping: row.last_ping,
        ping_count: Number(row.ping_count ?? 0),
      })
    }

    const nowIso = new Date(nowMs).toISOString()
    const nextCount = Number(row?.ping_count ?? 0) + 1

    const { error: writeErr } = await supabaseAdmin
      .from('app_keepalive')
      .upsert(
        {
          id: 1,
          last_ping: nowIso,
          ping_count: nextCount,
          source,
        },
        { onConflict: 'id' },
      )

    if (writeErr) {
      return json({ ok: false, error: writeErr.message }, 500)
    }

    return json({
      ok: true,
      wrote: true,
      last_ping: nowIso,
      ping_count: nextCount,
      source,
    })
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 500)
  }
})
