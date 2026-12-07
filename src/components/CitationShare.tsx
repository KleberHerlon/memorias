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
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 font-sans text-sm font-medium text-ink transition-colors hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-50'

export function CitationShareButtons({
  citedName,
  creatorName,
  storyTitle,
  expiresAt,
  token,
  contactEmail,
  contactWhatsapp,
}: {
  citedName: string
  creatorName: string
  storyTitle: string
  expiresAt: string | null
  token: string
  contactEmail: string | null
  contactWhatsapp?: string | null
}) {
  const [copied, setCopied] = useState(false)
  const [mailState, setMailState] = useState<'idle' | 'sending' | 'sent'>('idle')

  const args = { citedName, creatorName, storyTitle, expiresAt, token }
  const templates = buildInviteTemplates(args)

  async function sendEmail() {
    if (!contactEmail) return
    setMailState('sending')
    const ok = await sendInviteEmail({
      to: contactEmail,
      citedName,
      token,
      storyTitle,
      authorName: creatorName,
      expiresAt,
    })
    if (ok) {
      setMailState('sent')
      setTimeout(() => setMailState('idle'), 3000)
      return
    }
    setMailState('idle')
    window.location.assign(mailtoInviteLink({ ...args, to: contactEmail }))
  }

  async function onCopy() {
    await copyText(templates.copy)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappInviteLink({ ...args, phone: contactWhatsapp })}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-sage-ink px-3.5 font-sans text-sm font-medium text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp
      </a>
      {contactEmail ? (
        <button
          type="button"
          onClick={sendEmail}
          disabled={mailState === 'sending'}
          className={btn}
        >
          <Mail className="h-4 w-4" />
          <span aria-live="polite">
            {mailState === 'sending'
              ? 'Enviando…'
              : mailState === 'sent'
                ? 'Enviado!'
                : 'E-mail'}
          </span>
        </button>
      ) : (
        <a href={mailtoInviteLink(args)} className={btn}>
          <Mail className="h-4 w-4" /> E-mail
        </a>
      )}
      <button type="button" onClick={onCopy} className={btn}>
        <Copy className="h-4 w-4" />
        <span aria-live="polite">{copied ? 'Copiado!' : 'Copiar'}</span>
      </button>
    </div>
  )
}
