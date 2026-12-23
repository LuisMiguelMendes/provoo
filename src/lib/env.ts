// Somente valores PÚBLICOS. Se alguém colar uma chave service_role aqui por engano,
// a aplicação se recusa a iniciar (a chave service_role ignora toda a RLS).
import { assertPublicKey } from './keyguard'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? ''
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''
if (anon) assertPublicKey(anon)

export const env = {
  supabaseUrl: url,
  supabaseAnonKey: anon,
  platformHost: (import.meta.env.VITE_PLATFORM_HOST as string | undefined) ?? 'localhost',
  configured: Boolean(url && anon),
}
