import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { Layout } from './components/Layout'
import { Feed } from './pages/Feed'
import { StoryRead } from './pages/StoryRead'
import { StoryWrite } from './pages/StoryWrite'
import { Invite } from './pages/Invite'
import { Profile } from './pages/Profile'
import { Auth } from './pages/Auth'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Feed />} />
            <Route path="relato/:id" element={<StoryRead />} />
            <Route path="novo" element={<StoryWrite />} />
            <Route path="relato/:id/editar" element={<StoryWrite />} />
            <Route path="perfil" element={<Profile />} />
            <Route path="entrar" element={<Auth />} />
          </Route>
          <Route path="convite/:token" element={<Invite />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
