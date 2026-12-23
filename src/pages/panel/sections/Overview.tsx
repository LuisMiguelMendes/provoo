import { useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Card, Loading, Notice } from '../../../components/ui'
import Qr from '../../../components/Qr'
import type { SectionProps } from '../StoreManager'

type M = Record<string, unknown> & { by_source?: Record<string, number>; by_day?: { day: string; views: number }[] }
export default function Overview({ storeId, store }: SectionProps) {
  const [m, setM] = useState<M | null>(null); const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('store_metrics', { p_store_id: storeId }).then(({ data, error }) => error ? setErr(errMsg(error)) : setM(data as M)) }, [storeId])
  if (err) return <Notice kind="err">{err}</Notice>
  if (!m) return <Loading />
  const url = `${window.location.origin}/loja/${store.slug}`
  const stat = (l: string, v: unknown) => v == null ? null : <div className="stat" key={l}><span>{l}</span><strong>{String(v)}</strong></div>
  const max = Math.max(1, ...(m.by_day ?? []).map((d) => d.views))
  return (
    <div className="stack">
      <h1>Resumo da loja</h1>
      <div className="stats">{stat('Produtos', m.products)}{stat('Categorias', m.categories)}{stat('Avaliações', m.feedbacks)}{stat('Não lidas', m.unread_feedbacks)}
        {stat('Nota média', m.feedback_avg)}{stat('Acessos · últimos 7 dias', m.views_7d)}{stat('Acessos · últimos 30 dias', m.views_30d)}</div>
      {m.by_day && <Card title="Acessos por dia (30 dias)"><div className="bars">{m.by_day.map((d) => <i key={d.day} title={`${d.day}: ${d.views}`} style={{ height: `${(d.views / max) * 100}%` }} />)}</div>
        <p className="muted">Origem: {Object.entries(m.by_source ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</p></Card>}
      <Card title="Link da vitrine"><div className="row"><Qr value={url} size={140} /><div><code>{url}</code></div></div></Card>
    </div>
  )
}
