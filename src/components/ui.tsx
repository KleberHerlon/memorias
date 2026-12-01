import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { EyeOff, Globe, Lock, Users } from 'lucide-react'
import type { Visibility } from '../lib/types'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-white hover:bg-brand-ink shadow-[0_1px_2px_rgba(180,83,9,0.18)]',
  secondary: 'border border-line bg-surface text-ink hover:bg-paper',
  ghost: 'text-ink-soft hover:bg-brand-soft/45 hover:text-ink',
  danger: 'border border-red-200 bg-red-50 text-red-800 hover:bg-red-100',
}

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const base =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-sans text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <button
      className={`${base} ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  )
}

export function IconButton({
  label,
  tone = 'neutral',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
  tone?: 'neutral' | 'danger'
}) {
  const toneClass =
    tone === 'danger'
      ? 'text-ink-soft hover:bg-red-50 hover:text-red-700'
      : 'text-ink-soft hover:bg-brand-soft/40 hover:text-ink'
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:opacity-50 ${toneClass} ${className}`}
      {...props}
    />
  )
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'brand' | 'sage' | 'warn'
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-paper text-ink-soft border border-line',
    brand: 'bg-brand-soft text-brand-ink border border-brand/20',
    sage: 'bg-sage-soft text-sage-ink border border-sage/30',
    warn: 'bg-amber-100/80 text-amber-900 border border-amber-300/60',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-sans text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function VisibilityIcon({
  visibility,
  className = 'h-3 w-3 shrink-0',
}: {
  visibility: Visibility
  className?: string
}) {
  if (visibility === 'public') return <Globe className={className} aria-hidden="true" />
  if (visibility === 'family_cited') return <Users className={className} aria-hidden="true" />
  if (visibility === 'private') return <EyeOff className={className} aria-hidden="true" />
  return <Lock className={className} aria-hidden="true" />
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-sans text-sm font-medium text-ink">
        {label}
      </span>
      {children}
      {hint ? (
        <span className="mt-1.5 block font-sans text-xs leading-relaxed text-ink-soft">
          {hint}
        </span>
      ) : null}
    </label>
  )
}

export const inputBaseClass =
  'min-h-11 rounded-lg border border-line bg-surface px-3.5 py-2.5 font-sans text-base text-ink placeholder:text-ink-soft/80 transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'

export const inputClass = `w-full ${inputBaseClass}`
