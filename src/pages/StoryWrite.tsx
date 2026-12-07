import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Camera,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  CategoryId,
  PhotoBucket,
  PhotoVisibility,
  StoryCitation,
  Visibility,
} from '../lib/types'
import {
  ACCEPTED_PHOTO_MIME_TYPES,
  choosePhotoBucket,
  compressPhotoToWebP,
  deleteStoryPhoto,
  formatPhotoBytes,
  relocateStoryPhotoIfNeeded,
  resolveStoryPhotoUrl,
  uploadStoryPhoto,
  type CompressedPhoto,
} from '../lib/photos'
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
import { dispatchNotificationEmails, sendInviteEmail } from '../lib/share'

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
  const photoInputRef = useRef<HTMLInputElement>(null)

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
  const [photoBucket, setPhotoBucket] = useState<PhotoBucket | null>(null)
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null)
  const [pendingPhoto, setPendingPhoto] = useState<CompressedPhoto | null>(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [photoVisibility, setPhotoVisibility] =
    useState<PhotoVisibility>('story')
  const [photoCaption, setPhotoCaption] = useState('')
  const [processingPhoto, setProcessingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [drafts, setDrafts] = useState<CitationDraft[]>([])
  const [existing, setExisting] = useState<StoryCitation[]>([])
  const [lockedAt, setLockedAt] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(isEdit)

  useEffect(() => {
    const preview = pendingPhoto?.previewUrl
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [pendingPhoto])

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
        setPhotoBucket(s.photo_bucket ?? null)
        setPhotoPath(s.photo_path ?? null)
        setPhotoVisibility(s.photo_visibility ?? 'story')
        setPhotoCaption(s.photo_caption ?? '')
        if (s.photo_bucket && s.photo_path) {
          resolveStoryPhotoUrl(s.photo_bucket, s.photo_path).then((url) => {
            if (!cancelled) setExistingPhotoUrl(url)
          })
        } else {
          setExistingPhotoUrl(null)
        }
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

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (frozen) return

    setPhotoError('')
    setProcessingPhoto(true)
    try {
      const compressed = await compressPhotoToWebP(file)
      setPendingPhoto(compressed)
      setPhotoRemoved(false)
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Não foi possível carregar a foto.',
      )
    } finally {
      setProcessingPhoto(false)
    }
  }

  function removeSelectedPhoto() {
    if (frozen && Boolean(photoPath)) return
    setPendingPhoto(null)
    if (photoPath) {
      setPhotoRemoved(true)
      setExistingPhotoUrl(null)
    }
    setPhotoCaption('')
    setPhotoError('')
  }

  async function save() {
    if (!title.trim() || !body.trim()) {
      setError('Preencha ao menos título e texto.')
      return
    }
    if (processingPhoto) {
      setError('Aguarde a otimização da foto terminar antes de publicar.')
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

    let nextPhotoBucket: PhotoBucket | null = photoBucket
    let nextPhotoPath: string | null = photoPath
    let cleanupOldPhoto: { bucket: PhotoBucket; path: string } | null = null
    let rollbackNewPhoto: { bucket: PhotoBucket; path: string } | null = null

    try {
      if (pendingPhoto && !frozen) {
        const uploaded = await uploadStoryPhoto({
          userId,
          storyVisibility: visibility,
          photoVisibility,
          fileBlob: pendingPhoto.blob,
          contentType: pendingPhoto.contentType,
        })
        rollbackNewPhoto = uploaded
        if (photoBucket && photoPath) {
          cleanupOldPhoto = { bucket: photoBucket, path: photoPath }
        }
        nextPhotoBucket = uploaded.bucket
        nextPhotoPath = uploaded.path
      } else if (photoRemoved && !frozen && photoBucket && photoPath) {
        cleanupOldPhoto = { bucket: photoBucket, path: photoPath }
        nextPhotoBucket = null
        nextPhotoPath = null
      } else if (nextPhotoBucket && nextPhotoPath) {
        const desiredBucket = choosePhotoBucket(visibility, photoVisibility)
        if (desiredBucket !== nextPhotoBucket) {
          const relocated = await relocateStoryPhotoIfNeeded({
            currentBucket: nextPhotoBucket,
            currentPath: nextPhotoPath,
            targetBucket: desiredBucket,
            deleteSource: false,
          })
          cleanupOldPhoto = { bucket: nextPhotoBucket, path: nextPhotoPath }
          rollbackNewPhoto = relocated
          nextPhotoBucket = relocated.bucket
          nextPhotoPath = relocated.path
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar a fotografia.',
      )
      setSaving(false)
      return
    }

    const hasPhoto = Boolean(nextPhotoBucket && nextPhotoPath)
    const payload = {
      title: title.trim(),
      body: body.trim(),
      category,
      era: era.trim(),
      visibility,
      photo_bucket: nextPhotoBucket,
      photo_path: nextPhotoPath,
      photo_visibility: photoVisibility,
      photo_caption: hasPhoto ? photoCaption.trim() : '',
      author_id: userId,
    }

    let targetStoryId = id ?? null

    if (isEdit && id) {
      const { error: err } = await supabase
        .from('stories')
        .update(payload)
        .eq('id', id)
      if (err) {
        if (rollbackNewPhoto) {
          await deleteStoryPhoto(rollbackNewPhoto.bucket, rollbackNewPhoto.path)
        }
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
        if (rollbackNewPhoto) {
          await deleteStoryPhoto(rollbackNewPhoto.bucket, rollbackNewPhoto.path)
        }
        setError(err.message)
        setSaving(false)
        return
      }
      targetStoryId = data.id
    }

    if (cleanupOldPhoto) {
      await deleteStoryPhoto(cleanupOldPhoto.bucket, cleanupOldPhoto.path)
    }

    if (citations.length > 0 && targetStoryId) {
      const rows = citations.map((d) => ({
        story_id: targetStoryId!,
        name: d.name.trim(),
        anonymized_label: d.anonymized_label.trim() || 'uma pessoa próxima',
        is_deceased: d.is_deceased,
        contact_name: d.contact_name.trim() || null,
        contact_email: d.contact_email.trim() || null,
        contact_whatsapp: d.contact_whatsapp.trim() || null,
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
      void dispatchNotificationEmails(targetStoryId)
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
            original não pode mais ser alterado, mas você ainda pode ajustar a
            privacidade, categoria e época a qualquer momento.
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

        <Field
          label="Fotografia da memória (opcional)"
          hint="Comprimida automaticamente no seu navegador para manter o acervo leve e gratuito. Você escolhe se ela acompanha o relato ou fica restrita a você e aos citados aprovados."
        >
          <input
            ref={photoInputRef}
            type="file"
            accept={ACCEPTED_PHOTO_MIME_TYPES}
            onChange={handlePhotoSelect}
            disabled={frozen}
            className="sr-only"
          />

          {(() => {
            const activePreviewUrl =
              pendingPhoto?.previewUrl ??
              (!photoRemoved ? existingPhotoUrl : null)
            const hasActivePhoto = Boolean(
              activePreviewUrl || (!photoRemoved && photoPath),
            )
            const photoFrozen = frozen && Boolean(photoPath)

            return (
              <div className="space-y-3">
                {!hasActivePhoto ? (
                  <div className="rounded-lg border border-dashed border-line bg-paper-warm/40 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-sans text-xs leading-relaxed text-ink-soft">
                        {frozen
                          ? 'Relato congelado após 30 dias — não é possível anexar nova foto ao texto original.'
                          : 'Adicione uma fotografia antiga ou atual para acompanhar esta lembrança (JPG, PNG ou WebP).'}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={frozen || processingPhoto}
                        className="shrink-0"
                      >
                        <Camera className="h-4 w-4" />
                        {processingPhoto
                          ? 'Otimizando foto…'
                          : 'Escolher foto'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg border border-line bg-paper-warm/30 p-3.5">
                    {activePreviewUrl ? (
                      <img
                        src={activePreviewUrl}
                        alt={
                          photoCaption.trim() ||
                          'Pré-visualização da foto da memória'
                        }
                        className="max-h-72 w-full rounded-lg border border-line/80 bg-surface object-contain"
                      />
                    ) : (
                      <div className="rounded-lg border border-line bg-surface p-4 text-center font-sans text-xs text-ink-soft">
                        Carregando visualização da foto salva…
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-sans text-xs text-ink-soft">
                        {pendingPhoto ? (
                          <span>
                            Otimizada:{' '}
                            <strong className="font-medium text-ink">
                              {formatPhotoBytes(pendingPhoto.compressedBytes)}
                            </strong>{' '}
                            (antes {formatPhotoBytes(pendingPhoto.originalBytes)}
                            )
                          </span>
                        ) : photoFrozen ? (
                          <span className="inline-flex items-center gap-1 text-warn-ink">
                            <Lock className="h-3.5 w-3.5" /> Foto original
                            congelada após 30 dias.
                          </span>
                        ) : (
                          <span>Foto salva na memória.</span>
                        )}
                      </div>

                      {!frozen && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => photoInputRef.current?.click()}
                            disabled={processingPhoto}
                          >
                            <Camera className="h-4 w-4" />
                            {processingPhoto ? 'Otimizando…' : 'Trocar foto'}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={removeSelectedPhoto}
                          >
                            <Trash2 className="h-4 w-4" /> Remover foto
                          </Button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block font-sans text-xs font-medium text-ink-soft">
                        Legenda da foto (opcional)
                      </label>
                      <input
                        className={inputClass}
                        maxLength={280}
                        disabled={photoFrozen}
                        value={photoCaption}
                        onChange={(e) => setPhotoCaption(e.target.value)}
                        placeholder="Ex.: Domingo na varanda da vovó, em 1998"
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block font-sans text-xs font-medium text-ink-soft">
                        Quem pode ver esta foto?
                      </span>
                      <div className="space-y-2">
                        <label
                          className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                            photoVisibility === 'story'
                              ? 'border-brand bg-brand-soft/50'
                              : 'border-line bg-surface hover:border-brand/35'
                          }`}
                        >
                          <input
                            type="radio"
                            name="photoVisibility"
                            checked={photoVisibility === 'story'}
                            onChange={() => setPhotoVisibility('story')}
                            className="mt-1 h-5 w-5 shrink-0 accent-brand"
                          />
                          <span className="min-w-0 font-sans">
                            <span className="block text-sm font-medium text-ink">
                              Acompanha a privacidade do relato
                            </span>
                            <span className="block text-xs leading-relaxed text-ink-soft">
                              {visibility === 'public'
                                ? 'Visível para todos junto com este relato público no acervo.'
                                : 'Restrita às mesmas pessoas autorizadas a ler este relato.'}
                            </span>
                          </span>
                        </label>

                        <label
                          className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                            photoVisibility === 'author_cited'
                              ? 'border-brand bg-brand-soft/50'
                              : 'border-line bg-surface hover:border-brand/35'
                          }`}
                        >
                          <input
                            type="radio"
                            name="photoVisibility"
                            checked={photoVisibility === 'author_cited'}
                            onChange={() => setPhotoVisibility('author_cited')}
                            className="mt-1 h-5 w-5 shrink-0 accent-brand"
                          />
                          <Lock className="mt-1 h-4 w-4 shrink-0 text-warn-ink" />
                          <span className="min-w-0 font-sans">
                            <span className="block text-sm font-medium text-ink">
                              Particular (só você e citados aprovados)
                            </span>
                            <span className="block text-xs leading-relaxed text-ink-soft">
                              Mesmo se o texto for público, a fotografia fica
                              protegida apenas para você e para quem você citou e
                              aprovou.
                            </span>
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {photoError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 font-sans text-xs text-warn-ink"
                  >
                    {photoError}
                  </p>
                )}
              </div>
            )
          })()}
        </Field>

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
            contactWhatsapp={c.contact_whatsapp}
          />
        )}
      </div>
    </li>
  )
}
