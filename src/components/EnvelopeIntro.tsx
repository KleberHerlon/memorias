import { useEffect, useState } from 'react'
import { WaxSeal } from './WaxSeal'

type EnvelopePhase = 'flying' | 'unsealing' | 'opening' | 'revealing' | 'done'

interface EnvelopeIntroProps {
  storageKey: string
  senderName: string
  recipientName?: string | null
  headline: string
  caption: string
}

function getInitialPhase(storageKey: string): EnvelopePhase {
  if (typeof window === 'undefined') return 'done'
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      localStorage.setItem(storageKey, '1')
      return 'done'
    }
    const forcePreview =
      new URLSearchParams(window.location.search).get('carta') === '1'
    if (!forcePreview && localStorage.getItem(storageKey) === '1') {
      return 'done'
    }
  } catch {
    // ignore storage access issues and still allow intro once
  }
  return 'flying'
}

export function EnvelopeIntro({
  storageKey,
  senderName,
  recipientName,
  headline,
  caption,
}: EnvelopeIntroProps) {
  const [phase, setPhase] = useState<EnvelopePhase>(() =>
    getInitialPhase(storageKey),
  )

  const isDone = phase === 'done'

  useEffect(() => {
    if (isDone) return

    try {
      localStorage.setItem(storageKey, '1')
    } catch {
      // ignore storage failure
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPhase('done')
    }
    window.addEventListener('keydown', onKeyDown)

    const t1 = window.setTimeout(() => setPhase('unsealing'), 3900)
    const t2 = window.setTimeout(() => setPhase('opening'), 4900)
    const t3 = window.setTimeout(() => setPhase('revealing'), 8400)
    const t4 = window.setTimeout(() => setPhase('done'), 9550)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.clearTimeout(t4)
    }
  }, [isDone, storageKey])

  if (isDone) return null

  const isOpened = phase === 'opening' || phase === 'revealing'
  const isUnsealed = phase !== 'flying'

  return (
    <div
      role="dialog"
      aria-label="Abertura de carta-convite"
      style={{
        background:
          'radial-gradient(circle at 50% 44%, #fffdf9 0%, #f4efe6 60%, #e6dbc8 100%)',
      }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-4 transition-opacity duration-[1100ms] ease-in-out ${
        phase === 'revealing' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        style={{ perspective: '1200px' }}
        className={`flex flex-col items-center transition-transform duration-[1100ms] ease-in-out ${
          phase === 'revealing' ? 'scale-[1.04]' : 'scale-100'
        }`}
      >
        <div className="animate-envelope-arrive relative aspect-[1.48/1] w-[min(88vw,380px)]">
          {/* Sombra sobre a mesa */}
          <div
            aria-hidden="true"
            className="animate-envelope-shadow pointer-events-none absolute -bottom-6 inset-x-6 h-6 rounded-full bg-[#3e1503]/30 blur-md"
          />

          {/* Camada 1: fundo interno do envelope */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-10 rounded-[10px] border border-[#bfa682] bg-gradient-to-b from-[#cbb38d] to-[#bfa47b] shadow-[0_20px_45px_-12px_rgba(62,21,3,0.32)]"
          />

          {/* Camada 2: folha da carta antiga que sobe de dentro do bolso */}
          <div
            aria-hidden="true"
            style={{
              backgroundImage:
                'repeating-linear-gradient(to bottom, transparent 0px, transparent 21px, rgba(180, 83, 9, 0.07) 22px)',
            }}
            className={`absolute inset-x-3.5 top-2.5 bottom-2.5 z-20 flex flex-col justify-between rounded-md border border-[#dfd3bc] bg-[#fffdf9] px-4 py-3.5 shadow-md transition-transform delay-200 duration-[1300ms] ease-out ${
              isOpened ? '-translate-y-[46%] sm:-translate-y-[48%]' : 'translate-y-0'
            }`}
          >
            <div>
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-ink">
                Memórias
              </p>
              <p className="mt-1 truncate font-serif text-sm font-semibold text-ink">
                {recipientName?.trim()
                  ? `Para ${recipientName.trim()},`
                  : 'Para você,'}
              </p>
              <p className="mt-1.5 line-clamp-2 font-serif text-xs italic leading-relaxed text-ink-soft sm:text-sm">
                {headline}
              </p>
            </div>
            <p className="truncate text-right font-serif text-xs text-[#6b4f35]">
              De {senderName}
            </p>
          </div>

          {/* Camada 3: dobras frontais do bolso do envelope + endereçamento */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[10px]"
          >
            <svg
              viewBox="0 0 380 256"
              preserveAspectRatio="none"
              className="h-full w-full"
            >
              {/* Aba lateral esquerda */}
              <polygon
                points="0,0 190,136 0,256"
                fill="#eadbc2"
                stroke="#cfb996"
                strokeWidth="1"
              />
              {/* Aba lateral direita */}
              <polygon
                points="380,0 190,136 380,256"
                fill="#e5d4b7"
                stroke="#cfb996"
                strokeWidth="1"
              />
              {/* Aba inferior formando o bolso frontal */}
              <polygon
                points="0,256 152,126 228,126 380,256"
                fill="#efe3ce"
                stroke="#cbb48f"
                strokeWidth="1.2"
              />
              {/* Moldura postal interna sutil */}
              <rect
                x="8"
                y="8"
                width="364"
                height="240"
                rx="6"
                fill="none"
                stroke="#bfa682"
                strokeOpacity="0.45"
                strokeDasharray="4 3"
              />
            </svg>

            <div className="absolute inset-x-5 bottom-3 text-center">
              {recipientName?.trim() && (
                <p className="truncate font-serif text-sm font-semibold text-[#3e2412]">
                  Para {recipientName.trim()}
                </p>
              )}
              <p className="truncate font-serif text-xs italic text-[#6b4f35]">
                Remetente: {senderName}
              </p>
            </div>
          </div>

          {/* Camada 4: aba triangular superior que gira em 3D ao abrir */}
          <div
            aria-hidden="true"
            style={{
              transform: isOpened ? 'rotateX(180deg)' : 'rotateX(0deg)',
            }}
            className={`pointer-events-none absolute inset-x-0 top-0 h-[58%] origin-top transition-transform duration-1000 ease-in-out ${
              isOpened ? 'z-10' : 'z-40'
            }`}
          >
            <svg
              viewBox="0 0 380 150"
              preserveAspectRatio="none"
              className="h-full w-full drop-shadow-[0_3px_5px_rgba(62,21,3,0.16)]"
            >
              <polygon
                points="0,0 380,0 190,144"
                fill="#eddcc1"
                stroke="#cbb48f"
                strokeWidth="1.2"
              />
            </svg>
          </div>

          {/* Camada 5: Lacre de cera do Memórias */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-[55%] z-50 -translate-x-1/2 -translate-y-1/2 transition-all duration-1000 ease-in-out ${
              isUnsealed
                ? 'translate-y-3 scale-90 opacity-0'
                : 'scale-100 opacity-100'
            }`}
          >
            <WaxSeal size={64} />
          </div>
        </div>

        <div className="mt-9 text-center">
          <p
            aria-live="polite"
            className="font-serif text-base italic text-ink sm:text-lg"
          >
            {caption}
          </p>
          <button
            type="button"
            onClick={() => setPhase('done')}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-xs font-medium text-ink-soft transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Pular abertura →
          </button>
        </div>
      </div>
    </div>
  )
}
