import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { Layout } from './components/Layout'
import { Feed } from './pages/Feed'
import { StoryRead } from './pages/StoryRead'
import { StoryWrite } from './pages/StoryWrite'
import { Invite } from './pages/Invite'
import { Profile } from './pages/Profile'
import { Auth } from './pages/Auth'
import { Sobre } from './pages/Sobre'
import { WhoAmI } from './pages/WhoAmI'
import { WhoContribute } from './pages/WhoContribute'

const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Feed />} />
            <Route path="relato/:id" element={<StoryRead />} />
            <Route path="novo" element={<StoryWrite />} />
            <Route path="relato/:id/editar" element={<StoryWrite />} />
            <Route path="perfil" element={<Profile />} />
            <Route path="quem-sou-eu" element={<WhoAmI />} />
            <Route path="entrar" element={<Auth />} />
            <Route path="sobre" element={<Sobre />} />
          </Route>
          <Route path="convite/:token" element={<Invite />} />
          <Route path="quem-sou-eu/:token" element={<WhoContribute />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
