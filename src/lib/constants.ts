import type { CategoryId, Visibility } from './types'

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'raizes_familia', label: 'Raízes e Família' },
  { id: 'trabalho_oficio', label: 'Trabalho e Ofício' },
  { id: 'viradas_vida', label: 'Viradas de Vida' },
  { id: 'amizades_encontros', label: 'Amizades e Encontros' },
  { id: 'reflexoes_cartas', label: 'Reflexões e Cartas' },
  { id: 'outro_cotidiano', label: 'Outro / Cotidiano' },
]

export const CATEGORY_LABELS = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c.label]),
) as Record<CategoryId, string>

export const VISIBILITIES: { id: Visibility; label: string; hint: string }[] = [
  { id: 'public', label: 'Público', hint: 'Qualquer visitante pode ler.' },
  {
    id: 'family_cited',
    label: 'Família e citados',
    hint: 'Autor, citados aprovados e herdeiros de confiança.',
  },
  {
    id: 'private',
    label: 'Privado',
    hint: 'Somente você pode ler — oculto de todos, inclusive herdeiros.',
  },
  {
    id: 'legacy_vault',
    label: 'Cofre de legado',
    hint: 'Só você hoje; liberado aos herdeiros no futuro.',
  },
]

export const VISIBILITY_LABELS = Object.fromEntries(
  VISIBILITIES.map((v) => [v.id, v.label]),
) as Record<Visibility, string>

export const MAX_BODY_LENGTH = 15000
export const FREEZE_DAYS = 30
export const INVITE_DAYS = 21
