import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Loading, useFlash } from '../../../components/ui'
import type { SectionProps } from '../StoreManager'

interface F { id: string; rating: number; comment: string | null; contact: string | null; is_read: boolean; created_at: string }
export default function Feedbacks({ storeId }: SectionProps) {
  const [rows, setRows] = useState<F[] | null>(null); const [flash, say] = useFlash()
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('feedbacks').select('id, rating, comment, contact, is_read, created_at').eq('store_id', storeId).order('created_at', { ascending: false }).limit(200)
    if (error) say('err', errMsg(error)); else setRows(data as F[])
  }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  async function mark(id: string) { const { error } = await supabase.from('feedbacks').update({ is_read: true }).eq('id', id).eq('store_id', storeId); if (error) say('err', errMsg(error)); else void load() }
  async function del(id: string) { if (!confirm('Excluir esta avaliação?')) return; const { error } = await supabase.from('feedbacks').delete().eq('id', id).eq('store_id', storeId); if (error) say('err', errMsg(error)); else void load() }
  return (
    <Card title="Avaliações dos clientes">{flash}
      {!rows ? <Loading /> : rows.length === 0 ? <p className="muted">Nenhuma avaliação recebida ainda.</p> : rows.map((f) => (
        <article key={f.id} className={`fb ${f.is_read ? '' : 'unread'}`}>
          <strong>{'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}</strong> <span className="muted">{new Date(f.created_at).toLocaleString('pt-BR')}</span>
          {f.comment && <p>{f.comment}</p>}{f.contact && <p className="muted">Contato: {f.contact}</p>}
          <div className="row">{!f.is_read && <Btn onClick={() => void mark(f.id)}>Marcar como lido</Btn>}<Btn kind="danger" onClick={() => void del(f.id)}>Excluir</Btn></div>
        </article>))}
    </Card>
  )
}
