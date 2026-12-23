import { useEffect, useState } from 'react'
import { supabase, errMsg } from '../../lib/supabase'
import { Card, Loading, Notice } from '../../components/ui'
import { money } from '../../lib/money'

interface PM { stores_total: number; stores_active: number; stores_inactive: number; stores_archived: number; views_7d: number; views_30d: number; mrr_cents: number; subs_by_status: Record<string, number>; top: { id: string; name: string; views: number }[] }
const SUBSCRIPTION_STATUS: Record<string, string> = { trial: 'Período de teste', active: 'Ativa', past_due: 'Pagamento atrasado', canceled: 'Cancelada' }
export default function Dashboard() {
  const [m, setM] = useState<PM | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('platform_metrics').then(({ data, error }) => error ? setErr(errMsg(error)) : setM(data as PM)) }, [])
  if (err) return <Notice kind="err">{err}</Notice>
  if (!m) return <Loading />
  const stat = (l: string, v: string | number) => <div className="stat"><span>{l}</span><strong>{v}</strong></div>
  return (
    <div className="stack">
      <div className="page-heading"><h1>Resumo da plataforma</h1><p>Acompanhe o movimento e a situação das lojas.</p></div>
      <div className="stats">
        {stat('Lojas', m.stores_total)}{stat('Ativas', m.stores_active)}{stat('Inativas', m.stores_inactive)}{stat('Arquivadas', m.stores_archived)}
        {stat('Acessos · 7 dias', m.views_7d)}{stat('Acessos · 30 dias', m.views_30d)}{stat('Receita mensal recorrente', money(m.mrr_cents))}
      </div>
      <Card title="Planos por situação"><p>{Object.entries(m.subs_by_status).map(([k, v]) => `${SUBSCRIPTION_STATUS[k] ?? k}: ${v}`).join(' · ') || '—'}</p></Card>
      <Card title="Lojas com mais acessos · últimos 30 dias">
        <ol>{m.top.map((t) => <li key={t.id}>{t.name} — {t.views}</li>)}</ol>
      </Card>
    </div>
  )
}
