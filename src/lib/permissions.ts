import type { PermKey, Perms, Membership } from './types'

// Somente UX: esconder botões NÃO é segurança. O banco (RLS/RPCs) é quem decide.
export const PERM_LABELS: Record<PermKey, string> = {
  catalog: 'Catálogo (produtos, categorias, fotos)',
  info: 'Informações da loja',
  theme: 'Identidade visual, banners e avisos',
  links: 'Links e redes sociais',
  access: 'Pontos de acesso (QR/NFC)',
  feedbacks: 'Feedbacks dos clientes',
  coupons: 'Cupons de desconto',
  metrics: 'Métricas de acesso',
}
export const PERM_KEYS = Object.keys(PERM_LABELS) as PermKey[]

export function canUi(m: Pick<Membership, 'role' | 'permissions'> | null, isSuper: boolean, perm: PermKey): boolean {
  if (isSuper) return true
  if (!m) return false
  return m.role === 'admin' || m.permissions?.[perm] === true
}
export const cleanPerms = (p: Perms): Perms =>
  Object.fromEntries(PERM_KEYS.filter((k) => p[k] === true).map((k) => [k, true]))
