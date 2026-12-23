import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { Btn } from '../../components/ui'

export default function AdminLayout() {
  const { signOut, session } = useAuth()
  const { pathname } = useLocation()
  const managingStore = /^\/admin\/lojas\/[^/]+/.test(pathname)
  return (
    <div className={`workspace-shell platform-shell${managingStore ? ' platform-shell-store' : ''}`}>
      <aside className="workspace-side platform-sidebar">
        <div className="workspace-brand"><img className="workspace-logo" src="/provoo_logo_branco.svg" alt="Provoo" /><strong>Administração</strong></div>
        <nav className="workspace-nav" aria-label="Seções administrativas">
          <div className="nav-group"><span className="nav-caption">Plataforma</span>
            <NavLink to="/admin" end title="Dashboard"><span className="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 14h7v7H3z" /></svg></span><span className="nav-label">Dashboard</span></NavLink>
            <NavLink to="/admin/lojas" title="Lojas"><span className="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9 5.5 4h13L20 9M5 9v11h14V9M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0M9 20v-6h6v6" /></svg></span><span className="nav-label">Lojas</span></NavLink>
            <NavLink to="/admin/auditoria" title="Registro de atividades"><span className="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></span><span className="nav-label">Registro de atividades</span></NavLink>
          </div>
        </nav>
        <span className="grow" />
        <div className="platform-account"><span title={session?.user.email ?? ''}>{session?.user.email}</span><Btn kind="ghost" title="Sair da conta" onClick={() => void signOut()}>↪ <span>Sair</span></Btn></div>
      </aside>
      <main className="workspace-main">
        {!managingStore && <div className="workspace-topbar"><span className="workspace-crumb">Administração da plataforma</span></div>}
        <div className="workspace-content"><Outlet /></div>
      </main>
    </div>
  )
}
