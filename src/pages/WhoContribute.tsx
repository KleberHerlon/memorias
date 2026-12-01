import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Feather, Shield } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { WhoInviteContext } from '../lib/types'
import { INVITE_DAYS, MAX_BODY_LENGTH } from '../lib/constants'
import { formatDate } from '../lib/dates'
import { whoInviteMessage } from '../lib/whoShare'
import { Button, Field, inputClass } from '../components/ui'
import { EnvelopeIntro } from '../components/EnvelopeIntro'
import { WaxSeal } from '../components/WaxSeal'

const RELATIONSHIPS = [
  'Amigo(a)',
  'Família',
  'Companheiro(a)',
  'Colega de trabalho',
]

const PROMPTS = [
  'Como vocês se conheceram?',
  'Um momento marcante que viveram juntos.',
  'O que essa pessoa te ensinou?',
  'Uma característica que você admira nela.',
  'Uma história engraçada que vocês contam até hoje.',
  'Uma lembrança de infância ou juventude.',
]

interface WhoLocalDraft {
  guestName: string
  relationship: string
  contextNote: string
  body: string
}

function readWhoDraft(key: string): WhoLocalDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as WhoLocalDraft
  } catch {
    return null
  }
}

export function WhoContribute() {
  const { token } = useParams<{ token: string }>()
  const draftKey = token ? `memorias:who-draft:${token}` : ''
  const [initialDraft] = useState<WhoLocalDraft | null>(() =>
    draftKey ? readWhoDraft(draftKey) : null,
  )

  const [ctx, setCtx] = useState<WhoInviteContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [guestName, setGuestName] = useState(() => initialDraft?.guestName ?? '')
  const [relationship, setRelationship] = useState(
    () => initialDraft?.relationship ?? '',
  )
  const [contextNote, setContextNote] = useState(
    () => initialDraft?.contextNote ?? '',
  )
  const [body, setBody] = useState(() => initialDraft?.body ?? '')
  const [draftSaved, setDraftSaved] = useState(Boolean(initialDraft?.body))
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const relationshipRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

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

  useEffect(() => {
    if (!draftKey || done) return
    const timer = window.setTimeout(() => {
      const hasContent =
        guestName.trim() !== '' ||
        relationship.trim() !== '' ||
        contextNote.trim() !== '' ||
        body.trim() !== ''
      try {
        if (!hasContent) {
          localStorage.removeItem(draftKey)
          setDraftSaved(false)
          return
        }
        localStorage.setItem(
          draftKey,
          JSON.stringify({ guestName, relationship, contextNote, body }),
        )
        setDraftSaved(true)
      } catch {
        // ignore storage failure
      }
    }, 800)
    return () => window.clearTimeout(timer)
  }, [draftKey, done, guestName, relationship, contextNote, body])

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
    if (draftKey) {
      try {
        localStorage.removeItem(draftKey)
      } catch {
        // ignore
      }
    }
    setDone(true)
  }

  return (
    <div className="min-h-screen bg-paper px-4 py-8 text-ink sm:py-10">
      {!loading && !missing && ctx && !done && !draftSaved && token && (
        <EnvelopeIntro
          key={token}
          storageKey={`memorias:envelope:who:${token}`}
          senderName={ctx.owner_name || 'Alguém'}
          recipientName={ctx.guest_name}
          headline={
            ctx.message.trim()
              ? `“${ctx.message.trim()}”`
              : 'Compartilhe uma lembrança que vivemos juntos.'
          }
          caption="Um convite de memória chegou para você…"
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
          <p className="mx-auto mt-2 max-w-md font-serif text-base italic leading-relaxed text-ink-soft">
            “A nossa história está espalhada na memória de muita gente. Aqui é o
            lugar de juntar cada pedaço.”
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
        ) : done ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10"
          >
            <Check className="mx-auto mb-3 h-8 w-8 text-sage-ink" />
            <p className="font-medium">Memória enviada!</p>
            <p className="mt-1 font-sans text-sm text-ink-soft">
              {ctx.owner_name} receberá a sua memória com carinho. Obrigado por
              fazer parte dessa história.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setGuestName('')
                setRelationship('')
                setContextNote('')
                setBody('')
                setDraftSaved(false)
                setError('')
                setDone(false)
              }}
              className="mt-5"
            >
              <Feather className="h-4 w-4" /> Enviar outra memória
            </Button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_1px_3px_rgba(30,36,43,0.04)]">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <p className="mb-1.5 font-sans text-xs font-semibold uppercase tracking-wide text-brand-ink">
                Convite de {ctx.owner_name}
              </p>
              <p className="whitespace-pre-wrap leading-relaxed text-ink">
                {whoInviteMessage({
                  tone: ctx.tone,
                  guestName: ctx.guest_name,
                  custom: ctx.message,
                })}
              </p>
              <p className="mt-2.5 font-sans text-xs text-ink-soft">
                Responda até {formatDate(ctx.expires_at)} · não precisa criar
                conta.
              </p>
            </div>

            <div className="space-y-4 px-5 py-6 sm:px-6">
              <Field label="Seu nome (opcional)">
                <input
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className={inputClass}
                  placeholder="Como você quer ser identificado(a)"
                />
              </Field>

              <div>
                <p className="mb-1.5 font-sans text-sm font-medium text-ink">
                  Vínculo com {ctx.owner_name}
                </p>
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {RELATIONSHIPS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRelationship(r)}
                      className={`inline-flex min-h-11 items-center rounded-full border px-3.5 py-2 font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                        relationship === r
                          ? 'border-brand bg-brand-soft text-brand-ink'
                          : 'border-line bg-paper text-ink-soft hover:bg-brand-soft/60 hover:text-brand-ink'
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
                    className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-3.5 py-2 font-sans text-sm text-ink-soft transition-colors hover:bg-brand-soft/60 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    Outro / livre
                  </button>
                </div>
                <Field label="Ou descreva o vínculo">
                  <input
                    ref={relationshipRef}
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    className={inputClass}
                    placeholder="Ex.: Irmão, Ex-chefe, Amigo de infância…"
                  />
                </Field>
              </div>

              <Field label="Onde ou quando vocês conviveram? (opcional)">
                <input
                  value={contextNote}
                  onChange={(e) => setContextNote(e.target.value)}
                  className={inputClass}
                  placeholder="Ex.: No trabalho, na infância, na faculdade…"
                />
              </Field>

              <Field
                label="Sua memória"
                hint={
                  draftSaved
                    ? `Rascunho salvo neste aparelho · ${body.length.toLocaleString('pt-BR')} / ${MAX_BODY_LENGTH.toLocaleString('pt-BR')}`
                    : `${body.length.toLocaleString('pt-BR')} / ${MAX_BODY_LENGTH.toLocaleString('pt-BR')} caracteres`
                }
              >
                <textarea
                  ref={bodyRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={8}
                  maxLength={MAX_BODY_LENGTH}
                  className={`${inputClass} min-h-[200px] font-serif leading-relaxed`}
                  placeholder="Escreva, do seu jeito, uma lembrança sobre essa pessoa ou sobre o que viveram juntos…"
                />
              </Field>

              <div>
                <p className="mb-2 font-sans text-xs text-ink-soft">
                  Sem saber por onde começar? Toque em uma ideia:
                </p>
                <div className="flex flex-wrap gap-2">
                  {PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setBody((b) => (b ? `${b}\n${p} ` : `${p} `))
                        requestAnimationFrame(() => bodyRef.current?.focus())
                      }}
                      className="min-h-11 rounded-full border border-line bg-paper px-3.5 py-2 text-left font-sans text-xs leading-snug text-ink-soft transition-colors hover:border-brand/40 hover:bg-brand-soft/60 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 px-3.5 py-2.5 font-sans text-sm text-red-700"
                >
                  {error}
                </p>
              )}

              <Button
                type="button"
                onClick={submit}
                disabled={busy || !body.trim()}
                className="w-full sm:w-auto"
              >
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
