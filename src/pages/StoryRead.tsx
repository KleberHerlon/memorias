import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Clock,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Send,
  Share2,
  Trash2,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  PhotoBucket,
  Story,
  StoryCitation,
  StoryCitationPublic,
  StoryLayer,
  Visibility,
} from '../lib/types'
import {
  CATEGORY_LABELS,
  VISIBILITIES,
  VISIBILITY_LABELS,
} from '../lib/constants'
import { daysUntil, formatDate, plural, readingMinutes } from '../lib/dates'
import {
  Badge,
  Button,
  Field,
  IconButton,
  VisibilityIcon,
  inputClass,
} from '../components/ui'
import { CitationForm, emptyCitation } from '../components/CitationForm'
import type { CitationDraft } from '../components/CitationForm'
import { CitationShareButtons } from '../components/CitationShare'
import { StoryInteractions } from '../components/StoryInteractions'
import { WaxSeal } from '../components/WaxSeal'
import { useAuth } from '../context/AuthContext'
import {
  choosePhotoBucket,
  deleteStoryPhoto,
  relocateStoryPhotoIfNeeded,
  resolveStoryPhotoUrl,
} from '../lib/photos'
import {
  copyText,
  dispatchNotificationEmails,
  mailtoUpdateLink,
  sendInviteEmail,
  whatsappUpdateLink,
} from '../lib/share'

type LayerWithAuthor = StoryLayer & { profiles: { display_name: string } | null }

const READING_SIZE_KEY = 'memorias:reading-lg'

