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

  const btn =
    'inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-paper'

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={whatsappWhoLink(args)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sage/90"
      >
        <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
      </a>
      <a href={mailtoWhoLink(args)} className={btn}>
        <Mail className="h-3.5 w-3.5" /> E-mail
      </a>
      <button onClick={onSocial} className={btn}>
        <Share2 className="h-3.5 w-3.5" /> Redes
      </button>
      <button onClick={() => onCopy(templates.copy)} className={btn}>
        <Copy className="h-3.5 w-3.5" /> {copied ? 'Copiado!' : 'Copiar'}
      </button>
    </div>
  )
}
