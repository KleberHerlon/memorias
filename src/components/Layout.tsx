import { Link, NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-medium transition-colors ${
    isActive ? 'text-brand' : 'text-ink-soft hover:text-ink'
  }`

export function Layout() {
  const { user, profile, signOut } = useAuth()

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link to="/" className="font-serif text-2xl font-semibold tracking-tight">
            Memórias
          </Link>
          <nav className="flex items-center gap-4">
            <NavLink to="/" end className={navLinkClass}>
              Acervo
            </NavLink>
            {user ? (
              <>
                <NavLink to="/novo" className={navLinkClass}>
                  + Novo relato
                </NavLink>
                <NavLink to="/perfil" className={navLinkClass}>
                  {profile?.display_name || 'Perfil'}
                </NavLink>
                <button
                  onClick={signOut}
                  className="inline-flex items-center gap-1 text-sm text-ink-soft transition-colors hover:text-ink"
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
        Memórias — um acervo de vida, não uma rede social.
      </footer>
    </div>
  )
}
