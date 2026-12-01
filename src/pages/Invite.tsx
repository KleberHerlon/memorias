import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Clock, MessageSquare, Shield, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { InviteContext } from '../lib/types'
import { CATEGORY_LABELS, INVITE_DAYS } from '../lib/constants'
import { formatDate } from '../lib/dates'
import { Badge, Button, Field, inputClass } from '../components/ui'
import { EnvelopeIntro } from '../components/EnvelopeIntro'
import { WaxSeal } from '../components/WaxSeal'
import { useAuth } from '../context/AuthContext'

const READING_SIZE_KEY = 'memorias:reading-lg'

export function Invite() {
  const { token } = useParams<{ token: string }>()
  const { user } = useAuth()
  const [ctx, setCtx] = useState<InviteContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [largeText, setLargeText] = useState(() => {
    try {
      return localStorage.getItem(READING_SIZE_KEY) === '1'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (!token) return
    supabase
      .rpc('get_invite_context', { p_token: token })
      .then(({ data, error: err }) => {
        if (err || !data || data.length === 0) {
          setMissing(true)
        } else {
          setCtx((data as InviteContext[])[0])
        }
        setLoading(false)
      })
  }, [token])

  function setReadingLarge(next: boolean) {
    setLargeText(next)
    try {
      localStorage.setItem(READING_SIZE_KEY, next ? '1' : '0')
    } catch {
      // ignore
    }
  }

  async function respond(action: 'approve' | 'decline' | 'request_adjust') {
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase.rpc('respond_to_invite', {
      p_token: token,
      p_action: action,
      p_note: action === 'request_adjust' ? note : null,
    })
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    const status = (data as { status: string } | null)?.status
    if (action === 'approve') setResult('approve')
    else if (action === 'decline') setResult('decline')
    else setResult('request_adjust')
    if (status)
      setCtx((c) => (c ? { ...c, citation_status: status as never } : c))
  }

  return (
    <div className="min-h-screen bg-paper px-4 py-8 text-ink sm:py-10">
      {!loading &&
        !missing &&
        ctx &&
        ctx.citation_status === 'pending' &&
        !result &&
        token && (
          <EnvelopeIntro
            key={token}
            storageKey={`memorias:envelope:cite:${token}`}
            senderName={ctx.author_name || 'Alguém'}
            recipientName={ctx.citation_name}
            headline={`“${ctx.story_title}”`}
            caption="Uma carta com uma memória chegou para você…"
          />
        )}
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2"
          >
            <WaxSeal size={42} />
            <span className="font-serif text-3xl font-semibold">Memórias</span>
          </Link>
          <p className="mt-1 font-sans text-sm text-ink-soft">
            Você foi convidado(a) a participar de uma história.
          </p>
        </div>

        {loading ? (
          <p className="text-center font-sans text-sm text-ink-soft">
            Carregando convite…
          </p>
        ) : missing || !ctx ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
            <Shield className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
            <p className="font-medium">Convite inválido ou expirado.</p>
            <p className="mt-1 font-sans text-sm text-ink-soft">
              Os convites expiram em {INVITE_DAYS} dias. Peça um novo link ao
              autor.
            </p>
          </div>
        ) : result ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10"
          >
            {result === 'approve' && (
              <>
                <Check className="mx-auto mb-3 h-8 w-8 text-sage-ink" />
                <p className="font-medium">Obrigado por aprovar!</p>
                <p className="mt-1 font-sans text-sm text-ink-soft">
                  Seu nome agora aparece no relato.
                </p>
                <Link to={`/relato/${ctx.story_id}`} className="mt-5 inline-block">
                  <Button type="button">Ler relato e contar minha versão</Button>
                </Link>
              </>
            )}
            {result === 'decline' && (
              <>
                <X className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
                <p className="font-medium">Resposta registrada.</p>
                <p className="mt-1 font-sans text-sm text-ink-soft">
                  Sua decisão foi enviada ao autor.
                </p>
              </>
            )}
            {result === 'request_adjust' && (
              <>
                <MessageSquare className="mx-auto mb-3 h-8 w-8 text-brand-ink" />
                <p className="font-medium">Pedido de ajuste enviado.</p>
                <p className="mt-1 font-sans text-sm text-ink-soft">
                  O autor receberá sua mensagem em particular.
                </p>
              </>
            )}
          </div>
        ) : ctx.citation_status === 'approved' ? (
          <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
            <Check className="mx-auto mb-3 h-8 w-8 text-sage-ink" />
            <p className="font-medium">
              Você já aprovou sua participação nesta história.
            </p>
            <p className="mt-1 font-sans text-sm text-ink-soft">
              Seu nome já aparece no relato e você pode adicionar a sua versão.
            </p>
            <Link to={`/relato/${ctx.story_id}`} className="mt-5 inline-block">
              <Button type="button">Ler relato e contar minha versão</Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_3px_rgba(30,36,43,0.04)]">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">
                    {CATEGORY_LABELS[ctx.story_category]}
                  </Badge>
                  {ctx.story_era && <Badge>{ctx.story_era}</Badge>}
                </div>
                <div
                  role="group"
                  aria-label="Tamanho da letra para leitura"
                  className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-paper"
                >
                  <button
                    type="button"
                    aria-pressed={!largeText}
                    onClick={() => setReadingLarge(false)}
                    className={`min-h-11 min-w-11 px-3 font-sans text-xs font-semibold ${
                      !largeText
                        ? 'bg-brand-soft text-brand-ink'
                        : 'text-ink-soft hover:text-ink'
                    }`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    aria-pressed={largeText}
                    onClick={() => setReadingLarge(true)}
                    className={`min-h-11 min-w-11 border-l border-line px-3 font-sans text-sm font-semibold ${
                      largeText
                        ? 'bg-brand-soft text-brand-ink'
                        : 'text-ink-soft hover:text-ink'
                    }`}
                  >
                    A+
                  </button>
                </div>
              </div>
              <h1 className="font-serif text-2xl font-semibold leading-tight">
                {ctx.story_title}
              </h1>
              <p className="mt-1 font-sans text-sm text-ink-soft">
                Escrito por {ctx.author_name}
              </p>
            </div>

            <div
              className={`prose-reading px-5 py-6 sm:px-6 ${largeText ? 'prose-reading-lg' : ''}`}
            >
              {ctx.story_body}
            </div>

            <div className="border-t border-line bg-paper/50 px-5 py-6 sm:px-6">
              <p className="mb-3 font-sans text-sm font-medium leading-relaxed">
                Você foi citado(a) como{' '}
                <span className="font-semibold text-brand-ink">
                  {ctx.citation_name}
                </span>
                . O autor pediu sua confirmação antes de publicar seu nome.
              </p>

              <div className="mb-4 flex items-center gap-2 font-sans text-sm text-ink-soft">
                <Clock className="h-4 w-4 shrink-0" />
                <span>Resposta até {formatDate(ctx.citation_expires_at)}</span>
              </div>

              {error && (
                <p
                  role="alert"
                  className="mb-3 rounded-lg bg-red-50 px-3.5 py-2.5 font-sans text-sm text-red-700"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                {user ? (
                  <Button
                    type="button"
                    onClick={() => respond('approve')}
                    disabled={busy}
                  >
                    <Check className="h-4 w-4" /> Aprovar meu nome
                  </Button>
                ) : (
                  <Link
                    to={`/entrar?next=/convite/${token}`}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    <Check className="h-4 w-4" /> Aprovar (entrar)
                  </Link>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => respond('decline')}
                  disabled={busy}
                >
                  <X className="h-4 w-4" /> Recusar
                </Button>
              </div>
              <p className="mt-2 font-sans text-xs text-ink-soft">
                Recusar preserva a história mantendo seu nome anônimo.
              </p>

              {!asking ? (
                <button
                  type="button"
                  onClick={() => setAsking(true)}
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg px-2 font-sans text-sm font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  Solicitar um ajuste no texto
                </button>
              ) : (
                <div className="mt-4 space-y-3">
                  <Field label="O que gostaria de ajustar?">
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={3}
                      className={inputClass}
                      placeholder="Explique ao autor o que gostaria de ajustar…"
                    />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => respond('request_adjust')}
                      disabled={busy || !note.trim()}
                    >
                      <MessageSquare className="h-4 w-4" /> Enviar pedido
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setAsking(false)}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
