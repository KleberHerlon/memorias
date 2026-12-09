import { ExternalLink, Coffee } from 'lucide-react'

export function PartnerKafeBanner() {
  return (
    <aside
      aria-label="Apoiador Oficial Kafé Artesanal"
      className="no-print mx-auto w-full max-w-4xl px-4 pb-8"
    >
      <div className="relative overflow-hidden rounded-2xl border border-[#C98A4B]/35 bg-[#1A110C] p-6 text-[#F7F2E8] shadow-md sm:p-7">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4 sm:items-center">
            {/* Emblema Kafé Artesanal */}
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#DFA566]/35 bg-[#140D09]"
              aria-hidden="true"
            >
              <svg width="42" height="42" viewBox="0 0 64 64" fill="none">
                <circle
                  cx="32"
                  cy="34"
                  r="24"
                  stroke="#DFA566"
                  strokeOpacity="0.24"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <path
                  d="M23.5 50.5C15.8 46.2 13.6 35.8 18.4 26.2C23.2 16.6 33.4 12.1 40.9 16.4C48.4 20.7 50.3 31.4 45.4 41.0C40.5 50.6 31.2 54.8 23.5 50.5Z"
                  stroke="#DFA566"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M24.2 49.8C29.4 44.2 27.6 37.2 31.8 32.0C35.8 27.0 34.4 20.2 39.8 15.8C42.2 13.8 44.8 10.6 43.2 7.2"
                  stroke="#DFA566"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M36.5 16.8C37.2 10.5 43.4 6.2 51.2 7.2C50.4 14.8 44.2 19.2 36.5 16.8Z"
                  stroke="#8CA46B"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="48.5" cy="19.5" r="2.3" fill="#C98A4B" />
              </svg>
            </div>

            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C98A4B]/35 bg-[#C98A4B]/15 px-2.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-[0.2em] text-[#DFA566]">
                <Coffee className="h-3 w-3" />
                Apoiador Oficial · Parceiro do Acervo
              </span>
              <h2 className="mt-2 font-serif text-xl font-semibold text-[#F7F2E8] sm:text-2xl">
                Boas histórias merecem um bom café passado na hora.
              </h2>
              <p className="mt-1 font-sans text-xs leading-relaxed text-[#F7F2E8]/78 sm:text-sm">
                <strong className="text-[#DFA566]">Kafé — Café Artesanal</strong>{' '}
                100% Arábica de Heliodora-MG, colhido à mão e torrado em pequenos
                lotes. Retire nas feiras de São José dos Campos ou peça pelo app.
              </p>
            </div>
          </div>

          <a
            href="https://kafe-artesanal.relatos.workers.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#C98A4B] px-5 py-2.5 font-sans text-xs font-bold text-[#140D09] shadow-sm transition hover:bg-[#DFA566] sm:text-sm"
          >
            <span>Conhecer o Kafé Artesanal</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </aside>
  )
}
