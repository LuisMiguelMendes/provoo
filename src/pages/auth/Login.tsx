import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase, errMsg } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { Btn, Card, Field, Input, Notice } from '../../components/ui'

export default function Login() {
  const { session, isSuper, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [msg, setMsg] = useState<{ k: 'err' | 'ok'; t: string } | null>(null)
  const [busy, setBusy] = useState(false)

  if (!loading && session) return <Navigate to={isSuper ? '/admin' : '/painel'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null)
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw })
      if (error) {
        const authError = error as typeof error & { code?: string }
        const code = authError.code?.toLowerCase() ?? ''
        const message = authError.message.toLowerCase()
        const text = code === 'email_not_confirmed' || message.includes('email not confirmed')
          ? 'Confirme seu e-mail pelo link enviado antes de entrar.'
          : code === 'too_many_requests' || error.status === 429
            ? 'Muitas tentativas seguidas. Aguarde um pouco e tente novamente.'
            : code === 'invalid_credentials' || message.includes('invalid login credentials')
              ? 'O Supabase conectado ao Provoo não reconheceu essa conta. Se os dados estão certos, confirme se o e-mail foi validado e se a produção está ligada ao projeto onde sua conta foi criada.'
              : !error.status || message.includes('fetch') || message.includes('network')
                ? 'Não foi possível conectar ao serviço de login. Confira sua conexão e tente novamente.'
                : 'Não foi possível entrar agora. Tente novamente em instantes.'
        setMsg({ k: 'err', t: text })
      }
    } else {
      // Criar conta NÃO concede acesso a nenhuma loja: o vínculo é feito por Super Admin/proprietário.
      const { error } = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: window.location.origin + '/login' } })
      setMsg(error ? { k: 'err', t: errMsg(error) } : { k: 'ok', t: 'Conta criada. Confirme o e-mail (se solicitado) e peça para ser vinculado à loja.' })
    }
    setBusy(false)
  }
  return (
    <main className="center narrow auth-page">
      <header className="auth-brand">
        <img className="auth-brand-logo" src="/provoo_logo_cor.svg" alt="Provoo" />
        <h1>Seu painel de loja</h1>
        <p>{mode === 'in' ? 'Entre para gerenciar sua loja.' : 'Crie sua conta para acessar uma loja.'}</p>
      </header>
      <Card title={mode === 'in' ? 'Entrar' : 'Criar conta'}>
        <form onSubmit={submit} className="stack">
          <Field label="E-mail"><Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Senha"><Input type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
          <Btn kind="primary" type="submit" busy={busy}>{mode === 'in' ? 'Entrar' : 'Criar conta'}</Btn>
          <Btn kind="ghost" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Não tenho conta' : 'Já tenho conta'}</Btn>
        </form>
      </Card>
    </main>
  )
}
