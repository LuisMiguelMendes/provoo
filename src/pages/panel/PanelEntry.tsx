import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { Btn, Card, Loading, Notice } from '../../components/ui'

export default function PanelEntry() {
  const { loading, memberships, isSuper, signOut } = useAuth()
  if (loading) return <Loading />
  if (memberships.length === 1 && !isSuper) return <Navigate to={`/painel/${memberships[0].store_id}`} replace />
  return (
    <main className="center narrow stack">
      <Card title="Suas lojas" actions={<Btn kind="ghost" onClick={() => void signOut()}>Sair</Btn>}>
        {memberships.length === 0 && <Notice>Sua conta ainda não está vinculada a nenhuma loja. Peça ao responsável para vinculá-la.</Notice>}
        <ul className="list">{memberships.map((m) => <li key={m.store_id}><Link to={`/painel/${m.store_id}`}>{m.stores.name}</Link> <span className="muted">({m.role === 'admin' ? 'proprietário' : 'funcionário'})</span></li>)}</ul>
        {isSuper && <Link to="/admin">Ir para o Super Admin</Link>}
      </Card>
    </main>
  )
}
