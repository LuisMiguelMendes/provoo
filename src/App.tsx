import { Navigate, Route, Routes } from 'react-router-dom'
import { env } from './lib/env'
import { useAuth } from './lib/auth'
import Landing from './pages/auth/Landing'
import Login from './pages/auth/Login'
import AdminLayout from './pages/admin/AdminLayout'
import Dashboard from './pages/admin/Dashboard'
import StoresList from './pages/admin/StoresList'
import AuditPage from './pages/admin/AuditPage'
import PanelEntry from './pages/panel/PanelEntry'
import StoreManager from './pages/panel/StoreManager'
import PublicStore from './pages/public/PublicStore'
import StoreHome from './pages/public/StoreHome'
import { Loading, Notice } from './components/ui'
import type { ReactNode } from 'react'

// Guardas de rota: apenas UX. Cada consulta/operação é validada de novo no banco (RLS/RPC).
function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session } = useAuth()
  if (loading) return <Loading />
  return session ? <>{children}</> : <Navigate to="/login" replace />
}
function RequireSuper({ children }: { children: ReactNode }) {
  const { isSuper } = useAuth()
  return isSuper ? <>{children}</> : <Navigate to="/painel" replace />
}

// Domínio próprio de loja: se o host não é o da plataforma, mostra a vitrine direto.
const isCustomHost = typeof window !== 'undefined'
  && !['localhost', '127.0.0.1', env.platformHost].includes(window.location.hostname)
  && !window.location.hostname.endsWith('.vercel.app')

export default function App() {
  if (!env.configured) {
    return <Notice kind="err">Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja .env.example).</Notice>
  }
  return (
    <Routes>
      <Route path="/" element={isCustomHost ? <StoreHome byHost /> : <Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/loja/:slug" element={<StoreHome />} />
      <Route path="/loja/:slug/vitrine" element={<PublicStore />} />
      <Route path="/vitrine" element={<PublicStore byHost />} />

      <Route path="/admin" element={<RequireAuth><RequireSuper><AdminLayout /></RequireSuper></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="lojas" element={<StoresList />} />
        <Route path="lojas/:id/:section?" element={<StoreManager superMode />} />
        <Route path="auditoria" element={<AuditPage />} />
      </Route>

      <Route path="/painel" element={<RequireAuth><PanelEntry /></RequireAuth>} />
      <Route path="/painel/:id/:section?" element={<RequireAuth><StoreManager /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
