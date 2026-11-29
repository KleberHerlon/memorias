import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, Feather, Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Story, Visibility } from '../lib/types'
import { CATEGORIES, CATEGORY_LABELS, VISIBILITY_LABELS } from '../lib/constants'
import { formatDate, daysUntil } from '../lib/dates'
import { Badge, Button, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'

type FeedStory = Story & { profiles: { display_name: string } | null }

type Filter = 'todos' | Visibility

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'public', label: 'Públicos' },
  { id: 'family_cited', label: 'Família' },
  { id: 'legacy_vault', label: 'Cofre' },
]

export function Feed() {
  const { user } = useAuth()
  const [stories, setStories] = useState<FeedStory[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('todos')
  const [category, setCategory] = useState<string>('')
  const [era, setEra] = useState('')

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

  const visible = useMemo(() => {
    return stories.filter((s) => {
      if (filter !== 'todos' && s.visibility !== filter) return false
      if (category && s.category !== category) return false
      if (era && !s.era.toLowerCase().includes(era.toLowerCase())) return false
      return true
    })
  }, [stories, filter, category, era])

  return (
    <div>
      <header className="mb-8">
        <p className="mb-1 text-sm font-medium uppercase tracking-widest text-brand">
          Acervo de vida
        </p>
        <h1 className="max-w-2xl font-serif text-3xl font-semibold leading-tight">
          A nossa história está espalhada na memória de muita gente. Aqui é o
          lugar de juntar cada pedaço.
        </h1>
        <p className="mt-3 max-w-xl text-ink-soft">
          Escreva suas lembranças e convide quem esteve lá para compartilhar o
          que ficou guardado — sem algoritmos, curtidas ou pressa.
        </p>
        {user ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/novo">
              <Button>
                <Plus className="h-4 w-4" /> Novo relato
              </Button>
            </Link>
            <Link to="/quem-sou-eu">
              <Button variant="secondary">
                <Feather className="h-4 w-4" /> Compartilhe sua memória sobre mim
              </Button>
            </Link>
          </div>
        ) : (
          <Link to="/entrar">
            <Button className="mt-4">Entrar / criar conta</Button>
          </Link>
        )}
      </header>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                filter === f.id
                  ? 'bg-ink text-paper'
                  : 'text-ink-soft hover:bg-line/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={`${inputClass} w-auto`}
          >
            <option value="">Todas as categorias</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            value={era}
            onChange={(e) => setEra(e.target.value)}
            placeholder="Buscar época (ex.: Anos 90)"
            className={`${inputClass} w-48`}
          />
        </div>
      </div>

      {loading ? (
        <p className="text-ink-soft">Carregando acervo…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface p-10 text-center">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
          <p className="text-ink">Nenhum relato por aqui ainda.</p>
          <p className="mt-1 text-sm text-ink-soft">
            {user
              ? 'Escreva a primeira história da sua vida.'
              : 'Entre para começar a registrar suas memórias.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((s) => {
            const left = daysUntil(s.locked_at)
            const frozen = left !== null && left <= 0
            return (
              <li key={s.id}>
                <Link
                  to={`/relato/${s.id}`}
                  className="block rounded-lg border border-line bg-surface p-5 transition-shadow hover:shadow-sm"
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{CATEGORY_LABELS[s.category]}</Badge>
                    {s.era && <Badge>{s.era}</Badge>}
                    <Badge tone="sage">{VISIBILITY_LABELS[s.visibility]}</Badge>
                  </div>
                  <h2 className="font-serif text-xl font-semibold leading-snug">
                    {s.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-ink-soft">{s.body}</p>
                  <div className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
                    <span>{s.profiles?.display_name || 'Anônimo'}</span>
                    <span>·</span>
                    <span>{formatDate(s.published_at)}</span>
                    {!frozen && left !== null && (
                      <span className="ml-auto text-brand">
                        Editável por {left}d
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
