import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Lock, Pencil, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Story, StoryCitationPublic, StoryLayer } from '../lib/types'
import { CATEGORY_LABELS, VISIBILITY_LABELS } from '../lib/constants'
import { daysUntil, formatDate, plural } from '../lib/dates'
import { Badge, Button, Field, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'

type LayerWithAuthor = StoryLayer & { profiles: { display_name: string } | null }

export function StoryRead() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [story, setStory] = useState<Story | null>(null)
  const [authorName, setAuthorName] = useState('')
  const [layers, setLayers] = useState<LayerWithAuthor[]>([])
  const [citations, setCitations] = useState<StoryCitationPublic[]>([])
  const [loading, setLoading] = useState(true)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    Promise.all([
      supabase.from('stories').select('*, profiles(display_name)').eq('id', id).single(),
      supabase.from('story_layers').select('*, profiles(display_name)').eq('story_id', id).order('created_at', { ascending: true }),
      supabase.from('story_citations_view').select('*').eq('story_id', id),
    ]).then(([sRes, lRes, cRes]) => {
      if (cancelled) return
      if (sRes.error) {
        setError('Relato não encontrado ou sem permissão de leitura.')
      } else {
        const s = sRes.data as Story & { profiles: { display_name: string } | null }
        setStory(s)
        setAuthorName(s.profiles?.display_name || 'Anônimo')
      }
      setLayers((lRes.data as LayerWithAuthor[]) ?? [])
      setCitations((cRes.data as StoryCitationPublic[]) ?? [])
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [id])

  async function addNote() {
    if (!story || !note.trim()) return
    setSaving(true)
    const { error: err } = await supabase.from('story_layers').insert({
      story_id: story.id,
      author_id: user!.id,
      layer_type: 'author_note',
      body: note.trim(),
    })
    setSaving(false)
    if (err) {
      setError(err.message)
    } else {
      setNote('')
      const { data } = await supabase
        .from('story_layers')
        .select('*, profiles(display_name)')
        .eq('story_id', story.id)
        .order('created_at', { ascending: true })
      setLayers((data as LayerWithAuthor[]) ?? [])
    }
  }

  if (loading) return <p className="text-ink-soft">Carregando relato…</p>
  if (error || !story)
    return (
      <div className="rounded-lg border border-line bg-surface p-10 text-center">
        <p className="text-ink">{error ?? 'Relato não encontrado.'}</p>
        <Link to="/" className="mt-3 inline-block text-sm text-brand">
          ← Voltar ao acervo
        </Link>
      </div>
    )

  const isAuthor = story.author_id === user?.id
  const left = daysUntil(story.locked_at)
  const frozen = left !== null && left <= 0
  const approvedForMe = citations.some(
    (c) => c.status === 'approved' && c.counterpart_profile_id === user?.id,
  )

  return (
    <article>
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Acervo
      </Link>

      <header className="mb-6 border-b border-line pb-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="brand">{CATEGORY_LABELS[story.category]}</Badge>
          {story.era && <Badge>{story.era}</Badge>}
          <Badge tone="sage">{VISIBILITY_LABELS[story.visibility]}</Badge>
        </div>
        <h1 className="font-serif text-3xl font-semibold leading-tight">
          {story.title}
        </h1>
        <p className="mt-2 text-sm text-ink-soft">
          Por {authorName} · {formatDate(story.published_at)}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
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
            <Link to={`/relato/${story.id}/editar`}>
              <Button variant="secondary" className="px-3 py-1.5 text-sm">
                <Pencil className="h-3.5 w-3.5" /> Editar
              </Button>
            </Link>
          )}
        </div>
      </header>

      <div className="prose-reading rounded-lg border border-line bg-surface p-6 md:p-8">
        {story.body}
      </div>

      {layers.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-lg font-semibold">
            Camadas e contribuições
          </h2>
          <ul className="space-y-3">
            {layers.map((l) => (
              <li
                key={l.id}
                className={`rounded-r-lg border border-line bg-surface p-4 border-l-4 ${
                  l.layer_type === 'author_note'
                    ? 'border-l-brand'
                    : 'border-l-sage'
                }`}
              >
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-soft">
                  {l.layer_type === 'author_note'
                    ? 'Nota do autor'
                    : 'Complemento da contraparte'}{' '}
                  · {l.profiles?.display_name || 'Anônimo'} ·{' '}
                  {formatDate(l.created_at)}
                </p>
                <p className="whitespace-pre-wrap text-ink">{l.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {citations.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-lg font-semibold">Citados</h2>
          <ul className="space-y-2">
            {citations.map((c) => (
              <CitationRow key={c.id} citation={c} isAuthor={isAuthor} />
            ))}
          </ul>
        </section>
      )}

      {isAuthor && (
        <section className="mt-8 rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-3 font-serif text-lg font-semibold">
            Adicionar nota de atualização
          </h2>
          <Field label="Nota (visível abaixo do texto original)">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className={inputClass}
              placeholder="Ex.: Nota em 2029 — hoje enxergo isso diferente…"
            />
          </Field>
          <div className="mt-3 flex items-center gap-3">
            <Button onClick={addNote} disabled={saving || !note.trim()}>
              <Send className="h-4 w-4" />
              {saving ? 'Salvando…' : 'Publicar nota'}
            </Button>
            {error && <span className="text-sm text-red-700">{error}</span>}
          </div>
        </section>
      )}

      {approvedForMe && (
        <section className="mt-8 rounded-lg border border-sage bg-sage-soft p-5">
          <h2 className="mb-2 font-serif text-lg font-semibold">
            Seu complemento
          </h2>
          <p className="mb-3 text-sm text-ink-soft">
            Você foi citado(a) e aprovou este relato. Conte sua versão abaixo —
            ela aparece como uma camada separada, sem alterar o texto original.
          </p>
          <ComplementForm storyId={story.id} />
        </section>
      )}
    </article>
  )
}

function CitationRow({
  citation: c,
  isAuthor,
}: {
  citation: StoryCitationPublic
  isAuthor: boolean
}) {
  const status = c.effective_status
  let badge: ReactNode = null

  if (status === 'approved') {
    badge = <Badge tone="sage">Aprovado</Badge>
  } else if (status === 'pending') {
    const left = daysUntil(c.expires_at)
    badge = (
      <Badge tone="warn">
        <Clock className="h-3 w-3" />{' '}
        {isAuthor
          ? `Aguardando — ${left ?? 0} ${plural(left ?? 0, 'dia')} restantes`
          : 'Aguardando resposta'}
      </Badge>
    )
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
    <li className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3">
      <span className="font-medium">{c.display_name}</span>
      {badge}
    </li>
  )
}

function ComplementForm({ storyId }: { storyId: string }) {
  const { user } = useAuth()
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  async function submit() {
    if (!user || !body.trim()) return
    setSaving(true)
    const { error } = await supabase.from('story_layers').insert({
      story_id: storyId,
      author_id: user.id,
      layer_type: 'counterpart_complement',
      body: body.trim(),
    })
    setSaving(false)
    if (!error) {
      setDone(true)
      setBody('')
    }
  }

  if (done)
    return (
      <p className="text-sm font-medium text-sage">
        Complemento publicado. Obrigado por compartilhar sua versão.
      </p>
    )

  return (
    <div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        className={inputClass}
        placeholder="Sua versão da história…"
      />
      <div className="mt-3">
        <Button onClick={submit} disabled={saving || !body.trim()}>
          {saving ? 'Salvando…' : 'Publicar complemento'}
        </Button>
      </div>
    </div>
  )
}
