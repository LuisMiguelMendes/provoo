import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { onlyDigits, safeUrl } from '../../lib/url'
import { PROVOO_FAVICON, setPageFavicon } from '../../lib/favicon'
import type { PublicStore as StoreData } from '../../lib/types'
import { currentStoreHours } from '../../lib/store-hours'
import { loadStoreGoogleFont, storeFontStack } from '../../lib/store-fonts'
import { Loading } from '../../components/ui'

const safeColor = (value: string | null | undefined, fallback: string) => /^#[\da-f]{6}$/i.test(value ?? '') ? value! : fallback
const HUB_ICONS: Record<string, string[]> = {
  review: ['m12 3 2.6 5.3 5.9.9-4.3 4.2 1 5.9-5.2-2.8L6.8 19.3l1-5.9-4.3-4.2 5.9-.9L12 3Z'],
  maps: ['M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z', 'M12 10h.01'],
  hours: ['M12 8v4l3 2', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
  whatsapp: ['M20 11.5a8.5 8.5 0 0 1-12.6 7.4L4 20l1.2-3.2A8.5 8.5 0 1 1 20 11.5Z', 'M9 9c.5 2 2 3.5 4 4'],
  link: ['M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1', 'M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1'],
}
function HubIcon({ name }: { name: keyof typeof HUB_ICONS }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{HUB_ICONS[name].map((path) => <path key={path} d={path} />)}</svg>
}
function ExternalIcon() {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9"/><path d="M18 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>
}
const labelForKind: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', pinterest: 'Pinterest', website: 'Site oficial', custom: 'Acesse também' }

export default function StoreHome({ byHost = false }: { byHost?: boolean }) {
  const { slug = '' } = useParams()
  const [search] = useSearchParams()
  const [data, setData] = useState<StoreData | null | undefined>(undefined)
  const token = search.get('t')
  const source = search.get('s') === 'nfc' ? 'nfc' : search.get('s') === 'qr' ? 'qr' : 'direct'
  useEffect(() => { if (data?.theme) loadStoreGoogleFont(data.theme.font) }, [data?.theme?.font])

  useEffect(() => {
    let alive = true
    setData(undefined)
    void (async () => {
      const { data: result, error } = await supabase.rpc('get_public_store', {
        p_host: byHost ? window.location.hostname : null,
        p_slug: byHost ? null : slug,
        p_token: token,
      })
      const store = error ? null : result as StoreData | null
      if (!alive) return
      setData(store)
      setPageFavicon(safeUrl(store?.store.favicon_url) ?? null)
      if (!store) { document.title = 'Loja não encontrada — Provoo'; return }
      document.title = `${store.store.name} — Provoo`
      void supabase.rpc('track_page_view', { p_store_id: store.store.id, p_token: token, p_path: window.location.pathname, p_source: source })
    })()
    return () => { alive = false; setPageFavicon(PROVOO_FAVICON) }
  }, [byHost, slug, token, source])

  const destinations = useMemo(() => {
    if (!data) return null
    const review = safeUrl(data.settings?.google_review_url) ?? safeUrl(data.links.find((item) => item.kind === 'google_review')?.url)
    const mapLink = safeUrl(data.settings?.maps_url) ?? safeUrl(data.links.find((item) => item.kind === 'maps')?.url)
    const maps = mapLink ?? (data.settings?.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.settings.address)}` : null)
    const waLink = safeUrl(data.links.find((item) => item.kind === 'whatsapp')?.url)
    const digits = onlyDigits(data.settings?.whatsapp ?? '')
    const whatsapp = digits.length >= 10 && digits.length <= 15
      ? `https://wa.me/${digits}?text=${encodeURIComponent(`Olá! Vim pela página da ${data.store.name}.`)}`
      : waLink
    const socials = data.links.filter((item) => ['instagram', 'tiktok', 'facebook', 'youtube', 'pinterest', 'website', 'custom'].includes(item.kind) && safeUrl(item.url))
    const extras = data.links.filter((item) => !['instagram', 'tiktok', 'facebook', 'youtube', 'pinterest', 'website', 'custom', 'google_review', 'maps', 'whatsapp'].includes(item.kind) && safeUrl(item.url))
    return { review, maps, whatsapp, socials, extras }
  }, [data])

  if (data === undefined) return <Loading />
  if (!data || !destinations) return <main className="center narrow"><h1>Loja não encontrada</h1><p className="muted">Este endereço não existe ou a loja está indisponível.</p></main>

  const theme = data.theme
  const style = {
    '--hub-bg': safeColor(theme?.background_color, '#f5f4f1'),
    '--hub-text': safeColor(theme?.text_color, '#171717'),
    '--hub-primary': safeColor(theme?.primary_color, '#161616'),
    '--hub-accent': safeColor(theme?.accent_color, '#5b55c8'),
    '--hub-radius': ({ none: '0px', sm: '10px', md: '16px', lg: '24px' } as Record<string, string>)[theme?.radius ?? 'lg'] ?? '24px',
    '--hub-font': storeFontStack(theme?.font),
  } as CSSProperties
  const storePath = byHost ? '/vitrine' : `/loja/${encodeURIComponent(data.store.slug)}/vitrine`
  const query = new URLSearchParams()
  if (token) query.set('t', token)
  if (search.get('s')) query.set('s', search.get('s')!)
  const queryString = query.toString()
  const catalogHref = `${storePath}${queryString ? `?${queryString}` : ''}`
  const hasCatalog = data.features.catalog !== false && (data.products.length > 0 || data.categories.length > 0)
  const hours = currentStoreHours(data.settings?.hours_schedule) || data.settings?.hours_text

  return (
    <main className="store-hub" style={style}>
      <div className="store-hub-shell">
        <header className="store-hub-head">
          <span className="store-hub-official">Página oficial</span>
        </header>
        <section className="store-hub-profile">
          {data.store.cover_url && <div className="store-hub-cover"><img src={data.store.cover_url} alt="" /></div>}
          <div className={`store-hub-logo${data.store.cover_url ? ' overlaps-cover' : ''}`}>
            {data.store.logo_url ? <img src={data.store.logo_url} alt={`Logo de ${data.store.name}`} /> : <span>{data.store.name.trim().slice(0, 1).toUpperCase()}</span>}
          </div>
          <p className="store-hub-eyebrow">LOJA ONLINE</p>
          <h1>{data.store.name}</h1>
          {data.store.description && <p className="store-hub-description">{data.store.description}</p>}
          {data.access_point && <p className="store-hub-access">Acesso: {data.access_point.label}</p>}
        </section>

        {hasCatalog && <Link className="store-hub-catalog" to={catalogHref}>
          <span><small>PEÇAS, CORES E TAMANHOS</small><strong>Ver coleção</strong></span><ExternalIcon />
        </Link>}

        <section className="store-hub-actions" aria-label="Informações da loja">
          {destinations.review && <a className="store-hub-action" href={destinations.review} target="_blank" rel="noopener noreferrer"><span className="store-hub-action-icon"><HubIcon name="review" /></span><span><strong>Avalie no Google</strong><small>Conte como foi sua experiência</small></span><span className="store-hub-arrow"><ExternalIcon /></span></a>}
          {destinations.maps && <a className="store-hub-action" href={destinations.maps} target="_blank" rel="noopener noreferrer"><span className="store-hub-action-icon"><HubIcon name="maps" /></span><span><strong>Como chegar</strong><small>{data.settings?.address || 'Abrir localização no mapa'}</small></span><span className="store-hub-arrow"><ExternalIcon /></span></a>}
          {hours && <div className="store-hub-action store-hub-static"><span className="store-hub-action-icon"><HubIcon name="hours" /></span><span><strong>Horário de atendimento</strong><small>{hours}</small></span></div>}
          {destinations.whatsapp && <a className="store-hub-action" href={destinations.whatsapp} target="_blank" rel="noopener noreferrer"><span className="store-hub-action-icon"><HubIcon name="whatsapp" /></span><span><strong>Fale pelo WhatsApp</strong><small>Tire dúvidas sobre tamanhos e pedidos</small></span><span className="store-hub-arrow"><ExternalIcon /></span></a>}
          {destinations.extras.map((item) => <a className="store-hub-action" key={item.id} href={safeUrl(item.url)!} target="_blank" rel="noopener noreferrer"><span className="store-hub-action-icon"><HubIcon name="link" /></span><span><strong>{item.label}</strong><small>{labelForKind[item.kind] ?? 'Link da loja'}</small></span><span className="store-hub-arrow"><ExternalIcon /></span></a>)}
        </section>

        {destinations.socials.length > 0 && <section className="store-hub-socials" aria-label="Redes sociais">
          <h2>Encontre a gente também</h2>
          <div>{destinations.socials.map((item) => <a key={item.id} href={safeUrl(item.url)!} target="_blank" rel="noopener noreferrer">{item.label || labelForKind[item.kind] || 'Acesse'}<ExternalIcon /></a>)}</div>
        </section>}

        {data.settings?.address && <address className="store-hub-address">{data.settings.address}</address>}
      </div>
    </main>
  )
}
