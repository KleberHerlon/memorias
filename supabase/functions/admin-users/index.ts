import { createClient } from 'npm:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const DEFAULT_SITE_URL =
  Deno.env.get('SITE_URL') ?? 'https://kleberherlon.github.io/memorias'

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

function resolveRedirectTo(raw: unknown): string {
  if (
    typeof raw === 'string' &&
    (raw.startsWith('https://') ||
      raw.startsWith('http://localhost') ||
      raw.startsWith('http://127.0.0.1'))
  ) {
    return raw
  }
  return `${DEFAULT_SITE_URL.replace(/\/+$/, '')}/redefinir-senha`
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

    const { data: callerProfile, error: profErr } = await supabaseAdmin
      .from('profiles')
      .select('is_admin')
      .eq('id', caller.id)
      .maybeSingle()

    if (profErr || !callerProfile?.is_admin) {
      return json({ error: 'Acesso restrito ao administrador.' }, 403)
    }

    const body = (await req.json()) as {
      action?: string
      email?: string
      redirectTo?: string
      userId?: string
      password?: string
    }

    const action = body.action ?? ''

    if (action === 'list') {
      const { data: listData, error: listErr } =
        await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 })
      if (listErr) {
        return json({ error: listErr.message }, 400)
      }

      const { data: profilesData } = await supabaseAdmin
        .from('profiles')
        .select('id, display_name, is_admin, whatsapp')

      const profileMap = new Map<
        string,
        {
          display_name: string | null
          is_admin: boolean | null
          whatsapp: string | null
        }
      >()
      for (const p of profilesData ?? []) {
        profileMap.set(p.id as string, {
          display_name: (p.display_name as string | null) ?? null,
          is_admin: (p.is_admin as boolean | null) ?? false,
          whatsapp: (p.whatsapp as string | null) ?? null,
        })
      }

      const users = (listData?.users ?? [])
        .map((u) => {
          const prof = profileMap.get(u.id)
          const metaName =
            typeof u.user_metadata?.display_name === 'string'
              ? u.user_metadata.display_name
              : ''
          return {
            id: u.id,
            email: u.email ?? '',
            display_name: prof?.display_name || metaName || '',
            is_admin: Boolean(prof?.is_admin),
            whatsapp: prof?.whatsapp ?? null,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at ?? null,
          }
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at))

      return json({ users })
    }

    if (action === 'send_recovery') {
      const email = typeof body.email === 'string' ? body.email.trim() : ''
      if (!email) {
        return json({ error: 'E-mail obrigatório.' }, 400)
      }
      const redirectTo = resolveRedirectTo(body.redirectTo)
      const { error: recErr } = await supabaseAdmin.auth.resetPasswordForEmail(
        email,
        { redirectTo },
      )
      if (recErr) {
        return json({ error: recErr.message }, 400)
      }
      return json({ ok: true })
    }

    if (action === 'generate_recovery_link') {
      const email = typeof body.email === 'string' ? body.email.trim() : ''
      if (!email) {
        return json({ error: 'E-mail obrigatório.' }, 400)
      }
      const redirectTo = resolveRedirectTo(body.redirectTo)
      const { data: linkData, error: linkErr } =
        await supabaseAdmin.auth.admin.generateLink({
          type: 'recovery',
          email,
          options: { redirectTo },
        })
      if (linkErr) {
        return json({ error: linkErr.message }, 400)
      }
      return json({
        ok: true,
        action_link: linkData?.properties?.action_link ?? '',
      })
    }

    if (action === 'set_password') {
      const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!userId || password.length < 6) {
        return json(
          { error: 'Informe o usuário e uma senha com ao menos 6 caracteres.' },
          400,
        )
      }
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(
        userId,
        { password },
      )
      if (updErr) {
        return json({ error: updErr.message }, 400)
      }
      return json({ ok: true })
    }

    return json({ error: 'Ação inválida.' }, 400)
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
