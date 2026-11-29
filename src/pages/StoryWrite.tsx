import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Plus, Send, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { CategoryId, StoryCitation, Visibility } from '../lib/types'
import {
  CATEGORIES,
  FREEZE_DAYS,
  INVITE_DAYS,
  MAX_BODY_LENGTH,
  VISIBILITIES,
} from '../lib/constants'
import {
  canAddDirectCitations,
  daysUntil,
  formatDate,
  plural,
} from '../lib/dates'
import {
  Badge,
  Button,
  Field,
  VisibilityIcon,
  inputClass,
} from '../components/ui'
import { CitationForm, emptyCitation } from '../components/CitationForm'
import type { CitationDraft } from '../components/CitationForm'
import { CitationShareButtons } from '../components/CitationShare'
import { useAuth } from '../context/AuthContext'
import { sendInviteEmail } from '../lib/share'

const CATEGORY_PROMPTS: Record<CategoryId, string[]> = {
  raizes_familia: [
    'Qual era o cheiro ou o som da casa onde você cresceu?',
    'Que ensinamento de um familiar você carrega até hoje?',
    'Como eram os encontros de domingo ou datas especiais?',
  ],
  trabalho_oficio: [
    'Qual foi o primeiro trabalho que te ensinou responsabilidade?',
    'Quem acreditou no seu ofício quando você estava começando?',
    'Qual conquista ou aprendizado deu mais orgulho na caminhada?',
  ],
  viradas_vida: [
    'O que mudou sua forma de enxergar o mundo nesse momento?',
    'Qual decisão difícil acabou abrindo um novo caminho?',
    'Quem esteve ao seu lado quando tudo parecia incerto?',
  ],
  amizades_encontros: [
    'Como vocês se conheceram e por que a amizade ficou?',
    'Qual história vocês sempre relembram quando se encontram?',
    'O que um encontro inesperado trouxe para a sua vida?',
  ],
  reflexoes_cartas: [
    'O que você gostaria que sua família soubesse sobre esse tempo?',
    'Que conselho você daria ao seu eu de dez anos atrás?',
    'Pelo que você sente mais gratidão ao olhar para trás hoje?',
  ],
  outro_cotidiano: [
    'Qual pequeno hábito ou lugar comum te trazia paz?',
    'Que cena simples de um dia comum ainda vive clara na memória?',
    'Qual objeto, música ou comida te leva de volta a essa época?',
  ],
}

interface LocalStoryDraft {
  title: string
  body: string
  category: CategoryId
  era: string
  visibility: Visibility
  savedAt: string
}

function readLocalDraft(key: string): LocalStoryDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as LocalStoryDraft
  } catch {
    return null
  }
}

export function StoryWrite() {
  const { id } = useParams<{ id: string }>()
  const { user, loading: authLoading } = useAuth()

  if (authLoading) {
    return <p className="font-sans text-sm text-ink-soft">Carregando…</p>
  }

  if (!user) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
        <p className="text-ink">Entre para escrever suas memórias.</p>
        <Link
          to="/entrar"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline"
        >
          Entrar / criar conta
        </Link>
      </div>
    )
  }

  return (
    <StoryWriteInner
      key={`${user.id}:${id ?? 'new'}`}
      storyId={id}
      userId={user.id}
      userEmail={user.email ?? ''}
    />
  )
}

