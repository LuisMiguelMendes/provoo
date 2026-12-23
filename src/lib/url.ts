/** Aceita somente http(s). Retorna null para javascript:, data:, etc. */
export function safeUrl(u: string | null | undefined): string | null {
  if (!u) return null
  try {
    const p = new URL(u)
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.toString() : null
  } catch {
    return null
  }
}
export const HEX = /^#[0-9a-fA-F]{6}$/
export const safeHex = (h: string | null | undefined, fallback: string): string => (h && HEX.test(h) ? h : fallback)
export const onlyDigits = (s: string): string => s.replace(/\D/g, '')
export const isWhatsapp = (s: string): boolean => /^[0-9]{10,15}$/.test(s)
