import { useId } from 'react'

const WAX_PERIMETER =
  'M 50.6 10.5 Q 58 6 65.5 10.5 Q 72.9 15 81.7 16.8 Q 90.5 18.5 92.1 27.4 Q 93.6 36.3 98.3 43.7 Q 103 51 98.5 58.5 Q 94 65.9 93.2 75.6 Q 92.3 85.3 82.7 86.4 Q 73.1 87.5 65.6 92 Q 58 96.5 50.6 91.8 Q 43.1 87 34.8 84.8 Q 26.5 82.5 24.7 74 Q 22.9 65.5 17.7 58.3 Q 12.5 51 17 43.5 Q 21.5 35.9 22.8 26.5 Q 24.1 17.1 33.6 16.1 Q 43.1 15 50.6 10.5 Z'

const MONOGRAM_M =
  'M 38 62 C 40 66 43 65 45 58 L 50 37 C 46 35 41 37 41 42 M 50 37 L 56 57 L 67 36 L 64 60 C 64 65 69 65 73 60'

const SPARKLE =
  'M 78.5 45.2 Q 79 48.5 82.3 49 Q 79 49.5 78.5 52.8 Q 78 49.5 74.7 49 Q 78 48.5 78.5 45.2 Z'

export function WaxSeal({
  size = 40,
  className = '',
}: {
  size?: number
  className?: string
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const bodyGrad = `wax-body-${uid}`
  const dropGrad = `wax-drop-${uid}`
  const rimGrad = `wax-rim-${uid}`
  const wellGrad = `wax-well-${uid}`

  return (
    <svg
      viewBox="0 0 112 108"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 drop-shadow-[0_2px_4px_rgba(74,25,4,0.28)] ${className}`}
    >
      <defs>
        <radialGradient id={bodyGrad} cx="36%" cy="30%" r="72%" fx="30%" fy="26%">
          <stop offset="0%" stopColor="#CC6E2E" />
          <stop offset="48%" stopColor="#9D4615" />
          <stop offset="82%" stopColor="#6B2908" />
          <stop offset="100%" stopColor="#4A1904" />
        </radialGradient>

        <radialGradient id={dropGrad} cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#D67A39" />
          <stop offset="55%" stopColor="#9D4615" />
          <stop offset="100%" stopColor="#4A1904" />
        </radialGradient>

        <linearGradient id={rimGrad} x1="18%" y1="12%" x2="86%" y2="88%">
          <stop offset="0%" stopColor="#E58D4B" />
          <stop offset="45%" stopColor="#A64A18" />
          <stop offset="100%" stopColor="#562006" />
        </linearGradient>

        <linearGradient id={wellGrad} x1="16%" y1="14%" x2="86%" y2="88%">
          <stop offset="0%" stopColor="#682809" />
          <stop offset="52%" stopColor="#8C3B11" />
          <stop offset="100%" stopColor="#AC511C" />
        </linearGradient>
      </defs>

      {/* Gotículas de cera soltas no canto inferior esquerdo */}
      <circle cx="14" cy="77" r="4.4" fill={`url(#${dropGrad})`} />
      <circle cx="12.6" cy="75.6" r="1.2" fill="#F6BE8A" opacity="0.7" />
      <circle cx="8" cy="88" r="2.8" fill={`url(#${dropGrad})`} />
      <circle cx="7.1" cy="87.1" r="0.8" fill="#F6BE8A" opacity="0.65" />

      {/* Corpo orgânico de cera derretida */}
      <path d={WAX_PERIMETER} fill={`url(#${bodyGrad})`} />

      {/* Reflexos suaves de volume na borda superior-esquerda e sombra inferior-direita */}
      <path
        d="M 24 44 C 22 28 32 16 52 13 C 62 12 72 14 80 18"
        fill="none"
        stroke="#F2A86B"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.32"
      />
      <path
        d="M 94 58 C 93 74 82 87 64 90 C 52 92 40 88 32 82"
        fill="none"
        stroke="#3D1403"
        strokeWidth="2.6"
        strokeLinecap="round"
        opacity="0.35"
      />

      {/* Crista chanfrada do anel prensado pelo sinete */}
      <circle
        cx="58"
        cy="51"
        r="30.5"
        fill="none"
        stroke={`url(#${rimGrad})`}
        strokeWidth="4.5"
      />

      {/* Bacia interna rebaixada */}
      <circle cx="58" cy="51" r="27.5" fill={`url(#${wellGrad})`} />

      {/* Sombra interna superior-esquerda na bacia para profundidade de baixo-relevo */}
      <path
        d="M 34 62 A 26.5 26.5 0 0 1 75 29"
        fill="none"
        stroke="#3E1503"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path
        d="M 82 40 A 26.5 26.5 0 0 1 42 73"
        fill="none"
        stroke="#E89A5D"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.28"
      />

      {/* Monograma caligráfico "M" em alto-relevo */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={MONOGRAM_M}
          transform="translate(1.1 1.5)"
          stroke="#3E1503"
          strokeWidth="4.8"
          opacity="0.75"
        />
        <path d={MONOGRAM_M} stroke="#F3CFA4" strokeWidth="4.8" />
        <path
          d={MONOGRAM_M}
          transform="translate(-0.5 -0.6)"
          stroke="#FFF7EC"
          strokeWidth="2"
          opacity="0.85"
        />
      </g>

      {/* Detalhe estrelado lateral */}
      <path d={SPARKLE} transform="translate(0.7 0.9)" fill="#3E1503" opacity="0.7" />
      <path d={SPARKLE} fill="#F3CFA4" opacity="0.95" />
    </svg>
  )
}
