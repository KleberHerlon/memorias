import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  Copy,
  KeyRound,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { getAppBasePath } from '../lib/basePath'
import { formatDate } from '../lib/dates'
import { copyText, normalizeWhatsappPhone } from '../lib/share'
import { Badge, Button, inputClass } from './ui'

interface AdminUserItem {
  id: string
  email: string
  display_name: string
  is_admin: boolean
  whatsapp: string | null
  created_at: string
  last_sign_in_at: string | null
}

function getRecoveryRedirectUrl(): string {
  const base = getAppBasePath().replace(/\/+$/, '')
  return `${window.location.origin}${base}/redefinir-senha`
}

export function AdminUsersPanel() {
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [recoveryLinks, setRecoveryLinks] = useState<Record<string, string>>(
    {},
  )
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    userId: string
    ok: boolean
    text: string
  } | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    const { data, error: err } = await supabase.functions.invoke('admin-users', {
      body: { action: 'list' },
    })
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }
    const res = data as { users?: AdminUserItem[]; error?: string } | null
    if (res?.error) {
      setError(res.error)
      return
    }
    setUsers(res?.users ?? [])
  }, [])

  useEffect(() => {
    let cancelled = false
    supabase.functions
      .invoke('admin-users', { body: { action: 'list' } })
      .then(({ data, error: err }) => {
        if (cancelled) return
        setLoading(false)
        if (err) {
          setError(err.message)
          return
        }
        const res = data as { users?: AdminUserItem[]; error?: string } | null
        if (res?.error) {
          setError(res.error)
          return
        }
        setUsers(res?.users ?? [])
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function sendRecoveryEmail(u: AdminUserItem) {
    setBusyUserId(u.id)
    setFeedback(null)
    const { data, error: err } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'send_recovery',
        email: u.email,
        redirectTo: getRecoveryRedirectUrl(),
      },
    })
    setBusyUserId(null)
    const res = data as { ok?: boolean; error?: string } | null
    if (err || res?.error) {
      setFeedback({
        userId: u.id,
        ok: false,
        text: err?.message ?? res?.error ?? 'Falha ao enviar e-mail.',
      })
      return
    }
    setFeedback({
      userId: u.id,
      ok: true,
      text: `E-mail de redefinição enviado para ${u.email}.`,
    })
  }

  async function generateRecoveryLink(u: AdminUserItem) {
    setBusyUserId(u.id)
    setFeedback(null)
    const { data, error: err } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'generate_recovery_link',
        email: u.email,
        redirectTo: getRecoveryRedirectUrl(),
      },
    })
    setBusyUserId(null)
    const res = data as {
      ok?: boolean
      action_link?: string
      error?: string
    } | null
    if (err || res?.error || !res?.action_link) {
      setFeedback({
        userId: u.id,
        ok: false,
        text: err?.message ?? res?.error ?? 'Não foi possível gerar o link.',
      })
      return
    }
    setRecoveryLinks((prev) => ({ ...prev, [u.id]: res.action_link! }))
    setFeedback({
      userId: u.id,
      ok: true,
      text: 'Link de redefinição gerado abaixo (válido para uso único).',
    })
  }

  async function saveDirectPassword(u: AdminUserItem) {
    if (newPassword.length < 6) {
      setFeedback({
        userId: u.id,
        ok: false,
        text: 'A nova senha deve ter no mínimo 6 caracteres.',
      })
      return
    }
    setBusyUserId(u.id)
    setFeedback(null)
    const { data, error: err } = await supabase.functions.invoke('admin-users', {
      body: {
        action: 'set_password',
        userId: u.id,
        password: newPassword,
      },
    })
    setBusyUserId(null)
    const res = data as { ok?: boolean; error?: string } | null
    if (err || res?.error) {
      setFeedback({
        userId: u.id,
        ok: false,
        text: err?.message ?? res?.error ?? 'Falha ao redefinir a senha.',
      })
      return
    }
    setEditingUserId(null)
    setNewPassword('')
    setFeedback({
      userId: u.id,
      ok: true,
      text: `Senha de ${u.display_name || u.email} atualizada.`,
    })
  }

  async function copyRecoveryLink(userId: string, link: string) {
    const ok = await copyText(link)
    if (ok) {
      setCopiedUserId(userId)
      setTimeout(() => setCopiedUserId(null), 2000)
    }
  }

  const term = search.trim().toLowerCase()
  const filtered = term
    ? users.filter(
        (u) =>
          u.display_name.toLowerCase().includes(term) ||
          u.email.toLowerCase().includes(term),
      )
    : users

  return (
    <section className="rounded-xl border border-brand/30 bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-brand-soft p-2 text-brand-ink">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Administração de usuários e senhas
            </h2>
            <p className="font-sans text-sm leading-relaxed text-ink-soft">
              Envie e-mail de recuperação, gere link direto para WhatsApp ou
              redefina a senha de qualquer usuário.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={loading}
          onClick={loadUsers}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </Button>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass} pl-9`}
          placeholder="Buscar por nome ou e-mail…"
        />
      </div>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-red-50 px-3.5 py-2.5 font-sans text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="font-sans text-sm text-ink-soft">Carregando usuários…</p>
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-4 font-sans text-sm text-ink-soft">
          Nenhum usuário encontrado.
        </p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((u) => {
            const busy = busyUserId === u.id
            const link = recoveryLinks[u.id]
            const waPhone = normalizeWhatsappPhone(u.whatsapp)
            const waHref = link
              ? `${waPhone ? `https://wa.me/${waPhone}` : 'https://wa.me/'}?text=${encodeURIComponent(
                  `Olá${u.display_name ? `, ${u.display_name}` : ''}! Segue o link para redefinir sua senha no Memórias: ${link}`,
                )}`
              : ''

            return (
              <li
                key={u.id}
                className="rounded-xl border border-line bg-paper/45 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium break-words text-ink">
                        {u.display_name || 'Sem nome'}
                      </span>
                      {u.is_admin && <Badge tone="brand">Admin</Badge>}
                    </div>
                    <p className="truncate font-sans text-xs text-ink-soft">
                      {u.email}
                    </p>
                    <p className="mt-0.5 font-sans text-[11px] text-ink-soft">
                      Cadastro: {formatDate(u.created_at)}
                      {u.last_sign_in_at
                        ? ` · Último acesso: ${formatDate(u.last_sign_in_at)}`
                        : ' · Nunca acessou'}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => sendRecoveryEmail(u)}
                  >
                    <Mail className="h-4 w-4" /> Enviar e-mail de reset
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => generateRecoveryLink(u)}
                  >
                    <MessageCircle className="h-4 w-4" /> Gerar link p/ WhatsApp
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      setEditingUserId((cur) => (cur === u.id ? null : u.id))
                      setNewPassword('')
                      setFeedback(null)
                    }}
                  >
                    <KeyRound className="h-4 w-4" /> Definir senha
                  </Button>
                </div>

                {editingUserId === u.id && (
                  <div className="mt-3 flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 sm:flex-row sm:items-center">
                    <input
                      type="password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={inputClass}
                      placeholder="Nova senha (mín. 6 caracteres)"
                    />
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        disabled={busy || newPassword.length < 6}
                        onClick={() => saveDirectPassword(u)}
                      >
                        {busy ? 'Salvando…' : 'Salvar senha'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          setEditingUserId(null)
                          setNewPassword('')
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}

                {link && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-sage/30 bg-sage-soft/50 p-3">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-ink-soft">
                      {link}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => copyRecoveryLink(u.id, link)}
                    >
                      {copiedUserId === u.id ? (
                        <Check className="h-4 w-4 text-sage-ink" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      {copiedUserId === u.id ? 'Copiado!' : 'Copiar link'}
                    </Button>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-sage-ink px-3.5 font-sans text-sm font-medium text-white transition-opacity hover:opacity-95"
                    >
                      <MessageCircle className="h-4 w-4" /> WhatsApp
                    </a>
                  </div>
                )}

                {feedback?.userId === u.id && (
                  <p
                    role={feedback.ok ? 'status' : 'alert'}
                    className={`mt-2.5 font-sans text-xs font-medium ${
                      feedback.ok ? 'text-sage-ink' : 'text-red-700'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
