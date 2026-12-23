// Proteção contra chave secreta no frontend (sem dependência de Vite/Supabase → testável).
function jwtRole(token: string): string | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    return (JSON.parse(json) as { role?: string }).role ?? null
  } catch {
    return null
  }
}

export function assertPublicKey(key: string): void {
  if (jwtRole(key) === 'service_role' || /service_role/i.test(key) || key.startsWith('sb_secret_')) {
    throw new Error('Chave secreta detectada no frontend. Use apenas a chave pública (anon/publishable).')
  }
}

