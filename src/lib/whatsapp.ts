import type { PublicProduct } from './types'
import type { CartLine } from './cart'
import { unitCents } from './cart'
import { money } from './money'
import { isWhatsapp } from './url'

export interface OrderInput {
  storeName: string; lines: CartLine[]; products: PublicProduct[]
  couponCode: string | null; couponPct: number; delivery: 'entrega' | 'retirada'
  name: string; address: string; notes: string
}

/** Remove quebras/controle e limita tamanho: o texto vai para uma URL wa.me */
const clean = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max)

export function buildOrderMessage(o: OrderInput): string {
  let sub = 0
  const rows = o.lines.map((l, i) => {
    const p = o.products.find((x) => x.id === l.productId)!
    const c = p.colors.find((x) => x.id === l.colorId)!
    const unit = unitCents(p)
    sub += unit * l.qty
    return `${i + 1}) ${p.name}\n   Tam ${l.size} · ${c.name} · ${l.qty}x\n   ${p.sku ? `Ref. ${p.sku} · ` : ''}${money(unit)} cada · ${money(unit * l.qty)}`
  })
  const disc = o.couponCode ? Math.floor((sub * o.couponPct) / 100) : 0
  return [
    `*Pedido ${clean(o.storeName, 60)}*`, 'Olá! Quero fazer este pedido:', '', rows.join('\n\n'), '',
    disc ? `Subtotal: ${money(sub)}` : '',
    disc ? `Cupom ${o.couponCode} (−${o.couponPct}%): −${money(disc)}` : '',
    `*Total: ${money(Math.max(0, sub - disc))}*`, '',
    `Nome: ${clean(o.name, 80) || '—'}`,
    o.delivery === 'entrega' ? `Receber em casa: ${clean(o.address, 200) || '—'}` : 'Retirar na loja',
    'Pagamento e frete a combinar por aqui.',
    o.notes ? `Obs.: ${clean(o.notes, 300)}` : '',
  ].filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== '')).join('\n').trim()
}

export function whatsappLink(number: string | null | undefined, text: string): string | null {
  if (!number || !isWhatsapp(number)) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}
