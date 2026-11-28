import { useState } from 'react'
import { Copy, Mail, MessageCircle } from 'lucide-react'
import {
  buildInviteTemplates,
  copyText,
  mailtoInviteLink,
  sendInviteEmail,
  whatsappInviteLink,
} from '../lib/share'

const btn =
  'inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-paper disabled:opacity-50'

export function CitationShareButtons({
  citedName,
  creatorName,
  storyTitle,
  expiresAt,
  token,
  contactEmail,
}: {
  citedName: string
  creatorName: string
  storyTitle: string
  expiresAt: string | null
  token: string
  contactEmail: string | null
}) {
  const [copied, setCopied] = useState(false)
  const [mailState, setMailState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  const args = { citedName, creatorName, storyTitle, expiresAt, token }
  const templates = buildInviteTemplates(args)

  async function sendEmail() {
    if (!contactEmail) {
      window.location.href = mailtoInviteLink(args)
      return
    }
    setMailState('sending')
    const ok = await sendInviteEmail({
      to: contactEmail,
      citedName,
      token,
      storyTitle,
      authorName: creatorName,
      expiresAt,
    })
    setMailState(ok ? 'sent' : 'error')
    setTimeout(() => setMailState('idle'), 3000)
  }

  async function onCopy() {
    await copyText(templates.copy)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappInviteLink(args)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sage/90"
      >
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
      </a>
      <button onClick={sendEmail} disabled={mailState === 'sending'} className={btn}>
        <Mail className="h-3.5 w-3.5" />{' '}
        {mailState === 'sending'
          ? 'Enviando…'
          : mailState === 'sent'
            ? 'Enviado!'
            : mailState === 'error'
              ? 'Falhou'
              : 'E-mail'}
      </button>
      <button onClick={onCopy} className={btn}>
        <Copy className="h-3.5 w-3.5" /> {copied ? 'Copiado!' : 'Copiar'}
      </button>
    </div>
  )
}
