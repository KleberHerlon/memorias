import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { WaxSeal } from './WaxSeal'
import { NotificationBell } from './NotificationBell'
import { PartnerKafeBanner } from './PartnerKafeBanner'
import { IconButton } from './ui'
import { useAuth } from '../context/AuthContext'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 items-center rounded-lg px-2 font-sans text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:px-2.5 ${
    isActive
      ? 'text-brand-ink bg-brand-soft/40'
      : 'text-ink-soft hover:bg-brand-soft/30 hover:text-ink'
  }`

export function Layout() {
  const { user, profile, signOut } = useAuth()
  const { pathname } = useLocation()
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    const loadPending = () => {
      supabase
        .from('who_contributions')
        .select('id', { count: 'exact', head: true })
        .eq('owner_id', user.id)
        .eq('status', 'pending')
        .then(({ count }) => {
          if (!cancelled) setPendingCount(count ?? 0)
        })
    }
    loadPending()
    window.addEventListener('memorias:who-updated', loadPending)
    return () => {
      cancelled = true
      window.removeEventListener('memorias:who-updated', loadPending)
    }
  }, [user, pathname])

  const activePending = user ? pendingCount : 0

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <header className="no-print sticky top-0 z-20 border-b border-line bg-paper/92 backdrop-blur">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-2 px-3 py-1 sm:px-4">
          <Link
            to="/"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <WaxSeal size={34} />
            <span className="font-serif text-lg font-semibold tracking-tight min-[380px]:text-xl sm:text-2xl">
              Memórias
            </span>
          </Link>
          <nav aria-label="Navegação principal" className="flex min-w-0 items-center gap-0.5 sm:gap-1">
            <NavLink
              to="/"
              end
              className={(s) =>
                `${navLinkClass(s)} ${user ? 'hidden min-[390px]:inline-flex' : ''}`
              }
            >
              Acervo
            </NavLink>
            {user ? (
              <>
                <NavLink to="/novo" className={navLinkClass}>
                  <span className="sm:hidden">Novo</span>
                  <span className="hidden sm:inline">+ Novo relato</span>
                </NavLink>
                <NavLink to="/quem-sou-eu" className={navLinkClass}>
                  <span className="relative inline-flex items-center">
                    <span className="sm:hidden">Eu</span>
                    <span className="hidden sm:inline">Quem sou eu</span>
                    {activePending > 0 && (
                      <span
                        className="ml-1.5 h-2 w-2 rounded-full bg-brand"
                        aria-label={`${activePending} pendentes`}
                      />
                    )}
                  </span>
                </NavLink>
                <NavLink to="/perfil" className={navLinkClass}>
                  <span className="block max-w-20 truncate sm:max-w-28">
                    {profile?.display_name || 'Perfil'}
                  </span>
                </NavLink>
                <NotificationBell />
                <IconButton
                  label="Sair da conta"
                  onClick={signOut}
                  className="hidden sm:inline-flex"
                >
                  <LogOut className="h-4 w-4" />
                </IconButton>
              </>
            ) : (
              <NavLink to="/entrar" className={navLinkClass}>
                Entrar
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <PartnerKafeBanner />

      <footer className="no-print border-t border-line py-8 text-center text-sm text-ink-soft">
        <WaxSeal size={34} className="mx-auto mb-3" />
        <p className="px-4">Memórias — um acervo de vida, não uma rede social.</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/sobre"
            className="inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Sobre o Memórias
          </Link>
          <span className="text-line" aria-hidden="true">·</span>
          <a
            href="https://kafe-artesanal.relatos.workers.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-lg px-3 font-sans text-sm font-medium text-brand-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Apoio: Kafé Artesanal ↗
          </a>
        </div>
      </footer>
    </div>
  )
}
