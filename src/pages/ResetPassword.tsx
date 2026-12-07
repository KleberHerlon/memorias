import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, KeyRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Button, Field, inputClass } from '../components/ui'
import { WaxSeal } from '../components/WaxSeal'
import { useAuth } from '../context/AuthContext'

export function ResetPassword() {
  const { user, loading, clearPasswordRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.')
      return
    }
    if (password !== confirmPassword) {
      setError('As duas senhas não conferem.')
      return
    }
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) {
      setError(err.message)
      return
    }
    clearPasswordRecovery()
    setDone(true)
  }

  return (
    <div className="mx-auto max-w-md">
      <WaxSeal size={40} className="mx-auto mb-3" />
      <p className="mb-2 text-center font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
        Memórias
      </p>
      <h1 className="mb-1 text-center font-serif text-2xl font-semibold">
        Definir nova senha
      </h1>
      <p className="mb-6 text-center font-sans text-sm text-ink-soft">
        Escolha uma nova senha para acessar sua conta.
      </p>

      {loading ? (
        <p className="text-center font-sans text-sm text-ink-soft">
          Validando link de recuperação…
        </p>
      ) : done ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-line bg-surface p-6 text-center shadow-[0_1px_3px_rgba(30,36,43,0.04)]"
        >
          <Check className="mx-auto mb-3 h-8 w-8 text-sage-ink" />
          <p className="font-serif text-lg font-semibold text-ink">
            Senha atualizada com sucesso!
          </p>
          <p className="mt-1 font-sans text-sm text-ink-soft">
            Você já está conectado(a) com sua nova senha.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/">
              <Button type="button">Ir para o acervo</Button>
            </Link>
            <Link to="/perfil">
              <Button type="button" variant="secondary">
                Ir para o perfil
              </Button>
            </Link>
          </div>
        </div>
      ) : !user ? (
        <div className="rounded-xl border border-line bg-surface p-6 text-center shadow-[0_1px_3px_rgba(30,36,43,0.04)]">
          <KeyRound className="mx-auto mb-3 h-8 w-8 text-ink-soft" />
          <p className="font-medium text-ink">
            Link de recuperação inválido ou expirado.
          </p>
          <p className="mt-1 font-sans text-sm text-ink-soft">
            Solicite um novo e-mail de recuperação de senha para continuar.
          </p>
          <Link to="/entrar?modo=recuperar" className="mt-5 inline-block">
            <Button type="button">Solicitar novo link</Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgba(30,36,43,0.04)] sm:p-6"
        >
          <Field label="Nova senha">
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="Mínimo de 6 caracteres"
              autoComplete="new-password"
            />
          </Field>
          <Field label="Confirmar nova senha">
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
              placeholder="Repita a nova senha"
              autoComplete="new-password"
            />
          </Field>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3.5 py-2.5 font-sans text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Salvando…' : 'Salvar nova senha'}
          </Button>
        </form>
      )}
    </div>
  )
}
