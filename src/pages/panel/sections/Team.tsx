import { useCallback, useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Input, Loading, Toggle, useFlash } from '../../../components/ui'
import { PERM_KEYS, PERM_LABELS, cleanPerms } from '../../../lib/permissions'
import type { Perms } from '../../../lib/types'
import type { SectionProps } from '../StoreManager'

interface U { id: string; user_id: string; email: string; role: string; permissions: Perms; active: boolean }
// Toda regra (quem pode convidar, não se auto-promover, subconjunto de permissões) é aplicada
// pelas RPCs no banco. Esta tela só chama as RPCs.
export default function Team({ storeId, isSuper }: SectionProps) {
  const [rows, setRows] = useState<U[] | null>(null); const [flash, say] = useFlash()
  const [email, setEmail] = useState(''); const [perms, setPerms] = useState<Perms>({}); const [asOwner, setAsOwner] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_store_users', { p_store_id: storeId })
    if (error) say('err', errMsg(error)); else setRows(data as U[])
  }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load() }, [load])
  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => { const { error } = await p; if (error) say('err', errMsg(error)); else { say('ok', ok); void load() } }

  async function invite() {
    if (isSuper && asOwner) await run(supabase.rpc('add_store_user', { p_store_id: storeId, p_email: email, p_role: 'admin', p_permissions: {} }), 'Proprietário vinculado.')
    else await run(supabase.rpc('invite_staff', { p_store_id: storeId, p_email: email, p_permissions: cleanPerms(perms) }), 'Funcionário vinculado.')
    setEmail('')
  }
  const PermBoxes = ({ value, onChange }: { value: Perms; onChange: (p: Perms) => void }) => (
    <div className="perms">{PERM_KEYS.map((k) => <Toggle key={k} label={PERM_LABELS[k]} checked={value[k] === true} onChange={(v) => onChange({ ...value, [k]: v })} />)}</div>)

  return (
    <div className="stack"><h1>Acessos da equipe</h1>{flash}
      <Card title="Adicionar uma pessoa">
        <p className="muted">A pessoa precisa criar uma conta na tela de acesso antes de você adicioná-la à loja.</p>
        <Field label="E-mail da conta"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        {isSuper && <Toggle label="Vincular como proprietário (acesso total)" checked={asOwner} onChange={setAsOwner} />}
        {!asOwner && <PermBoxes value={perms} onChange={setPerms} />}
        <Btn kind="primary" disabled={!email} onClick={() => void invite()}>Adicionar à loja</Btn>
      </Card>
      <Card title="Pessoas com acesso">
        {!rows ? <Loading /> : rows.map((u) => <Member key={u.id} u={u} storeId={storeId} PermBoxes={PermBoxes} run={run} />)}
      </Card>
    </div>
  )
}

function Member({ u, storeId, PermBoxes, run }: { u: U; storeId: string; PermBoxes: (p: { value: Perms; onChange: (p: Perms) => void }) => JSX.Element; run: (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => Promise<void> }) {
  const [p, setP] = useState<Perms>(u.permissions)
  return (
    <div className="rowform">
      <strong>{u.email}</strong> <span className="muted">{u.role === 'admin' ? 'proprietário' : 'funcionário'}{u.active ? '' : ' · desativado'}</span>
      {u.role === 'staff' && <>
        <PermBoxes value={p} onChange={setP} />
        <div className="row">
          <Btn kind="primary" onClick={() => void run(supabase.rpc('set_staff_permissions', { p_store_id: storeId, p_user_id: u.user_id, p_permissions: cleanPerms(p) }), 'Permissões salvas.')}>Salvar permissões</Btn>
          <Btn onClick={() => void run(supabase.rpc('set_staff_active', { p_store_id: storeId, p_user_id: u.user_id, p_active: !u.active }), 'Atualizado.')}>{u.active ? 'Desativar' : 'Reativar'}</Btn>
          <Btn kind="danger" onClick={() => confirm('Remover acesso?') && void run(supabase.rpc('remove_staff', { p_store_id: storeId, p_user_id: u.user_id }), 'Removido.')}>Remover</Btn>
        </div></>}
    </div>
  )
}
