import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Input, Loading, Modal, Textarea, Toggle, useFlash } from '../../../components/ui'
import ImageUpload from '../../../components/ImageUpload'
import { centsToInput, money, parseMoney } from '../../../lib/money'
import type { SectionProps } from '../StoreManager'

interface Prod { id: string; category_id: string | null; sku: string | null; name: string; description: string | null; composition: string | null; care: string | null
  price_cents: number; promo_price_cents: number | null; promo_ends_at: string | null; badge: string | null; is_new: boolean; is_featured: boolean; is_active: boolean; position: number }
interface Cat { id: string; name: string }
interface ColorDraft { name: string; hex: string; hex2: string; stock: Record<string, boolean | undefined> }   // undefined = não oferecido
interface Img { id?: string; url: string }

const SIZES_DEFAULT = 'P,M,G,GG'
const blank = (): Prod => ({ id: '', category_id: null, sku: '', name: '', description: '', composition: '', care: '', price_cents: 0, promo_price_cents: null, promo_ends_at: null, badge: '', is_new: false, is_featured: false, is_active: true, position: 0 })

function toLocalDateTime(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export default function Products({ storeId }: SectionProps) {
  const [rows, setRows] = useState<Prod[] | null>(null); const [cats, setCats] = useState<Cat[]>([]); const [edit, setEdit] = useState<Prod | null>(null); const [flash, say] = useFlash()
  const load = useCallback(async () => {
    const [p, c] = await Promise.all([
      supabase.from('products').select('*').eq('store_id', storeId).order('position').order('name'),
      supabase.from('categories').select('id, name').eq('store_id', storeId).order('position')])
    if (p.error) say('err', errMsg(p.error)); else setRows(p.data as Prod[])
    setCats((c.data ?? []) as Cat[])
  }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  return (
    <div className="stack"><h1>Produtos</h1>{flash}
      <Card title={`${rows?.length ?? 0} produtos`} actions={<Btn kind="primary" onClick={() => setEdit(blank())}>Novo produto</Btn>}>
        {!rows ? <Loading /> : <table className="table"><thead><tr><th>Produto</th><th>Preço</th><th>Situação</th><th /></tr></thead>
          <tbody>{rows.map((p) => <tr key={p.id}><td>{p.name}{p.sku ? <span className="muted"> · {p.sku}</span> : null}</td>
            <td>{p.promo_price_cents != null && (!p.promo_ends_at || new Date(p.promo_ends_at).getTime() > Date.now()) ? <><s>{money(p.price_cents)}</s> {money(p.promo_price_cents)}</> : money(p.price_cents)}</td>
            <td>{p.is_active ? 'publicado' : 'rascunho'}</td><td><Btn onClick={() => setEdit(p)}>Editar</Btn></td></tr>)}</tbody></table>}
      </Card>
      {edit && <Editor storeId={storeId} initial={edit} cats={cats} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); say('ok', 'Produto salvo.'); void load() }} />}
    </div>
  )
}

