import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { PROVOO_FAVICON, setPageFavicon } from '../../lib/favicon'
import { safeUrl } from '../../lib/url'
import type { PublicProduct, PublicStore as PS } from '../../lib/types'
import { currentStoreHours } from '../../lib/store-hours'
import { storeFontName, storeFontStack } from '../../lib/store-fonts'
import tramaTemplate from './trama-template.html?raw'
import { Loading } from '../../components/ui'

type TramaProduct = {
  id: string; n: string; t: string; c: string; p: number; was?: number; promoEndsAt?: string; tag?: string
  cores: [string, string, string?][]; tam: string[]; out: string[]; outByColor: string[][]
  comp: string; images: string[]; featured: boolean
}
type TramaSlide = { bg: string; fg: string; label: string; title: string; sub: string; cta: string; go: string; ghost: string; image?: string; imageAsBackground?: boolean; art: [string, number][] }
type TramaConfig = {
  LOJA: { nome: string; whatsapp: string; logo?: string }
  AVISOS: string[]; P: TramaProduct[]; SLIDES: TramaSlide[]; COUPONS_ENABLED: boolean; BAG_ENABLED: boolean
  FEEDBACK_ENABLED: boolean; ACCESS_TARGET: 'home' | 'catalog' | 'promo' | null
  links: { label: string; url: string }[]
  local: { cart: unknown[]; favorites: string[] }
  settings: { address: string; hours: string; exchange: string; shipping: string; acceptsPickup: boolean; acceptsDelivery: boolean }
  theme: { background: string; text: string; primary: string; accent: string; sale: string; header: string; headerInk: string; radius: string; font: string }
}

