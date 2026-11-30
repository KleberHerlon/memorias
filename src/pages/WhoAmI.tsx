import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, Check, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  WhoContribution,
  WhoContributionStatus,
  WhoInvite,
} from '../lib/types'
import { INVITE_DAYS } from '../lib/constants'
import { daysUntil, formatDate, plural } from '../lib/dates'
import { Badge, Button, IconButton } from '../components/ui'
import { WaxSeal } from '../components/WaxSeal'
import { WHO_TONES } from '../lib/whoShare'
import { WhoInviteComposer } from '../components/WhoInviteComposer'
import { WhoShareButtons } from '../components/WhoShareButtons'
import { useAuth } from '../context/AuthContext'

export function WhoAmI() {
  const { user } = useAuth()
  const [invites, setInvites] = useState<WhoInvite[]>([])
  const [contribs, setContribs] = useState<WhoContribution[]>([])
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return
    let cancelled = false
    Promise.all([
      supabase
        .from('who_invites')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('who_contributions')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
    ]).then(([iRes, cRes]) => {
      if (cancelled) return
      setInvites((iRes.data as WhoInvite[]) ?? [])
      setContribs((cRes.data as WhoContribution[]) ?? [])
      window.dispatchEvent(new Event('memorias:who-updated'))
    })
    return () => {
      cancelled = true
    }
  }, [user])

  if (!user) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
        <p className="text-ink">Entre para reunir memórias sobre você.</p>
        <Link
          to="/entrar"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline"
        >
          Entrar / criar conta
        </Link>
      </div>
    )
  }

  function flashStatus(msg: string) {
    setStatusMessage(msg)
    window.setTimeout(() => setStatusMessage(''), 3000)
  }

  async function setContribStatus(id: string, status: WhoContributionStatus) {
    setError('')
    const { error: err } = await supabase
      .from('who_contributions')
      .update({ status })
      .eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    setContribs((list) =>
      list.map((c) => (c.id === id ? { ...c, status } : c)),
    )
    window.dispatchEvent(new Event('memorias:who-updated'))
    flashStatus(
      status === 'approved'
        ? 'Memória aprovada no seu perfil.'
        : 'Memória arquivada.',
    )
  }

  async function removeContribution(id: string) {
    setError('')
    const { error: err } = await supabase
      .from('who_contributions')
      .delete()
      .eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    setContribs((list) => list.filter((c) => c.id !== id))
    window.dispatchEvent(new Event('memorias:who-updated'))
    flashStatus('Memória excluída.')
  }

  async function removeInvite(id: string) {
    setError('')
    const { error: err } = await supabase
      .from('who_invites')
      .delete()
      .eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    setInvites((list) => list.filter((i) => i.id !== id))
    flashStatus('Convite removido.')
  }

  const pendingCount = contribs.filter((c) => c.status === 'pending').length
  const responseCounts = new Map<string, number>()
  for (const c of contribs) {
    responseCounts.set(c.invite_id, (responseCounts.get(c.invite_id) ?? 0) + 1)
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="mb-1 font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
          Quem sou eu
        </p>
        <h1 className="font-serif text-2xl font-semibold leading-tight">
          A nossa história está espalhada na memória de muita gente. Aqui é o
          lugar de juntar cada pedaço.
        </h1>
        <p className="mt-1.5 text-ink-soft">
          Convide quem caminhou ao seu lado para compartilhar o que ficou
          guardado — você lê com calma e escolhe o que entra no seu perfil.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-2.5 font-sans text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-lg border border-sage/30 bg-sage-soft px-4 py-2.5 font-sans text-sm font-medium text-sage-ink"
        >
          {statusMessage}
        </p>
      )}

      <section className="rounded-xl border border-brand/25 bg-brand-soft/45 p-5">
        <div className="mb-4 flex items-start gap-3">
          <WaxSeal size={38} className="mt-0.5" />
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Compartilhe sua memória sobre mim
            </h2>
            <p className="font-sans text-sm leading-relaxed text-ink-soft">
              Gere um link (válido por {INVITE_DAYS} dias) e convide uma ou
              várias pessoas para escrever lembranças sobre você.
            </p>
          </div>
        </div>
        <WhoInviteComposer
          onCreated={(inv) => setInvites((l) => [inv, ...l])}
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-1 font-serif text-lg font-semibold">
          Convites enviados
        </h2>
        <p className="mb-4 font-sans text-sm text-ink-soft">
          Cada convite vale por {INVITE_DAYS} dias, pode ser enviado para
          várias pessoas e continua aceitando respostas até o fim do prazo.
        </p>

        {invites.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 font-sans text-sm leading-relaxed text-ink-soft">
            Nenhum convite ainda. Use o bloco acima para começar.
          </p>
        ) : (
          <ul className="space-y-3">
            {invites.map((inv) => (
              <InviteRow
                key={inv.id}
                invite={inv}
                responseCount={responseCounts.get(inv.id) ?? 0}
                onRemove={removeInvite}
              />
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold">
            Memórias recebidas
          </h2>
          {pendingCount > 0 && (
            <Badge tone="warn">{pendingCount} para curar</Badge>
          )}
        </div>

        {contribs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 font-sans text-sm leading-relaxed text-ink-soft">
            As memórias que escreverem sobre você aparecem aqui para você ler,
            aprovar ou arquivar.
          </p>
        ) : (
          <ul className="space-y-3">
            {contribs.map((c) => (
              <ContributionRow
                key={c.id}
                contribution={c}
                onStatus={setContribStatus}
                onRemove={removeContribution}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function InviteRow({
  invite,
  responseCount,
  onRemove,
}: {
  invite: WhoInvite
  responseCount: number
  onRemove: (id: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const left = daysUntil(invite.expires_at)
  const expired = invite.status === 'expired' || (left !== null && left <= 0)
  const shareable = !expired
  const expiringSoon = shareable && left !== null && left <= 4

  return (
    <li className="rounded-xl border border-line bg-paper/50 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="font-medium break-words">
            {invite.guest_name || 'Convite aberto'}
          </span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {!expired ? (
              <Badge tone={responseCount > 0 ? 'sage' : 'warn'}>
                Ativo — {left} {plural(left ?? 0, 'dia')}{' '}
                {plural(left ?? 0, 'restante')}
              </Badge>
            ) : (
              <Badge>Expirado</Badge>
            )}
            {responseCount > 0 && (
              <Badge tone="sage">
                {responseCount} {plural(responseCount, 'resposta')}
              </Badge>
            )}
            <span className="font-sans text-xs text-ink-soft">
              {WHO_TONES.find((t) => t.id === invite.tone)?.label}
            </span>
          </div>
          {expiringSoon && (
            <p className="mt-1 font-sans text-xs font-medium text-brand-ink">
              Expira em breve — reenvie o lembrete se desejar.
            </p>
          )}
        </div>

        {confirming ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="danger"
              onClick={() => onRemove(invite.id)}
            >
              Confirmar exclusão
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
          </div>
        ) : (
          <IconButton
            label="Remover convite"
            tone="danger"
            onClick={() => setConfirming(true)}
          >
            <Trash2 className="h-4 w-4" />
          </IconButton>
        )}
      </div>

      {shareable && (
        <div className="mt-3 border-t border-line pt-3">
          <WhoShareButtons invite={invite} />
        </div>
      )}
    </li>
  )
}

function ContributionRow({
  contribution: c,
  onStatus,
  onRemove,
}: {
  contribution: WhoContribution
  onStatus: (id: string, status: WhoContributionStatus) => void
  onRemove: (id: string) => void
}) {
  const [confirming, setConfirming] = useState(false)

  return (
    <li className="rounded-xl border border-line bg-paper/50 p-4">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="font-medium break-words">
            {c.guest_name || 'Anônimo'}
          </span>
          {(c.relationship || c.context_note) && (
            <span className="ml-2 font-sans text-xs text-ink-soft">
              {[c.relationship, c.context_note].filter(Boolean).join(' • ')}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.status === 'approved' && <Badge tone="sage">No seu perfil</Badge>}
          {c.status === 'pending' && (
            <Badge tone="warn">Aguardando curadoria</Badge>
          )}
          {c.status === 'archived' && <Badge>Arquivado</Badge>}
          <span className="font-sans text-xs text-ink-soft">
            {formatDate(c.created_at)}
          </span>
        </div>
      </div>
      <p className="whitespace-pre-wrap leading-relaxed text-ink">{c.body}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {c.status !== 'approved' && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => onStatus(c.id, 'approved')}
          >
            <Check className="h-4 w-4" /> Aprovar no perfil
          </Button>
        )}
        {c.status !== 'archived' && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => onStatus(c.id, 'archived')}
          >
            <Archive className="h-4 w-4" /> Arquivar
          </Button>
        )}
        {confirming ? (
          <>
            <Button
              type="button"
              variant="danger"
              onClick={() => onRemove(c.id)}
            >
              Confirmar exclusão
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="ghost"
            className="text-ink-soft hover:text-red-700"
            onClick={() => setConfirming(true)}
          >
            <Trash2 className="h-4 w-4" /> Excluir
          </Button>
        )}
      </div>
    </li>
  )
}
