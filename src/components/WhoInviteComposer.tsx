import { useState } from 'react'
import { Feather } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { WhoInvite, WhoTone } from '../lib/types'
import { INVITE_DAYS } from '../lib/constants'
import { Button, Field, inputClass } from './ui'
import { WHO_TONES } from '../lib/whoShare'
import { WhoShareButtons } from './WhoShareButtons'
import { useAuth } from '../context/AuthContext'

export function WhoInviteComposer({
  onCreated,
}: {
  onCreated?: (invite: WhoInvite) => void
}) {
  const { user } = useAuth()
  const [guestName, setGuestName] = useState('')
  const [tone, setTone] = useState<WhoTone>('affective')
  const [customMessage, setCustomMessage] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<WhoInvite | null>(null)

  async function createInvite() {
    if (!user) return
    setCreating(true)
    setError('')
    const { data, error: err } = await supabase
      .from('who_invites')
      .insert({
        owner_id: user.id,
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
    const invite = data as WhoInvite
    setCreated(invite)
    onCreated?.(invite)
  }

  function reset() {
    setGuestName('')
    setCustomMessage('')
    setCreated(null)
  }

  if (created) {
    return (
      <div className="space-y-3">
        <p className="rounded-md border border-sage/30 bg-sage-soft px-3 py-2 text-sm text-sage">
          Link de convite gerado — vale por {INVITE_DAYS} dias. Compartilhe agora:
        </p>
        <WhoShareButtons invite={created} />
        <Button variant="secondary" onClick={reset}>
          <Feather className="h-4 w-4" /> Criar outro convite
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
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

      <Field
        label="Mensagem personalizada (opcional)"
        hint="Se vazio, usamos o texto padrão do tom escolhido."
      >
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
  )
}