const safeColor = (value: string | null | undefined, fallback: string) => /^#[\da-f]{6}$/i.test(value ?? '') ? value! : fallback
function contrastInk(hex: string) {
  const channels = hex.slice(1).match(/.{2}/g)?.map((v) => parseInt(v, 16) / 255) ?? [1, 1, 1]
  const linear = channels.map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2] > .42 ? '#111111' : '#ffffff'
}
function safeImage(value: string | null | undefined) {
  if (!value) return undefined
  try { const u = new URL(value); return u.protocol === 'https:' ? u.href : undefined } catch { return undefined }
}
function readLocal(storeId: string, key: string, fallback: unknown) {
  try { return JSON.parse(localStorage.getItem(`store:${storeId}:${key}`) ?? 'null') ?? fallback } catch { return fallback }
}
function productType(p: PublicProduct, category: string) {
  const s = `${p.name} ${category}`.toLowerCase()
  if (/vestid/.test(s)) return 'dress'
  if (/calça|jeans/.test(s)) return 'pants'
  if (/bermuda|short/.test(s)) return 'shorts'
  if (/jaqueta|corta-vento|bomber/.test(s)) return 'wind'
  if (/moletom|hoodie/.test(s)) return 'hoodie'
  if (/camisa/.test(s)) return 'shirt'
  return 'tee'
}
function toTramaData(data: PS): TramaConfig {
  const products: TramaProduct[] = data.products.map((p) => {
    const colors = p.colors.length ? p.colors : [{ id: 'default', name: 'Única', hex: '#A4A7AA', hex2: null, sizes: [{ size: 'Único', in_stock: true }] }]
    const sizes = [...new Set(colors.flatMap((c) => c.sizes.map((s) => s.size)))]
    const colorSizes = colors.map((c) => c.sizes.length ? c.sizes : [{ size: 'Único', in_stock: true }])
    const outByColor = colorSizes.map((variants) => sizes.filter((size) => !variants.some((s) => s.size === size && s.in_stock)))
    const out = sizes.filter((size) => colorSizes.every((variants) => !variants.some((s) => s.size === size && s.in_stock)))
    const promoActive = p.promo_price_cents != null && (!p.promo_ends_at || new Date(p.promo_ends_at).getTime() > Date.now())
    const actual = promoActive ? p.promo_price_cents! : p.price_cents
    return {
      id: p.id, n: p.name, t: productType(p, data.categories.find((x) => x.id === p.category_id)?.name ?? ''), c: data.categories.find((x) => x.id === p.category_id)?.name ?? 'Geral',
      p: actual / 100, ...(promoActive ? { was: p.price_cents / 100 } : {}),
      ...(promoActive && p.promo_ends_at ? { promoEndsAt: p.promo_ends_at } : {}),
      ...(p.badge ? { tag: p.badge } : p.is_new ? { tag: 'Novo' } : {}),
      cores: colors.map((c) => [c.name, safeColor(c.hex, '#A4A7AA'), c.hex2 ? safeColor(c.hex2, '#FFFFFF') : undefined] as [string, string, string?]),
      tam: sizes.length ? sizes : ['Único'], out, outByColor, comp: [p.composition, p.care].filter(Boolean).join(' · ') || p.description || '',
      images: p.images.map((u) => safeImage(u)).filter((u): u is string => Boolean(u)), featured: p.is_featured,
    }
  })
  const art = products.slice(0, 2).map((p) => [p.id, 0] as [string, number])
  const banners = data.banners.map((b, i) => ({
    bg: safeColor(b.bg_color, '#16372C'), fg: safeColor(b.fg_color, '#F4F1EA'), label: b.label ?? '', title: b.title,
    sub: b.subtitle ?? '', cta: 'Ver coleção', go: ['#catalogo', '#ofertas', '#novos'].includes(b.link_url ?? '') ? b.link_url! : '#catalogo', ghost: String(i + 1).padStart(2, '0'),
    imageAsBackground: b.image_as_background !== false,
    ...(safeImage(b.image_url) ? { image: safeImage(b.image_url) } : {}), art,
  }))
  const slides = banners.length ? banners : [{
    bg: safeColor(data.theme?.primary_color, '#16372C'), fg: '#F4F1EA', label: data.store.name,
    title: data.store.description || 'Descubra a coleção', sub: 'Escolha suas peças e faça seu pedido pelo WhatsApp.',
    cta: 'Ver produtos', go: '#catalogo', ghost: '01', imageAsBackground: true, ...(safeImage(data.store.cover_url) ? { image: safeImage(data.store.cover_url) } : {}), art,
  }]
  return {
    LOJA: { nome: data.store.name, whatsapp: (data.settings?.whatsapp ?? '').replace(/\D/g, ''), ...(safeImage(data.store.catalog_logo_url ?? data.store.logo_url) ? { logo: safeImage(data.store.catalog_logo_url ?? data.store.logo_url) } : {}) },
    AVISOS: data.announcements.length ? data.announcements : ['Peça pelo WhatsApp, sem cadastro'],
    P: products, SLIDES: slides, COUPONS_ENABLED: data.features.coupons !== false, BAG_ENABLED: data.features.bag !== false,
    FEEDBACK_ENABLED: data.features.feedback !== false, ACCESS_TARGET: data.access_point?.target ?? null,
    links: data.links.map((l) => ({ label: l.label, url: safeImage(l.url) ?? '' })).filter((l) => l.url),
    local: {
      cart: readLocal(data.store.id, 'trama-sacola', []), favorites: readLocal(data.store.id, 'trama-fav', []),
    },
    settings: {
      address: data.settings?.address ?? '', hours: currentStoreHours(data.settings?.hours_schedule) || data.settings?.hours_text || '', exchange: data.settings?.exchange_policy ?? '',
      shipping: data.settings?.shipping_note ?? '', acceptsPickup: data.settings?.accepts_pickup ?? true, acceptsDelivery: data.settings?.accepts_delivery ?? true,
    },
    theme: {
      background: safeColor(data.theme?.background_color, '#F2F2EF'), text: safeColor(data.theme?.text_color, '#0C0C0E'),
      primary: safeColor(data.theme?.primary_color, '#0C0C0E'), accent: safeColor(data.theme?.accent_color, '#2438E8'),
      sale: safeColor(data.theme?.sale_color, '#D92D20'), header: safeColor(data.theme?.header_color, '#F2F2EF'),
      headerInk: contrastInk(safeColor(data.theme?.header_color, '#F2F2EF')),
      radius: ({ none: '0px', sm: '6px', md: '12px', lg: '20px' } as Record<string, string>)[data.theme?.radius ?? 'lg'] ?? '20px',
      font: storeFontStack(data.theme?.font),
    },
  }
}

