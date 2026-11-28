import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-brand text-white hover:bg-brand/90',
    secondary:
      'border border-line bg-surface text-ink hover:bg-paper',
    ghost: 'text-ink-soft hover:bg-paper',
    danger: 'bg-red-700 text-white hover:bg-red-800',
  }
  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props} />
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
    brand: 'bg-brand-soft text-brand border border-brand/20',
    sage: 'bg-sage-soft text-sage border border-sage/20',
    warn: 'bg-brand-soft text-brand border border-brand/20',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  )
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
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-ink-soft">{hint}</span> : null}
    </label>
  )
}

export const inputClass =
  'w-full rounded-md border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-soft focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20'
