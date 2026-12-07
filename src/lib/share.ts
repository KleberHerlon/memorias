import { supabase } from './supabase'
import { formatDateLong } from './dates'
import { getAppBasePath } from './basePath'

export function inviteUrl(token: string): string {
  const base = getAppBasePath()
  return `${window.location.origin}${base}convite/${token}`
}

export function storyUrl(storyId: string): string {
  const base = getAppBasePath()
  return `${window.location.origin}${base}relato/${storyId}`
}

export function normalizeWhatsappPhone(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (!digits || digits.length < 10) return ''
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`
  }
  return digits
}

export interface InviteShareArgs {
  citedName: string
  creatorName: string
  storyTitle: string
  expiresAt: string | null
  token: string
}

export function buildInviteTemplates(args: InviteShareArgs) {
  const url = inviteUrl(args.token)
  const expires = args.expiresAt ? formatDateLong(args.expiresAt) : ''

  const whatsapp = `Olá, ${args.citedName}! Tudo bem?\n\nEscrevi um relato no *Memórias* — um acervo digital de histórias reais de vida, sem curtidas ou lógica de rede social — sobre *"${args.storyTitle}"* e citei você nessa lembrança.\n\nComo lá ninguém tem o nome publicado sem consentimento, queria que você lesse antes. Pelo link abaixo você pode ler sem criar conta e escolher:\n• *Aprovar* seu nome (e, se quiser, escrever a sua versão da história)\n• *Deixar anônimo*\n• *Pedir algum ajuste* para mim\n\nAcesse aqui: ${url}\n\n_(Este convite fica aberto por 21 dias. Se você não puder responder nesse período, o sistema preserva o relato deixando seu nome anônimo automaticamente.)_`

  const email = `Olá, ${args.citedName},\n\n${args.creatorName} escreveu um relato sobre uma vivência que vocês compartilharam — "${args.storyTitle}" — e citou você nessa história.\n\nO que é o Memórias?\nO Memórias é um acervo digital de histórias reais de vida, criado para preservar vivências humanas com respeito e verdade — sem curtidas, seguidores ou algoritmos.\n\nPor que você recebeu este convite?\nNenhuma pessoa tem seu nome publicado sem consentimento. Você pode ler o relato na íntegra agora mesmo (sem precisar criar conta) e escolher uma das opções:\n- Aprovar seu nome e, se quiser, adicionar a sua própria versão ou complemento à história.\n- Recusar a citação, mantendo seu nome anônimo no texto.\n- Solicitar um ajuste diretamente ao autor antes da publicação.\n\nLer relato e responder ao convite: ${url}\n\nPor ser um ciclo de reflexão e memória, este convite fica disponível por 21 dias${expires ? ` (até ${expires})` : ''}. Caso não haja resposta até lá, o relato será preservado automaticamente mantendo sua identidade anônima.`

  const copy = `Oi, ${args.citedName}! Tudo certo? Lembrei de uma história nossa e escrevi um relato sobre "${args.storyTitle}" no Memórias (um arquivo digital de histórias reais de vida, sem curtidas ou algoritmos).\n\nComo citei você e lá ninguém aparece pelo nome sem autorização, gerei este link exclusivo para você ler e decidir se aprova seu nome, se prefere deixar anônimo ou se quer complementar com a sua versão:\n${url}\n\nO link fica disponível por 21 dias — depois disso, se não houver resposta, o relato fica salvo automaticamente sem identificar você.`

  return { url, whatsapp, email, copy }
}

export function whatsappInviteLink(
  args: InviteShareArgs & { phone?: string | null },
): string {
  const normalized = normalizeWhatsappPhone(args.phone)
  const prefix = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/'
  return `${prefix}?text=${encodeURIComponent(buildInviteTemplates(args).whatsapp)}`
}

export function mailtoInviteLink(
  args: InviteShareArgs & { to?: string | null },
): string {
  const subject = 'Você foi citado(a) em uma história no Memórias'
  const recipient = args.to ? encodeURIComponent(args.to) : ''
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    buildInviteTemplates(args).email,
  )}`
}

export function whatsappUpdateLink(args: {
  citedName: string
  authorName: string
  storyTitle: string
  storyId: string
  phone?: string | null
  note?: string
}): string {
  const url = storyUrl(args.storyId)
  const text = `Olá, ${args.citedName}! Há uma novidade no relato *"${args.storyTitle}"* no Memórias (${args.authorName})${args.note ? `: ${args.note}` : '.'}\n\nLeia aqui: ${url}`
  const normalized = normalizeWhatsappPhone(args.phone)
  const prefix = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/'
  return `${prefix}?text=${encodeURIComponent(text)}`
}

export function mailtoUpdateLink(args: {
  to?: string | null
  citedName: string
  authorName: string
  storyTitle: string
  storyId: string
  note?: string
}): string {
  const url = storyUrl(args.storyId)
  const subject = `Novidade em "${args.storyTitle}" no Memórias`
  const body = `Olá, ${args.citedName},\n\nHá uma atualização no relato "${args.storyTitle}" (${args.authorName}) no Memórias${args.note ? `: ${args.note}` : '.'}\n\nAcesse para ler: ${url}`
  const recipient = args.to ? encodeURIComponent(args.to) : ''
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export async function sendInviteEmail(args: {
  to: string
  citedName: string
  token: string
  storyTitle: string
  authorName: string
  expiresAt: string | null
}): Promise<boolean> {
  try {
    const siteUrl = `${window.location.origin}${getAppBasePath().replace(/\/+$/, '')}`
    const { data, error } = await supabase.functions.invoke('send-invite', {
      body: { ...args, siteUrl },
    })
    return !error && Boolean((data as { ok?: boolean } | null)?.ok)
  } catch {
    return false
  }
}

export async function dispatchNotificationEmails(storyId: string): Promise<void> {
  try {
    const siteUrl = `${window.location.origin}${getAppBasePath().replace(/\/+$/, '')}`
    await supabase.functions.invoke('notify-email', {
      body: { storyId, siteUrl },
    })
  } catch {
    // best-effort background email notification
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
