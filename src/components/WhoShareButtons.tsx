import { useState } from 'react'
import { Copy, Mail, MessageCircle, Share2 } from 'lucide-react'
import type { WhoInvite } from '../lib/types'
import {
  buildWhoTemplates,
  copyText,
  mailtoWhoLink,
  shareWhoSocial,
  whatsappWhoLink,
} from '../lib/whoShare'

const btn =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 font-sans text-sm font-medium text-ink transition-colors hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40'

export function WhoShareButtons({ invite }: { invite: WhoInvite }) {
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

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappWhoLink(args)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-sage-ink px-3.5 font-sans text-sm font-medium text-white transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp
      </a>
      <a href={mailtoWhoLink(args)} className={btn}>
        <Mail className="h-4 w-4" /> E-mail
      </a>
      <button type="button" onClick={onSocial} className={btn}>
        <Share2 className="h-4 w-4" /> Redes
      </button>
      <button type="button" onClick={() => onCopy(templates.copy)} className={btn}>
        <Copy className="h-4 w-4" />
        <span aria-live="polite">{copied ? 'Copiado!' : 'Copiar'}</span>
      </button>
    </div>
  )
}
