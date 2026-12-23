import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../lib/supabase'
import { Btn, Card, Field, Input, Loading, Textarea, Toggle, useFlash } from './ui'
import { centsToInput, parseMoney } from '../lib/money'
import { safeUrl } from '../lib/url'
import ImageUpload from './ImageUpload'

export interface CrudField {
  key: string; label: string
  type: 'text' | 'textarea' | 'number' | 'money' | 'bool' | 'select' | 'color' | 'url' | 'datetime' | 'image'
  options?: [string, string][]; upper?: boolean; hint?: string; required?: boolean
}
type Row = Record<string, unknown> & { id?: string }

function toDraft(f: CrudField, v: unknown): unknown {
  if (f.type === 'money') return centsToInput(v as number | null)
  if (f.type === 'datetime') return v ? String(v).slice(0, 16) : ''
  return v ?? (f.type === 'bool' ? false : '')
}
function fromDraft(f: CrudField, v: unknown): { ok: true; value: unknown } | { ok: false; msg: string } {
  const s = typeof v === 'string' ? v.trim() : v
  switch (f.type) {
    case 'money': { if (s === '') return { ok: true, value: 0 }; const c = parseMoney(String(s)); return c == null ? { ok: false, msg: `${f.label}: valor inválido` } : { ok: true, value: c } }
    case 'number': { const n = Number(s); return Number.isFinite(n) ? { ok: true, value: Math.trunc(n) } : { ok: false, msg: `${f.label}: número inválido` } }
    case 'url': { if (s === '') return { ok: true, value: null }; return safeUrl(String(s)) ? { ok: true, value: String(s) } : { ok: false, msg: `${f.label}: use um link http(s)` } }
    case 'datetime': return { ok: true, value: s ? new Date(String(s)).toISOString() : null }
    case 'bool': return { ok: true, value: Boolean(s) }
    default: {
      const t = f.upper ? String(s).toUpperCase() : s
      if (t === '' && !f.required) return { ok: true, value: null }
      return { ok: true, value: t }
    }
  }
}

export default function Crud({ table, storeId, title, fields, defaults, orderBy = 'position', help }:
  { table: string; storeId: string; title: string; fields: CrudField[]; defaults: Row; orderBy?: string; help?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [flash, say] = useFlash()
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from(table).select('*').eq('store_id', storeId).order(orderBy, { ascending: true })
    if (error) say('err', errMsg(error)); else setRows((data ?? []) as Row[])
  }, [table, storeId, orderBy])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])

  async function save(id: string | undefined, draft: Row): Promise<boolean> {
    const payload: Row = {}
    for (const f of fields) {
      const r = fromDraft(f, draft[f.key])
      if (!r.ok) { say('err', r.msg); return false }
      payload[f.key] = r.value
    }
    const q = id
      ? supabase.from(table).update(payload).eq('id', id).eq('store_id', storeId)
      : supabase.from(table).insert({ ...payload, store_id: storeId })
    const { error } = await q
    if (error) { say('err', errMsg(error)); return false }
    say('ok', 'Salvo.'); await load(); return true
  }
  async function remove(id: string) {
    if (!confirm('Excluir este item?')) return
    const { error } = await supabase.from(table).delete().eq('id', id).eq('store_id', storeId)
    if (error) say('err', errMsg(error)); else { say('ok', 'Excluído.'); await load() }
  }

  return (
    <Card title={title} actions={<Btn kind="primary" onClick={() => setAdding(true)}>Adicionar</Btn>}>
      {help && <p className="muted">{help}</p>}
      {flash}
      {adding && <RowForm storeId={storeId} fields={fields} initial={defaults} onSave={async (d) => { if (await save(undefined, d)) setAdding(false) }} onCancel={() => setAdding(false)} />}
      {rows === null ? <Loading /> : rows.length === 0 && !adding ? <p className="muted">Nada cadastrado ainda.</p> : rows.map((r) => (
        <RowForm key={String(r.id)} storeId={storeId} fields={fields} initial={r} onSave={(d) => save(String(r.id), d).then(() => undefined)} onDelete={() => void remove(String(r.id))} />
      ))}
    </Card>
  )
}

function RowForm({ storeId, fields, initial, onSave, onCancel, onDelete }:
  { storeId: string; fields: CrudField[]; initial: Row; onSave: (d: Row) => Promise<void>; onCancel?: () => void; onDelete?: () => void }) {
  const [d, setD] = useState<Row>(() => Object.fromEntries(fields.map((f) => [f.key, toDraft(f, initial[f.key])])))
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: unknown) => setD((x) => ({ ...x, [k]: v }))
  return (
    <form className="rowform" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(d); setBusy(false) }}>
      <div className="grid">
        {fields.map((f) => (
          <div key={f.key} className={f.type === 'textarea' ? 'span2' : ''}>
            {f.type === 'bool' ? <Toggle label={f.label} checked={Boolean(d[f.key])} onChange={(v) => set(f.key, v)} /> : (
              <Field label={f.label} hint={f.hint}>
                {f.type === 'textarea' ? <Textarea value={String(d[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />
                  : f.type === 'image' ? <div className="banner-image-field">
                    {Boolean(d[f.key]) && <img className="banner-image-preview" src={String(d[f.key])} alt="Prévia do banner" />}
                    <div className="row"><ImageUpload storeId={storeId} kind="banner" label={d[f.key] ? 'Trocar imagem' : 'Enviar imagem'} onUploaded={(url) => set(f.key, url)} />
                      {Boolean(d[f.key]) && <Btn kind="ghost" onClick={() => set(f.key, null)}>Remover imagem</Btn>}</div>
                  </div>
                  : f.type === 'select' ? (
                    <select value={String(d[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)}>
                      {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>)
                  : <Input type={f.type === 'color' ? 'color' : f.type === 'number' ? 'number' : f.type === 'datetime' ? 'datetime-local' : 'text'}
                      value={String(d[f.key] ?? '')} required={f.required} onChange={(e) => set(f.key, e.target.value)}
                      inputMode={f.type === 'money' ? 'decimal' : undefined} placeholder={f.type === 'money' ? '0,00' : undefined} />}
              </Field>)}
          </div>
        ))}
      </div>
      <div className="row">
        <Btn kind="primary" type="submit" busy={busy}>Salvar</Btn>
        {onCancel && <Btn kind="ghost" onClick={onCancel}>Cancelar</Btn>}
        {onDelete && <Btn kind="danger" onClick={onDelete}>Excluir</Btn>}
      </div>
    </form>
  )
}
