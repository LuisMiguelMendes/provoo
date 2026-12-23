// Procura segredos no bundle (dist/). Uso: npm run build && npm run check:bundle
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const bad = [
  [/service_role/i, 'menção a service_role'],
  [/sb_secret_[A-Za-z0-9_-]+/, 'chave secreta sb_secret_'],
  [/postgres(ql)?:\/\/[^\s"']+:[^\s"']+@/i, 'string de conexão com senha'],
]
let hits = 0
function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f)
    if (statSync(p).isDirectory()) { walk(p); continue }
    if (!/\.(js|html|css|map|json)$/.test(f)) continue
    const txt = readFileSync(p, 'utf8')
    for (const [re, why] of bad) if (re.test(txt)) { console.error(`✗ ${p}: ${why}`); hits++ }
    for (const m of txt.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.([A-Za-z0-9_-]{10,})\./g)) {
      try { if (JSON.parse(Buffer.from(m[1], 'base64url').toString()).role === 'service_role') { console.error(`✗ ${p}: JWT service_role`); hits++ } } catch { /* não é JWT */ }
    }
  }
}
try { walk('dist') } catch { console.error('dist/ não existe: rode npm run build antes.'); process.exit(2) }
console.log(hits ? `FALHOU: ${hits} achado(s)` : 'OK: nenhum segredo encontrado no bundle.')
process.exit(hits ? 1 : 0)
