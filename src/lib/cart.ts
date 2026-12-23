import type { PublicProduct } from './types'
import { discountPct } from './money'

export interface CartLine { productId: string; colorId: string; size: string; qty: number }
export const MAX_QTY = 20

const key = (storeId: string) => `bag:${storeId}`

export function loadCart(storeId: string): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(storeId)) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((l) => l && typeof l.productId === 'string' && typeof l.colorId === 'string' && typeof l.size === 'string')
      .map((l) => ({ productId: l.productId, colorId: l.colorId, size: l.size, qty: clampQty(Number(l.qty)) }))
  } catch {
    return []
  }
}
export function saveCart(storeId: string, lines: CartLine[]): void {
  try { localStorage.setItem(key(storeId), JSON.stringify(lines)) } catch { /* modo privado: ignora */ }
}
export const clampQty = (n: number): number => (Number.isFinite(n) ? Math.min(MAX_QTY, Math.max(1, Math.trunc(n))) : 1)

/**
 * O carrinho guardado no aparelho NÃO é confiável (pode estar velho ou adulterado):
 * a cada abertura ele é reconciliado com o catálogo público atual — peças removidas,
 * cores/tamanhos inexistentes ou esgotados saem, e o preço vem SEMPRE do catálogo.
 */
export function reconcile(lines: CartLine[], products: PublicProduct[]): CartLine[] {
  const out: CartLine[] = []
  for (const l of lines) {
    const p = products.find((x) => x.id === l.productId)
    const c = p?.colors.find((x) => x.id === l.colorId)
    const s = c?.sizes.find((x) => x.size === l.size)
    if (!p || !c || !s || !s.in_stock) continue
    const dup = out.find((o) => o.productId === l.productId && o.colorId === l.colorId && o.size === l.size)
    if (dup) dup.qty = clampQty(dup.qty + l.qty)
    else out.push({ ...l, qty: clampQty(l.qty) })
  }
  return out
}

export const unitCents = (p: PublicProduct): number => p.promo_price_cents ?? p.price_cents
export function subtotal(lines: CartLine[], products: PublicProduct[]): number {
  return lines.reduce((s, l) => {
    const p = products.find((x) => x.id === l.productId)
    return p ? s + unitCents(p) * l.qty : s
  }, 0)
}
export const couponDiscount = (sub: number, pct: number): number => Math.floor((sub * pct) / 100)
export { discountPct }
