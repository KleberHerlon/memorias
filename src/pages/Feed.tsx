import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Feather, Lock, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Story, Visibility } from '../lib/types'
import { CATEGORIES, CATEGORY_LABELS, VISIBILITY_LABELS } from '../lib/constants'
import { daysUntil, formatDate, readingMinutes } from '../lib/dates'
import { deleteStoryPhoto } from '../lib/photos'
import {
  Badge,
  Button,
  IconButton,
  VisibilityIcon,
  inputBaseClass,
} from '../components/ui'
import { WhoInviteComposer } from '../components/WhoInviteComposer'
import { WaxSeal } from '../components/WaxSeal'
import { useAuth } from '../context/AuthContext'

type FeedStory = Story & { profiles: { display_name: string } | null }

type Filter = 'todos' | Visibility

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'public', label: 'Públicos' },
  { id: 'family_cited', label: 'Família' },
  { id: 'private', label: 'Privados' },
  { id: 'todos', label: 'Todos' },
  { id: 'legacy_vault', label: 'Cofre' },
]

export function Feed() {
  const { user, isAdmin } = useAuth()
  const [stories, setStories] = useState<FeedStory[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('public')
  const [category, setCategory] = useState<string>('')
  const [era, setEra] = useState('')
  const [showInvite, setShowInvite] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let cancelled = false
    supabase
      .from('stories')
      .select('*, profiles(display_name)')
      .order('published_at', { ascending: false })
      .then(({ data, error }) => {
        if (!cancelled && !error) setStories((data as FeedStory[]) ?? [])
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    supabase
      .from('who_contributions')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', user.id)
      .eq('status', 'pending')
      .then(({ count }) => {
        if (!cancelled) setPendingCount(count ?? 0)
      })
    return () => {
      cancelled = true
    }
  }, [user])

  useEffect(() => {
    if (!showInvite) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowInvite(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showInvite])

  const activePending = user ? pendingCount : 0
  const hasActiveFilters =
    filter !== 'todos' || category !== '' || era.trim() !== ''

  const visible = useMemo(() => {
    return stories.filter((s) => {
      if (filter !== 'todos' && s.visibility !== filter) return false
      if (category && s.category !== category) return false
      if (era && !s.era.toLowerCase().includes(era.toLowerCase())) return false
      return true
    })
  }, [stories, filter, category, era])

  function clearFilters() {
    setFilter('todos')
    setCategory('')
    setEra('')
  }

  async function removeStory(s: FeedStory) {
    setDeletingId(s.id)
    setDeleteError('')
    if (s.photo_bucket && s.photo_path) {
      try {
        await deleteStoryPhoto(s.photo_bucket, s.photo_path)
      } catch {
        // best-effort photo cleanup
      }
    }
    const { error: err } = await supabase
      .from('stories')
      .delete()
      .eq('id', s.id)
    setDeletingId(null)
    if (err) {
      setDeleteError(err.message)
      return
    }
    setConfirmDeleteId(null)
    setStories((prev) => prev.filter((item) => item.id !== s.id))
  }

  return (
    <div>
      <header className="mb-6 sm:mb-8">
        <p className="mb-1 font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
          Acervo de vida
        </p>
        <h1 className="max-w-2xl font-serif text-[1.625rem] font-semibold leading-[1.28] sm:text-3xl sm:leading-tight">
          A nossa história está espalhada na memória de muita gente. Aqui é o
          lugar de juntar cada pedaço.
        </h1>
        <p className="mt-2.5 max-w-xl text-base leading-relaxed text-ink-soft">
          Escreva suas lembranças e convide quem esteve lá para compartilhar o
          que ficou guardado — sem algoritmos, curtidas ou pressa.
        </p>
        {user ? (
          <>
            <div className="mt-5 overflow-hidden rounded-xl border border-brand/25 bg-gradient-to-br from-brand-soft to-paper p-5 shadow-[0_1px_3px_rgba(30,36,43,0.04)] sm:p-6">
              <div className="mb-4 flex items-start gap-3">
                <WaxSeal size={42} className="mt-0.5" />
                <div className="min-w-0">
                  <p className="font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
                    Quem sou eu
                  </p>
                  <h2 className="mt-1 font-serif text-xl font-semibold leading-snug">
                    Quem sou eu — pela memória de quem caminhou com você
                  </h2>
                  <p className="mt-1.5 max-w-xl font-serif text-base italic leading-relaxed text-ink/90">
                    “A nossa história está espalhada na memória de muita gente.
                    Aqui é o lugar de juntar cada pedaço.”
                  </p>
                  <p className="mt-1.5 max-w-lg font-sans text-sm leading-relaxed text-ink-soft">
                    Convide amigos, familiares ou colegas para registrar uma
                    lembrança sobre você ou sobre algo que viveram juntos.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  onClick={() => setShowInvite(true)}
                  className="w-full sm:w-auto"
                >
                  <Feather className="h-4 w-4" /> Convidar alguém a escrever sobre mim
                </Button>
                <Link to="/quem-sou-eu" className="w-full sm:w-auto">
                  <Button variant="secondary" className="w-full sm:w-auto">
                    <BookOpen className="h-4 w-4" /> Ver memórias sobre mim
                    {activePending > 0 && (
                      <span className="ml-1 rounded-full bg-brand px-1.5 py-0.5 text-xs font-semibold text-white">
                        {activePending}
                      </span>
                    )}
                  </Button>
                </Link>
              </div>
            </div>
            <div className="mt-3">
              <Link to="/novo" className="inline-block w-full sm:w-auto">
                <Button variant="ghost" className="w-full justify-start sm:w-auto">
                  <Plus className="h-4 w-4" /> Escrever novo relato
                </Button>
              </Link>
            </div>
          </>
        ) : (
          <div className="mt-4">
            <Link to="/entrar" className="inline-block">
              <Button>Entrar / criar conta</Button>
            </Link>
          </div>
        )}
      </header>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Filtrar por visibilidade"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTERS.map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 font-sans text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  active
                    ? 'bg-ink text-surface shadow-xs'
                    : 'border border-line bg-surface text-ink-soft hover:border-brand/40 hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:ml-auto sm:flex sm:items-center">
          <select
            aria-label="Filtrar por categoria"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={`${inputBaseClass} w-full sm:w-48`}
          >
            <option value="">Todas as categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label="Filtrar por época ou ano"
            value={era}
            onChange={(e) => setEra(e.target.value)}
            placeholder="Época (ex.: Anos 90)"
            className={`${inputBaseClass} w-full sm:w-48`}
          />
        </div>
      </div>

      {deleteError && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 font-sans text-sm text-red-700"
        >
          {deleteError}
        </p>
      )}

      {loading ? (
        <p className="font-sans text-sm text-ink-soft">Carregando acervo…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface/85 px-6 py-10 text-center">
          <WaxSeal size={38} className="mx-auto mb-3 opacity-90" />
          <h2 className="font-serif text-lg font-semibold text-ink">
            {filter === 'legacy_vault'
              ? 'Seu cofre de legado ainda está em silêncio'
              : filter === 'private'
                ? 'Nenhuma memória privada no momento'
                : filter === 'family_cited'
                  ? 'Nenhuma memória compartilhada com a família por aqui'
                  : hasActiveFilters && stories.length > 0
                    ? 'Nenhuma memória encontrada neste recorte'
                    : 'Ainda não há memórias por aqui'}
          </h2>
          <p className="mx-auto mt-2 max-w-md font-sans text-sm leading-relaxed text-ink-soft">
            {filter === 'legacy_vault'
              ? 'O Cofre guarda cartas e memórias íntimas para o futuro. Só você vê agora — e seus herdeiros de confiança quando você passar o bastão.'
              : filter === 'private'
                ? 'Relatos marcados como Privado ficam visíveis apenas para você — nem citados nem herdeiros têm acesso.'
                : filter === 'family_cited'
                  ? 'Relatos marcados como Família e citados ficam reservados a você, às pessoas citadas que aprovarem e aos seus herdeiros.'
                  : hasActiveFilters && stories.length > 0
                    ? 'Nenhuma história corresponde aos filtros selecionados no momento.'
                    : user
                      ? 'Comece por uma lembrança simples — um almoço de domingo, uma viagem ou alguém que marcou sua caminhada.'
                      : 'Entre na sua conta para guardar suas primeiras lembranças ou ler os relatos compartilhados com você.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {hasActiveFilters && stories.length > 0 ? (
              <Button variant="secondary" onClick={clearFilters}>
                Limpar filtros
              </Button>
            ) : (
              <Link to={user ? '/novo' : '/entrar'}>
                <Button>
                  {user ? 'Registrar uma lembrança' : 'Entrar / criar conta'}
                </Button>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <ul className="space-y-3.5">
          {visible.map((s) => {
            const left = daysUntil(s.locked_at)
            const frozen = left !== null && left <= 0
            const publicThumbUrl =
              s.photo_bucket === 'story-photos-public' &&
              s.photo_path &&
              s.photo_visibility !== 'author_cited'
                ? supabase.storage
                    .from('story-photos-public')
                    .getPublicUrl(s.photo_path).data.publicUrl
                : null
            const showPrivatePhotoBadge = Boolean(
              s.photo_path &&
                s.photo_bucket === 'story-photos-private' &&
                user?.id === s.author_id,
            )
            return (
              <li
                key={s.id}
                className="rounded-xl border border-line bg-surface shadow-[0_1px_3px_rgba(30,36,43,0.04)] transition-shadow hover:shadow-md"
              >
                <Link
                  to={`/relato/${s.id}`}
                  className="block rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2.5 flex flex-wrap items-center gap-2">
                        <Badge tone="brand">
                          {CATEGORY_LABELS[s.category]}
                        </Badge>
                        {s.era && <Badge>{s.era}</Badge>}
                        <Badge tone="sage">
                          <VisibilityIcon visibility={s.visibility} />
                          {VISIBILITY_LABELS[s.visibility]}
                        </Badge>
                        {showPrivatePhotoBadge && (
                          <Badge tone="warn">
                            <Lock className="h-3 w-3" /> Foto particular
                          </Badge>
                        )}
                        <span className="font-sans text-xs text-ink-soft">
                          ~{readingMinutes(s.body)} min de leitura
                        </span>
                      </div>
                      <h2 className="font-serif text-xl font-semibold leading-snug text-ink">
                        {s.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-3 leading-relaxed text-ink-soft">
                        {s.body}
                      </p>
                    </div>
                    {publicThumbUrl && (
                      <img
                        src={publicThumbUrl}
                        alt={
                          s.photo_caption || `Foto da memória: ${s.title}`
                        }
                        loading="lazy"
                        className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover sm:h-20 sm:w-20"
                      />
                    )}
                  </div>
                  <div className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-xs text-ink-soft">
                    <span>{s.profiles?.display_name || 'Anônimo'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(s.published_at)}</span>
                    {frozen ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-ink-soft">Memória selada</span>
                      </>
                    ) : (
                      left !== null && (
                        <span className="ml-auto font-medium text-brand-ink">
                          Editável por {left}d
                        </span>
                      )
                    )}
                  </div>
                </Link>
                {isAdmin && (
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/70 px-5 py-2.5">
                    {confirmDeleteId === s.id ? (
                      <>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={deletingId === s.id}
                          onClick={() => removeStory(s)}
                        >
                          {deletingId === s.id
                            ? 'Excluindo…'
                            : 'Confirmar exclusão'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={deletingId === s.id}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancelar
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-ink-soft hover:text-red-700"
                        onClick={() => {
                          setConfirmDeleteId(s.id)
                          setDeleteError('')
                        }}
                      >
                        <Trash2 className="h-4 w-4" /> Excluir mensagem
                      </Button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {showInvite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-3 sm:items-center sm:p-4"
          onClick={() => setShowInvite(false)}
        >
          <div
            className="my-4 max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2
                id="invite-modal-title"
                className="font-serif text-lg font-semibold"
              >
                Compartilhe sua memória sobre mim
              </h2>
              <IconButton
                label="Fechar janela"
                onClick={() => setShowInvite(false)}
              >
                <X className="h-5 w-5" />
              </IconButton>
            </div>
            <p className="mb-4 font-serif text-sm italic leading-relaxed text-ink-soft">
              “A nossa história está espalhada na memória de muita gente. Aqui é
              o lugar de juntar cada pedaço.”
            </p>
            <WhoInviteComposer />
          </div>
        </div>
      )}
    </div>
  )
}
