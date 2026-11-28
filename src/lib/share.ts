import { supabase } from './supabase'

export function inviteUrl(token: string): string {
  const base = import.meta.env.BASE_URL
  return `${window.location.origin}${base}convite/${token}`
}

export async function sendInviteEmail(args: {
  to: string
  citedName: string
  token: string
  storyTitle: string
  authorName: string
}): Promise<boolean> {
  const { error } = await supabase.functions.invoke('send-invite', {
    body: args,
  })
  return !error
}

export function whatsappInviteLink(name: string, token: string): string {
  const url = inviteUrl(token)
  const text = `Olá, ${name}! Você foi citado(a) em um relato no Memórias. Leia e responda aqui: ${url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