function Editor({ storeId, initial, cats, onClose, onSaved }: { storeId: string; initial: Prod; cats: Cat[]; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState<Prod>(initial)
  const [price, setPrice] = useState(centsToInput(initial.price_cents)); const [promo, setPromo] = useState(centsToInput(initial.promo_price_cents))
  const [promoEndsAt, setPromoEndsAt] = useState(toLocalDateTime(initial.promo_ends_at))
  const [sizesTxt, setSizesTxt] = useState(SIZES_DEFAULT)
  const [colors, setColors] = useState<ColorDraft[]>([]); const [imgs, setImgs] = useState<Img[]>([]); const [origImgs, setOrigImgs] = useState<Img[]>([])
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [ready, setReady] = useState(!initial.id)
  const sizes = sizesTxt.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean).slice(0, 20)

  useEffect(() => {
    if (!initial.id) return
    void (async () => {
      const [c, v, i] = await Promise.all([
        supabase.from('product_colors').select('id, name, hex, hex2, position').eq('product_id', initial.id).order('position'),
        supabase.from('product_variants').select('color_id, size, in_stock, position').eq('product_id', initial.id).order('position'),
        supabase.from('product_images').select('id, url').eq('product_id', initial.id).order('position')])
      const vs = (v.data ?? []) as { color_id: string; size: string; in_stock: boolean }[]
      const allSizes = [...new Set(vs.map((x) => x.size))]
      if (allSizes.length) setSizesTxt(allSizes.join(','))
      setColors(((c.data ?? []) as { id: string; name: string; hex: string; hex2: string | null }[]).map((x) => ({
        name: x.name, hex: x.hex, hex2: x.hex2 ?? '', stock: Object.fromEntries(vs.filter((y) => y.color_id === x.id).map((y) => [y.size, y.in_stock])) })))
      const im = (i.data ?? []) as Img[]; setImgs(im); setOrigImgs(im); setReady(true)
    })()
  }, [initial.id])

  const set = <K extends keyof Prod>(k: K, v: Prod[K]) => setP((x) => ({ ...x, [k]: v }))
  const setColor = (i: number, v: Partial<ColorDraft>) => setColors((cs) => cs.map((c, j) => (j === i ? { ...c, ...v } : c)))
  const cycle = (i: number, s: string) => { const cur = colors[i].stock[s]; setColor(i, { stock: { ...colors[i].stock, [s]: cur === undefined ? true : cur ? false : undefined } }) }

  async function save() {
    setErr('')
    const pc = parseMoney(price); const pr = promo.trim() ? parseMoney(promo) : null
    if (pc == null) return setErr('Preço inválido.')
    if (promo.trim() && pr == null) return setErr('Preço promocional inválido.')
    if (pr != null && pr >= pc) return setErr('O preço promocional deve ser menor que o preço.')
    const promoEnd = pr == null || !promoEndsAt ? null : new Date(promoEndsAt)
    if (pr != null && !promoEnd) return setErr('Defina quando a oferta termina.')
    if (promoEnd && (Number.isNaN(promoEnd.getTime()) || promoEnd.getTime() <= Date.now())) return setErr('O fim da oferta deve ser uma data futura.')
    if (!p.name.trim()) return setErr('Informe o nome.')
    setBusy(true)
    const row = { name: p.name.trim(), category_id: p.category_id || null, sku: p.sku?.trim() || null, description: p.description?.trim() || null, composition: p.composition?.trim() || null,
      care: p.care?.trim() || null, price_cents: pc, promo_price_cents: pr, promo_ends_at: promoEnd?.toISOString() ?? null, badge: p.badge?.trim() || null, is_new: p.is_new, is_featured: p.is_featured, is_active: p.is_active, position: Number(p.position) || 0 }
    const r = p.id ? await supabase.from('products').update(row).eq('id', p.id).eq('store_id', storeId).select('id').single()
      : await supabase.from('products').insert({ ...row, store_id: storeId }).select('id').single()
    if (r.error) { setBusy(false); return setErr(errMsg(r.error)) }
    const pid = (r.data as { id: string }).id
    // cores/tamanhos: troca atômica (RPC SECURITY INVOKER → RLS do chamador vale)
    const payload = colors.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), hex: c.hex, hex2: c.hex2 || '',
      sizes: sizes.filter((s) => c.stock[s] !== undefined).map((s) => ({ size: s, in_stock: c.stock[s] === true })) }))
    const v = await supabase.rpc('replace_product_variants', { p_product_id: pid, p_colors: payload })
    if (v.error) { setBusy(false); return setErr(errMsg(v.error)) }
    // imagens: apaga as removidas, insere as novas, regrava a ordem
    const keep = new Set(imgs.filter((i) => i.id).map((i) => i.id))
    const gone = origImgs.filter((i) => i.id && !keep.has(i.id)).map((i) => i.id as string)
    if (gone.length) { const d = await supabase.from('product_images').delete().in('id', gone).eq('store_id', storeId); if (d.error) { setBusy(false); return setErr(errMsg(d.error)) } }
    for (let n = 0; n < imgs.length; n++) {
      const i = imgs[n]
      const q = i.id ? supabase.from('product_images').update({ position: n }).eq('id', i.id).eq('store_id', storeId)
        : supabase.from('product_images').insert({ store_id: storeId, product_id: pid, url: i.url, position: n })
      const e = (await q).error; if (e) { setBusy(false); return setErr(errMsg(e)) }
    }
    setBusy(false); onSaved()
  }
  async function del() {
    if (!p.id || !confirm('Excluir este produto?')) return
    const { error } = await supabase.from('products').delete().eq('id', p.id).eq('store_id', storeId)
    if (error) setErr(errMsg(error)); else onSaved()
  }

  return (
    <Modal title={p.id ? 'Editar produto' : 'Novo produto'} onClose={onClose}>
      {!ready ? <Loading /> : <div className="stack">
        {err && <div className="notice err" role="alert">{err}</div>}
        <div className="grid">
          <Field label="Nome"><Input value={p.name} maxLength={120} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Código interno (opcional)" hint="Só aparece no painel para ajudar a identificar o produto."><Input value={p.sku ?? ''} maxLength={40} onChange={(e) => set('sku', e.target.value)} /></Field>
          <Field label="Categoria"><select value={p.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}><option value="">Sem categoria</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Etiqueta (ex.: Novo, Últimas peças)"><Input value={p.badge ?? ''} maxLength={24} onChange={(e) => set('badge', e.target.value)} /></Field>
          <Field label="Preço (R$)"><Input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
          <Field label="Preço promocional (R$)" hint="Deixe vazio se não há promoção"><Input inputMode="decimal" value={promo} onChange={(e) => setPromo(e.target.value)} /></Field>
          {promo.trim() && <div className="span2"><Field label="Fim da oferta" hint="A promoção termina neste dia e horário; depois disso, o preço normal volta a aparecer."><Input type="datetime-local" value={promoEndsAt} min={toLocalDateTime(new Date().toISOString())} onChange={(e) => setPromoEndsAt(e.target.value)} /></Field></div>}
          <div className="span2"><Field label="Descrição"><Textarea maxLength={1000} value={p.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field></div>
          <Field label="Composição"><Input value={p.composition ?? ''} maxLength={400} onChange={(e) => set('composition', e.target.value)} placeholder="100% algodão, malha 160 g/m²" /></Field>
          <Field label="Cuidados"><Input value={p.care ?? ''} maxLength={400} onChange={(e) => set('care', e.target.value)} placeholder="Lavar à mão, não alvejar" /></Field>
          <Field label="Posição na vitrine"><Input type="number" value={p.position} onChange={(e) => set('position', Number(e.target.value))} /></Field>
        </div>
        <div className="row"><Toggle label="Publicado" checked={p.is_active} onChange={(v) => set('is_active', v)} /><Toggle label="Novidade" checked={p.is_new} onChange={(v) => set('is_new', v)} /><Toggle label="Destaque" checked={p.is_featured} onChange={(v) => set('is_featured', v)} /></div>

        <Card title="Fotos">
          <div className="thumbs">{imgs.map((i, n) => <div key={i.id ?? i.url} className="thumbwrap"><img className="thumb" src={i.url} alt="" />
            <Btn kind="ghost" onClick={() => setImgs(imgs.filter((_, j) => j !== n))}>Remover</Btn>
            {n > 0 && <Btn kind="ghost" onClick={() => setImgs(imgs.map((x, j) => (j === n - 1 ? imgs[n] : j === n ? imgs[n - 1] : x)))}>←</Btn>}</div>)}</div>
          <ImageUpload storeId={storeId} kind="product" onUploaded={(u) => setImgs((x) => [...x, { url: u }])} label="Adicionar foto" />
        </Card>

        <Card title="Cores e tamanhos" actions={<Btn onClick={() => setColors([...colors, { name: '', hex: '#111111', hex2: '', stock: {} }])}>+ Cor</Btn>}>
          <Field label="Tamanhos oferecidos (separados por vírgula)"><Input value={sizesTxt} onChange={(e) => setSizesTxt(e.target.value)} /></Field>
          <p className="muted">Toque no tamanho: vazio = não oferecido · verde = disponível · riscado = esgotado.</p>
          {colors.map((c, i) => (
            <div key={i} className="rowform">
              <div className="row"><Input placeholder="Nome da cor" value={c.name} maxLength={40} onChange={(e) => setColor(i, { name: e.target.value })} />
                <input type="color" value={c.hex} aria-label="Cor" onChange={(e) => setColor(i, { hex: e.target.value })} />
                <input type="color" value={c.hex2 || '#ffffff'} aria-label="2ª cor (opcional)" onChange={(e) => setColor(i, { hex2: e.target.value })} />
                {c.hex2 && <Btn kind="ghost" onClick={() => setColor(i, { hex2: '' })}>sem 2ª cor</Btn>}
                <Btn kind="danger" onClick={() => setColors(colors.filter((_, j) => j !== i))}>Remover</Btn></div>
              <div className="row">{sizes.map((s) => <button key={s} type="button" className={`chip ${c.stock[s] === true ? 'on' : c.stock[s] === false ? 'out' : ''}`} onClick={() => cycle(i, s)}>{s}</button>)}</div>
            </div>))}
        </Card>
        <div className="row"><Btn kind="primary" busy={busy} onClick={() => void save()}>Salvar produto</Btn><Btn kind="ghost" onClick={onClose}>Cancelar</Btn>{p.id && <Btn kind="danger" onClick={() => void del()}>Excluir</Btn>}</div>
      </div>}
    </Modal>
  )
}