export function StoryRead() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const [story, setStory] = useState<Story | null>(null)
  const [authorName, setAuthorName] = useState('')
  const [layers, setLayers] = useState<LayerWithAuthor[]>([])
  const [citations, setCitations] = useState<StoryCitationPublic[]>([])
  const [authorCitations, setAuthorCitations] = useState<StoryCitation[]>([])
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [editingVisibility, setEditingVisibility] = useState(false)
  const [savingVisibility, setSavingVisibility] = useState(false)
  const [visibilityError, setVisibilityError] = useState('')
  const [visibilityNotice, setVisibilityNotice] = useState('')
  const [confirmDeleteStory, setConfirmDeleteStory] = useState(false)
  const [deletingStory, setDeletingStory] = useState(false)
  const [deleteStoryError, setDeleteStoryError] = useState('')
  const [largeText, setLargeText] = useState(() => {
    try {
      return localStorage.getItem(READING_SIZE_KEY) === '1'
    } catch {
      return false
    }
  })

  async function reloadCitations() {
    if (!id) return
    const [lRes, cRes, aRes] = await Promise.all([
      supabase
        .from('story_layers')
        .select('*, profiles(display_name)')
        .eq('story_id', id)
        .order('created_at', { ascending: true }),
      supabase.from('story_citations_view').select('*').eq('story_id', id),
      supabase
        .from('story_citations')
        .select('*')
        .eq('story_id', id)
        .order('created_at', { ascending: true }),
    ])
    setLayers((lRes.data as LayerWithAuthor[]) ?? [])
    setCitations((cRes.data as StoryCitationPublic[]) ?? [])
    setAuthorCitations((aRes.data as StoryCitation[]) ?? [])
  }

  useEffect(() => {
    if (!id) return
    let cancelled = false
    supabase
      .from('stories')
      .select('*, profiles(display_name)')
      .eq('id', id)
      .single()
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) {
          setError('Relato não encontrado ou sem permissão de leitura.')
          setStory(null)
        } else {
          const s = data as Story & { profiles: { display_name: string } | null }
          setStory(s)
          setAuthorName(s.profiles?.display_name || 'Anônimo')
          setError('')
        }
        setLoadedId(id)
      })
    Promise.all([
      supabase
        .from('story_layers')
        .select('*, profiles(display_name)')
        .eq('story_id', id)
        .order('created_at', { ascending: true }),
      supabase.from('story_citations_view').select('*').eq('story_id', id),
      supabase
        .from('story_citations')
        .select('*')
        .eq('story_id', id)
        .order('created_at', { ascending: true }),
    ]).then(([lRes, cRes, aRes]) => {
      if (cancelled) return
      setLayers((lRes.data as LayerWithAuthor[]) ?? [])
      setCitations((cRes.data as StoryCitationPublic[]) ?? [])
      setAuthorCitations((aRes.data as StoryCitation[]) ?? [])
    })
    return () => {
      cancelled = true
    }
  }, [id])

  function setReadingLarge(next: boolean) {
    setLargeText(next)
    try {
      localStorage.setItem(READING_SIZE_KEY, next ? '1' : '0')
    } catch {
      // ignore storage failure
    }
  }

  async function shareStory(title: string) {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
      }
    }
    const ok = await copyText(url)
    if (ok) {
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2500)
    }
  }

  async function changeVisibility(nextVisibility: Visibility) {
    if (!story || savingVisibility || story.visibility === nextVisibility) {
      setEditingVisibility(false)
      return
    }
    setSavingVisibility(true)
    setVisibilityError('')
    setVisibilityNotice('')

    let nextPhotoBucket: PhotoBucket | null = story.photo_bucket
    let cleanupOldPhoto: { bucket: PhotoBucket; path: string } | null = null
    let rollbackNewPhoto: { bucket: PhotoBucket; path: string } | null = null

    try {
      if (story.photo_bucket && story.photo_path) {
        const desiredBucket = choosePhotoBucket(
          nextVisibility,
          story.photo_visibility,
        )
        if (desiredBucket !== story.photo_bucket) {
          const relocated = await relocateStoryPhotoIfNeeded({
            currentBucket: story.photo_bucket,
            currentPath: story.photo_path,
            targetBucket: desiredBucket,
            deleteSource: false,
          })
          cleanupOldPhoto = {
            bucket: story.photo_bucket,
            path: story.photo_path,
          }
          rollbackNewPhoto = relocated
          nextPhotoBucket = relocated.bucket
        }
      }
    } catch (err) {
      setVisibilityError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a privacidade da foto.',
      )
      setSavingVisibility(false)
      return
    }

    const { error: err } = await supabase
      .from('stories')
      .update({
        visibility: nextVisibility,
        photo_bucket: nextPhotoBucket,
      })
      .eq('id', story.id)

    if (err) {
      if (rollbackNewPhoto) {
        await deleteStoryPhoto(rollbackNewPhoto.bucket, rollbackNewPhoto.path)
      }
      setVisibilityError(err.message)
      setSavingVisibility(false)
      return
    }

    if (cleanupOldPhoto) {
      await deleteStoryPhoto(cleanupOldPhoto.bucket, cleanupOldPhoto.path)
    }

    setStory((prev) =>
      prev
        ? {
            ...prev,
            visibility: nextVisibility,
            photo_bucket: nextPhotoBucket,
          }
        : prev,
    )
    setSavingVisibility(false)
    setEditingVisibility(false)
    setVisibilityNotice(
      `Privacidade alterada para "${VISIBILITY_LABELS[nextVisibility]}".`,
    )
  }

  async function removeStory() {
    if (!story || deletingStory) return
    setDeletingStory(true)
    setDeleteStoryError('')
    if (story.photo_bucket && story.photo_path) {
      try {
        await deleteStoryPhoto(story.photo_bucket, story.photo_path)
      } catch {
        // best-effort photo cleanup
      }
    }
    const { error: err } = await supabase
      .from('stories')
      .delete()
      .eq('id', story.id)
    setDeletingStory(false)
    if (err) {
      setDeleteStoryError(err.message)
      return
    }
    navigate('/')
  }

  const loading = Boolean(id) && loadedId !== id
  const isAuthor = Boolean(story && story.author_id === user?.id)
  const approvedForMe =
    Boolean(user) &&
    citations.some(
      (c) => c.status === 'approved' && c.counterpart_profile_id === user!.id,
    )
  const photoAccessGranted = Boolean(
    story?.photo_bucket &&
      story?.photo_path &&
      (story.photo_visibility !== 'author_cited' || isAuthor || approvedForMe),
  )
  const photoResolutionKey = photoAccessGranted
    ? `${story!.id}:${story!.photo_bucket}:${story!.photo_path}:${user?.id ?? 'anon'}`
    : null

  const [resolvedPhoto, setResolvedPhoto] = useState<{
    key: string
    url: string | null
  } | null>(null)

  useEffect(() => {
    if (!photoResolutionKey || !story?.photo_bucket || !story?.photo_path) {
      return
    }
    let cancelled = false
    resolveStoryPhotoUrl(story.photo_bucket, story.photo_path).then((url) => {
      if (!cancelled) {
        setResolvedPhoto({ key: photoResolutionKey, url })
      }
    })
    return () => {
      cancelled = true
    }
  }, [photoResolutionKey, story?.photo_bucket, story?.photo_path])

  const photoUrl =
    photoResolutionKey && resolvedPhoto?.key === photoResolutionKey
      ? resolvedPhoto.url
      : null

  if (loading) {
    return <p className="font-sans text-sm text-ink-soft">Carregando relato…</p>
  }

  if (error || !story) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
        <p className="text-ink">{error || 'Relato não encontrado.'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline"
        >
          ← Voltar ao acervo
        </Link>
      </div>
    )
  }

  const left = daysUntil(story.locked_at)
  const frozen = left !== null && left <= 0
  const directPublicCitations = citations.filter((c) => !c.layer_id)
  const directAuthorCitations = authorCitations.filter((c) => !c.layer_id)

  return (
    <article>
      <Link
        to="/"
        className="no-print mb-5 inline-flex min-h-11 items-center gap-1.5 rounded-lg pr-3 font-sans text-sm font-medium text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <ArrowLeft className="h-4 w-4" /> Acervo
      </Link>

      <header className="mb-6 border-b border-line pb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{CATEGORY_LABELS[story.category]}</Badge>
          {story.era && <Badge>{story.era}</Badge>}
          <Badge tone="sage">
            <VisibilityIcon visibility={story.visibility} />
            {VISIBILITY_LABELS[story.visibility]}
          </Badge>
          <span className="font-sans text-xs text-ink-soft">
            ~{readingMinutes(story.body)} min de leitura
          </span>
        </div>
        <h1 className="font-serif text-2xl font-semibold leading-tight sm:text-3xl">
          {story.title}
        </h1>
        <p className="mt-2 font-sans text-sm text-ink-soft">
          Por {authorName} · {formatDate(story.published_at)}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {frozen ? (
            <Badge tone="warn">
              <Lock className="h-3 w-3" /> Texto original congelado
            </Badge>
          ) : (
            <Badge tone="warn">
              <Clock className="h-3 w-3" /> Editável até{' '}
              {formatDate(story.locked_at)}
            </Badge>
          )}
          {isAuthor && !frozen && (
            <Link to={`/relato/${story.id}/editar`} className="no-print">
              <Button variant="secondary">
                <Pencil className="h-4 w-4" /> Editar
              </Button>
            </Link>
          )}
          {isAuthor && (
            <Button
              type="button"
              variant="secondary"
              aria-expanded={editingVisibility}
              onClick={() => {
                setEditingVisibility((v) => !v)
                setVisibilityError('')
              }}
              className="no-print"
            >
              <VisibilityIcon
                visibility={story.visibility}
                className="h-4 w-4 shrink-0"
              />
              Privacidade
            </Button>
          )}

          <div
            role="group"
            aria-label="Tamanho da letra para leitura"
            className="no-print inline-flex items-center overflow-hidden rounded-lg border border-line bg-surface sm:ml-auto"
          >
            <button
              type="button"
              aria-pressed={!largeText}
              onClick={() => setReadingLarge(false)}
              className={`min-h-11 min-w-11 px-3 font-sans text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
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
              className={`min-h-11 min-w-11 border-l border-line px-3 font-sans text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                largeText
                  ? 'bg-brand-soft text-brand-ink'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              A+
            </button>
          </div>

          {story.visibility === 'public' && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => shareStory(story.title)}
              className="no-print"
            >
              <Share2 className="h-4 w-4" />
              <span aria-live="polite">
                {copiedLink ? 'Link copiado!' : 'Compartilhar'}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            onClick={() => window.print()}
            className="no-print"
          >
            <Printer className="h-4 w-4" /> Imprimir / PDF
          </Button>
          {isAdmin && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setConfirmDeleteStory((v) => !v)
                setDeleteStoryError('')
              }}
              className="no-print border-red-200 bg-red-50/70 text-red-700 hover:border-red-300 hover:bg-red-100/80"
            >
              <Trash2 className="h-4 w-4" /> Excluir mensagem
            </Button>
          )}
        </div>

        {isAdmin && confirmDeleteStory && (
          <div className="no-print mt-4 rounded-xl border border-red-200 bg-red-50/70 p-4">
            <p className="font-sans text-sm font-medium text-red-900">
              Excluir este relato e todas as mensagens/camadas vinculadas?
            </p>
            {deleteStoryError && (
              <p role="alert" className="mt-2 font-sans text-xs text-red-700">
                {deleteStoryError}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="danger"
                disabled={deletingStory}
                onClick={removeStory}
              >
                {deletingStory ? 'Excluindo…' : 'Confirmar exclusão'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={deletingStory}
                onClick={() => setConfirmDeleteStory(false)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {isAuthor && visibilityNotice && (
          <p
            role="status"
            aria-live="polite"
            className="no-print mt-3 font-sans text-sm font-medium text-sage-ink"
          >
            {visibilityNotice}
          </p>
        )}

        {isAuthor && editingVisibility && (
          <div className="no-print mt-4 rounded-xl border border-line bg-surface p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-base font-semibold text-ink">
                  Alterar privacidade do relato
                </h2>
                <p className="font-sans text-xs text-ink-soft">
                  Você pode mudar quem acessa esta memória a qualquer momento,
                  mesmo após o congelamento do texto.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                disabled={savingVisibility}
                onClick={() => setEditingVisibility(false)}
              >
                Fechar
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {VISIBILITIES.map((v) => {
                const active = story.visibility === v.id
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={savingVisibility}
                    onClick={() => changeVisibility(v.id)}
                    className={`flex min-h-11 items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50 ${
                      active
                        ? 'border-brand bg-brand-soft/50'
                        : 'border-line bg-paper/40 hover:border-brand/40 hover:bg-surface'
                    }`}
                  >
                    <VisibilityIcon
                      visibility={v.id}
                      className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink"
                    />
                    <span className="min-w-0 font-sans">
                      <span className="block text-sm font-medium text-ink">
                        {v.label}
                        {active && (
                          <span className="ml-1.5 text-xs font-normal text-brand-ink">
                            (atual)
                          </span>
                        )}
                      </span>
                      <span className="block text-xs leading-relaxed text-ink-soft">
                        {v.hint}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            {visibilityError && (
              <p role="alert" className="mt-2 font-sans text-xs text-red-700">
                {visibilityError}
              </p>
            )}
          </div>
        )}
      </header>

      <div className="print-clean rounded-xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgba(30,36,43,0.04)] sm:p-8">
        {photoAccessGranted && photoUrl && (
          <figure className="mx-auto mb-6 max-w-[65ch]">
            <div className="overflow-hidden rounded-xl border border-line/80 bg-paper-warm/40">
              <img
                src={photoUrl}
                alt={
                  story.photo_caption || `Fotografia da memória: ${story.title}`
                }
                loading="lazy"
                className="max-h-[30rem] w-full object-contain"
              />
            </div>
            {(story.photo_caption ||
              story.photo_visibility === 'author_cited') && (
              <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-sans text-xs leading-relaxed text-ink-soft">
                {story.photo_caption && <span>{story.photo_caption}</span>}
                {story.photo_visibility === 'author_cited' && (
                  <Badge tone="warn">
                    <Lock className="h-3 w-3" /> Foto particular (autor e
                    citados)
                  </Badge>
                )}
              </figcaption>
            )}
          </figure>
        )}
        <div
          className={`prose-reading mx-auto ${largeText ? 'prose-reading-lg' : ''}`}
        >
          {story.body}
        </div>
        {frozen && (
          <div className="mx-auto mt-6 flex max-w-[65ch] items-center gap-3 border-t border-line/80 pt-4 font-sans text-xs leading-relaxed text-ink-soft">
            <WaxSeal size={32} />
            <span>
              Memória selada em {formatDate(story.locked_at)} — texto original
              preservado integralmente.
            </span>
          </div>
        )}
      </div>

      {layers.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-lg font-semibold">
            Notas, complementos e comentários
          </h2>
          <ul className="space-y-3">
            {layers.map((l) => (
              <LayerCard
                key={l.id}
                layer={l}
                storyId={story.id}
                canDelete={Boolean(
                  user &&
                    (isAdmin ||
                      l.author_id === user.id ||
                      (isAuthor && l.layer_type === 'reader_comment')),
                )}
                isAuthor={isAuthor}
                isAdmin={isAdmin}
                authorName={authorName}
                storyTitle={story.title}
                authorCitations={authorCitations}
                citations={citations}
                onDeleted={reloadCitations}
              />
            ))}
          </ul>
        </section>
      )}

      {(isAuthor || isAdmin
        ? directAuthorCitations.length > 0
        : directPublicCitations.length > 0) && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-lg font-semibold">Citados</h2>
          <ul className="space-y-2">
            {isAuthor || isAdmin
              ? directAuthorCitations.map((c) => (
                  <AuthorCitationRow
                    key={c.id}
                    citation={c}
                    storyId={story.id}
                    authorName={authorName}
                    storyTitle={story.title}
                    canDelete={isAdmin}
                    onDeleted={reloadCitations}
                  />
                ))
              : directPublicCitations.map((c) => (
                  <CitationRow key={c.id} citation={c} />
                ))}
          </ul>
        </section>
      )}

      {isAuthor && (
        <section className="no-print mt-8 rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-1 font-serif text-lg font-semibold">
            Adicionar nota de atualização
          </h2>
          <p className="mb-3 font-sans text-sm text-ink-soft">
            Atualizações e novas pessoas citadas depois do período de edição
            entram como uma nota — sem alterar o texto original.
          </p>
          <AuthorNoteForm
            storyId={story.id}
            authorName={authorName}
            storyTitle={story.title}
            onAdded={reloadCitations}
          />
        </section>
      )}

      {approvedForMe && (
        <section className="no-print mt-8 rounded-xl border border-sage/40 bg-sage-soft p-5">
          <h2 className="mb-2 font-serif text-lg font-semibold">
            Seu complemento
          </h2>
          <p className="mb-3 font-sans text-sm text-ink-soft">
            Você foi citado(a) e aprovou este relato. Conte sua versão abaixo —
            ela aparece como uma camada separada, sem alterar o texto original.
          </p>
          <ComplementForm storyId={story.id} onAdded={reloadCitations} />
        </section>
      )}

      <StoryInteractions
        storyId={story.id}
        storyTitle={story.title}
        isAuthor={isAuthor}
        approvedCounterpart={approvedForMe}
        onCommentAdded={reloadCitations}
      />
    </article>
  )
}

function LayerCard({
  layer: l,
  storyId,
  canDelete,
  isAuthor,
  isAdmin,
  authorName,
  storyTitle,
  authorCitations,
  citations,
  onDeleted,
}: {
  layer: LayerWithAuthor
  storyId: string
  canDelete: boolean
  isAuthor: boolean
  isAdmin: boolean
  authorName: string
  storyTitle: string
  authorCitations: StoryCitation[]
  citations: StoryCitationPublic[]
  onDeleted: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function removeLayer() {
    setDeleting(true)
    setError('')
    const { error: err } = await supabase
      .from('story_layers')
      .delete()
      .eq('id', l.id)
    setDeleting(false)
    if (err) {
      setError(err.message)
      return
    }
    onDeleted()
  }

  return (
    <li
      className={`rounded-r-xl border border-l-2 border-line bg-paper/45 p-4 ${
        l.layer_type === 'author_note'
          ? 'border-l-brand/70'
          : l.layer_type === 'counterpart_complement'
            ? 'border-l-sage-ink'
            : 'border-l-ink-soft/60'
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs font-medium uppercase tracking-wide text-ink-soft">
          {l.layer_type === 'author_note'
            ? 'Nota do autor'
            : l.layer_type === 'counterpart_complement'
              ? 'Complemento da contraparte'
              : 'Comentário de participante'}{' '}
          · {l.profiles?.display_name || 'Anônimo'} ·{' '}
          {formatDate(l.created_at)}
        </p>
        {canDelete &&
          (confirming ? (
            <div className="no-print flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="danger"
                disabled={deleting}
                onClick={removeLayer}
              >
                {deleting ? 'Excluindo…' : 'Confirmar exclusão'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={deleting}
                onClick={() => setConfirming(false)}
              >
                Cancelar
              </Button>
            </div>
          ) : (
            <IconButton
              label="Excluir"
              tone="danger"
              className="no-print"
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="h-4 w-4" />
            </IconButton>
          ))}
      </div>
      <p className="whitespace-pre-wrap leading-relaxed text-ink">{l.body}</p>
      {error && (
        <p role="alert" className="mt-2 font-sans text-xs text-red-700">
          {error}
        </p>
      )}
      <LayerCitations
        layerId={l.id}
        storyId={storyId}
        isAuthor={isAuthor}
        isAdmin={isAdmin}
        authorName={authorName}
        storyTitle={storyTitle}
        authorCitations={authorCitations}
        citations={citations}
        onDeleted={onDeleted}
      />
    </li>
  )
}

function LayerCitations({
  layerId,
  storyId,
  isAuthor,
  isAdmin,
  authorName,
  storyTitle,
  authorCitations,
  citations,
  onDeleted,
}: {
  layerId: string
  storyId: string
  isAuthor: boolean
  isAdmin: boolean
  authorName: string
  storyTitle: string
  authorCitations: StoryCitation[]
  citations: StoryCitationPublic[]
  onDeleted: () => void
}) {
  if (isAuthor || isAdmin) {
    const linked = authorCitations.filter((c) => c.layer_id === layerId)
    if (linked.length === 0) return null
    return (
      <ul className="mt-3 space-y-2 border-t border-line pt-3">
        {linked.map((c) => (
          <AuthorCitationRow
            key={c.id}
            citation={c}
            storyId={storyId}
            authorName={authorName}
            storyTitle={storyTitle}
            canDelete={isAdmin}
            onDeleted={onDeleted}
          />
        ))}
      </ul>
    )
  }

  const linked = citations.filter((c) => c.layer_id === layerId)
  if (linked.length === 0) return null
  return (
    <ul className="mt-3 space-y-1.5 border-t border-line pt-2.5">
      {linked.map((c) => (
        <li key={c.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 font-medium break-words">
            {c.display_name}
          </span>
          <CitationStatusBadge status={c.effective_status} />
        </li>
      ))}
    </ul>
  )
}

function CitationStatusBadge({ status }: { status: string }) {
  if (status === 'approved') return <Badge tone="sage">Aprovado</Badge>
  if (status === 'pending') return <Badge tone="warn">Aguardando</Badge>
  if (status === 'declined') return <Badge>Anonimizado</Badge>
  return <Badge>Anonimizado</Badge>
}

function CitationRow({ citation: c }: { citation: StoryCitationPublic }) {
  const status = c.effective_status
  let badge: ReactNode = null

  if (status === 'approved') {
    badge = <Badge tone="sage">Aprovado</Badge>
  } else if (status === 'pending') {
    badge = <Badge tone="warn">Aguardando resposta</Badge>
  } else if (status === 'declined') {
    badge = (
      <Badge>
        {c.decline_action === 'return_for_review'
          ? 'Pendente de revisão'
          : 'Nome anonimizado'}
      </Badge>
    )
  } else {
    badge = <Badge>Nome anonimizado</Badge>
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-3">
      <span className="min-w-0 font-medium break-words">{c.display_name}</span>
      {badge}
    </li>
  )
}

function AuthorCitationRow({
  citation: c,
  storyId,
  authorName,
  storyTitle,
  canDelete = false,
  onDeleted,
}: {
  citation: StoryCitation
  storyId: string
  authorName: string
  storyTitle: string
  canDelete?: boolean
  onDeleted?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteErr, setDeleteErr] = useState('')
  const pending = c.status === 'pending'
  const left = daysUntil(c.expires_at)
  const expiringSoon = pending && left !== null && left > 0 && left <= 4

  async function removeCitation() {
    setDeleting(true)
    setDeleteErr('')
    const { error: err } = await supabase
      .from('story_citations')
      .delete()
      .eq('id', c.id)
    setDeleting(false)
    if (err) {
      setDeleteErr(err.message)
      return
    }
    setConfirming(false)
    onDeleted?.()
  }

  return (
    <li className="rounded-lg border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="font-medium break-words">{c.name}</span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <CitationStatusBadge status={c.status} />
            {pending && left !== null && left > 0 && (
              <span className="font-sans text-xs text-ink-soft">
                {left} {plural(left, 'dia')} restantes
              </span>
            )}
          </div>
          {expiringSoon && (
            <p className="mt-1 font-sans text-xs font-medium text-brand-ink">
              Expira em breve — reenvie o lembrete se desejar.
            </p>
          )}
          {c.note_to_author && (
            <p className="mt-2 rounded-lg border border-amber-300/70 bg-amber-50/80 px-3 py-2 font-sans text-xs leading-relaxed text-amber-950">
              <strong>Pedido de ajuste enviado por {c.name}:</strong> “
              {c.note_to_author}”
            </p>
          )}
          {deleteErr && (
            <p role="alert" className="mt-2 font-sans text-xs text-red-700">
              {deleteErr}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          {c.status === 'approved' && (
            <>
              <a
                href={whatsappUpdateLink({
                  citedName: c.name,
                  authorName,
                  storyTitle,
                  storyId,
                  phone: c.contact_whatsapp,
                })}
                target="_blank"
                rel="noreferrer"
                className="no-print inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 font-sans text-xs font-medium text-ink transition-colors hover:bg-brand-soft/45"
              >
                <MessageCircle className="h-3.5 w-3.5 text-sage-ink" /> Avisar
                no WhatsApp
              </a>
              {c.contact_email && (
                <a
                  href={mailtoUpdateLink({
                    to: c.contact_email,
                    citedName: c.name,
                    authorName,
                    storyTitle,
                    storyId,
                  })}
                  className="no-print inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-paper px-3 font-sans text-xs font-medium text-ink transition-colors hover:bg-brand-soft/45"
                >
                  <Mail className="h-3.5 w-3.5 text-brand-ink" /> Avisar por
                  e-mail
                </a>
              )}
            </>
          )}
          {canDelete &&
            (confirming ? (
              <div className="no-print flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="danger"
                  disabled={deleting}
                  onClick={removeCitation}
                >
                  {deleting ? 'Excluindo…' : 'Confirmar exclusão'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={deleting}
                  onClick={() => setConfirming(false)}
                >
                  Cancelar
                </Button>
              </div>
            ) : (
              <IconButton
                label="Excluir citação"
                tone="danger"
                className="no-print"
                onClick={() => setConfirming(true)}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            ))}
        </div>
      </div>
    </li>
  )
}

function AuthorNoteForm({
  storyId,
  authorName,
  storyTitle,
  onAdded,
}: {
  storyId: string
  authorName: string
  storyTitle: string
  onAdded: () => void
}) {
  const { user } = useAuth()
  const [body, setBody] = useState('')
  const [drafts, setDrafts] = useState<CitationDraft[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function updateDraft(i: number, patch: Partial<CitationDraft>) {
    setDrafts((d) =>
      d.map((draft, idx) => (idx === i ? { ...draft, ...patch } : draft)),
    )
  }

  async function submit() {
    if (!user) return
    const text = body.trim()
    const citations = drafts.filter((d) => d.name.trim())
    if (!text && citations.length === 0) return
    setSaving(true)
    setError('')

    const { data: layer, error: layerErr } = await supabase
      .from('story_layers')
      .insert({
        story_id: storyId,
        author_id: user.id,
        layer_type: 'author_note',
        body:
          text ||
          `Atualização: citação de ${citations.map((c) => c.name.trim()).join(', ')}`,
      })
      .select()
      .single()

    if (layerErr) {
      setError(layerErr.message)
      setSaving(false)
      return
    }

    if (citations.length > 0) {
      const rows = citations.map((d) => ({
        story_id: storyId,
        layer_id: layer.id,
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
      const { data: inserted, error: citeErr } = await supabase
        .from('story_citations')
        .insert(rows)
        .select()
      if (citeErr) {
        setError(citeErr.message)
        setSaving(false)
        return
      }
      for (const row of inserted ?? []) {
        if (row.contact_channel !== 'email' || !row.contact_email) continue
        await sendInviteEmail({
          to: row.contact_email,
          citedName: row.name,
          token: row.invite_token,
          storyTitle,
          authorName,
          expiresAt: row.expires_at,
        })
      }
    }

    void dispatchNotificationEmails(storyId)
    setSaving(false)
    setBody('')
    setDrafts([])
    onAdded()
  }

  return (
    <div>
      <Field label="Texto da nota">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          className={inputClass}
          placeholder="Ex.: Nota em 2029 — hoje enxergo isso diferente…"
        />
      </Field>

      <div className="mt-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-sans text-sm text-ink-soft">
            Citar pessoas nesta nota
          </span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDrafts((d) => [...d, emptyCitation()])}
            className="w-full sm:w-auto"
          >
            <Plus className="h-4 w-4" /> Adicionar citado
          </Button>
        </div>
        {drafts.map((d, i) => (
          <CitationForm
            key={i}
            draft={d}
            onChange={(patch) => updateDraft(i, patch)}
            onRemove={() =>
              setDrafts((list) => list.filter((_, idx) => idx !== i))
            }
          />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={submit}
          disabled={saving || (!body.trim() && !drafts.some((d) => d.name.trim()))}
        >
          <Send className="h-4 w-4" />
          {saving ? 'Salvando…' : 'Publicar nota'}
        </Button>
        {error && (
          <p role="alert" className="font-sans text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}

function ComplementForm({
  storyId,
  onAdded,
}: {
  storyId: string
  onAdded: () => void
}) {
  const { user } = useAuth()
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!user || !body.trim()) return
    setSaving(true)
    setError('')
    const { error: err } = await supabase.from('story_layers').insert({
      story_id: storyId,
      author_id: user.id,
      layer_type: 'counterpart_complement',
      body: body.trim(),
    })
    setSaving(false)
    if (err) {
      setError(err.message)
      return
    }
    setDone(true)
    setBody('')
    void dispatchNotificationEmails(storyId)
    onAdded()
  }

  if (done) {
    return (
      <p
        role="status"
        className="font-sans text-sm font-medium text-sage-ink"
      >
        Complemento publicado. Obrigado por compartilhar sua versão.
      </p>
    )
  }

  return (
    <div>
      <Field label="Sua versão ou complemento">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          className={inputClass}
          placeholder="Sua versão da história…"
        />
      </Field>
      {error && (
        <p role="alert" className="mt-2 font-sans text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-3">
        <Button
          type="button"
          onClick={submit}
          disabled={saving || !body.trim()}
        >
          {saving ? 'Salvando…' : 'Publicar complemento'}
        </Button>
      </div>
    </div>
  )
}
