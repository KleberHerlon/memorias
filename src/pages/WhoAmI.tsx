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
import { Badge, Button } from '../components/ui'
import { WHO_TONES } from '../lib/whoShare'
import { WhoInviteComposer } from '../components/WhoInviteComposer'
import { WhoShareButtons } from '../components/WhoShareButtons'
import { useAuth } from '../context/AuthContext'

export function WhoAmI() {
  const { user } = useAuth()
  const [invites, setInvites] = useState<WhoInvite[]>([])
  const [contribs, setContribs] = useState<WhoContribution[]>([])

  async function reload() {
    if (!user) return
    const [iRes, cRes] = await Promise.all([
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
    ])
    setInvites((iRes.data as WhoInvite[]) ?? [])
    setContribs((cRes.data as WhoContribution[]) ?? [])
  }

  useEffect(() => {
    if (user) reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  if (!user) {
    return (
      <div className="rounded-lg border border-line bg-surface p-10 text-center">
        <p className="text-ink">Entre para reunir memórias sobre você.</p>
        <Link to="/entrar" className="mt-3 inline-block text-sm text-brand">
          Entrar / criar conta
        </Link>
      </div>
    )
  }

  async function setContribStatus(id: string, status: WhoContributionStatus) {
    const { error: err } = await supabase
      .from('who_contributions')
      .update({ status })
      .eq('id', id)
    if (!err) setContribs((list) => list.map((c) => (c.id === id ? { ...c, status } : c)))
  }

  async function removeContribution(id: string) {
    const { error: err } = await supabase.from('who_contributions').delete().eq('id', id)
    if (!err) setContribs((list) => list.filter((c) => c.id !== id))
  }

  async function removeInvite(id: string) {
    const { error: err } = await supabase.from('who_invites').delete().eq('id', id)
    if (!err) setInvites((list) => list.filter((i) => i.id !== id))
  }

  const pendingCount = contribs.filter((c) => c.status === 'pending').length

  return (
    <div className="space-y-6">
      <header>
        <p className="mb-1 text-sm font-medium uppercase tracking-widest text-brand">
          Quem sou eu
        </p>
        <h1 className="font-serif text-2xl font-semibold leading-tight">
          A nossa história está espalhada na memória de muita gente.
        </h1>
        <p className="mt-1 text-ink-soft">
          Convide quem fez parte da sua caminhada para compartilhar o que ficou
          guardado.
        </p>
      </header>

      <section className="rounded-lg border border-brand/20 bg-brand-soft/50 p-5">
        <h2 className="font-serif text-lg font-semibold">
          Compartilhe sua memória sobre mim
        </h2>
        <p className="mb-4 text-sm text-ink-soft">
          Gere um link exclusivo (válido por {INVITE_DAYS} dias) e convide alguém
          a escrever uma lembrança sobre você.
        </p>
        <WhoInviteComposer onCreated={(inv) => setInvites((l) => [inv, ...l])} />
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-1 font-serif text-lg font-semibold">Convites enviados</h2>
        <p className="mb-4 text-sm text-ink-soft">
          Cada convite vale por {INVITE_DAYS} dias e pode ser compartilhado até ser
          respondido.
        </p>

        {invites.length === 0 ? (
          <p className="rounded-md border border-dashed border-line p-4 text-sm text-ink-soft">
            Nenhum convite ainda. Use o bloco acima para começar.
          </p>
        ) : (
          <ul className="space-y-3">
            {invites.map((inv) => (
              <InviteRow key={inv.id} invite={inv} onRemove={removeInvite} />
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold">Memórias recebidas</h2>
          {pendingCount > 0 && <Badge tone="warn">{pendingCount} para curar</Badge>}
        </div>

        {contribs.length === 0 ? (
          <p className="rounded-md border border-dashed border-line p-4 text-sm text-ink-soft">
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
  onRemove,
}: {
  invite: WhoInvite
  onRemove: (id: string) => void
}) {
  const left = daysUntil(invite.expires_at)
  const expired = invite.status === 'pending' && left !== null && left <= 0
  const shareable = invite.status === 'pending' && !expired

  return (
    <li className="rounded-lg border border-line bg-paper/50 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-medium">{invite.guest_name || 'Convite anônimo'}</span>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {invite.status === 'pending' && !expired && (
              <Badge tone="warn">
                Aguardando — {left} {plural(left ?? 0, 'dia')} restantes
              </Badge>
            )}
            {invite.status === 'pending' && expired && <Badge>Expirado</Badge>}
            {invite.status === 'submitted' && <Badge tone="sage">Respondido</Badge>}
            {invite.status === 'expired' && <Badge>Expirado</Badge>}
            <span className="text-xs text-ink-soft">
              {WHO_TONES.find((t) => t.id === invite.tone)?.label}
            </span>
          </div>
        </div>
        <button
          onClick={() => onRemove(invite.id)}
          className="text-ink-soft hover:text-red-700"
          title="Remover convite"
        >
          <Trash2 className="h-4 w-4" />
        </button>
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
  return (
    <li className="rounded-lg border border-line bg-paper/50 p-4">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="font-medium">{c.guest_name || 'Anônimo'}</span>
          {(c.relationship || c.context_note) && (
            <span className="ml-2 text-sm text-ink-soft">
              {[c.relationship, c.context_note].filter(Boolean).join(' • ')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {c.status === 'approved' && <Badge tone="sage">No seu perfil</Badge>}
          {c.status === 'pending' && <Badge tone="warn">Aguardando curadoria</Badge>}
          {c.status === 'archived' && <Badge>Arquivado</Badge>}
          <span className="text-xs text-ink-soft">{formatDate(c.created_at)}</span>
        </div>
      </div>
      <p className="whitespace-pre-wrap text-ink">{c.body}</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {c.status !== 'approved' && (
          <Button
            variant="secondary"
            className="px-3 py-1.5 text-sm"
            onClick={() => onStatus(c.id, 'approved')}
          >
            <Check className="h-3.5 w-3.5" /> Aprovar no perfil
          </Button>
        )}
        {c.status !== 'archived' && (
          <Button
            variant="ghost"
            className="px-3 py-1.5 text-sm"
            onClick={() => onStatus(c.id, 'archived')}
          >
            <Archive className="h-3.5 w-3.5" /> Arquivar
          </Button>
        )}
        <button
          onClick={() => onRemove(c.id)}
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-ink-soft hover:text-red-700"
          title="Excluir"
        >
          <Trash2 className="h-3.5 w-3.5" /> Excluir
        </button>
      </div>
    </li>
  )
}
