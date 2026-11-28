import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound, Shield, Trash2, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Heir } from '../lib/types'
import { Button, Field, inputClass } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export function Profile() {
  const { user, profile } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [heirs, setHeirs] = useState<Heir[]>([])
  const [heirName, setHeirName] = useState('')
  const [heirEmail, setHeirEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name)
      setBio(profile.bio ?? '')
    }
  }, [profile])

  useEffect(() => {
    if (!user) return
    supabase
      .from('heirs')
      .select('*')
      .eq('author_id', user.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => setHeirs((data as Heir[]) ?? []))
  }, [user])

  if (!user) {
    return (
      <div className="rounded-lg border border-line bg-surface p-10 text-center">
        <p className="text-ink">Entre para acessar seu perfil.</p>
        <Link to="/entrar" className="mt-3 inline-block text-sm text-brand">
          Entrar
        </Link>
      </div>
    )
  }

  async function saveProfile() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim(), bio: bio.trim() })
      .eq('id', user!.id)
    setBusy(false)
    if (err) setError(err.message)
    else {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  async function toggleBaton() {
    const { error: err } = await supabase
      .from('profiles')
      .update({ pass_the_baton: !profile?.pass_the_baton })
      .eq('id', user!.id)
    if (err) setError(err.message)
  }

  async function addHeir(e: React.FormEvent) {
    e.preventDefault()
    if (!heirName.trim() || !heirEmail.trim()) return
    setError('')
    const { data, error: err } = await supabase
      .from('heirs')
      .insert({ author_id: user!.id, name: heirName.trim(), email: heirEmail.trim() })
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
    const { error: err } = await supabase.from('heirs').delete().eq('id', id)
    if (!err) setHeirs((h) => h.filter((x) => x.id !== id))
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl font-semibold">Perfil e herança</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Sua linha do tempo pessoal e os guardiões do seu legado.
        </p>
      </header>

      <section className="rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-4 font-serif text-lg font-semibold">Seus dados</h2>
        <div className="space-y-4">
          <Field label="Nome exibido nos relatos">
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Uma linha sobre você (opcional)">
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={inputClass}
              placeholder="Ex.: avô, professor, morador de…"
            />
          </Field>
          <div className="flex items-center gap-3">
            <Button onClick={saveProfile} disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar'}
            </Button>
            {saved && <span className="text-sm text-sage">Salvo!</span>}
            {error && <span className="text-sm text-red-700">{error}</span>}
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-brand-soft p-2 text-brand">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold">Passar o bastão</h2>
            <p className="text-sm text-ink-soft">
              Ao ativar, seus herdeiros de confiança passam a acessar os relatos
              do Cofre de legado.
            </p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={profile?.pass_the_baton ?? false}
            onChange={toggleBaton}
            className="h-4 w-4 accent-brand"
          />
          {profile?.pass_the_baton
            ? 'Bastão passado — herdeiros podem acessar o cofre'
            : 'Passar o bastão agora'}
        </label>
      </section>

      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="mt-0.5 rounded-md bg-sage-soft p-2 text-sage">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-semibold">Herdeiros de confiança</h2>
            <p className="text-sm text-ink-soft">
              Pessoas que receberão acesso aos seus relatos de Família e, no
              futuro, ao Cofre de legado.
            </p>
          </div>
        </div>

        <ul className="mb-4 space-y-2">
          {heirs.length === 0 && (
            <li className="rounded-md border border-dashed border-line p-4 text-sm text-ink-soft">
              Nenhum herdeiro cadastrado ainda.
            </li>
          )}
          {heirs.map((h) => (
            <li
              key={h.id}
              className="flex items-center justify-between rounded-md border border-line px-4 py-2"
            >
              <span>
                <span className="font-medium">{h.name}</span>
                <span className="ml-2 text-sm text-ink-soft">{h.email}</span>
              </span>
              <button
                onClick={() => removeHeir(h.id)}
                className="text-ink-soft hover:text-red-700"
                title="Remover"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>

        <form onSubmit={addHeir} className="grid gap-3 sm:grid-cols-2">
          <input
            value={heirName}
            onChange={(e) => setHeirName(e.target.value)}
            className={inputClass}
            placeholder="Nome"
          />
          <input
            type="email"
            value={heirEmail}
            onChange={(e) => setHeirEmail(e.target.value)}
            className={inputClass}
            placeholder="E-mail"
          />
          <Button type="submit" className="sm:col-span-2">
            <UserPlus className="h-4 w-4" /> Adicionar herdeiro
          </Button>
        </form>
      </section>
    </div>
  )
}
