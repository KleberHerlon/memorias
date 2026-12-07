import { createClient } from 'npm:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const DEFAULT_SITE_URL =
  Deno.env.get('SITE_URL') ?? 'https://kleberherlon.github.io/memorias'
const MAIL_FROM =
  Deno.env.get('MAIL_FROM') ?? 'Memórias <onboarding@resend.dev>'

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

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function resolveSiteUrl(raw: unknown): string {
  if (
    typeof raw === 'string' &&
    (raw.startsWith('https://') ||
      raw.startsWith('http://localhost') ||
      raw.startsWith('http://127.0.0.1'))
  ) {
    return raw.replace(/\/+$/, '')
  }
  return DEFAULT_SITE_URL.replace(/\/+$/, '')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) {
      return json({ error: 'Sessão ausente.' }, 401)
    }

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

    const {
      data: { user: caller },
      error: authErr,
    } = await supabaseAdmin.auth.getUser(token)

    if (authErr || !caller) {
      return json({ error: 'Sessão inválida ou expirada.' }, 401)
    }

    if (!RESEND_API_KEY) {
      return json({ ok: false, configured: false, sent: 0 })
    }

    const body = (await req.json()) as {
      storyId?: string
      siteUrl?: string
    }
    const storyId = typeof body.storyId === 'string' ? body.storyId.trim() : ''
    if (!storyId) {
      return json({ error: 'storyId obrigatório.' }, 400)
    }

    const siteUrl = resolveSiteUrl(body.siteUrl)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()

    const { data: pending, error: fetchErr } = await supabaseAdmin
      .from('notifications')
      .select('id, user_id, title, body, link')
      .eq('story_id', storyId)
      .eq('actor_id', caller.id)
      .is('emailed_at', null)
      .gte('created_at', tenMinutesAgo)
      .order('created_at', { ascending: false })
      .limit(25)

    if (fetchErr) {
      return json({ error: fetchErr.message }, 400)
    }

    if (!pending || pending.length === 0) {
      return json({ ok: true, configured: true, sent: 0 })
    }

    const recipientIds = [...new Set(pending.map((n) => n.user_id as string))]
    const { data: profilesData } = await supabaseAdmin
      .from('profiles')
      .select('id, display_name, email_notifications')
      .in('id', recipientIds)

    const profileMap = new Map<
      string,
      { display_name: string | null; email_notifications: boolean | null }
    >()
    for (const p of profilesData ?? []) {
      profileMap.set(p.id as string, {
        display_name: (p.display_name as string | null) ?? null,
        email_notifications:
          typeof p.email_notifications === 'boolean'
            ? p.email_notifications
            : true,
      })
    }

    let sent = 0
    for (const n of pending) {
      const recipientId = n.user_id as string
      const prof = profileMap.get(recipientId)
      if (prof && prof.email_notifications === false) {
        continue
      }

      const { data: userData } =
        await supabaseAdmin.auth.admin.getUserById(recipientId)
      const to = userData?.user?.email?.trim()
      if (!to) continue

      const title = String(n.title ?? 'Atualização no Memórias')
      const messageBody = String(n.body ?? '')
      const rawLink = String(n.link ?? '/')
      const targetUrl = `${siteUrl}${rawLink.startsWith('/') ? rawLink : `/${rawLink}`}`

      const html = `
        <div style="font-family: Georgia, 'Times New Roman', serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #f4efe6; color: #1e242b; line-height: 1.6;">
          <h1 style="font-size: 22px; margin: 0 0 6px;">Memórias</h1>
          <p style="color: #59636f; margin: 0 0 24px; font-size: 13px;">Um acervo digital de histórias reais de vida.</p>
          <p style="font-size: 17px; font-weight: bold; margin: 0 0 12px;">${escapeHtml(title)}</p>
          ${messageBody ? `<p style="margin: 0 0 20px; color: #3d4652; font-size: 15px;">${escapeHtml(messageBody)}</p>` : ''}
          <p style="margin: 24px 0;">
            <a href="${escapeHtml(targetUrl)}" style="display: inline-block; background: #b45309; color: #ffffff; padding: 12px 22px; border-radius: 6px; text-decoration: none; font-size: 15px;">Abrir no Memórias</a>
          </p>
          <p style="color: #59636f; font-size: 12px; margin: 24px 0 0; border-top: 1px solid #e5dec9; padding-top: 14px;">
            Você recebeu este aviso porque participa desta história no Memórias. Você pode desativar os avisos por e-mail a qualquer momento em seu perfil.
          </p>
        </div>
      `

      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: MAIL_FROM,
          to: [to],
          subject: title,
          html,
        }),
      })

      if (resp.ok) {
        await supabaseAdmin
          .from('notifications')
          .update({ emailed_at: new Date().toISOString() })
          .eq('id', n.id)
        sent += 1
      }
    }

    return json({ ok: true, configured: true, sent })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
