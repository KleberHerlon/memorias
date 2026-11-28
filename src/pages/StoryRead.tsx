import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, Lock, Pencil, Plus, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Story, StoryCitation, StoryCitationPublic, StoryLayer } from '../lib/types'
import { CATEGORY_LABELS, VISIBILITY_LABELS } from '../lib/constants'
import { daysUntil, formatDate, plural } from '../lib/dates'
import { Badge, Button, Field, inputClass } from '../components/ui'
import { CitationForm, emptyCitation } from '../components/CitationForm'
import type { CitationDraft } from '../components/CitationForm'
import { CitationShareButtons } from '../components/CitationShare'
import { useAuth } from '../context/AuthContext'
import { sendInviteEmail } from '../lib/share'

type LayerWithAuthor = StoryLayer & { profiles: { display_name: string } | null }

export function StoryRead() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [story, setStory] = useState<Story | null>(null)
  const [authorName, setAuthorName] = useState('')
  const [layers, setLayers] = useState<LayerWithAuthor[]>([])
  const [citations, setCitations] = useState<StoryCitationPublic[]>([])
  const [authorCitations, setAuthorCitations] = useState<StoryCitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function reloadCitations() {
    if (!id) return
    const [lRes, cRes, aRes] = await Promise.all([
      supabase.from('story_layers').select('*, profiles(display_name)').eq('story_id', id).order('created_at', { ascending: true }),
      supabase.from('story_citations_view').select('*').eq('story_id', id),
      supabase.from('story_citations').select('*').eq('story_id', id).order('created_at', { ascending: true }),
    ])
    setLayers((lRes.data as LayerWithAuthor[]) ?? [])
    setCitations((cRes.data as StoryCitationPublic[]) ?? [])
    setAuthorCitations((aRes.data as StoryCitation[]) ?? [])
  }

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    supabase
      .from('stories')
      .select('*, profiles(display_name)')
      .eq('id', id)
      .single()
      .then(({ data, error: err }) => {
        if (cancelled) return
        if (err) {
          setError('Relato não encontrado ou sem permissão de leitura.')
        } else {
          const s = data as Story & { profiles: { display_name: string } | null }
          setStory(s)
          setAuthorName(s.profiles?.display_name || 'Anônimo')
        }
        setLoading(false)
      })
    reloadCitations()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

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
            Notas e atualizações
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
                <LayerCitations layerId={l.id} citations={authorCitations} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {citations.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-serif text-lg font-semibold">Citados</h2>
          <ul className="space-y-2">
            {isAuthor
              ? authorCitations
                  .filter((c) => !c.layer_id)
                  .map((c) => (
                    <AuthorCitationRow
                      key={c.id}
                      citation={c}
                      authorName={authorName}
                      storyTitle={story.title}
                    />
                  ))
              : citations.map((c) => <CitationRow key={c.id} citation={c} />)}
          </ul>
        </section>
      )}

      {isAuthor && (
        <section className="mt-8 rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-1 font-serif text-lg font-semibold">
            Adicionar nota de atualização
          </h2>
          <p className="mb-3 text-sm text-ink-soft">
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

function LayerCitations({
  layerId,
  citations,
}: {
  layerId: string
  citations: StoryCitation[]
}) {
  const linked = citations.filter((c) => c.layer_id === layerId)
  if (linked.length === 0) return null
  return (
    <ul className="mt-2 space-y-1 border-t border-line pt-2">
      {linked.map((c) => (
        <li key={c.id} className="flex items-center gap-2 text-sm">
          <span className="font-medium">{c.name}</span>
          <CitationStatusBadge status={c.status} />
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
    <li className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3">
      <span className="font-medium">{c.display_name}</span>
      {badge}
    </li>
  )
}

function AuthorCitationRow({
  citation: c,
  authorName,
  storyTitle,
}: {
  citation: StoryCitation
  authorName: string
  storyTitle: string
}) {
  const pending = c.status === 'pending'
  const left = daysUntil(c.expires_at)

  return (
    <li className="rounded-lg border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-medium">{c.name}</span>
          <div className="mt-1 flex flex-wrap gap-2">
            <CitationStatusBadge status={c.status} />
            {pending && left !== null && left > 0 && (
              <span className="text-xs text-ink-soft">
                {left} {plural(left, 'dia')} restantes
              </span>
            )}
          </div>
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
    setDrafts((d) => d.map((draft, idx) => (idx === i ? { ...draft, ...patch } : draft)))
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

      <div className="mt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-ink-soft">Citar pessoas nesta nota</span>
          <Button variant="secondary" onClick={() => setDrafts((d) => [...d, emptyCitation()])}>
            <Plus className="h-4 w-4" /> Adicionar citado
          </Button>
        </div>
        {drafts.map((d, i) => (
          <CitationForm
            key={i}
            draft={d}
            onChange={(patch) => updateDraft(i, patch)}
            onRemove={() => setDrafts((list) => list.filter((_, idx) => idx !== i))}
          />
        ))}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Button onClick={submit} disabled={saving || (!body.trim() && !drafts.some((d) => d.name.trim()))}>
          <Send className="h-4 w-4" />
          {saving ? 'Salvando…' : 'Publicar nota'}
        </Button>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    </div>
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
