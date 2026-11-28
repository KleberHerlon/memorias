const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://kleberherlon.github.io/memorias'
const MAIL_FROM = Deno.env.get('MAIL_FROM') ?? 'Memórias <onboarding@resend.dev>'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

  try {
    const { to, citedName, token, storyTitle, authorName } = await req.json()
    if (!to || !token || !citedName) {
      return json({ error: 'Campos obrigatórios ausentes (to, token, citedName).' }, 400)
    }

    const url = `${SITE_URL}/convite/${token}`

    const html = `
      <div style="font-family: Georgia, 'Times New Roman', serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #f4efe6; color: #1e242b; line-height: 1.6;">
        <h1 style="font-size: 24px; margin: 0 0 4px;">Memórias</h1>
        <p style="color: #59636f; margin: 0 0 28px; font-size: 14px;">Um acervo de histórias de vida, escrito por quem as viveu.</p>

        <p style="margin: 0 0 16px;">Olá!</p>
        <p style="margin: 0 0 16px;">
          <strong>${authorName}</strong> escreveu a história <em>“${storyTitle}”</em> em que você aparece como
          <strong>${citedName}</strong> e pede a sua confirmação antes de publicar o seu nome.
        </p>

        <p style="margin: 28px 0;">
          <a href="${url}" style="display: inline-block; background: #b45309; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-size: 15px;">Ler a história e responder</a>
        </p>

        <p style="color: #59636f; margin: 20px 0 8px; font-size: 14px;">Ao abrir o link, você poderá:</p>
        <ul style="color: #59636f; font-size: 14px; margin: 0 0 16px; padding-left: 20px;">
          <li><strong>Aprovar</strong> o uso do seu nome;</li>
          <li><strong>Recusar</strong> — o nome é trocado por uma descrição anônima;</li>
          <li><strong>Solicitar um ajuste</strong> no texto antes da publicação.</li>
        </ul>

        <p style="color: #59636f; font-size: 13px; margin: 24px 0 0; border-top: 1px solid #e5dec9; padding-top: 16px;">
          O convite expira em 14 dias. Este link é pessoal e não deve ser compartilhado.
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
        subject: `${authorName} pede sua confirmação em uma história no Memórias`,
        html,
      }),
    })

    const result = (await resp.json()) as { id?: string; message?: string }
    if (!resp.ok) {
      return json({ error: result?.message ?? 'Falha ao enviar o e-mail.' }, resp.status)
    }

    return json({ ok: true, id: result.id })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
