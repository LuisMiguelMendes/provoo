const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const money = (cents: number): string => BRL.format(cents / 100).replace(/ /g, ' ')

/** "129,90" | "129.90" | "1.299,90" → centavos (inteiro) ou null se inválido */
export function parseMoney(input: string): number | null {
  const s = input.trim().replace(/[R$\s]/g, '')
  if (!s) return null
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = Math.round(parseFloat(normalized) * 100)
  return cents >= 0 && cents <= 100_000_000 ? cents : null
}
export const centsToInput = (c: number | null | undefined): string =>
  c == null ? '' : (c / 100).toFixed(2).replace('.', ',')

export const discountPct = (price: number, promo: number | null): number =>
  promo != null && promo < price ? Math.round((1 - promo / price) * 100) : 0
