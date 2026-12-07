import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Feather, KeyRound, LogOut, Shield, Trash2, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Heir, WhoContribution } from '../lib/types'
import { formatDate } from '../lib/dates'
import { Button, Badge, Field, IconButton, inputClass } from '../components/ui'
import { AdminUsersPanel } from '../components/AdminUsersPanel'
import { useAuth } from '../context/AuthContext'

export function Profile() {
  const { user, profile, isAdmin, refreshProfile, signOut } = useAuth()
  const [draftName, setDraftName] = useState<string | null>(null)
  const [draftBio, setDraftBio] = useState<string | null>(null)
  const [draftWhatsapp, setDraftWhatsapp] = useState<string | null>(null)
  const [draftEmailNotif, setDraftEmailNotif] = useState<boolean | null>(null)
  const [heirs, setHeirs] = useState<Heir[]>([])
  const [confirmHeirId, setConfirmHeirId] = useState<string | null>(null)
  const [confirmAboutMeId, setConfirmAboutMeId] = useState<string | null>(null)
  const [confirmBaton, setConfirmBaton] = useState(false)
  const [heirName, setHeirName] = useState('')
  const [heirEmail, setHeirEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [batonBusy, setBatonBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [pwSaved, setPwSaved] = useState(false)
  const [pwError, setPwError] = useState('')
  const [aboutMe, setAboutMe] = useState<WhoContribution[]>([])

  const displayName = draftName ?? profile?.display_name ?? ''
  const bio = draftBio ?? profile?.bio ?? ''
  const whatsapp = draftWhatsapp ?? profile?.whatsapp ?? ''
  const emailNotifications =
    draftEmailNotif ?? profile?.email_notifications ?? true

  useEffect(() => {
    if (!user) return
    let cancelled = false
    Promise.all([
      supabase
        .from('heirs')
        .select('*')
        .eq('author_id', user.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('who_contributions')
        .select('*')
        .eq('owner_id', user.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: false }),
    ]).then(([hRes, aRes]) => {
      if (cancelled) return
      setHeirs((hRes.data as Heir[]) ?? [])
      setAboutMe((aRes.data as WhoContribution[]) ?? [])
    })
    return () => {
      cancelled = true
    }
  }, [user])

  if (!user) {
    return (
      <div className="rounded-xl border border-line bg-surface p-8 text-center sm:p-10">
        <p className="text-ink">Entre para acessar seu perfil.</p>
        <Link
          to="/entrar"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline"
        >
          Entrar
        </Link>
      </div>
    )
  }

  async function saveProfile() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('profiles').upsert(
      {
        id: user!.id,
        display_name: displayName.trim(),
        bio: bio.trim(),
        whatsapp: whatsapp.trim() || null,
        email_notifications: emailNotifications,
      },
      { onConflict: 'id' },
    )
    if (err) {
      setBusy(false)
      setError(err.message)
      return
    }
    await refreshProfile()
    setDraftName(null)
    setDraftBio(null)
    setDraftWhatsapp(null)
    setDraftEmailNotif(null)
    setBusy(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  async function changeOwnPassword(e: React.FormEvent) {
    e.preventDefault()
    setPwError('')
    setPwSaved(false)
    if (newPassword.length < 6) {
      setPwError('A nova senha deve ter no mínimo 6 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('As duas senhas não conferem.')
      return
    }
    setPwBusy(true)
    const { error: err } = await supabase.auth.updateUser({
      password: newPassword,
    })
    setPwBusy(false)
    if (err) {
      setPwError(err.message)
      return
    }
    setNewPassword('')
    setConfirmPassword('')
    setPwSaved(true)
    setTimeout(() => setPwSaved(false), 3000)
  }

  async function applyBaton(nextValue: boolean) {
    setBatonBusy(true)
    setError('')
    const { error: err } = await supabase
      .from('profiles')
      .update({ pass_the_baton: nextValue })
      .eq('id', user!.id)
    if (err) {
      setBatonBusy(false)
      setError(err.message)
      return
    }
    await refreshProfile()
    setBatonBusy(false)
    setConfirmBaton(false)
  }

  function handleBatonToggle() {
    if (profile?.pass_the_baton) {
      applyBaton(false)
    } else {
      setConfirmBaton(true)
    }
  }

  async function addHeir(e: React.FormEvent) {
    e.preventDefault()
    if (!heirName.trim() || !heirEmail.trim()) return
    setError('')
    const { data, error: err } = await supabase
      .from('heirs')
      .insert({
        author_id: user!.id,
        name: heirName.trim(),
        email: heirEmail.trim(),
      })
      .select()
      .single()
    if (err) setError(err.message)
    else {
      setHeirs((h) => [...h, data as Heir])
      setHeirName('')
      setHeirEmail('')
    }
  }

  async function removeHeir(id: string) {
    setError('')
    const { error: err } = await supabase.from('heirs').delete().eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    setHeirs((h) => h.filter((x) => x.id !== id))
    setConfirmHeirId(null)
  }

  async function removeAboutMe(id: string) {
    setError('')
    const { error: err } = await supabase
      .from('who_contributions')
      .delete()
      .eq('id', id)
    if (err) {
      setError(err.message)
      return
    }
    setAboutMe((list) => list.filter((x) => x.id !== id))
    setConfirmAboutMeId(null)
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-serif text-2xl font-semibold">Perfil e herança</h1>
          {isAdmin && (
            <Badge tone="brand">
              <Shield className="h-3 w-3" /> Admin
            </Badge>
          )}
        </div>
        <p className="mt-1 font-sans text-sm text-ink-soft">
          Sua linha do tempo pessoal e os guardiões do seu legado.
        </p>
      </header>

      <section className="rounded-xl border border-brand/25 bg-brand-soft/45 p-5">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-semibold">Quem sou eu</h2>
            <p className="mt-1 font-serif text-sm italic text-ink/90">
              “A nossa história está espalhada na memória de muita gente. Aqui é
              o lugar de juntar cada pedaço.”
            </p>
            <p className="mt-1 font-sans text-sm leading-relaxed text-ink-soft">
              Convide quem fez parte da sua caminhada a escrever uma memória
              sobre você.
            </p>
          </div>
          <Link to="/quem-sou-eu" className="w-full shrink-0 sm:w-auto">
            <Button className="w-full sm:w-auto">
              <Feather className="h-4 w-4" /> Compartilhe sua memória sobre mim
            </Button>
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-4 font-serif text-lg font-semibold">Seus dados</h2>
        <div className="space-y-4">
          <Field label="Nome exibido nos relatos">
            <input
              value={displayName}
              onChange={(e) => setDraftName(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Uma linha sobre você (opcional)">
            <input
              value={bio}
              onChange={(e) => setDraftBio(e.target.value)}
              className={inputClass}
              placeholder="Ex.: avô, professor, morador de…"
            />
          </Field>
          <Field
            label="WhatsApp (opcional — DDD + número)"
            hint="Usado para facilitar avisos diretos quando houver novidades em relatos."
          >
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setDraftWhatsapp(e.target.value)}
              className={inputClass}
              placeholder="Ex.: 11999998888"
            />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 font-sans text-sm leading-snug text-ink">
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setDraftEmailNotif(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
            />
            <span>
              Receber avisos por e-mail quando houver novidades nos relatos em
              que participo
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={saveProfile} disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar'}
            </Button>
            {saved && (
              <span
                role="status"
                aria-live="polite"
                className="font-sans text-sm font-medium text-sage-ink"
              >
                Salvo!
              </span>
            )}
            {error && (
              <p role="alert" className="font-sans text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-dashed border-brand/40 bg-brand-soft/25 p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-brand-soft p-2 text-brand-ink">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Passar o bastão
            </h2>
            <p className="font-sans text-sm leading-relaxed text-ink-soft">
              Ao ativar, seus herdeiros de confiança passam a acessar os relatos
              do Cofre de legado.
            </p>
          </div>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-sans text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={profile?.pass_the_baton ?? false}
            disabled={batonBusy}
            onChange={handleBatonToggle}
            className="h-5 w-5 shrink-0 accent-brand"
          />
          <span>
            {profile?.pass_the_baton
              ? 'Bastão passado — herdeiros podem acessar o cofre'
              : 'Passar o bastão agora'}
          </span>
        </label>
        {confirmBaton && !profile?.pass_the_baton && (
          <div className="mt-3 rounded-lg border border-brand/30 bg-surface p-3.5">
            <p className="mb-2.5 font-sans text-xs leading-relaxed text-ink">
              Tem certeza? Ao confirmar, seus herdeiros de confiança passam a
              ler todos os relatos guardados no Cofre de legado.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={batonBusy}
                onClick={() => applyBaton(true)}
              >
                {batonBusy ? 'Salvando…' : 'Sim, passar o bastão'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={batonBusy}
                onClick={() => setConfirmBaton(false)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-sage-soft p-2 text-sage-ink">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold">
              Herdeiros de confiança
            </h2>
            <p className="font-sans text-sm leading-relaxed text-ink-soft">
              Pessoas que receberão acesso aos seus relatos de Família e, no
              futuro, ao Cofre de legado.
            </p>
          </div>
        </div>

        <ul className="mb-4 space-y-2">
          {heirs.length === 0 && (
            <li className="rounded-lg border border-dashed border-line p-4 font-sans text-sm text-ink-soft">
              Nenhum herdeiro cadastrado ainda.
            </li>
          )}
          {heirs.map((h) => (
            <li
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-paper/40 px-4 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <span className="block font-medium break-words">{h.name}</span>
                <span className="block truncate font-sans text-xs text-ink-soft">
                  {h.email}
                </span>
              </div>
              {confirmHeirId === h.id ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => removeHeir(h.id)}
                  >
                    Confirmar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmHeirId(null)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <IconButton
                  label={`Remover ${h.name}`}
                  tone="danger"
                  onClick={() => setConfirmHeirId(h.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={addHeir} className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome da pessoa">
            <input
              value={heirName}
              onChange={(e) => setHeirName(e.target.value)}
              className={inputClass}
              placeholder="Nome completo"
            />
          </Field>
          <Field label="E-mail">
            <input
              type="email"
              value={heirEmail}
              onChange={(e) => setHeirEmail(e.target.value)}
              className={inputClass}
              placeholder="email@exemplo.com"
            />
          </Field>
          <Button type="submit" className="sm:col-span-2">
            <UserPlus className="h-4 w-4" /> Adicionar herdeiro
          </Button>
        </form>
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-4 font-serif text-lg font-semibold">
          Sobre você, contado por outros
        </h2>
        {aboutMe.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 font-sans text-sm leading-relaxed text-ink-soft">
            As memórias que você aprovar em &quot;Quem sou eu&quot; aparecem
            aqui.
          </p>
        ) : (
          <ul className="space-y-3">
            {aboutMe.map((c) => (
              <li
                key={c.id}
                className="rounded-xl border border-line bg-paper/50 p-4"
              >
                <p className="whitespace-pre-wrap leading-relaxed text-ink">
                  {c.body}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-sans text-xs text-ink-soft">
                    {c.guest_name || 'Anônimo'}
                    {c.relationship && ` — ${c.relationship}`}
                    {c.context_note && ` • ${c.context_note}`}
                    {' · '}
                    {formatDate(c.created_at)}
                  </p>
                  {confirmAboutMeId === c.id ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => removeAboutMe(c.id)}
                      >
                        Confirmar
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setConfirmAboutMeId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-ink-soft hover:text-red-700"
                      onClick={() => setConfirmAboutMeId(c.id)}
                    >
                      <Trash2 className="h-4 w-4" /> Excluir
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-1 font-serif text-lg font-semibold">
          Alterar minha senha
        </h2>
        <p className="mb-4 font-sans text-sm text-ink-soft">
          Defina uma nova senha de acesso para sua conta.
        </p>
        <form onSubmit={changeOwnPassword} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nova senha">
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
                placeholder="Mínimo de 6 caracteres"
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirmar nova senha">
              <input
                type="password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
                placeholder="Repita a nova senha"
                autoComplete="new-password"
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="secondary" disabled={pwBusy}>
              <KeyRound className="h-4 w-4" />
              {pwBusy ? 'Atualizando…' : 'Atualizar senha'}
            </Button>
            {pwSaved && (
              <span
                role="status"
                aria-live="polite"
                className="font-sans text-sm font-medium text-sage-ink"
              >
                Senha alterada!
              </span>
            )}
            {pwError && (
              <p role="alert" className="font-sans text-sm text-red-700">
                {pwError}
              </p>
            )}
          </div>
        </form>
      </section>

      {isAdmin && <AdminUsersPanel />}

      <section className="rounded-xl border border-line bg-surface p-5">
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-base font-semibold">Sessão</h2>
              {isAdmin && (
                <Badge tone="brand">
                  <Shield className="h-3 w-3" /> Admin
                </Badge>
              )}
            </div>
            <p className="font-sans text-xs text-ink-soft">
              Conectado como {user.email}
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={signOut}
            className="w-full sm:w-auto"
          >
            <LogOut className="h-4 w-4" /> Sair da conta
          </Button>
        </div>
      </section>
    </div>
  )
}
