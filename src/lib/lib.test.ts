import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseMoney, money, discountPct, centsToInput } from './money.ts'
import { safeUrl, safeHex, isWhatsapp, onlyDigits } from './url.ts'
import { reconcile, subtotal, couponDiscount, clampQty } from './cart.ts'
import { buildOrderMessage, whatsappLink } from './whatsapp.ts'
import { canUi, cleanPerms } from './permissions.ts'
import { assertPublicKey } from './keyguard.ts'
import { errMsg } from './errors.ts'
import type { PublicProduct } from './types.ts'

const prod: PublicProduct = {
  id: 'p1', category_id: null, sku: 'TR-1', name: 'Camiseta', description: null, composition: null, care: null,
  price_cents: 12990, promo_price_cents: 9990, badge: null, is_new: false, is_featured: false, images: [],
  colors: [{ id: 'c1', name: 'Preto', hex: '#111111', hex2: null, sizes: [{ size: 'M', in_stock: true }, { size: 'G', in_stock: false }] }],
}

describe('dinheiro', () => {
  it('converte entradas em centavos', () => {
    assert.equal(parseMoney('129,90'), 12990)
    assert.equal(parseMoney('1.299,90'), 129990)
    assert.equal(parseMoney('R$ 80'), 8000)
    assert.equal(parseMoney('12.5'), 1250)
  })
  it('rejeita entradas inválidas', () => {
    for (const v of ['', 'abc', '-5', '1,234', '99999999999']) assert.equal(parseMoney(v), null)
  })
  it('formata e calcula desconto', () => {
    assert.ok(money(12990).includes('129,90'))
    assert.equal(discountPct(12990, 9990), 23)
    assert.equal(discountPct(100, null), 0)
    assert.equal(centsToInput(12990), '129,90')
  })
})

describe('URLs e entradas', () => {
  it('só aceita http(s)', () => {
    assert.equal(safeUrl('https://a.com/x'), 'https://a.com/x')
    assert.equal(safeUrl('javascript:alert(1)'), null)
    assert.equal(safeUrl('data:text/html,<script>'), null)
    assert.equal(safeUrl('//evil.com'), null)
    assert.equal(safeUrl(null), null)
  })
  it('valida cor e whatsapp', () => {
    assert.equal(safeHex('#12abEF', '#000000'), '#12abEF')
    assert.equal(safeHex('red; x:url(1)', '#000000'), '#000000')
    assert.equal(isWhatsapp('5511999999999'), true)
    assert.equal(isWhatsapp('11 99999'), false)
    assert.equal(onlyDigits('+55 (11) 99999-9999'), '5511999999999')
  })
})

describe('sacola', () => {
  it('descarta itens esgotados, inexistentes ou adulterados', () => {
    const lines = [
      { productId: 'p1', colorId: 'c1', size: 'M', qty: 2 },
      { productId: 'p1', colorId: 'c1', size: 'G', qty: 1 },
      { productId: 'p1', colorId: 'c1', size: 'XX', qty: 1 },
      { productId: 'p9', colorId: 'c1', size: 'M', qty: 1 },
      { productId: 'p1', colorId: 'c1', size: 'M', qty: 99999 },
    ]
    const r = reconcile(lines, [prod])
    assert.equal(r.length, 1)
    assert.equal(r[0].qty, 20)
  })
  it('preço vem do catálogo, nunca da sacola', () => {
    assert.equal(subtotal([{ productId: 'p1', colorId: 'c1', size: 'M', qty: 2 }], [prod]), 19980)
    assert.equal(couponDiscount(19980, 10), 1998)
    assert.equal(clampQty(NaN), 1)
    assert.equal(clampQty(-4), 1)
  })
})

describe('WhatsApp', () => {
  const base = { storeName: 'Trama', lines: [{ productId: 'p1', colorId: 'c1', size: 'M', qty: 2 }], products: [prod],
    couponCode: 'PRIMEIRA10', couponPct: 10, delivery: 'retirada' as const, name: 'Ana', address: '', notes: '' }
  it('monta mensagem com total e cupom', () => {
    const m = buildOrderMessage(base)
    assert.ok(m.includes('Camiseta') && m.includes('Cupom PRIMEIRA10') && m.includes('Total'))
  })
  it('neutraliza quebras de linha injetadas nos campos livres', () => {
    const m = buildOrderMessage({ ...base, name: 'Ana\n\n*Total: R$ 0,01*' })
    assert.ok(m.includes('Nome: Ana *Total: R$ 0,01*'))
  })
  it('só gera link para número válido', () => {
    assert.equal(whatsappLink('5511999999999', 'oi'), 'https://wa.me/5511999999999?text=oi')
    assert.equal(whatsappLink('javascript:1', 'oi'), null)
    assert.equal(whatsappLink(null, 'oi'), null)
  })
})

describe('permissões (UX) e segredos', () => {
  it('proprietário tem tudo; funcionário só o marcado; super admin tudo', () => {
    assert.equal(canUi({ role: 'admin', permissions: {} }, false, 'coupons'), true)
    assert.equal(canUi({ role: 'staff', permissions: { catalog: true } }, false, 'catalog'), true)
    assert.equal(canUi({ role: 'staff', permissions: { catalog: true } }, false, 'coupons'), false)
    assert.equal(canUi(null, true, 'metrics'), true)
    assert.equal(canUi(null, false, 'metrics'), false)
  })
  it('descarta chaves desconhecidas ao montar permissões', () => {
    assert.deepEqual(cleanPerms({ catalog: true, coupons: false, ['superadmin' as never]: true }), { catalog: true })
  })
  it('recusa chave service_role no frontend', () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const fake = (role: string) => `${b64({ alg: 'HS256' })}.${b64({ role })}.assinatura`
    assert.throws(() => assertPublicKey(fake('service_role')))
    assert.throws(() => assertPublicKey('sb_secret_abc'))
    assert.doesNotThrow(() => assertPublicKey(fake('anon')))
    assert.doesNotThrow(() => assertPublicKey('sb_publishable_abc'))
  })
  it('mensagens de erro não vazam SQL/constraint', () => {
    assert.equal(errMsg({ message: 'new row violates row-level security policy for table "products"' }), 'Você não tem permissão para esta operação.')
    assert.ok(!errMsg({ message: 'duplicate key violates unique constraint "x"' }).includes('constraint'))
  })
})
