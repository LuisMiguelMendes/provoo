import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Membership } from './types'

interface AuthState {
  loading: boolean; session: Session | null; isSuper: boolean; memberships: Membership[]
  signOut: () => Promise<void>; refresh: () => Promise<void>
}
const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isSuper, setSuper] = useState(false)
  const [memberships, setMemberships] = useState<Membership[]>([])

  async function load(s: Session | null) {
    if (!s) { setSuper(false); setMemberships([]); return }
    // Ambas as leituras passam pela RLS: o usuário só vê a própria linha.
    const [adm, mem] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', s.user.id).maybeSingle(),
      supabase.from('store_users')
        .select('store_id, role, permissions, active, stores(id, slug, name, description, logo_url, cover_url, favicon_url, status)')
        .eq('user_id', s.user.id).eq('active', true),
    ])
    setSuper(Boolean(adm.data))
    setMemberships(((mem.data ?? []) as unknown as Membership[]).filter((m) => m.stores))
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await load(data.session); setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); void load(s) })
    return () => sub.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(() => ({
    loading, session, isSuper, memberships,
    signOut: async () => { await supabase.auth.signOut() },
    refresh: async () => load(session),
  }), [loading, session, isSuper, memberships])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fora do AuthProvider')
  return v
}
