import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Input, Loading, Toggle, useFlash } from '../../../components/ui'
import { centsToInput, parseMoney } from '../../../lib/money'
import type { SectionProps } from '../StoreManager'

const FEATURES: [string, string][] = [['catalog', 'Catálogo'], ['bag', 'Sacola / pedido por WhatsApp'], ['coupons', 'Cupons'], ['banners', 'Destaques'], ['announcements', 'Faixa de avisos'], ['links', 'Links'], ['feedback', 'Avaliações'], ['access_points', 'QR Code e NFC'], ['custom_domain', 'Domínio próprio']]
interface Sub { plan: string; price_cents: number; status: string; billing_day: number | null; next_due_date: string | null; notes: string | null }
interface Dom { id: string; domain: string; status: string; is_primary: boolean }
const STORE_STATUS: Record<string, string> = { active: 'Ativa', inactive: 'Inativa', archived: 'Arquivada' }
const SUB_STATUS: Record<string, string> = { trial: 'Período de teste', active: 'Ativa', past_due: 'Pagamento atrasado', canceled: 'Cancelada' }
const DOMAIN_STATUS: Record<string, string> = { pending: 'Pendente', awaiting_dns: 'Aguardando DNS', verifying: 'Verificando', ssl_pending: 'Certificado SSL pendente', active: 'Ativo', error: 'Erro' }

// Área exclusiva do Super Admin. A RLS recusa escrita para qualquer outra pessoa.
export default function SuperSettings({ storeId, store, reload }: SectionProps) {
  const [feat, setFeat] = useState<Record<string, boolean> | null>(null)
  const [sub, setSub] = useState<Sub | null>(null); const [doms, setDoms] = useState<Dom[]>([]); const [newDom, setNewDom] = useState('')
  const [priceText, setPriceText] = useState('')
  const [flash, say] = useFlash()
  const load = useCallback(async () => {
    const [f, s, d] = await Promise.all([
      supabase.from('store_features').select('feature_key, enabled').eq('store_id', storeId),
      supabase.from('subscriptions').select('plan, price_cents, status, billing_day, next_due_date, notes').eq('store_id', storeId).maybeSingle(),
      supabase.from('store_domains').select('id, domain, status, is_primary').eq('store_id', storeId)])
    if (f.error || s.error || d.error) return say('err', errMsg(f.error ?? s.error ?? d.error))
    setFeat(Object.fromEntries((f.data ?? []).map((r: { feature_key: string; enabled: boolean }) => [r.feature_key, r.enabled]))); setSub(s.data as Sub); setPriceText(centsToInput((s.data as Sub | null)?.price_cents)); setDoms((d.data ?? []) as Dom[])
  }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  if (!feat || !sub) return <Loading />

  const ok = (e: { message: string } | null, m: string) => { if (e) say('err', errMsg(e)); else { say('ok', m); void load(); reload() } }
  async function saveSubscription() {
    const price = parseMoney(priceText)
    if (price === null) return say('err', 'Informe uma mensalidade válida, como 49,90.')
    ok((await supabase.from('subscriptions').update({ ...sub, price_cents: price }).eq('store_id', storeId)).error, 'Assinatura salva.')
  }
  return (
    <div className="stack"><h1>Administração da loja</h1>{flash}
      <Card title="Situação da loja">
        <div className="row">{(['active', 'inactive', 'archived'] as const).map((s) => (
          <Btn key={s} kind={store.status === s ? 'primary' : 'default'} onClick={async () => ok((await supabase.from('stores').update({ status: s }).eq('id', storeId)).error, 'Situação atualizada.')}>{STORE_STATUS[s]}</Btn>))}</div>
        <p className="muted">Quando a loja fica inativa ou arquivada, a vitrine sai do ar e o painel entra em modo de leitura.</p>
      </Card>
      <Card title="Funcionalidades">
        {FEATURES.map(([k, l]) => <Toggle key={k} label={l} checked={feat[k] ?? false}
          onChange={async (v) => ok((await supabase.from('store_features').upsert({ store_id: storeId, feature_key: k, enabled: v })).error, 'Salvo.')} />)}
      </Card>
      <Card title="Assinatura">
        <div className="grid">
          <Field label="Plano"><Input value={sub.plan} onChange={(e) => setSub({ ...sub, plan: e.target.value })} /></Field>
          <Field label="Mensalidade (R$)"><Input inputMode="decimal" value={priceText} onChange={(e) => { const value = e.target.value; setPriceText(value); const price = parseMoney(value); if (price !== null) setSub({ ...sub, price_cents: price }) }} /></Field>
          <Field label="Situação"><select value={sub.status} onChange={(e) => setSub({ ...sub, status: e.target.value })}>{['trial', 'active', 'past_due', 'canceled'].map((s) => <option key={s} value={s}>{SUB_STATUS[s]}</option>)}</select></Field>
          <Field label="Próximo vencimento"><Input type="date" value={sub.next_due_date ?? ''} onChange={(e) => setSub({ ...sub, next_due_date: e.target.value || null })} /></Field>
        </div>
        <Btn kind="primary" onClick={() => void saveSubscription()}>Salvar assinatura</Btn>
      </Card>
      <Card title="Domínios">
        {doms.map((d) => <div className="row" key={d.id}><code>{d.domain}</code><span className="muted">{DOMAIN_STATUS[d.status] ?? d.status}</span>
          <select aria-label={`Situação de ${d.domain}`} value={d.status} onChange={async (e) => ok((await supabase.from('store_domains').update({ status: e.target.value }).eq('id', d.id)).error, 'Salvo.')}>{['pending', 'awaiting_dns', 'verifying', 'ssl_pending', 'active', 'error'].map((s) => <option key={s} value={s}>{DOMAIN_STATUS[s]}</option>)}</select>
          <Btn kind="danger" onClick={async () => ok((await supabase.from('store_domains').delete().eq('id', d.id)).error, 'Removido.')}>Remover</Btn></div>)}
        <div className="row"><Input placeholder="loja.exemplo.com.br" value={newDom} onChange={(e) => setNewDom(e.target.value.toLowerCase())} />
          <Btn onClick={async () => { ok((await supabase.from('store_domains').insert({ store_id: storeId, domain: newDom })).error, 'Domínio adicionado.'); setNewDom('') }}>Adicionar</Btn></div>
        <p className="muted">A vitrine abre pelo domínio depois que o DNS estiver configurado e a situação estiver como “Ativo”.</p>
      </Card>
    </div>
  )
}
