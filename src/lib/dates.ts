export function daysUntil(date: string | null): number | null {
  if (!date) return null
  return Math.ceil((new Date(date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
}

export function isPast(date: string | null): boolean {
  if (!date) return false
  return new Date(date).getTime() < Date.now()
}

export function formatDate(date: string | null): string {
  if (!date) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date))
}

export function formatDateLong(date: string | null): string {
  if (!date) return ''
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date))
}

export function formatRelativeTime(date: string): string {
  const diffMs = Date.now() - new Date(date).getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'agora'
  if (mins < 60) return `há ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `há ${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `há ${days} ${plural(days, 'dia')}`
  return formatDate(date)
}

export function plural(n: number, singular: string, pluralForm?: string): string {
  return n === 1 ? singular : (pluralForm ?? `${singular}s`)
}

export function readingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 190))
}

// Citações diretas ao relato original só são permitidas enquanto ainda restam
// ao menos 21 dias para o congelamento (locked_at) — ou seja, nos primeiros 9
// dias após a publicação (30 dias de congelamento - 21 dias de convite).
export function canAddDirectCitations(lockedAt: string | null): boolean {
  if (!lockedAt) return true
  const cutoff = new Date(lockedAt).getTime() - 21 * 24 * 60 * 60 * 1000
  return Date.now() <= cutoff
}
