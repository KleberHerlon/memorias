import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Clock, MessageSquare, Shield, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { InviteContext } from '../lib/types'
import { CATEGORY_LABELS, INVITE_DAYS } from '../lib/constants'
import { formatDate } from '../lib/dates'
import { Button, inputClass } from '../components/ui'
import { WaxSealMark } from '../components/WaxSealMark'
import { useAuth } from '../context/AuthContext'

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
    if (status) setCtx((c) => (c ? { ...c, citation_status: status as never } : c))
  }

  return (
    <div className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <Link to="/" className="inline-flex items-center justify-center gap-2">
            <WaxSealMark size={30} className="shrink-0" />
            <span className="font-serif text-3xl font-semibold">Memórias</span>
          </Link>
          <p className="mt-1 text-sm text-ink-soft">
            Você foi convidado(a) a participar de uma história.
          </p>
        </div>

        {loading ? (
          <p className="text-center text-ink-soft">Carregando convite…</p>
        ) : missing || !ctx ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center">
            <Shield className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
            <p className="font-medium">Convite inválido ou expirado.</p>
            <p className="mt-1 text-sm text-ink-soft">
              Os convites expiram em {INVITE_DAYS} dias. Peça um novo link ao autor.
            </p>
          </div>
        ) : result ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center">
            {result === 'approve' && (
              <>
                <Check className="mx-auto mb-3 h-8 w-8 text-sage" />
                <p className="font-medium">Obrigado por aprovar!</p>
                <p className="mt-1 text-sm text-ink-soft">
                  Seu nome agora aparece no relato.
                </p>
              </>
            )}
            {result === 'decline' && (
              <>
                <X className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
                <p className="font-medium">Resposta registrada.</p>
                <p className="mt-1 text-sm text-ink-soft">
                  Sua decisão foi enviada ao autor.
                </p>
              </>
            )}
            {result === 'request_adjust' && (
              <>
                <MessageSquare className="mx-auto mb-3 h-8 w-8 text-brand" />
                <p className="font-medium">Pedido de ajuste enviado.</p>
                <p className="mt-1 text-sm text-ink-soft">
                  O autor receberá sua mensagem em particular.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-6 py-4">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-medium text-brand">
                  {CATEGORY_LABELS[ctx.story_category]}
                </span>
                {ctx.story_era && (
                  <span className="rounded-full bg-paper px-2.5 py-0.5 font-medium text-ink-soft">
                    {ctx.story_era}
                  </span>
                )}
              </div>
              <h1 className="font-serif text-2xl font-semibold leading-tight">
                {ctx.story_title}
              </h1>
              <p className="mt-1 text-sm text-ink-soft">
                Escrito por {ctx.author_name}
              </p>
            </div>

            <div className="prose-reading px-6 py-6">{ctx.story_body}</div>

            <div className="border-t border-line bg-paper/50 px-6 py-6">
              <p className="mb-4 text-sm font-medium">
                Você foi citado(a) como{' '}
                <span className="font-semibold text-brand">{ctx.citation_name}</span>.
                O autor pediu sua confirmação antes de publicar seu nome.
              </p>

              <div className="mb-4 flex items-center gap-2 text-sm text-ink-soft">
                <Clock className="h-4 w-4" />
                Resposta até {formatDate(ctx.citation_expires_at)}
              </div>

              {error && (
                <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                {user ? (
                  <Button onClick={() => respond('approve')} disabled={busy}>
                    <Check className="h-4 w-4" /> Aprovar meu nome
                  </Button>
                ) : (
                  <Link
                    to={`/entrar?next=/convite/${token}`}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand/90"
                  >
                    <Check className="h-4 w-4" /> Aprovar (entrar)
                  </Link>
                )}
                <Button variant="secondary" onClick={() => respond('decline')} disabled={busy}>
                  <X className="h-4 w-4" /> Recusar
                </Button>
              </div>

              {!asking ? (
                <button
                  onClick={() => setAsking(true)}
                  className="mt-3 text-sm font-medium text-brand hover:underline"
                >
                  Solicitar um ajuste no texto
                </button>
              ) : (
                <div className="mt-4">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    className={inputClass}
                    placeholder="Explique ao autor o que gostaria de ajustar…"
                  />
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => respond('request_adjust')}
                      disabled={busy || !note.trim()}
                    >
                      <MessageSquare className="h-4 w-4" /> Enviar pedido
                    </Button>
                    <Button variant="ghost" onClick={() => setAsking(false)}>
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