function encodeConfig(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
function buildDocument(data: PS) {
  const config = toTramaData(data)
  const encoded = encodeConfig(config)
  let html = tramaTemplate.replace(/<script>\s*\/\* ===== Configuração da loja[\s\S]*?<\/script>/, `<script src="/trama.js" data-trama="${encoded}"></script>`)
  const fontUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(storeFontName(data.theme?.font)).replace(/%20/g, '+')}&display=swap`
  const css = `<link rel="stylesheet" href="${fontUrl}"><style>:root{color-scheme:light;--bg:${config.theme.background};--ink:${config.theme.text};--sale:${config.theme.sale};--cobalt:${config.theme.accent};--bar-color:${config.theme.header};--bar-ink:${config.theme.headerInk};--r:${config.theme.radius};--f-body:${config.theme.font};--f-display:${config.theme.font}}</style>`
  html = html.replace('<html lang="pt-BR">', '<html lang="pt-BR" data-theme="light">')
    .replace('</head>', `${css}</head>`)
  return html
}

export default function PublicStore({ byHost = false }: { byHost?: boolean }) {
  const { slug } = useParams()
  const [sp] = useSearchParams()
  const frame = useRef<HTMLIFrameElement>(null)
  const [data, setData] = useState<PS | null | undefined>(undefined)
  const token = sp.get('t'); const source = sp.get('s') === 'nfc' ? 'nfc' : sp.get('s') === 'qr' ? 'qr' : 'direct'
  const srcDoc = useMemo(() => data ? buildDocument(data) : '', [data])

  useEffect(() => {
    let alive = true
    setData(undefined)
    void (async () => {
      const { data: result, error } = await supabase.rpc('get_public_store', { p_host: byHost ? window.location.hostname : null, p_slug: byHost ? null : slug ?? null, p_token: token })
      const store = error ? null : result as PS | null
      if (!alive) return
      setData(store)
      setPageFavicon(safeUrl(store?.store.favicon_url) ?? null)
      if (!store) { document.title = 'Loja não encontrada — Provoo'; return }
      document.title = store.store.name
      void supabase.rpc('track_page_view', { p_store_id: store.store.id, p_token: token, p_path: window.location.pathname, p_source: source })
    })()
    return () => { alive = false; setPageFavicon(PROVOO_FAVICON) }
  }, [slug, byHost, token, source])

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !data || !event.data || typeof event.data !== 'object') return
      if (event.data?.type === 'store-local-write') {
        if (!['trama-sacola', 'trama-fav'].includes(event.data.key)) return
        try {
          const serialized = JSON.stringify(event.data.value)
          if (serialized.length <= 100_000) localStorage.setItem(`store:${data.store.id}:${event.data.key}`, serialized)
        } catch { /* armazenamento local é opcional */ }
        return
      }
      const requestId = Number(event.data.requestId)
      if (!Number.isInteger(requestId)) return
      if (event.data.type === 'validate-coupon') {
        const { data: result, error } = await supabase.rpc('validate_coupon', {
          p_store_id: data.store.id, p_code: String(event.data.code ?? '').slice(0, 24),
          p_subtotal_cents: Math.max(0, Math.min(100_000_000, Math.round(Number(event.data.subtotalCents) || 0))),
        })
        frame.current?.contentWindow?.postMessage({ type: 'coupon-result', requestId, result: error ? { valid: false } : result }, '*')
      } else if (event.data.type === 'submit-feedback') {
        const rating = Number(event.data.rating)
        const validRating = Number.isInteger(rating) && rating >= 1 && rating <= 5
        const { error } = validRating ? await supabase.rpc('submit_feedback', {
          p_store_id: data.store.id, p_rating: rating,
          p_comment: String(event.data.comment ?? '').slice(0, 1000) || null,
          p_contact: String(event.data.contact ?? '').slice(0, 160) || null, p_token: token,
        }) : { error: true }
        frame.current?.contentWindow?.postMessage({ type: 'feedback-result', requestId, ok: !error }, '*')
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [data])

  if (data === undefined) return <Loading />
  if (data === null) return <main className="center narrow"><h1>Loja não encontrada</h1><p className="muted">Este endereço não existe ou a loja está indisponível.</p></main>
  return <iframe id="store-frame" ref={frame} title={`Vitrine ${data.store.name}`} srcDoc={srcDoc} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style={{ display: 'block', width: '100%', height: '100dvh', border: 0 }} />
}
