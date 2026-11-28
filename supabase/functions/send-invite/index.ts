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

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso))
  } catch {
    return ''
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { to, citedName, token, storyTitle, authorName, expiresAt } = await req.json()
    if (!to || !token || !citedName) {
      return json({ error: 'Campos obrigatórios ausentes (to, token, citedName).' }, 400)
    }

    const url = `${SITE_URL}/convite/${token}`
    const expires = expiresAt ? formatDate(expiresAt) : ''

    const html = `
      <div style="font-family: Georgia, 'Times New Roman', serif; max-width: 520px; margin: 0 auto; padding: 32px; background: #f4efe6; color: #1e242b; line-height: 1.6;">
        <h1 style="font-size: 24px; margin: 0 0 4px;">Memórias</h1>
        <p style="color: #59636f; margin: 0 0 28px; font-size: 14px;">Um acervo digital de histórias reais de vida, criado para preservar vivências humanas com respeito e verdade — sem curtidas, seguidores ou algoritmos.</p>

        <p style="margin: 0 0 16px;">Olá, ${citedName},</p>
        <p style="margin: 0 0 16px;">
          ${authorName} escreveu um relato sobre uma vivência que vocês compartilharam —
          <em>“${storyTitle}”</em> — e citou você nessa história.
        </p>

        <h2 style="font-size: 16px; margin: 24px 0 4px;">O que é o Memórias?</h2>
        <p style="color: #59636f; margin: 0 0 16px; font-size: 14px;">Um acervo digital de histórias reais de vida, criado para preservar vivências humanas com respeito e verdade — sem curtidas, seguidores ou algoritmos.</p>

        <h2 style="font-size: 16px; margin: 24px 0 4px;">Por que você recebeu este convite?</h2>
        <p style="color: #59636f; margin: 0 0 8px; font-size: 14px;">Nenhuma pessoa tem seu nome publicado sem consentimento. Você pode ler o relato na íntegra agora mesmo (sem precisar criar conta) e escolher uma das opções:</p>
        <ul style="color: #59636f; font-size: 14px; margin: 0 0 16px; padding-left: 20px;">
          <li><strong>Aprovar</strong> seu nome e, se quiser, adicionar a sua própria versão ou complemento à história.</li>
          <li><strong>Recusar</strong> a citação, mantendo seu nome anônimo no texto.</li>
          <li><strong>Solicitar um ajuste</strong> diretamente ao autor antes da publicação.</li>
        </ul>

        <p style="margin: 28px 0;">
          <a href="${url}" style="display: inline-block; background: #b45309; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-size: 15px;">Ler relato e responder ao convite</a>
        </p>

        <p style="color: #59636f; font-size: 13px; margin: 24px 0 0; border-top: 1px solid #e5dec9; padding-top: 16px;">
          Por ser um ciclo de reflexão e memória, este convite fica disponível por 21 dias${expires ? ` (até ${expires})` : ''}. Caso não haja resposta até lá, o relato será preservado automaticamente mantendo sua identidade anônima.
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
        subject: `Você foi citado(a) em uma história no Memórias`,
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
