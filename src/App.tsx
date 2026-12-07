import { useEffect } from 'react'
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { getAppBasePath } from './lib/basePath'
import { Layout } from './components/Layout'
import { Feed } from './pages/Feed'
import { StoryRead } from './pages/StoryRead'
import { StoryWrite } from './pages/StoryWrite'
import { Invite } from './pages/Invite'
import { Profile } from './pages/Profile'
import { Auth } from './pages/Auth'
import { ResetPassword } from './pages/ResetPassword'
import { Sobre } from './pages/Sobre'
import { WhoAmI } from './pages/WhoAmI'
import { WhoContribute } from './pages/WhoContribute'

const basename = getAppBasePath().replace(/\/+$/, '') || '/'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])
  return null
}

function RecoveryRedirect() {
  const { passwordRecovery } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (passwordRecovery && pathname !== '/redefinir-senha') {
      navigate('/redefinir-senha', { replace: true })
    }
  }, [passwordRecovery, pathname, navigate])

  return null
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <ScrollToTop />
        <RecoveryRedirect />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Feed />} />
            <Route path="relato/:id" element={<StoryRead />} />
            <Route path="novo" element={<StoryWrite />} />
            <Route path="relato/:id/editar" element={<StoryWrite />} />
            <Route path="perfil" element={<Profile />} />
            <Route path="quem-sou-eu" element={<WhoAmI />} />
            <Route path="entrar" element={<Auth />} />
            <Route path="redefinir-senha" element={<ResetPassword />} />
            <Route path="sobre" element={<Sobre />} />
          </Route>
          <Route path="convite/:token" element={<Invite />} />
          <Route path="quem-sou-eu/:token" element={<WhoContribute />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
