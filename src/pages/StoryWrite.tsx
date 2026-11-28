import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Copy, Mail, MessageCircle, Plus, Send, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  CategoryId,
  ContactChannel,
  DeclineAction,
  StoryCitation,
  Visibility,
} from '../lib/types'
import {
  CATEGORIES,
  MAX_BODY_LENGTH,
  VISIBILITIES,
  FREEZE_DAYS,
} from '../lib/constants'
import { daysUntil, formatDate, plural } from '../lib/dates'
import { Button, Badge, Field, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { copyText, inviteUrl, sendInviteEmail, whatsappInviteLink } from '../lib/share'

interface CitationDraft {
  name: string
  anonymized_label: string
  is_deceased: boolean
  contact_name: string
  contact_email: string
  contact_channel: ContactChannel
  decline_action: DeclineAction
  no_contact_available: boolean
}

const emptyCitation = (): CitationDraft => ({
  name: '',
  anonymized_label: 'uma pessoa próxima',
  is_deceased: false,
  contact_name: '',
  contact_email: '',
  contact_channel: 'whatsapp',
  decline_action: 'anonymize',
  no_contact_available: false,
})

export function StoryWrite() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const isEdit = Boolean(id)

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [category, setCategory] = useState<CategoryId>('reflexoes_cartas')
  const [era, setEra] = useState('')
  const [visibility, setVisibility] = useState<Visibility>('public')
  const [drafts, setDrafts] = useState<CitationDraft[]>([])
  const [existing, setExisting] = useState<StoryCitation[]>([])
  const [lockedAt, setLockedAt] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(isEdit)

  useEffect(() => {
    if (!isEdit || !id) return
    let cancelled = false
    Promise.all([
      supabase.from('stories').select('*').eq('id', id).single(),
      supabase.from('story_citations').select('*').eq('story_id', id).order('created_at', { ascending: true }),
    ]).then(([sRes, cRes]) => {
      if (cancelled) return
      if (sRes.data) {
        const s = sRes.data
        setTitle(s.title)
        setBody(s.body)
        setCategory(s.category)
        setEra(s.era)
        setVisibility(s.visibility)
        setLockedAt(s.locked_at)
      }
      setExisting((cRes.data as StoryCitation[]) ?? [])
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  if (!user) {
    return (
      <div className="rounded-lg border border-line bg-surface p-10 text-center">
        <p className="text-ink">Entre para escrever suas memórias.</p>
        <Link to="/entrar" className="mt-3 inline-block text-sm text-brand">
          Entrar / criar conta
        </Link>
      </div>
    )
  }

  function updateDraft(i: number, patch: Partial<CitationDraft>) {
    setDrafts((d) => d.map((draft, idx) => (idx === i ? { ...draft, ...patch } : draft)))
  }

  function addDraft() {
    setDrafts((d) => [...d, emptyCitation()])
  }

  function removeDraft(i: number) {
    setDrafts((d) => d.filter((_, idx) => idx !== i))
  }

  async function save() {
    if (!user) return
    if (!title.trim() || !body.trim()) {
      setError('Preencha ao menos título e texto.')
      return
    }
    setSaving(true)
    setError('')

    const payload = {
      title: title.trim(),
      body: body.trim(),
      category,
      era: era.trim(),
      visibility,
      author_id: user.id,
    }

    let storyId = id ?? null

    if (isEdit && id) {
      const { error: err } = await supabase
        .from('stories')
        .update(payload)
        .eq('id', id)
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      storyId = id
    } else {
      const { data, error: err } = await supabase.from('stories').insert(payload).select().single()
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      storyId = data.id
    }

    const citations = drafts.filter((d) => d.name.trim())
    if (citations.length > 0 && storyId) {
      const rows = citations.map((d) => ({
        story_id: storyId!,
        name: d.name.trim(),
        anonymized_label: d.anonymized_label.trim() || 'uma pessoa próxima',
        is_deceased: d.is_deceased,
        contact_name: d.contact_name.trim() || null,
        contact_email: d.contact_email.trim() || null,
        contact_channel: d.contact_channel,
        decline_action: d.decline_action,
        no_contact_available: d.no_contact_available,
        status: d.no_contact_available ? 'anonymized' : 'pending',
      }))
      const { data: inserted, error: err } = await supabase
        .from('story_citations')
        .insert(rows)
        .select()
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      const authorName = profile?.display_name || user.email || ''
      for (const row of inserted ?? []) {
        if (row.contact_channel !== 'email' || !row.contact_email) continue
        await sendInviteEmail({
          to: row.contact_email,
          citedName: row.name,
          token: row.invite_token,
          storyTitle: title.trim(),
          authorName,
        })
      }
    }

    setSaving(false)
    navigate(isEdit && id ? `/relato/${id}` : `/relato/${storyId}/editar`)
  }

  if (loading) return <p className="text-ink-soft">Carregando…</p>

  const frozen = lockedAt !== null && (daysUntil(lockedAt) ?? 0) <= 0

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl font-semibold">
          {isEdit ? 'Editar relato' : 'Novo relato'}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          Você pode editar o texto livremente por {FREEZE_DAYS} dias após a
          publicação. Depois, o texto original é congelado e só é possível
          adicionar notas.
        </p>
        {frozen && (
          <p className="mt-2 text-sm font-medium text-brand">
            Este relato já foi congelado em {formatDate(lockedAt)}. O texto
            original não pode mais ser alterado.
          </p>
        )}
      </header>

      <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
        <Field label="Título">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={frozen}
            className={inputClass}
            placeholder="Um título que resuma esta memória"
          />
        </Field>

        <Field label="Texto" hint={`${body.length.toLocaleString('pt-BR')} / ${MAX_BODY_LENGTH.toLocaleString('pt-BR')} caracteres`}>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={12}
            maxLength={MAX_BODY_LENGTH}
            disabled={frozen}
            className={inputClass}
            placeholder="Escreva a história do jeito que você se lembra…"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoria">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryId)}
              className={inputClass}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Época / ano aproximado">
            <input
              value={era}
              onChange={(e) => setEra(e.target.value)}
              className={inputClass}
              placeholder="Ex.: Anos 90, 2014, Infância…"
            />
          </Field>
        </div>

        <Field label="Privacidade">
          <div className="space-y-2">
            {VISIBILITIES.map((v) => (
              <label
                key={v.id}
                className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                  visibility === v.id
                    ? 'border-brand bg-brand-soft/50'
                    : 'border-line bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === v.id}
                  onChange={() => setVisibility(v.id)}
                  className="mt-1 accent-brand"
                />
                <span>
                  <span className="block text-sm font-medium">{v.label}</span>
                  <span className="block text-xs text-ink-soft">{v.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </Field>
      </div>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold">Pessoas citadas</h2>
            <p className="text-sm text-ink-soft">
              Quem aparece nesta história pode aprovar, recusar ou pedir ajuste
              em até {plural(14, 'dia')}.
            </p>
          </div>
          <Button variant="secondary" onClick={addDraft}>
            <Plus className="h-4 w-4" /> Adicionar citado
          </Button>
        </div>

        {existing.length > 0 && (
          <ul className="mb-4 space-y-2">
            {existing.map((c) => (
              <ExistingCitation
                key={c.id}
                citation={c}
                storyTitle={title}
                authorName={profile?.display_name || user.email || ''}
              />
            ))}
          </ul>
        )}

        {drafts.length === 0 && existing.length === 0 && (
          <p className="rounded-md border border-dashed border-line p-4 text-sm text-ink-soft">
            Nenhuma pessoa citada. Adicione quem participou desta história para
            que possa confirmar como quer ser lembrado(a).
          </p>
        )}

        {drafts.map((d, i) => (
          <CitationForm
            key={i}
            draft={d}
            onChange={(patch) => updateDraft(i, patch)}
            onRemove={() => removeDraft(i)}
          />
        ))}
      </section>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={saving}>
          <Send className="h-4 w-4" />
          {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Publicar relato'}
        </Button>
        <Link to={id ? `/relato/${id}` : '/'} className="text-sm text-ink-soft hover:text-ink">
          Cancelar
        </Link>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </div>
  )
}

function CitationForm({
  draft: d,
  onChange,
  onRemove,
}: {
  draft: CitationDraft
  onChange: (patch: Partial<CitationDraft>) => void
  onRemove: () => void
}) {
  return (
    <div className="mb-4 rounded-lg border border-line bg-paper/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-medium text-ink">
          {d.name.trim() || 'Novo citado'}
        </span>
        <button
          onClick={onRemove}
          className="text-ink-soft hover:text-red-700"
          title="Remover"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome">
          <input
            value={d.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className={inputClass}
            placeholder="Nome da pessoa"
          />
        </Field>
        <Field label="Texto anônimo (se o nome for ocultado)">
          <input
            value={d.anonymized_label}
            onChange={(e) => onChange({ anonymized_label: e.target.value })}
            className={inputClass}
            placeholder="Ex.: um amigo da época"
          />
        </Field>
      </div>

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={d.is_deceased}
          onChange={(e) => onChange({ is_deceased: e.target.checked })}
          className="accent-brand"
        />
        Pessoa falecida
      </label>

      {d.is_deceased ? (
        <div className="mt-3 space-y-3">
          <Field label="Contato de um familiar ou pessoa próxima (para validar)">
            <input
              value={d.contact_name}
              onChange={(e) => onChange({ contact_name: e.target.value })}
              className={inputClass}
              placeholder="Nome do familiar"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={d.no_contact_available}
              onChange={(e) => onChange({ no_contact_available: e.target.checked })}
              className="accent-brand"
            />
            Sem contato próximo disponível (publica já com nome anonimizado)
          </label>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <Field label="Como enviar o convite">
            <select
              value={d.contact_channel}
              onChange={(e) => onChange({ contact_channel: e.target.value as ContactChannel })}
              className={inputClass}
            >
              <option value="whatsapp">WhatsApp (link)</option>
              <option value="email">E-mail</option>
              <option value="copy">Copiar link</option>
            </select>
          </Field>
          {d.contact_channel === 'email' && (
            <Field label="E-mail da pessoa">
              <input
                type="email"
                value={d.contact_email}
                onChange={(e) => onChange({ contact_email: e.target.value })}
                className={inputClass}
                placeholder="email@exemplo.com"
              />
            </Field>
          )}
          <Field label="Se a pessoa recusar" hint="Define o que acontece com o nome dela.">
            <select
              value={d.decline_action}
              onChange={(e) => onChange({ decline_action: e.target.value as DeclineAction })}
              className={inputClass}
            >
              <option value="anonymize">Anonimizar o nome</option>
              <option value="return_for_review">Devolver para revisão</option>
            </select>
          </Field>
        </div>
      )}
    </div>
  )
}

function ExistingCitation({
  citation: c,
  storyTitle,
  authorName,
}: {
  citation: StoryCitation
  storyTitle: string
  authorName: string
}) {
  const [copied, setCopied] = useState(false)
  const [mailState, setMailState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const pending = c.status === 'pending'
  const left = daysUntil(c.expires_at)

  async function sendEmail() {
    if (!c.contact_email) return
    setMailState('sending')
    const ok = await sendInviteEmail({
      to: c.contact_email,
      citedName: c.name,
      token: c.invite_token,
      storyTitle,
      authorName,
    })
    setMailState(ok ? 'sent' : 'error')
    setTimeout(() => setMailState('idle'), 3000)
  }

  return (
    <li className="rounded-lg border border-line bg-paper/50 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-medium">{c.name}</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {c.status === 'approved' && <Badge tone="sage">Aprovado</Badge>}
            {c.status === 'pending' && (
              <Badge tone="warn">
                {left !== null && left > 0
                  ? `Aguardando — ${left} ${plural(left, 'dia')} restantes`
                  : 'Expirado'}
              </Badge>
            )}
            {c.status === 'declined' && (
              <Badge>
                {c.decline_action === 'return_for_review'
                  ? 'Pendente de revisão'
                  : 'Anonimizado'}
              </Badge>
            )}
            {(c.status === 'anonymized' || c.status === 'expired_anonymized') && (
              <Badge>Anonimizado</Badge>
            )}
          </div>
        </div>

        {pending && left !== null && left > 0 && (
          <div className="flex gap-2">
            <a
              href={whatsappInviteLink(c.name, c.invite_token)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sage/90"
            >
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </a>
            <button
              onClick={sendEmail}
              disabled={mailState === 'sending'}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50"
            >
              <Mail className="h-3.5 w-3.5" />{' '}
              {mailState === 'sending'
                ? 'Enviando…'
                : mailState === 'sent'
                  ? 'Enviado!'
                  : mailState === 'error'
                    ? 'Falhou'
                    : 'E-mail'}
            </button>
            <button
              onClick={async () => {
                await copyText(inviteUrl(c.invite_token))
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              }}
              className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-paper"
            >
              <Copy className="h-3.5 w-3.5" /> {copied ? 'Copiado!' : 'Copiar link'}
            </button>
          </div>
        )}
      </div>
    </li>
  )
}
