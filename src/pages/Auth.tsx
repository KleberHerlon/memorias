import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { getAppBasePath } from '../lib/basePath'
import { Button, Field, inputClass } from '../components/ui'
import { WaxSeal } from '../components/WaxSeal'

type AuthMode = 'signin' | 'signup' | 'forgot'

export function Auth() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const rawNext = params.get('next') ?? '/'
  const next =
    rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
  const initialMode: AuthMode =
    params.get('modo') === 'recuperar' ? 'forgot' : 'signin'

  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function switchMode(target: AuthMode) {
    setMode(target)
    setError('')
    setNotice('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    if (mode === 'forgot') {
      const base = getAppBasePath().replace(/\/+$/, '')
      const redirectTo = `${window.location.origin}${base}/redefinir-senha`
      const { error: err } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo },
      )
      setBusy(false)
      if (err) {
        setError(err.message)
        return
      }
      setNotice(
        'Se este e-mail estiver cadastrado, enviamos um link para redefinir sua senha. Confira também a caixa de spam.',
      )
      return
    }

    if (mode === 'signup') {
      const base = getAppBasePath().replace(/\/+$/, '')
      const emailRedirectTo = `${window.location.origin}${base}${next}`
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: name.trim() },
          emailRedirectTo,
        },
      })
      if (err) {
        setError(err.message)
        setBusy(false)
        return
      }
      if (data.session) {
        navigate(next)
        return
      }
      setNotice(
        'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois entre.',
      )
      setPassword('')
      setBusy(false)
    } else {
      const { error: err } = await supabase.auth.signInWithPassword({
        email,
        password,
      })
      if (err) {
        setError(err.message)
        setBusy(false)
        return
      }
      navigate(next)
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <WaxSeal size={40} className="mx-auto mb-3" />
      <p className="mb-2 text-center font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
        Memórias
      </p>
      <p className="mb-4 text-center font-serif text-lg leading-snug text-ink-soft">
        A nossa história está espalhada na memória de muita gente. Aqui é o
        lugar de juntar cada pedaço.
      </p>
      <h1 className="mb-1 text-center font-serif text-2xl font-semibold">
        {mode === 'signin'
          ? 'Entrar'
          : mode === 'signup'
            ? 'Criar conta'
            : 'Recuperar senha'}
      </h1>
      <p className="mb-6 text-center font-sans text-sm text-ink-soft">
        {mode === 'signin'
          ? 'Bem-vindo(a) de volta ao seu acervo.'
          : mode === 'signup'
            ? 'Comece a guardar a sua história.'
            : 'Informe seu e-mail para receber o link de redefinição.'}
      </p>

      <form
        onSubmit={submit}
        className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-[0_1px_3px_rgba(30,36,43,0.04)] sm:p-6"
      >
        {mode === 'signup' && (
          <Field label="Como você quer ser chamado(a)">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder="Seu nome"
              autoComplete="name"
            />
          </Field>
        )}
        <Field label="E-mail">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="voce@exemplo.com"
            autoComplete="email"
          />
        </Field>
        {mode !== 'forgot' && (
          <Field label="Senha">
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="Mínimo de 6 caracteres"
              autoComplete={
                mode === 'signin' ? 'current-password' : 'new-password'
              }
            />
          </Field>
        )}

        {mode === 'signin' && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="inline-flex min-h-9 items-center rounded-lg px-2 font-sans text-xs font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              Esqueci minha senha
            </button>
          </div>
        )}

        {notice && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-lg bg-sage-soft px-3.5 py-2.5 font-sans text-sm text-sage-ink"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3.5 py-2.5 font-sans text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy} className="w-full">
          {busy
            ? 'Aguarde…'
            : mode === 'signin'
              ? 'Entrar'
              : mode === 'signup'
                ? 'Criar conta'
                : 'Enviar link de recuperação'}
        </Button>

        {mode === 'forgot' ? (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg font-sans text-sm font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Voltar para entrar
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              switchMode(mode === 'signin' ? 'signup' : 'signin')
            }
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg font-sans text-sm font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            {mode === 'signin'
              ? 'Não tem conta? Criar uma'
              : 'Já tem conta? Entrar'}
          </button>
        )}
      </form>
    </div>
  )
}
