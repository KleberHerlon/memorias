import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { WaxSealMark } from './WaxSealMark'
import { useAuth } from '../context/AuthContext'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-medium transition-colors ${
    isActive ? 'text-brand' : 'text-ink-soft hover:text-ink'
  }`

export function Layout() {
  const { user, profile, signOut } = useAuth()
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    if (!user) {
      setPendingCount(0)
      return
    }
    supabase
      .from('who_contributions')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', user.id)
      .eq('status', 'pending')
      .then(({ count }) => setPendingCount(count ?? 0))
  }, [user])

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 sm:px-4">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <WaxSealMark size={26} className="shrink-0" />
            <span className="font-serif text-xl font-semibold tracking-tight sm:text-2xl">
              Memórias
            </span>
          </Link>
          <nav className="flex min-w-0 items-center gap-3 sm:gap-4">
            <NavLink to="/" end className={navLinkClass}>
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
                    {pendingCount > 0 && (
                      <span className="ml-1 h-2 w-2 rounded-full bg-brand" />
                    )}
                  </span>
                </NavLink>
                <NavLink to="/perfil" className={navLinkClass}>
                  <span className="block max-w-24 truncate">
                    {profile?.display_name || 'Perfil'}
                  </span>
                </NavLink>
                <button
                  onClick={signOut}
                  className="inline-flex shrink-0 items-center gap-1 text-sm text-ink-soft transition-colors hover:text-ink"
                  title="Sair"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <NavLink to="/entrar" className={navLinkClass}>
                Entrar
              </NavLink>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-line py-8 text-center text-sm text-ink-soft">
        <WaxSealMark size={22} className="mx-auto mb-3" />
        <p>Memórias — um acervo de vida, não uma rede social.</p>
        <Link
          to="/sobre"
          className="mt-2 inline-block font-medium text-brand hover:underline"
        >
          Sobre o Memórias
        </Link>
      </footer>
    </div>
  )
}
