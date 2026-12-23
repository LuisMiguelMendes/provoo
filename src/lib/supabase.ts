import { createClient } from '@supabase/supabase-js'
import { env } from './env'
export { errMsg } from './errors'

// Cliente do navegador: só URL + chave pública. A segurança vem da RLS no banco.
export const supabase = createClient(env.supabaseUrl || 'http://invalid.local', env.supabaseAnonKey || 'invalid', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})

