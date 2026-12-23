import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Input, Loading, useFlash } from '../../../components/ui'
import Qr from '../../../components/Qr'
import type { SectionProps } from '../StoreManager'

interface AP { id: string; label: string; token: string; target: string; nfc_uid: string | null; is_active: boolean }
export default function Access({ storeId, store }: SectionProps) {
  const [rows, setRows] = useState<AP[] | null>(null); const [label, setLabel] = useState(''); const [flash, say] = useFlash()
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('access_points').select('id, label, token, target, nfc_uid, is_active').eq('store_id', storeId).order('created_at')
    if (error) say('err', errMsg(error)); else setRows(data as AP[])
  }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  const link = (a: AP, src: 'qr' | 'nfc') => `${window.location.origin}/loja/${store.slug}?t=${a.token}&s=${src}`
  async function add() {
    const { error } = await supabase.from('access_points').insert({ store_id: storeId, label })
    if (error) say('err', errMsg(error)); else { setLabel(''); void load() }
  }
  async function patch(id: string, v: Partial<AP>) { const { error } = await supabase.from('access_points').update(v).eq('id', id).eq('store_id', storeId); if (error) say('err', errMsg(error)); else void load() }
  async function del(id: string) { if (!confirm('Excluir? A placa impressa com este QR deixará de funcionar.')) return; const { error } = await supabase.from('access_points').delete().eq('id', id).eq('store_id', storeId); if (error) say('err', errMsg(error)); else void load() }
  return (
    <div className="stack"><h1>Acessos por QR Code e NFC</h1>{flash}
      <Card title="Criar um ponto de acesso"><div className="row"><Field label="Nome para identificar o QR" hint="Ex.: Vitrine, Provador 2 ou Caixa"><Input value={label} onChange={(e) => setLabel(e.target.value)} /></Field><Btn kind="primary" disabled={!label.trim()} onClick={() => void add()}>Criar acesso</Btn></div></Card>
      {!rows ? <Loading /> : rows.map((a) => (
        <Card key={a.id} title={a.label} actions={<><Btn onClick={() => void patch(a.id, { is_active: !a.is_active })}>{a.is_active ? 'Desativar' : 'Ativar'}</Btn><Btn kind="danger" onClick={() => void del(a.id)}>Excluir</Btn></>}>
          <div className="row"><Qr value={link(a, 'qr')} size={150} />
            <div className="stack"><label className="field"><span>Destino</span>
              <select value={a.target} onChange={(e) => void patch(a.id, { target: e.target.value })}><option value="home">Início</option><option value="catalog">Catálogo</option><option value="promo">Promoções</option></select></label>
              <small className="muted">Link para gravar na tag NFC:</small><code className="wrap">{link(a, 'nfc')}</code></div></div>
        </Card>))}
    </div>
  )
}
