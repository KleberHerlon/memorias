import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  Clock,
  MessageCircle,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  InteractionApproval,
  StoryInteractionRequest,
} from '../lib/types'
import { formatDate } from '../lib/dates'
import { Badge, Button, Field, inputClass } from './ui'
import { useAuth } from '../context/AuthContext'
import { dispatchNotificationEmails } from '../lib/share'

export function StoryInteractions({
  storyId,
  storyTitle,
  isAuthor,
  approvedCounterpart,
  onCommentAdded,
}: {
  storyId: string
  storyTitle: string
  isAuthor: boolean
  approvedCounterpart: boolean
  onCommentAdded: () => void
}) {
  const { user, isAdmin } = useAuth()
  const [requests, setRequests] = useState<StoryInteractionRequest[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  const currentKey = `${storyId}:${user?.id ?? 'anon'}:${isAuthor ? 'a' : 'r'}:${approvedCounterpart ? 'c' : 'n'}:${isAdmin ? 'adm' : 'u'}`

  const reloadRequests = useCallback(async () => {
    if (!user) return
    let query = supabase
      .from('story_interaction_requests')
      .select(
        '*, profiles(display_name), story_interaction_approvals(*, profiles(display_name))',
      )
      .eq('story_id', storyId)
      .order('created_at', { ascending: false })

    if (!isAuthor && !approvedCounterpart && !isAdmin) {
      query = query.eq('requester_id', user.id)
    }

    const { data, error: err } = await query
    if (err) {
      setError(err.message)
      return
    }
    setRequests((data as StoryInteractionRequest[]) ?? [])
  }, [user, storyId, isAuthor, approvedCounterpart, isAdmin])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    let query = supabase
      .from('story_interaction_requests')
      .select(
        '*, profiles(display_name), story_interaction_approvals(*, profiles(display_name))',
      )
      .eq('story_id', storyId)
      .order('created_at', { ascending: false })

    if (!isAuthor && !approvedCounterpart && !isAdmin) {
      query = query.eq('requester_id', user.id)
    }

    query.then(({ data, error: err }) => {
      if (cancelled) return
      if (err) {
        setError(err.message)
      } else {
        setRequests((data as StoryInteractionRequest[]) ?? [])
        setError('')
      }
      setLoadedKey(currentKey)
    })

    return () => {
      cancelled = true
    }
  }, [user, storyId, isAuthor, approvedCounterpart, isAdmin, currentKey])

  if (!user) {
    return (
      <section className="no-print mt-8 rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Quer comentar ou interagir nesta memória?
            </h2>
            <p className="mt-1 font-sans text-sm leading-relaxed text-ink-soft">
              Aqui as interações acontecem com cuidado e consentimento. Entre na
              sua conta para solicitar permissão às partes envolvidas.
            </p>
          </div>
          <Link
            to={`/entrar?next=/relato/${storyId}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-paper px-4 py-2.5 font-sans text-sm font-medium text-ink transition-colors hover:bg-brand-soft/45"
          >
            <UserPlus className="h-4 w-4" /> Entrar para solicitar
          </Link>
        </div>
      </section>
    )
  }

  if (loadedKey !== currentKey) {
    return null
  }

  if (isAuthor || approvedCounterpart) {
    return (
      <InteractionModerationSection
        storyId={storyId}
        requests={requests}
        storyTitle={storyTitle}
        currentUserId={user.id}
        isAuthor={isAuthor}
        isAdmin={isAdmin}
        error={error}
        statusMessage={statusMessage}
        onUpdated={(msg) => {
          setStatusMessage(msg)
          void reloadRequests()
        }}
        onError={setError}
      />
    )
  }

  const myRequest = requests.find((r) => r.requester_id === user.id) ?? null
  const otherRequests = isAdmin
    ? requests.filter((r) => r.requester_id !== user.id)
    : []

  return (
    <>
      {isAdmin && otherRequests.length > 0 && (
        <InteractionModerationSection
          storyId={storyId}
          requests={otherRequests}
          storyTitle={storyTitle}
          currentUserId={user.id}
          isAuthor={false}
          isAdmin
          error={error}
          statusMessage={statusMessage}
          onUpdated={(msg) => {
            setStatusMessage(msg)
            void reloadRequests()
          }}
          onError={setError}
        />
      )}

      <section className="no-print mt-8 rounded-xl border border-line bg-surface p-5">
        {error && (
          <p role="alert" className="mb-3 font-sans text-sm text-red-700">
            {error}
          </p>
        )}
        {statusMessage && (
          <p
            role="status"
            aria-live="polite"
            className="mb-3 font-sans text-sm font-medium text-sage-ink"
          >
            {statusMessage}
          </p>
        )}

        {!myRequest && (
          <RequestInteractionForm
            storyId={storyId}
            onRequested={() => {
              setStatusMessage(
                'Solicitação enviada! As partes receberam uma notificação.',
              )
              void reloadRequests()
            }}
            onError={setError}
          />
        )}

        {myRequest?.status === 'pending' && (
          <PendingMyRequestCard
            request={myRequest}
            onCancelled={() => {
              setStatusMessage('Solicitação cancelada.')
              void reloadRequests()
            }}
            onError={setError}
          />
        )}

        {myRequest?.status === 'approved' && (
          <ReaderCommentForm
            storyId={storyId}
            onAdded={() => {
              onCommentAdded()
            }}
          />
        )}

        {myRequest?.status === 'declined' && (
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Participação não liberada
            </h2>
            <p className="mt-1 font-sans text-sm leading-relaxed text-ink-soft">
              Sua solicitação para comentar neste relato não foi aceita pelas
              partes envolvidas, mantendo a memória reservada.
            </p>
          </div>
        )}
      </section>
    </>
  )
}

function InteractionModerationSection({
  storyId,
  requests,
  storyTitle,
  currentUserId,
  isAuthor,
  isAdmin,
  error,
  statusMessage,
  onUpdated,
  onError,
}: {
  storyId: string
  requests: StoryInteractionRequest[]
  storyTitle: string
  currentUserId: string
  isAuthor: boolean
  isAdmin: boolean
  error: string
  statusMessage: string
  onUpdated: (msg: string) => void
  onError: (err: string) => void
}) {
  const pendingRequests = requests.filter((r) => r.status === 'pending')
  const approvedRequests = requests.filter((r) => r.status === 'approved')

  if (pendingRequests.length === 0 && approvedRequests.length === 0) {
    return null
  }

  return (
    <section className="no-print mt-8 rounded-xl border border-line bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-semibold">
            Solicitações para comentar
          </h2>
          <p className="mt-0.5 font-sans text-sm text-ink-soft">
            Terceiros só podem comentar em “{storyTitle}” quando todas as
            partes (autor e citados aprovados) aceitam a participação.
          </p>
        </div>
        {pendingRequests.length > 0 && (
          <Badge tone="warn">{pendingRequests.length} pendente(s)</Badge>
        )}
      </div>

      {error && (
        <p role="alert" className="mb-3 font-sans text-sm text-red-700">
          {error}
        </p>
      )}
      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="mb-3 font-sans text-sm font-medium text-sage-ink"
        >
          {statusMessage}
        </p>
      )}

      {pendingRequests.length > 0 && (
        <ul className="space-y-3">
          {pendingRequests.map((req) => (
            <PendingRequestCard
              key={req.id}
              storyId={storyId}
              request={req}
              currentUserId={currentUserId}
              canDelete={isAdmin}
              onUpdated={onUpdated}
              onError={onError}
            />
          ))}
        </ul>
      )}

      {approvedRequests.length > 0 && (
        <div
          className={
            pendingRequests.length > 0 ? 'mt-5 border-t border-line pt-4' : ''
          }
        >
          <h3 className="mb-2 font-sans text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Participantes liberados para comentar
          </h3>
          <ul className="space-y-2">
            {approvedRequests.map((req) => (
              <ApprovedParticipantRow
                key={req.id}
                request={req}
                canRemove={isAuthor || isAdmin}
                onRemoved={() => onUpdated('Acesso de comentário removido.')}
                onError={onError}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ApprovalBadges({
  approvals,
}: {
  approvals: InteractionApproval[] | undefined
}) {
  if (!approvals || approvals.length === 0) return null
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {approvals.map((a) => {
        const name = a.profiles?.display_name || (a.role === 'author' ? 'Autor' : 'Citado')
        const roleLabel = a.role === 'author' ? 'autor' : 'citado'
        if (a.decision === 'approved') {
          return (
            <Badge key={a.id} tone="sage">
              <Check className="h-3 w-3" /> {name} ({roleLabel}) — Aceitou
            </Badge>
          )
        }
        if (a.decision === 'declined') {
          return (
            <Badge key={a.id}>
              <X className="h-3 w-3" /> {name} ({roleLabel}) — Recusou
            </Badge>
          )
        }
        return (
          <Badge key={a.id} tone="warn">
            <Clock className="h-3 w-3" /> {name} ({roleLabel}) — Aguardando
          </Badge>
        )
      })}
    </div>
  )
}

function PendingRequestCard({
  storyId,
  request: req,
  currentUserId,
  canDelete,
  onUpdated,
  onError,
}: {
  storyId: string
  request: StoryInteractionRequest
  currentUserId: string
  canDelete: boolean
  onUpdated: (msg: string) => void
  onError: (err: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const myApproval = req.story_interaction_approvals?.find(
    (a) => a.approver_id === currentUserId,
  )
  const requesterName = req.profiles?.display_name || 'Leitor(a)'

  async function removeRequest() {
    setBusy(true)
    onError('')
    const { error } = await supabase
      .from('story_interaction_requests')
      .delete()
      .eq('id', req.id)
    setBusy(false)
    if (error) {
      onError(error.message)
      return
    }
    setConfirmDelete(false)
    onUpdated('Solicitação removida.')
  }

  async function decide(decision: 'approved' | 'declined') {
    setBusy(true)
    onError('')
    const { data, error } = await supabase.rpc('decide_story_interaction', {
      p_request_id: req.id,
      p_decision: decision,
    })
    setBusy(false)
    if (error) {
      onError(error.message)
      return
    }
    void dispatchNotificationEmails(storyId)
    const updated = data as StoryInteractionRequest | null
    if (decision === 'declined') {
      onUpdated('Solicitação recusada.')
    } else if (updated?.status === 'approved') {
      onUpdated(
        `${requesterName} foi aceito(a) por todas as partes e já pode comentar.`,
      )
    } else {
      onUpdated('Sua aceitação foi registrada. Aguardando as demais partes.')
    }
  }

  return (
    <li className="rounded-xl border border-line bg-paper/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-sans text-sm font-medium text-ink">
            {requesterName}{' '}
            <span className="font-normal text-ink-soft">
              pediu para comentar · {formatDate(req.created_at)}
            </span>
          </p>
          {req.message && (
            <p className="mt-1.5 rounded-lg border border-line/80 bg-surface px-3 py-2 font-sans text-sm leading-relaxed text-ink">
              “{req.message}”
            </p>
          )}
        </div>
      </div>

      <ApprovalBadges approvals={req.story_interaction_approvals} />

      {myApproval ? (
        myApproval.decision === 'pending' ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => decide('approved')}
            >
              <Check className="h-4 w-4" />
              {busy ? 'Salvando…' : 'Aceitar participação'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => decide('declined')}
            >
              <X className="h-4 w-4" /> Recusar
            </Button>
          </div>
        ) : (
          <p className="mt-2.5 font-sans text-xs text-ink-soft">
            Você já registrou sua decisão. Aguardando a resposta das demais partes.
          </p>
        )
      ) : null}

      {canDelete && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/70 pt-2.5">
          {confirmDelete ? (
            <>
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={removeRequest}
              >
                {busy ? 'Excluindo…' : 'Confirmar exclusão'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
              >
                Cancelar
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="text-ink-soft hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" /> Excluir solicitação
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

function ApprovedParticipantRow({
  request: req,
  canRemove,
  onRemoved,
  onError,
}: {
  request: StoryInteractionRequest
  canRemove: boolean
  onRemoved: () => void
  onError: (err: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function removeAccess() {
    setBusy(true)
    onError('')
    const { error } = await supabase
      .from('story_interaction_requests')
      .delete()
      .eq('id', req.id)
    setBusy(false)
    if (error) {
      onError(error.message)
      return
    }
    onRemoved()
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/45 px-3.5 py-2.5">
      <div className="flex items-center gap-2 font-sans text-sm text-ink">
        <UserCheck className="h-4 w-4 text-sage-ink" />
        <span className="font-medium">
          {req.profiles?.display_name || 'Participante'}
        </span>
        <Badge tone="sage">Liberado(a)</Badge>
      </div>
      {canRemove &&
        (confirming ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={removeAccess}
            >
              {busy ? 'Removendo…' : 'Confirmar'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setConfirming(true)}
            className="text-ink-soft hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" /> Remover acesso
          </Button>
        ))}
    </li>
  )
}

function RequestInteractionForm({
  storyId,
  onRequested,
  onError,
}: {
  storyId: string
  onRequested: () => void
  onError: (err: string) => void
}) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)

  async function submit() {
    setSending(true)
    onError('')
    const { error } = await supabase.rpc('request_story_interaction', {
      p_story_id: storyId,
      p_message: message.trim(),
    })
    setSending(false)
    if (error) {
      onError(error.message)
      return
    }
    setMessage('')
    void dispatchNotificationEmails(storyId)
    onRequested()
  }

  return (
    <div>
      <h2 className="font-serif text-lg font-semibold">
        Quer participar desta memória?
      </h2>
      <p className="mt-1 mb-3 font-sans text-sm leading-relaxed text-ink-soft">
        Para manter o cuidado com quem viveu a história, comentários só são
        liberados após aceitação do autor e das pessoas citadas aprovadas.
      </p>
      <Field
        label="Apresentação ou motivo do pedido (opcional)"
        hint={`${message.length} / 600 caracteres`}
      >
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={2}
          maxLength={600}
          className={inputClass}
          placeholder="Ex.: Eu também estava lá nesse dia e queria deixar uma lembrança…"
        />
      </Field>
      <div className="mt-3">
        <Button type="button" onClick={submit} disabled={sending}>
          <UserPlus className="h-4 w-4" />
          {sending ? 'Enviando pedido…' : 'Solicitar permissão para comentar'}
        </Button>
      </div>
    </div>
  )
}

function PendingMyRequestCard({
  request: req,
  onCancelled,
  onError,
}: {
  request: StoryInteractionRequest
  onCancelled: () => void
  onError: (err: string) => void
}) {
  const [busy, setBusy] = useState(false)

  async function cancelRequest() {
    setBusy(true)
    onError('')
    const { error } = await supabase
      .from('story_interaction_requests')
      .delete()
      .eq('id', req.id)
    setBusy(false)
    if (error) {
      onError(error.message)
      return
    }
    onCancelled()
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-serif text-lg font-semibold">
          Solicitação enviada — aguardando aceitação das partes
        </h2>
        <Badge tone="warn">Em análise</Badge>
      </div>
      <p className="mt-1 font-sans text-sm leading-relaxed text-ink-soft">
        Assim que todas as partes envolvidas aceitarem, o espaço para comentar
        será aberto aqui e você receberá uma notificação.
      </p>
      <ApprovalBadges approvals={req.story_interaction_approvals} />
      <div className="mt-3">
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={cancelRequest}
        >
          <X className="h-4 w-4" />
          {busy ? 'Cancelando…' : 'Cancelar solicitação'}
        </Button>
      </div>
    </div>
  )
}

function ReaderCommentForm({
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
      layer_type: 'reader_comment',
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

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <MessageCircle className="h-4 w-4 text-sage-ink" />
        <h2 className="font-serif text-lg font-semibold">Seu comentário</h2>
        <Badge tone="sage">Participação aceita</Badge>
      </div>
      <p className="mb-3 font-sans text-sm text-ink-soft">
        As partes aceitaram sua participação nesta memória. Seu comentário
        aparece nas camadas abaixo do relato original.
      </p>
      {done && (
        <p
          role="status"
          aria-live="polite"
          className="mb-3 font-sans text-sm font-medium text-sage-ink"
        >
          Comentário publicado!
        </p>
      )}
      <Field label="Escreva seu comentário">
        <textarea
          value={body}
          onChange={(e) => {
            setBody(e.target.value)
            if (done) setDone(false)
          }}
          rows={3}
          className={inputClass}
          placeholder="Compartilhe sua lembrança ou mensagem…"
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
          <Send className="h-4 w-4" />
          {saving ? 'Publicando…' : 'Publicar comentário'}
        </Button>
      </div>
    </div>
  )
}
