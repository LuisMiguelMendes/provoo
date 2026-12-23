import { useEffect, useState } from 'react'
import { supabase, errMsg } from '../../lib/supabase'
import { Card, Loading, Notice } from '../../components/ui'

interface Log { id: number; actor_email: string | null; action: string; table_name: string; record_id: string | null; created_at: string }
const TABLE_LABEL: Record<string, string> = { stores: 'Lojas', store_settings: 'Dados da loja', store_themes: 'Aparência', products: 'Produtos', categories: 'Categorias', banners: 'Destaques', announcements: 'Avisos', coupons: 'Cupons', store_links: 'Links', access_points: 'Acessos por QR/NFC', feedbacks: 'Avaliações', subscriptions: 'Assinaturas', store_domains: 'Domínios', store_features: 'Funcionalidades' }
const ACTION_LABEL: Record<string, string> = { INSERT: 'Criou', UPDATE: 'Alterou', DELETE: 'Excluiu', insert: 'Criou', update: 'Alterou', delete: 'Excluiu' }
export default function AuditPage() {
  const [rows, setRows] = useState<Log[] | null>(null); const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('list_audit_logs', { p_store_id: null, p_limit: 200 }).then(({ data, error }) => error ? setErr(errMsg(error)) : setRows(data as Log[])) }, [])
  if (err) return <Notice kind="err">{err}</Notice>
  return (
    <Card title="Registro de atividades · últimas 200 ações">
      {!rows ? <Loading /> : <div className="table-wrap"><table className="table"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Área</th></tr></thead>
        <tbody>{rows.map((l) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString('pt-BR')}</td><td>{l.actor_email ?? '—'}</td><td>{ACTION_LABEL[l.action] ?? l.action}</td><td>{TABLE_LABEL[l.table_name] ?? l.table_name}</td></tr>)}</tbody></table></div>}
    </Card>
  )
}
