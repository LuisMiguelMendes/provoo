import { useRef, useState } from 'react'
import { supabase, errMsg } from '../lib/supabase'
import { Btn } from './ui'

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const MAX = 5 * 1024 * 1024

/**
 * Envia a imagem para {store_id}/{kind}/{uuid}.{ext}. A validação aqui é só UX:
 * o Storage (bucket + policies) confere tipo, tamanho, loja e permissão no servidor.
 */
export default function ImageUpload({ storeId, kind, onUploaded, label = 'Enviar imagem' }:
  { storeId: string; kind: 'logo' | 'cover' | 'banner' | 'favicon' | 'product'; onUploaded: (url: string) => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function pick(f: File | undefined) {
    setErr('')
    if (!f) return
    const ext = TYPES[f.type]
    if (!ext) return setErr('Use JPG, PNG ou WebP.')
    if (f.size > MAX) return setErr('A imagem deve ter no máximo 5 MB.')
    setBusy(true)
    const path = `${storeId}/${kind}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('store-assets').upload(path, f, { contentType: f.type, upsert: false })
    setBusy(false)
    if (ref.current) ref.current.value = ''
    if (error) return setErr(errMsg(error))
    onUploaded(supabase.storage.from('store-assets').getPublicUrl(path).data.publicUrl)
  }
  return (
    <div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <Btn busy={busy} onClick={() => ref.current?.click()}>{label}</Btn>
      {err && <small className="err-text"> {err}</small>}
    </div>
  )
}
