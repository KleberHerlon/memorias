import { formatDateLong } from './dates'
import type { WhoTone } from './types'

import { getAppBasePath } from './basePath'

export function whoInviteUrl(token: string): string {
  const base = getAppBasePath()
  return `${window.location.origin}${base}quem-sou-eu/${token}`
}

export const WHO_TONES: { id: WhoTone; label: string; hint: string }[] = [
  { id: 'affective', label: 'Afetivo', hint: 'Tom acolhedor, pedindo carinho.' },
  { id: 'story', label: 'Resgate de histórias', hint: 'Foco em reconstruir vivências juntos.' },
  { id: 'direct', label: 'Direto', hint: 'Objetivo e sem rodeios.' },
]

const SALUTATION = (guestName: string | null) =>
  guestName ? `Olá, ${guestName}!` : 'Olá!'

const AFFECTIVE = (guestName: string | null) =>
  `${SALUTATION(guestName)} Tudo bem?

Estou montando o meu acervo de memórias no Memórias — um espaço digital de histórias reais, sem curtidas, seguidores ou algoritmos — e gostaria muito de ouvir você.

Você me ajuda a contar a minha história ou a resgatar memórias do que vivemos juntos?`

const STORY = (guestName: string | null) =>
  `${SALUTATION(guestName)}

Estou resgatando histórias da minha vida no Memórias, e a sua lembrança é muito importante para mim. Se puder, me ajude a reconstruir um pedaço do que vivemos juntos contando, do seu jeito, uma memória sobre mim ou sobre nós.`

const DIRECT = (guestName: string | null) =>
  `${SALUTATION(guestName)} Tenho um pedido: estou guardando a minha história no Memórias e queria que você escrevesse uma memória sobre mim ou sobre o que vivemos juntos. É rápido e não precisa criar conta.`

export function whoInviteMessage(opts: {
  tone: WhoTone
  guestName: string | null
  custom?: string
}): string {
  if (opts.custom && opts.custom.trim()) return opts.custom.trim()
  if (opts.tone === 'story') return STORY(opts.guestName)
  if (opts.tone === 'direct') return DIRECT(opts.guestName)
  return AFFECTIVE(opts.guestName)
}

export interface WhoShareArgs {
  tone: WhoTone
  guestName: string | null
  token: string
  expiresAt: string | null
  custom?: string
}

export function buildWhoTemplates(args: WhoShareArgs) {
  const url = whoInviteUrl(args.token)
  const expires = args.expiresAt ? formatDateLong(args.expiresAt) : ''
  const intro = whoInviteMessage(args)

  const whatsapp = `${intro}\n\nAqui você pode escrever, com suas palavras, uma lembrança sobre mim ou sobre o que vivemos: ${url}\n\nFica disponível por 21 dias${expires ? ` (até ${expires})` : ''}. Obrigado por fazer parte da minha história!`

  const email = `${intro}\n\nComo participar?\nBasta abrir o link abaixo (não precisa criar conta) e escrever, do seu jeito, uma memória sobre mim ou sobre algo que vivemos juntos. Sua versão entra como uma camada da minha história, e eu leio com carinho.\n\nEscrever minha memória: ${url}\n\nEste convite fica disponível por 21 dias${expires ? ` (até ${expires})` : ''}.`

  const social = `Estou guardando a minha história no Memórias e queria te convidar: você me ajuda a contar a minha história ou a resgatar memórias do que vivemos juntos? Escreva uma lembrança sobre mim: ${url}`

  const copy = `${intro}\n\nEscreva uma memória sobre mim (ou sobre o que vivemos juntos): ${url}\n\nVale por 21 dias. Obrigado!`

  return { url, whatsapp, email, social, copy }
}

export function whatsappWhoLink(args: WhoShareArgs): string {
  return `https://wa.me/?text=${encodeURIComponent(buildWhoTemplates(args).whatsapp)}`
}

export function mailtoWhoLink(args: WhoShareArgs): string {
  const subject = 'Você me ajuda a contar a minha história?'
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    buildWhoTemplates(args).email,
  )}`
}

export async function shareWhoSocial(text: string): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return true
    } catch {
      return false
    }
  }
  return false
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
