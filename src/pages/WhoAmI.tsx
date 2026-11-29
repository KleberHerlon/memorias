import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Archive,
  Check,
  Copy,
  Feather,
  Mail,
  MessageCircle,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type {
  WhoContribution,
  WhoContributionStatus,
  WhoInvite,
  WhoTone,
} from '../lib/types'
import { INVITE_DAYS } from '../lib/constants'
import { daysUntil, formatDate, plural } from '../lib/dates'
import { Badge, Button, Field, inputClass } from '../components/ui'
import {
  WHO_TONES,
  buildWhoTemplates,
  copyText,
  mailtoWhoLink,
  shareWhoSocial,
  whatsappWhoLink,
} from '../lib/whoShare'
import { useAuth } from '../context/AuthContext'

export function WhoAmI() {
  const { user } = useAuth()
  const [invites, setInvites] = useState<WhoInvite[]>([])
  const [contribs, setContribs] = useState<WhoContribution[]>([])

  const [showForm, setShowForm] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [tone, setTone] = useState<WhoTone>('affective')
  const [customMessage, setCustomMessage] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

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

  async function createInvite() {
    setCreating(true)
    setError('')
    const { data, error: err } = await supabase
      .from('who_invites')
      .insert({
        owner_id: user!.id,
        guest_name: guestName.trim() || null,
        tone,
        message: customMessage.trim(),
      })
      .select()
      .single()
    setCreating(false)
    if (err) {
      setError(err.message)
      return
    }
    setInvites((list) => [data as WhoInvite, ...list])
    setGuestName('')
    setCustomMessage('')
    setShowForm(false)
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

      <section className="rounded-lg border border-line bg-surface p-5">
        {!showForm ? (
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold">
                Compartilhe sua memória sobre mim
              </h2>
              <p className="text-sm text-ink-soft">
                Gere um link exclusivo (válido por {INVITE_DAYS} dias) e convide
                alguém a escrever uma lembrança sobre você.
              </p>
            </div>
            <Button onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" /> Compartilhe sua memória sobre mim
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">Novo convite</h2>
              <button
                onClick={() => setShowForm(false)}
                className="text-ink-soft hover:text-ink"
                title="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <Field label="Para quem (opcional)">
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className={inputClass}
                placeholder="Nome da pessoa que vai escrever"
              />
            </Field>
            <Field label="Tom da mensagem">
              <div className="space-y-2">
                {WHO_TONES.map((t) => (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors ${
                      tone === t.id ? 'border-brand bg-brand-soft/50' : 'border-line bg-surface'
                    }`}
                  >
                    <input
                      type="radio"
                      name="who_tone"
                      checked={tone === t.id}
                      onChange={() => setTone(t.id)}
                      className="mt-1 accent-brand"
                    />
                    <span>
                      <span className="block text-sm font-medium">{t.label}</span>
                      <span className="block text-xs text-ink-soft">{t.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Mensagem personalizada (opcional)" hint="Se vazio, usamos o texto padrão do tom escolhido.">
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                rows={3}
                className={inputClass}
                placeholder="Ex.: Tio, lembra daquelas viagens à praia? Me conta o que ficou…"
              />
            </Field>
            <div className="flex items-center gap-3">
              <Button onClick={createInvite} disabled={creating}>
                <Feather className="h-4 w-4" />
                {creating ? 'Gerando…' : 'Gerar link de convite'}
              </Button>
              {error && <span className="text-sm text-red-700">{error}</span>}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-1 font-serif text-lg font-semibold">Convites enviados</h2>
        <p className="mb-4 text-sm text-ink-soft">
          Cada convite vale por {INVITE_DAYS} dias e pode ser compartilhado até ser
          respondido.
        </p>

        {invites.length === 0 ? (
          <p className="rounded-md border border-dashed border-line p-4 text-sm text-ink-soft">
            Nenhum convite ainda. Use o botão acima para começar.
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

function WhoShareButtons({ invite }: { invite: WhoInvite }) {
  const [copied, setCopied] = useState(false)

  const args = {
    tone: invite.tone,
    guestName: invite.guest_name,
    token: invite.invite_token,
    expiresAt: invite.expires_at,
    custom: invite.message || undefined,
  }
  const templates = buildWhoTemplates(args)

  async function onCopy(text: string) {
    await copyText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function onSocial() {
    const ok = await shareWhoSocial(templates.social)
    if (!ok) await onCopy(templates.social)
  }

  const btn =
    'inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-paper'

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappWhoLink(args)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sage/90"
      >
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
      </a>
      <a href={mailtoWhoLink(args)} className={btn}>
        <Mail className="h-3.5 w-3.5" /> E-mail
      </a>
      <button onClick={onSocial} className={btn}>
        <Share2 className="h-3.5 w-3.5" /> Redes
      </button>
      <button onClick={() => onCopy(templates.copy)} className={btn}>
        <Copy className="h-3.5 w-3.5" /> {copied ? 'Copiado!' : 'Copiar'}
      </button>
    </div>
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
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{c.guest_name || 'Anônimo'}</span>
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
