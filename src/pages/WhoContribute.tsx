import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Feather, Shield } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { WhoInviteContext } from '../lib/types'
import { INVITE_DAYS } from '../lib/constants'
import { formatDate } from '../lib/dates'
import { whoInviteMessage } from '../lib/whoShare'
import { Button, inputClass } from '../components/ui'
import { WaxSealMark } from '../components/WaxSealMark'

const RELATIONSHIPS = ['Amigo(a)', 'Família', 'Companheiro(a)', 'Colega de trabalho']

const PROMPTS = [
  'Como vocês se conheceram?',
  'Um momento marcante que viveram juntos.',
  'O que essa pessoa te ensinou?',
  'Uma característica que você admira nela.',
  'Uma história engraçada que vocês contam até hoje.',
  'Uma lembrança de infância ou juventude.',
]

export function WhoContribute() {
  const { token } = useParams<{ token: string }>()
  const [ctx, setCtx] = useState<WhoInviteContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [contextNote, setContextNote] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const relationshipRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!token) return
    supabase
      .rpc('get_who_invite_context', { p_token: token })
      .then(({ data, error: err }) => {
        if (err || !data || data.length === 0) setMissing(true)
        else setCtx((data as WhoInviteContext[])[0])
        setLoading(false)
      })
  }, [token])

  async function submit() {
    if (!token) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('submit_who_contribution', {
      p_token: token,
      p_body: body.trim(),
      p_guest_name: guestName.trim() || null,
      p_relationship: relationship.trim() || null,
      p_context_note: contextNote.trim() || null,
    })
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    setDone(true)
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
            Compartilhe sua memória sobre alguém.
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
        ) : done ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center">
            <Check className="mx-auto mb-3 h-8 w-8 text-sage" />
            <p className="font-medium">Memória enviada!</p>
            <p className="mt-1 text-sm text-ink-soft">
              {ctx.owner_name} receberá a sua memória com carinho. Obrigado por
              fazer parte dessa história.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="border-b border-line px-6 py-4">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-brand">
                Convite de {ctx.owner_name}
              </p>
              <p className="whitespace-pre-wrap text-ink">
                {whoInviteMessage({
                  tone: ctx.tone,
                  guestName: ctx.guest_name,
                  custom: ctx.message,
                })}
              </p>
              <p className="mt-2 text-sm text-ink-soft">
                Responda até {formatDate(ctx.expires_at)} · não precisa criar conta.
              </p>
            </div>

            <div className="px-6 py-6">
              <label className="mb-1 block text-sm font-medium text-ink">
                Seu nome (opcional)
              </label>
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className={inputClass}
                placeholder="Como você quer ser identificado(a)"
              />

              <div className="mt-4">
                <span className="mb-1 block text-sm font-medium text-ink">
                  Vínculo com {ctx.owner_name}
                </span>
                <div className="mb-2 flex flex-wrap gap-2">
                  {RELATIONSHIPS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRelationship(r)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        relationship === r
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-line bg-paper text-ink-soft hover:bg-brand-soft hover:text-brand'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setRelationship('')
                      relationshipRef.current?.focus()
                    }}
                    className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-soft transition-colors hover:bg-brand-soft hover:text-brand"
                  >
                    Outro / livre
                  </button>
                </div>
                <input
                  ref={relationshipRef}
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: Irmão, Ex-chefe, Amigo de infância…"
                />
              </div>

              <div className="mt-4">
                <span className="mb-1 block text-sm font-medium text-ink">
                  Onde ou quando vocês conviveram? (opcional)
                </span>
                <input
                  value={contextNote}
                  onChange={(e) => setContextNote(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: No trabalho, na infância, na faculdade…"
                />
              </div>

              <div className="mt-4">
                <span className="mb-1 block text-sm font-medium text-ink">
                  Sua memória
                </span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={8}
                  maxLength={15000}
                  className={inputClass}
                  placeholder="Escreva, do seu jeito, uma lembrança sobre essa pessoa ou sobre o que viveram juntos…"
                />
              </div>

              <p className="mt-2 mb-2 text-xs text-ink-soft">
                Sem saber por onde começar? Toque em uma ideia:
              </p>
              <div className="mb-4 flex flex-wrap gap-2">
                {PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setBody((b) => (b ? `${b}\n${p} ` : `${p} `))
                    }
                    className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-soft transition-colors hover:bg-brand-soft hover:text-brand"
                  >
                    {p}
                  </button>
                ))}
              </div>

              {error && (
                <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              )}

              <Button onClick={submit} disabled={busy || !body.trim()}>
                <Feather className="h-4 w-4" />
                {busy ? 'Enviando…' : 'Enviar minha memória'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
