import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { ExternalLink, Mail } from 'lucide-react'

function Section({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section>
      <h2 className="mb-4 font-serif text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export function Sobre() {
  return (
    <div className="space-y-10">
      <header>
        <p className="mb-1 font-sans text-xs font-semibold uppercase tracking-widest text-brand-ink">
          Sobre o projeto
        </p>
        <h1 className="font-serif text-2xl font-semibold leading-tight sm:text-3xl">
          Um acervo de vida, não uma rede social.
        </h1>
        <p className="mt-3 max-w-xl leading-relaxed text-ink-soft">
          O Memórias nasceu de uma ideia simples: histórias reais merecem ser
          preservadas com verdade e respeito — sem curtidas, seguidores ou
          algoritmo para decidir o que importa.
        </p>
      </header>

      <Section title="Missão, Visão e Valores">
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold text-brand-ink">
              Missão
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Preservar histórias reais de vida em um acervo digital herdável —
              sem curtidas, seguidores ou vaidade de rede social — respeitando o
              consentimento de cada pessoa citada e a integridade do relato
              original.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold text-brand-ink">
              Visão
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Que cada história atravesse gerações com verdade e respeito,
              guardada em camadas e acessível apenas a quem o autor escolher.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold text-brand-ink">
              Valores
            </h3>
            <ul className="mt-2 space-y-2 leading-relaxed text-ink-soft">
              <li>
                <strong className="text-ink">Consentimento</strong> — ninguém é
                citado pelo nome sem autorização.
              </li>
              <li>
                <strong className="text-ink">Integridade</strong> — o texto
                original congela após 30 dias e não é reescrito.
              </li>
              <li>
                <strong className="text-ink">Preservação</strong> — a memória
                vive em camadas, sem algoritmo que a apague.
              </li>
              <li>
                <strong className="text-ink">Simplicidade</strong> — sem
                métricas de vaidade; só a voz de quem viveu.
              </li>
            </ul>
          </div>
        </div>
      </Section>

      <Section title="Aplicações e Usos">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold">
              Acervo Pessoal e Familiar
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Preservação de memórias, trajetórias e registros de vida com
              privacidade configurável em quatro níveis: público, família/citados,
              privado e cofre de legado.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold">
              Pesquisa e História Oral
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Coleta e organização de relatos biográficos, contextos de época e
              versões complementares em camadas — preservando a integridade do
              registro original.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold">
              Acadêmico e Educacional
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Apoio a estudos de memória social, genealogia, história local e
              familiar e análise qualitativa de relatos, com rastreabilidade de
              consentimento e autoria.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <h3 className="font-serif text-lg font-semibold">
              Outras Aplicações
            </h3>
            <p className="mt-1 leading-relaxed text-ink-soft">
              Registros de projetos, transições de carreira e de vida e cadernos
              de vivências de longo prazo.
            </p>
          </div>
        </div>
      </Section>

      <Section title="Autor e Contato">
        <div className="rounded-xl border border-line bg-surface p-5">
          <h3 className="font-serif text-lg font-semibold">
            Kleber Herlon Siqueira Carboni
          </h3>
          <p className="mt-1 leading-relaxed text-ink-soft">
            O Memórias é uma iniciativa autoral — um projeto independente criado
            para guardar histórias de vida com respeito. Quer trocar uma ideia
            sobre o projeto ou usá-lo em algum contexto? Fale comigo.
          </p>
          <ul className="mt-4 flex flex-wrap gap-3">
            <li>
              <a
                href="mailto:kleberherlon@gmail.com"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3.5 py-2 font-sans text-sm font-medium text-ink transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <Mail className="h-4 w-4" /> kleberherlon@gmail.com
              </a>
            </li>
            <li>
              <a
                href="https://github.com/KleberHerlon"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3.5 py-2 font-sans text-sm font-medium text-ink transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.25 5.67.41.35.77 1.04.77 2.1 0 1.52-.01 2.74-.01 3.11 0 .31.2.67.8.56A10.52 10.52 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
                </svg>{' '}
                GitHub
              </a>
            </li>
            <li>
              <a
                href="https://kleberherlon.github.io/portfolio/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-paper px-3.5 py-2 font-sans text-sm font-medium text-ink transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                <ExternalLink className="h-4 w-4" /> Portfólio
              </a>
            </li>
          </ul>
        </div>
      </Section>

      <p className="text-center font-sans text-sm text-ink-soft">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center rounded-lg px-3 font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          ← Voltar ao acervo
        </Link>
      </p>
    </div>
  )
}