function StoryWriteInner({
  storyId: id,
  userId,
  userEmail,
}: {
  storyId: string | undefined
  userId: string
  userEmail: string
}) {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const isEdit = Boolean(id)
  const draftKey = `memorias:story-draft:${userId}`
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const [initialDraft] = useState<LocalStoryDraft | null>(() =>
    isEdit ? null : readLocalDraft(draftKey),
  )

  const [title, setTitle] = useState(() => initialDraft?.title ?? '')
  const [body, setBody] = useState(() => initialDraft?.body ?? '')
  const [category, setCategory] = useState<CategoryId>(
    () => initialDraft?.category ?? 'reflexoes_cartas',
  )
  const [era, setEra] = useState(() => initialDraft?.era ?? '')
  const [visibility, setVisibility] = useState<Visibility>(
    () => initialDraft?.visibility ?? 'public',
  )
  const [draftSavedAt, setDraftSavedAt] = useState<string>(
    () => initialDraft?.savedAt ?? '',
  )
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
      supabase
        .from('story_citations')
        .select('*')
        .eq('story_id', id)
        .order('created_at', { ascending: true }),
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

  useEffect(() => {
    if (isEdit) return
    const timer = window.setTimeout(() => {
      const hasContent =
        title.trim() !== '' || body.trim() !== '' || era.trim() !== ''
      try {
        if (!hasContent) {
          localStorage.removeItem(draftKey)
          setDraftSavedAt('')
          return
        }
        const savedAt = new Intl.DateTimeFormat('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date())
        const payload: LocalStoryDraft = {
          title,
          body,
          category,
          era,
          visibility,
          savedAt,
        }
        localStorage.setItem(draftKey, JSON.stringify(payload))
        setDraftSavedAt(savedAt)
      } catch {
        // ignore storage failures
      }
    }, 800)
    return () => window.clearTimeout(timer)
  }, [isEdit, draftKey, title, body, category, era, visibility])

  const frozen = lockedAt !== null && (daysUntil(lockedAt) ?? 0) <= 0
  const canCite = canAddDirectCitations(lockedAt)
  const directCitations = existing.filter((c) => !c.layer_id)
  const prompts = CATEGORY_PROMPTS[category]

  function clearLocalDraft() {
    setTitle('')
    setBody('')
    setEra('')
    setCategory('reflexoes_cartas')
    setVisibility('public')
    setDraftSavedAt('')
    try {
      localStorage.removeItem(draftKey)
    } catch {
      // ignore
    }
  }

  function applyPrompt(prompt: string) {
    setBody((prev) => {
      const trimmed = prev.trimEnd()
      return trimmed ? `${trimmed}\n\n${prompt} ` : `${prompt} `
    })
    requestAnimationFrame(() => bodyRef.current?.focus())
  }

  function updateDraft(i: number, patch: Partial<CitationDraft>) {
    setDrafts((d) =>
      d.map((draft, idx) => (idx === i ? { ...draft, ...patch } : draft)),
    )
  }

  function addDraft() {
    if (!canCite) return
    setDrafts((d) => [...d, emptyCitation()])
  }

  function removeDraft(i: number) {
    setDrafts((d) => d.filter((_, idx) => idx !== i))
  }

  async function save() {
    if (!title.trim() || !body.trim()) {
      setError('Preencha ao menos título e texto.')
      return
    }
    const citations = drafts.filter((d) => d.name.trim())
    if (citations.length > 0 && !canCite) {
      setError(
        'Novas citações diretas só são permitidas nos primeiros 9 dias. Cite pessoas em uma Nota de Atualização.',
      )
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
      author_id: userId,
    }

    let targetStoryId = id ?? null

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
      targetStoryId = id
    } else {
      const { data, error: err } = await supabase
        .from('stories')
        .insert(payload)
        .select()
        .single()
      if (err) {
        setError(err.message)
        setSaving(false)
        return
      }
      targetStoryId = data.id
    }

    if (citations.length > 0 && targetStoryId) {
      const rows = citations.map((d) => ({
        story_id: targetStoryId!,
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
      const authorName = profile?.display_name || userEmail
      for (const row of inserted ?? []) {
        if (row.contact_channel !== 'email' || !row.contact_email) continue
        await sendInviteEmail({
          to: row.contact_email,
          citedName: row.name,
          token: row.invite_token,
          storyTitle: title.trim(),
          authorName,
          expiresAt: row.expires_at,
        })
      }
    }

    if (!isEdit) {
      try {
        localStorage.removeItem(draftKey)
      } catch {
        // ignore
      }
    }

    setSaving(false)
    navigate(`/relato/${targetStoryId}`)
  }

  if (loading) {
    return <p className="font-sans text-sm text-ink-soft">Carregando…</p>
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-serif text-2xl font-semibold">
            {isEdit ? 'Editar relato' : 'Novo relato'}
          </h1>
          {!isEdit && draftSavedAt && (
            <div className="flex items-center gap-2 font-sans text-xs text-ink-soft">
              <span aria-live="polite">
                Rascunho guardado neste aparelho · {draftSavedAt}
              </span>
              <button
                type="button"
                onClick={clearLocalDraft}
                className="inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-brand-ink hover:underline"
              >
                Limpar rascunho
              </button>
            </div>
          )}
        </div>
        <p className="mt-1 font-sans text-sm leading-relaxed text-ink-soft">
          Você pode editar o texto livremente por {FREEZE_DAYS} dias após a
          publicação. Depois, o texto original é congelado e só é possível
          adicionar notas.
        </p>
        {frozen && (
          <p className="mt-2 font-sans text-sm font-medium text-brand-ink">
            Este relato já foi congelado em {formatDate(lockedAt)}. O texto
            original não pode mais ser alterado.
          </p>
        )}
      </header>

      <div className="space-y-5 rounded-xl border border-line bg-surface p-5">
        <Field label="Título">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={frozen}
            className={`${inputClass} font-serif text-lg sm:text-xl`}
            placeholder="Um título que resuma esta memória"
          />
        </Field>

        <Field
          label="Texto"
          hint={`${body.length.toLocaleString('pt-BR')} / ${MAX_BODY_LENGTH.toLocaleString('pt-BR')} caracteres`}
        >
          <textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={12}
            maxLength={MAX_BODY_LENGTH}
            disabled={frozen}
            className={`${inputClass} min-h-[260px] font-serif leading-relaxed`}
            placeholder="Escreva a história do jeito que você se lembra…"
          />
        </Field>

        {!frozen && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 font-sans text-xs font-medium text-ink-soft">
              <Sparkles className="h-3.5 w-3.5 text-brand-ink" />
              Fagulhas de memória — toque para começar ou destravar uma ideia:
            </p>
            <div className="flex flex-wrap gap-2">
              {prompts.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPrompt(p)}
                  className="min-h-11 rounded-full border border-line bg-paper px-3.5 py-2 text-left font-sans text-xs leading-snug text-ink-soft transition-colors hover:border-brand/40 hover:bg-brand-soft/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}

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
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                  visibility === v.id
                    ? 'border-brand bg-brand-soft/50'
                    : 'border-line bg-surface hover:border-brand/35'
                }`}
              >
                <input
                  type="radio"
                  name="visibility"
                  checked={visibility === v.id}
                  onChange={() => setVisibility(v.id)}
                  className="mt-1 h-5 w-5 shrink-0 accent-brand"
                />
                <VisibilityIcon
                  visibility={v.id}
                  className="mt-1 h-4 w-4 shrink-0 text-brand-ink"
                />
                <span className="min-w-0 font-sans">
                  <span className="block text-sm font-medium text-ink">
                    {v.label}
                  </span>
                  <span className="block text-xs leading-relaxed text-ink-soft">
                    {v.hint}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </Field>
      </div>

      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Pessoas citadas
            </h2>
            <p className="mt-0.5 font-sans text-sm leading-relaxed text-ink-soft">
              Quem aparece nesta história pode aprovar, recusar ou pedir ajuste
              em até {INVITE_DAYS} {plural(INVITE_DAYS, 'dia')}.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={addDraft}
            disabled={!canCite}
            className="w-full shrink-0 sm:w-auto"
          >
            <Plus className="h-4 w-4" /> Adicionar citado
          </Button>
        </div>

        {!canCite && (
          <p className="mb-4 rounded-lg border border-brand/20 bg-brand-soft/50 px-3.5 py-2.5 font-sans text-sm leading-relaxed text-brand-ink">
            O período para citar pessoas diretamente no relato (primeiros 9 dias)
            terminou. Agora, novas pessoas só podem ser citadas em uma{' '}
            <Link to={`/relato/${id}`} className="font-medium underline">
              Nota de Atualização
            </Link>{' '}
            no relato.
          </p>
        )}

        {directCitations.length > 0 && (
          <ul className="mb-4 space-y-2">
            {directCitations.map((c) => (
              <ExistingCitation
                key={c.id}
                citation={c}
                storyTitle={title}
                authorName={profile?.display_name || userEmail}
              />
            ))}
          </ul>
        )}

        {drafts.length === 0 && directCitations.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-4 font-sans text-sm leading-relaxed text-ink-soft">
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

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={saving}>
          <Send className="h-4 w-4" />
          {saving
            ? 'Salvando…'
            : isEdit
              ? 'Salvar alterações'
              : 'Publicar relato'}
        </Button>
        <Link
          to={id ? `/relato/${id}` : '/'}
          className="inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm text-ink-soft hover:text-ink"
        >
          Cancelar
        </Link>
        {error && (
          <p role="alert" className="font-sans text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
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
  const pending = c.status === 'pending'
  const left = daysUntil(c.expires_at)

  return (
    <li className="rounded-lg border border-line bg-paper/50 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="font-medium break-words">{c.name}</span>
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
          {c.note_to_author && (
            <p className="mt-2 rounded-lg border border-amber-300/70 bg-amber-50/80 px-3 py-2 font-sans text-xs leading-relaxed text-amber-950">
              <strong>Pedido de ajuste enviado por {c.name}:</strong> “
              {c.note_to_author}”
            </p>
          )}
        </div>

        {pending && left !== null && left > 0 && (
          <CitationShareButtons
            citedName={c.name}
            creatorName={authorName}
            storyTitle={storyTitle}
            expiresAt={c.expires_at}
            token={c.invite_token}
            contactEmail={c.contact_email}
          />
        )}
      </div>
    </li>
  )
}
