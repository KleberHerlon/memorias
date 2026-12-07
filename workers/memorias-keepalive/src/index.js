async function runKeepalive(env, source) {
  const endpoint = env.SUPABASE_KEEPALIVE_URL
  if (!endpoint) {
    throw new Error('SUPABASE_KEEPALIVE_URL is not configured')
  }

  const targetUrl = `${endpoint}?source=${encodeURIComponent(source)}`
  const res = await fetch(targetUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
  })

  const text = await res.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { raw: text.slice(0, 500) }
  }

  if (!res.ok) {
    console.error(
      JSON.stringify({
        event: 'supabase_keepalive',
        source,
        status: res.status,
        ok: false,
        body,
      }),
    )
    throw new Error(`Keepalive failed with HTTP ${res.status}`)
  }

  console.log(
    JSON.stringify({
      event: 'supabase_keepalive',
      source,
      status: res.status,
      ok: true,
      body,
    }),
  )

  return body
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runKeepalive(env, 'cloudflare-cron'))
  },

  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname === '/ping') {
      try {
        const result = await runKeepalive(env, 'cloudflare-manual')
        return Response.json({ ok: true, result })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(
          JSON.stringify({
            event: 'supabase_keepalive_http_error',
            error: message,
          }),
        )
        return Response.json({ ok: false, error: message }, { status: 502 })
      }
    }

    return Response.json({
      ok: true,
      service: 'memorias-keepalive',
      schedule: '0 9 */3 * *',
    })
  },
}
