import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Button, Field, inputClass } from '../components/ui'

export function Auth() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') ?? '/'

  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    if (mode === 'signup') {
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: name.trim() } },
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
      <p className="mb-2 text-center text-sm font-medium uppercase tracking-widest text-brand">
        Memórias
      </p>
      <p className="mb-4 text-center font-serif text-lg leading-snug text-ink-soft">
        A nossa história está espalhada na memória de muita gente. Aqui é o lugar
        de juntar cada pedaço.
      </p>
      <h1 className="mb-1 text-center font-serif text-2xl font-semibold">
        {mode === 'signin' ? 'Entrar' : 'Criar conta'}
      </h1>
      <p className="mb-6 text-center text-sm text-ink-soft">
        {mode === 'signin'
          ? 'Bem-vindo(a) de volta ao seu acervo.'
          : 'Comece a guardar a sua história.'}
      </p>

      <form onSubmit={submit} className="space-y-4 rounded-lg border border-line bg-surface p-6">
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
        <Field label="Senha">
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="Mínimo de 6 caracteres"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          />
        </Field>

        {notice && (
          <p className="rounded-md bg-sage-soft px-3 py-2 text-sm text-sage">{notice}</p>
        )}
        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        <Button type="submit" disabled={busy} className="w-full">
          {busy
            ? 'Aguarde…'
            : mode === 'signin'
              ? 'Entrar'
              : 'Criar conta'}
        </Button>

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin')
            setError('')
          }}
          className="block w-full text-center text-sm text-brand hover:underline"
        >
          {mode === 'signin'
            ? 'Não tem conta? Criar uma'
            : 'Já tem conta? Entrar'}
        </button>
      </form>
    </div>
  )
}
