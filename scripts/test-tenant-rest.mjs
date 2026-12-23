// Testes REST de isolamento A × B contra um projeto Supabase de STAGING FICTÍCIO.
// NUNCA aponte para produção. Não usa nem imprime a chave service_role.
// Pré-requisitos (variáveis de ambiente): SUPABASE_URL, SUPABASE_ANON_KEY,
//   USER_A_EMAIL, USER_A_PASSWORD (proprietário da loja A), A_STORE_ID,
//   USER_B_EMAIL, USER_B_PASSWORD (proprietário da loja B), B_STORE_ID,
//   B_PRODUCT_ID (um produto existente da loja B)
// Uso: node scripts/test-tenant-rest.mjs
const need = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'USER_A_EMAIL', 'USER_A_PASSWORD', 'A_STORE_ID', 'USER_B_EMAIL', 'USER_B_PASSWORD', 'B_STORE_ID', 'B_PRODUCT_ID']
const missing = need.filter((k) => !process.env[k])
if (missing.length) { console.log('NÃO EXECUTADO — faltam variáveis:', missing.join(', ')); process.exit(2) }
const { SUPABASE_URL: URL_, SUPABASE_ANON_KEY: ANON, A_STORE_ID: A, B_STORE_ID: B, B_PRODUCT_ID: PB } = process.env
const results = []
const rec = (sc, actor, op, expected, observed) => results.push({ sc, actor, op, expected, observed, status: expected === observed ? 'OK' : 'FALHA' })

async function login(email, password) {
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })
  const j = await r.json(); if (!j.access_token) throw new Error('login falhou')
  return j.access_token
}
const H = (tok) => ({ apikey: ANON, authorization: `Bearer ${tok ?? ANON}`, 'content-type': 'application/json', prefer: 'return=representation' })
const call = async (method, path, tok, body) => { const r = await fetch(`${URL_}/rest/v1/${path}`, { method, headers: H(tok), body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json() } catch { /* vazio */ } return { status: r.status, json: j } }
const rows = (r) => (Array.isArray(r.json) ? r.json.length : -1)

const tokA = await login(process.env.USER_A_EMAIL, process.env.USER_A_PASSWORD)
const tokB = await login(process.env.USER_B_EMAIL, process.env.USER_B_PASSWORD)

// anon
for (const t of ['stores', 'products', 'coupons', 'feedbacks', 'subscriptions', 'store_users', 'audit_logs', 'page_views']) {
  const r = await call('GET', `${t}?select=*`, null)
  rec('anon', 'anon', `GET ${t}`, 'negado ou 0 linhas', r.status >= 400 || rows(r) === 0 ? 'negado ou 0 linhas' : `${rows(r)} linhas`)
}
for (const f of ['platform_metrics', 'list_audit_logs', 'create_store']) {
  const r = await call('POST', `rpc/${f}`, null, f === 'create_store' ? { p_name: 'x', p_slug: 'xx-xx' } : {})
  rec('anon', 'anon', `RPC ${f}`, 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO')
}
// A não alcança B
for (const t of ['products', 'coupons', 'feedbacks', 'access_points', 'page_views', 'store_settings']) {
  const r = await call('GET', `${t}?store_id=eq.${B}&select=store_id`, tokA)
  rec('A→B', 'A', `GET ${t} de B`, '0 linhas', rows(r) === 0 ? '0 linhas' : `${r.status}/${rows(r)}`)
}
{ const r = await call('PATCH', `products?id=eq.${PB}`, tokA, { name: 'HACK' }); rec('A→B', 'A', 'PATCH produto de B', '0 linhas', rows(r) === 0 ? '0 linhas' : `${r.status}/${rows(r)}`) }
{ const r = await call('DELETE', `products?id=eq.${PB}`, tokA); rec('A→B', 'A', 'DELETE produto de B', '0 linhas', rows(r) === 0 ? '0 linhas' : `${r.status}/${rows(r)}`) }
{ const r = await call('POST', 'products', tokA, { store_id: B, name: 'HACK', price_cents: 1 }); rec('A→B', 'A', 'INSERT produto com store_id de B', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
{ const r = await call('POST', 'admin_users', tokA, { user_id: '00000000-0000-0000-0000-000000000000' }); rec('A', 'A', 'INSERT admin_users (autoelevação)', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
{ const r = await call('PATCH', `stores?id=eq.${A}`, tokA, { status: 'archived' }); rec('A', 'A', 'PATCH stores.status', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
{ const r = await call('POST', 'rpc/platform_metrics', tokA, {}); rec('A', 'A', 'RPC platform_metrics', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
{ const r = await call('POST', 'rpc/invite_staff', tokA, { p_store_id: B, p_email: 'x@y.com', p_permissions: {} }); rec('A→B', 'A', 'RPC invite_staff na loja B', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
// Storage cruzado
{ const r = await fetch(`${URL_}/storage/v1/object/store-assets/${B}/product/${crypto.randomUUID()}.png`, { method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${tokA}`, 'content-type': 'image/png' }, body: Buffer.from([137, 80, 78, 71]) }); rec('Storage', 'A', 'upload em pasta da loja B', 'negado', r.status >= 400 ? 'negado' : 'PERMITIDO') }
{ const r = await fetch(`${URL_}/storage/v1/object/list/store-assets`, { method: 'POST', headers: { apikey: ANON, authorization: `Bearer ${ANON}`, 'content-type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 5 }) }); const j = await r.json().catch(() => null); rec('Storage', 'anon', 'listar bucket', 'vazio ou negado', r.status >= 400 || (Array.isArray(j) && j.length === 0) ? 'vazio ou negado' : 'LISTOU') }
// Rate limit (usa IPs reais da sua rede; header forjado deve ser IGNORADO pela borda)
{ let last = 0; for (let i = 0; i < 12; i++) { const r = await call('POST', 'rpc/submit_feedback', null, { p_store_id: A, p_rating: 5 }); last = r.status } rec('Rate limit', 'anon', 'submit_feedback: 12 chamadas seguidas', '429 ao final (ou feedback desativado)', last === 429 ? '429 ao final (ou feedback desativado)' : `último status ${last}`) }
{ const r = await fetch(`${URL_}/rest/v1/rpc/submit_feedback`, { method: 'POST', headers: { ...H(null), 'cf-connecting-ip': '203.0.113.99' }, body: JSON.stringify({ p_store_id: A, p_rating: 5 }) }); rec('Rate limit', 'anon', 'header cf-connecting-ip forjado NÃO deve zerar o limite', '429', r.status === 429 ? '429' : `status ${r.status} (borda NÃO sobrescreve o header? investigar)`) }

console.table(results)
const fails = results.filter((r) => r.status === 'FALHA').length
console.log(fails ? `${fails} FALHA(S)` : 'Tudo OK')
process.exit(fails ? 1 : 0)
