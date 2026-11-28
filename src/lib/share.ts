export function inviteUrl(token: string): string {
  const base = import.meta.env.BASE_URL
  return `${window.location.origin}${base}convite/${token}`
}

export function whatsappInviteLink(name: string, token: string): string {
  const url = inviteUrl(token)
  const text = `Olá, ${name}! Você foi citado(a) em um relato no Memórias. Leia e responda aqui: ${url}`
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function mailtoInviteLink(name: string, token: string): string {
  const url = inviteUrl(token)
  const subject = 'Você foi citado(a) em um relato no Memórias'
  const body = `Olá, ${name}!\n\nVocê foi citado(a) em um relato no Memórias. Leia e responda aqui:\n${url}`
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
