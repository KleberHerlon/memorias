import { useId } from 'react'

export function WaxSealMark({
  size = 24,
  className = '',
  label = 'Memórias',
}: {
  size?: number
  className?: string
  label?: string
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gradId = `wax-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label={label}
      focusable="false"
    >
      <defs>
        <radialGradient
          id={gradId}
          cx="18"
          cy="16"
          r="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#c86a1b" />
          <stop offset="60%" stopColor="#b45309" />
          <stop offset="100%" stopColor="#8a3f04" />
        </radialGradient>
      </defs>

      <g fill={`url(#${gradId})`}>
        <circle cx="24" cy="24" r="20" />
        <circle cx="24" cy="4" r="1.6" />
        <circle cx="41" cy="12.5" r="1.8" />
        <circle cx="7.5" cy="15" r="1.5" />
        <circle cx="40" cy="35.5" r="1.6" />
        <circle cx="8.5" cy="34" r="1.4" />
        <circle cx="24" cy="44" r="1.7" />
      </g>

      <path
        d="M10.5 16 A16 16 0 0 1 24 7.5"
        fill="none"
        stroke="#f0b06a"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.35"
      />

      <circle
        cx="24"
        cy="24"
        r="14.5"
        fill="none"
        stroke="#f4e3cf"
        strokeWidth="1.3"
        opacity="0.55"
      />
      <circle cx="24" cy="24" r="13" fill="#7a3500" opacity="0.16" />

      <path
        d="M17 33 V15 L24 25 L31 15 V33"
        fill="none"
        stroke="#6a2e00"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.5"
        transform="translate(0.6 0.9)"
      />
      <path
        d="M17 33 V15 L24 25 L31 15 V33"
        fill="none"
        stroke="#f7ead8"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
