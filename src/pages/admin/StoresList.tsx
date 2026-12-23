import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase, errMsg } from '../../lib/supabase'
import { parseMoney } from '../../lib/money'
import { Btn, Card, Field, Input, Loading, Modal, Notice, useFlash } from '../../components/ui'
import type { Store } from '../../lib/types'

const STATUS: Record<Store['status'], string> = { active: 'Ativa', inactive: 'Inativa', archived: 'Arquivada' }

export default function StoresList() {
  const [rows, setRows] = useState<Store[] | null>(null)
  const [flash, say] = useFlash()
  const [deleting, setDeleting] = useState<Store | null>(null)
  const [typedSlug, setTypedSlug] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [name, setName] = useState(''); const [slug, setSlug] = useState(''); const [plan, setPlan] = useState('basic'); const [price, setPrice] = useState('0')
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('stores').select('id, slug, name, description, logo_url, cover_url, favicon_url, status').order('name')
    if (error) say('err', errMsg(error)); else setRows(data as Store[])
  }, [])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])

  async function create(e: FormEvent) {
    e.preventDefault()
    const cents = parseMoney(price)
    if (cents === null) return say('err', 'Informe um valor mensal válido, como 49,90.')
    const { error } = await supabase.rpc('create_store', { p_name: name, p_slug: slug, p_plan: plan, p_price_cents: cents })
    if (error) return say('err', errMsg(error))
    setName(''); setSlug(''); say('ok', 'Loja criada.'); void load()
  }

  async function deleteStore() {
    if (!deleting || typedSlug !== deleting.slug) return
    setDeleteBusy(true)
    try {
      const bucket = supabase.storage.from('store-assets')
      const paths: string[] = []
      for (const folder of ['logo', 'cover', 'banner', 'favicon', 'product']) {
        let offset = 0
        while (true) {
          const { data, error } = await bucket.list(`${deleting.id}/${folder}`, { limit: 1000, offset })
          if (error) throw new Error(errMsg(error))
          const files = (data ?? []).filter((file) => file.id)
          paths.push(...files.map((file) => `${deleting.id}/${folder}/${file.name}`))
          if (!data || data.length < 1000) break
          offset += data.length
        }
      }
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await bucket.remove(paths.slice(i, i + 100))
        if (error) throw new Error(errMsg(error))
      }
      const { error } = await supabase.from('stores').delete().eq('id', deleting.id)
      if (error) throw new Error(errMsg(error))
      say('ok', `Loja “${deleting.name}” apagada.`)
      setDeleting(null); setTypedSlug(''); void load()
    } catch (error) {
      say('err', `Não foi possível apagar a loja: ${error instanceof Error ? error.message : String(error)}`)
    } finally { setDeleteBusy(false) }
  }
  return (
    <div className="stack">
      <div className="page-heading"><h1>Lojas</h1><p>Crie lojas e abra o painel de cada uma para configurar sua vitrine.</p></div>{flash}
      <Card title="Cadastrar uma loja">
        <form onSubmit={create} className="grid stores-create-form">
          <Field label="Nome da loja"><Input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Loja Trama" /></Field>
          <Field label="Endereço curto da vitrine" hint="Use letras minúsculas, números e hífens. Ex.: loja-trama">
            <Input required pattern="[a-z0-9][a-z0-9-]{1,40}[a-z0-9]" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder="nome-da-loja" />
            <small className="url-preview">{window.location.origin}/loja/{slug || 'nome-da-loja'}</small>
          </Field>
          <Field label="Plano inicial" hint="Pode ser ajustado depois."><Input value={plan} onChange={(e) => setPlan(e.target.value)} placeholder="básico" /></Field>
          <Field label="Valor mensal (R$)"><Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0,00" /></Field>
          <Btn kind="primary" type="submit">Criar loja</Btn>
        </form>
      </Card>
      <Card title="Lojas cadastradas">
        {rows === null ? <Loading /> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>Loja</th><th>Endereço curto</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>{rows.map((s) => (
              <tr key={s.id}><td><strong>{s.name}</strong></td><td><code>/loja/{s.slug}</code></td><td><span className={`status-pill ${s.status}`}>{STATUS[s.status]}</span></td>
                <td><div className="table-actions"><a href={`/loja/${s.slug}`} target="_blank" rel="noopener noreferrer">Abrir página</a><Link to={`/admin/lojas/${s.id}`}>Gerenciar</Link><button type="button" className="table-action-delete" onClick={() => { setDeleting(s); setTypedSlug('') }}>Apagar</button></div></td></tr>
            ))}</tbody></table></div>)}
      </Card>
      {deleting && <Modal title="Apagar loja" onClose={() => { if (!deleteBusy) { setDeleting(null); setTypedSlug('') } }}>
        <div className="stack">
          <Notice kind="err"><strong>Esta ação é permanente.</strong> A loja, produtos, categorias, configurações, acessos, avaliações e imagens associadas serão removidos. O endereço público deixará de funcionar.</Notice>
          <Field label={`Para confirmar, digite ${deleting.slug}`}><Input autoFocus value={typedSlug} onChange={(e) => setTypedSlug(e.target.value)} placeholder={deleting.slug} /></Field>
          <div className="row modal-actions"><Btn onClick={() => { setDeleting(null); setTypedSlug('') }} disabled={deleteBusy}>Cancelar</Btn><Btn kind="danger" busy={deleteBusy} disabled={typedSlug !== deleting.slug} onClick={() => void deleteStore()}>Apagar loja permanentemente</Btn></div>
        </div>
      </Modal>}
    </div>
  )
}
