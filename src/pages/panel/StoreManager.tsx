import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { supabase, errMsg } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'
import { canUi } from '../../lib/permissions'
import type { PermKey, Store } from '../../lib/types'
import { Btn, Loading, Notice } from '../../components/ui'
import Crud from '../../components/Crud'
import Overview from './sections/Overview'
import Info from './sections/Info'
import Identity from './sections/Identity'
import Products from './sections/Products'
import Team from './sections/Team'
import Feedbacks from './sections/Feedbacks'
import Access from './sections/Access'
import SuperSettings from './sections/SuperSettings'

export interface SectionProps { storeId: string; store: Store; isSuper: boolean; reload: () => void }
interface Sec { key: string; label: string; perm: PermKey | 'any' | 'owner' | 'super'; render: (p: SectionProps) => ReactNode }

const NAV_GROUPS = [
  { label: 'Resumo', keys: ['visao-geral'] },
  { label: 'Conteúdo da loja', keys: ['informacoes', 'identidade', 'categorias', 'produtos', 'banners', 'avisos'] },
  { label: 'Vendas e canais', keys: ['cupons', 'links', 'acesso', 'feedbacks'] },
  { label: 'Equipe e administração', keys: ['equipe', 'configuracoes'] },
]
const NAV_ICONS: Record<string, string> = {
  'visao-geral': 'dashboard', informacoes: 'info', identidade: 'appearance', categorias: 'categories', produtos: 'products',
  banners: 'image', avisos: 'announcement', cupons: 'coupon', links: 'link', acesso: 'qr', feedbacks: 'heart', equipe: 'team', configuracoes: 'settings',
}
const ICON_PATHS: Record<string, string[]> = {
  dashboard: ['M3 3h7v7H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 14h7v7H3z'],
  info: ['M12 11v5', 'M12 8h.01', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
  appearance: ['M12 3v18', 'M12 3a9 9 0 1 0 0 18V3Z'],
  categories: ['M4 5h16', 'M4 12h16', 'M4 19h16'], products: ['M4 4h16v16H4z', 'M8 8h8', 'M8 12h8', 'M8 16h5'],
  image: ['M4 4h16v16H4z', 'm4 16 5-5 4 4 3-3 4 4', 'M9 9h.01'], announcement: ['M4 10v4', 'M7 10h4l7-4v12l-7-4H7z', 'M7 14l1 5h4'],
  coupon: ['M4 7V5h16v2a2 2 0 0 0 0 4v2a2 2 0 0 0 0 4v2H4v-2a2 2 0 0 0 0-4v-2a2 2 0 0 0 0-4Z', 'M12 8v2', 'M12 14v2'],
  link: ['M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1', 'M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1'],
  qr: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h2v2h-2z', 'M18 14v2', 'M14 18h6'],
  heart: ['M20.8 8.6c0 5.4-8.8 10.1-8.8 10.1S3.2 14 3.2 8.6A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.8 2.2Z'],
  team: ['M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2', 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M20 21v-2a4 4 0 0 0-3-3.9', 'M16 3.1a4 4 0 0 1 0 7.8'],
  settings: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', 'm19.4 15 .1.1 1.4 1.1-1.4 2.4-1.8-.6a8 8 0 0 1-1.7 1l-.3 1.9h-2.8l-.3-1.9a8 8 0 0 1-1.7-1l-1.8.6-1.4-2.4L9 15a8 8 0 0 1 0-2l-1.4-1.1L9 9.5l1.8.6a8 8 0 0 1 1.7-1l.3-1.9h2.8l.3 1.9a8 8 0 0 1 1.7 1l1.8-.6 1.4 2.4-1.4 1.1a8 8 0 0 1 0 2Z'],
}
function StoreIcon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON_PATHS[name]?.map((path, i) => <path key={i} d={path} />)}</svg>
}
const STATUS_LABEL: Record<Store['status'], string> = { active: 'Ativa', inactive: 'Inativa', archived: 'Arquivada' }

const SECTIONS: Sec[] = [
  { key: 'visao-geral', label: 'Visão geral', perm: 'any', render: (p) => <Overview {...p} /> },
  { key: 'informacoes', label: 'Dados da loja', perm: 'info', render: (p) => <Info {...p} /> },
  { key: 'identidade', label: 'Aparência', perm: 'theme', render: (p) => <Identity {...p} /> },
  { key: 'categorias', label: 'Categorias', perm: 'catalog', render: (p) => (
    <Crud table="categories" storeId={p.storeId} title="Categorias" defaults={{ name: '', position: 0, is_active: true }}
      fields={[{ key: 'name', label: 'Nome', type: 'text', required: true }, { key: 'position', label: 'Posição na vitrine', type: 'number' }, { key: 'is_active', label: 'Visível', type: 'bool' }]} />) },
  { key: 'produtos', label: 'Produtos', perm: 'catalog', render: (p) => <Products {...p} /> },
  { key: 'banners', label: 'Banners', perm: 'theme', render: (p) => (
    <Crud table="banners" storeId={p.storeId} title="Destaques da capa" help="Envie a imagem, escolha se ela aparece como fundo e para qual seção da loja o botão leva."
      defaults={{ label: '', title: '', subtitle: '', image_url: '', image_as_background: true, link_url: '#catalogo', bg_color: '#1a1a1a', fg_color: '#ffffff', position: 0, is_active: true }}
      fields={[{ key: 'label', label: 'Etiqueta', type: 'text' }, { key: 'title', label: 'Título', type: 'text', required: true }, { key: 'subtitle', label: 'Subtítulo', type: 'text' },
        { key: 'image_url', label: 'Imagem do banner', type: 'image' }, { key: 'image_as_background', label: 'Usar imagem como fundo do banner', type: 'bool' },
        { key: 'link_url', label: 'Destino do botão', type: 'select', options: [['#catalogo','Catálogo'],['#ofertas','Ofertas'],['#novos','Novidades']] }, { key: 'bg_color', label: 'Cor de fundo', type: 'color' },
        { key: 'fg_color', label: 'Cor do texto', type: 'color' }, { key: 'position', label: 'Posição na vitrine', type: 'number' }, { key: 'is_active', label: 'Ativo', type: 'bool' }]} />) },
  { key: 'avisos', label: 'Faixa de avisos', perm: 'theme', render: (p) => (
    <Crud table="announcements" storeId={p.storeId} title="Avisos (faixa no topo)" defaults={{ text: '', position: 0, is_active: true }}
      fields={[{ key: 'text', label: 'Texto', type: 'text', required: true }, { key: 'position', label: 'Posição', type: 'number' }, { key: 'is_active', label: 'Ativo', type: 'bool' }]} />) },
  { key: 'cupons', label: 'Cupons', perm: 'coupons', render: (p) => (
    <Crud table="coupons" storeId={p.storeId} title="Cupons de desconto" orderBy="created_at" help="O código é validado no servidor; clientes nunca veem a lista de cupons."
      defaults={{ code: '', percent: 10, min_order_cents: 0, starts_at: null, ends_at: null, is_active: true }}
      fields={[{ key: 'code', label: 'Código (A-Z, 0-9, _ e -)', type: 'text', upper: true, required: true }, { key: 'percent', label: 'Desconto (%)', type: 'number' },
        { key: 'min_order_cents', label: 'Pedido mínimo (R$)', type: 'money' }, { key: 'starts_at', label: 'Início', type: 'datetime' }, { key: 'ends_at', label: 'Fim', type: 'datetime' },
        { key: 'is_active', label: 'Ativo', type: 'bool' }]} />) },
  { key: 'links', label: 'Links', perm: 'links', render: (p) => (
    <Crud table="store_links" storeId={p.storeId} title="Links e redes sociais" help="Links ativos aparecem na página pública da loja. A posição define a ordem dos atalhos."
      defaults={{ kind: 'instagram', label: '', url: '', position: 0, is_active: true }}
      fields={[{ key: 'kind', label: 'Tipo', type: 'select', options: [['instagram','Instagram'],['whatsapp','WhatsApp'],['tiktok','TikTok'],['website','Site'],['maps','Google Maps'],['google_review','Avaliações Google'],['facebook','Facebook'],['youtube','YouTube'],['pinterest','Pinterest'],['custom','Outro link']] },
        { key: 'label', label: 'Texto', type: 'text', required: true }, { key: 'url', label: 'Link (https://…)', type: 'url', required: true },
        { key: 'position', label: 'Posição na vitrine', type: 'number' }, { key: 'is_active', label: 'Ativo', type: 'bool' }]} />) },
  { key: 'acesso', label: 'QR Code / NFC', perm: 'access', render: (p) => <Access {...p} /> },
  { key: 'feedbacks', label: 'Avaliações', perm: 'feedbacks', render: (p) => <Feedbacks {...p} /> },
  { key: 'equipe', label: 'Equipe', perm: 'owner', render: (p) => <Team {...p} /> },
  { key: 'configuracoes', label: 'Administração da loja', perm: 'super', render: (p) => <SuperSettings {...p} /> },
]

export default function StoreManager({ superMode = false }: { superMode?: boolean }) {
  const { id = '', section = 'visao-geral' } = useParams()
  const { isSuper, memberships } = useAuth()
  const nav = useNavigate()
  const [store, setStore] = useState<Store | null>(null)
  const [err, setErr] = useState('')
  const base = superMode ? `/admin/lojas/${id}` : `/painel/${id}`
  const member = memberships.find((m) => m.store_id === id) ?? null

  const load = () => supabase.from('stores').select('id, slug, name, description, logo_url, catalog_logo_url, cover_url, favicon_url, status').eq('id', id).maybeSingle()
    .then(({ data, error }) => { if (error) setErr(errMsg(error)); else if (!data) setErr('Loja não encontrada ou sem acesso.'); else setStore(data as Store) })
  useEffect(() => { void load() }, [id])  // eslint-disable-line react-hooks/exhaustive-deps

  // Somente UX — o banco recusa qualquer operação sem permissão, independentemente do menu.
  const visible = SECTIONS.filter((s) => s.perm === 'any' || (s.perm === 'super' ? isSuper : s.perm === 'owner' ? isSuper || member?.role === 'admin' : canUi(member, isSuper, s.perm)))
  const current = visible.find((s) => s.key === section)

  if (err) return <div className="stack"><Notice kind="err">{err}</Notice><Link to={superMode ? '/admin/lojas' : '/painel'}>Voltar</Link></div>
  if (!store) return <Loading />
  const storeContent = <>
    {store.status !== 'active' && <Notice kind="err">A loja está {STATUS_LABEL[store.status].toLowerCase()}. A vitrine está indisponível e as alterações ficam bloqueadas.</Notice>}
    {current ? current.render({ storeId: id, store, isSuper, reload: () => void load() }) : <Notice>Você não tem acesso a esta seção.</Notice>}
  </>
  if (superMode) return (
    <div className="admin-store-layout">
      <aside className="admin-store-nav">
        <div className="admin-store-nav-head">
          <Link className="admin-store-back" to="/admin/lojas">← Lojas</Link>
          <div className="admin-store-summary">
            <strong title={store.name}>{store.name}</strong>
            <div><span className={`status-pill ${store.status}`}>{STATUS_LABEL[store.status]}</span></div>
          </div>
          <a className="btn primary admin-store-preview" href={`/loja/${store.slug}`} target="_blank" rel="noopener noreferrer">Abrir página da loja <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-9 9M18 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></a>
        </div>
        <nav className="admin-store-links" aria-label="Seções da loja">
          {NAV_GROUPS.map((group) => {
            const groupItems = visible.filter((s) => group.keys.includes(s.key))
            if (!groupItems.length) return null
            return <div className="nav-group" key={group.label}><span className="nav-caption">{group.label}</span>
              {groupItems.map((s) => <NavLink key={s.key} to={`${base}/${s.key}`} title={s.label}><span className="nav-icon"><StoreIcon name={NAV_ICONS[s.key]} /></span><span className="nav-label">{s.label}</span></NavLink>)}
            </div>
          })}
        </nav>
      </aside>
      <main className="admin-store-main">
        <header className="admin-store-heading">
          <div><h1>{current?.label ?? 'Painel da loja'}</h1><p>{section === 'visao-geral' ? `Resumo de ${store.name}.` : `Gerencie ${current?.label.toLowerCase() ?? 'esta loja'} de ${store.name}.`}</p></div>
        </header>
        <div className="admin-store-content">{storeContent}</div>
      </main>
    </div>
  )
  return (
    <div className="workspace-shell">
      <aside className="workspace-side">
        <div className="workspace-brand"><img className="workspace-logo" src="/provoo_logo_branco.svg" alt="Provoo" /><small>Painel da loja</small><strong title={store.name}>{store.name}</strong></div>
        <nav className="workspace-nav" aria-label="Seções do painel">
          {NAV_GROUPS.map((group) => {
            const groupItems = visible.filter((s) => group.keys.includes(s.key))
            if (!groupItems.length) return null
            return <div className="nav-group" key={group.label}><span className="nav-caption">{group.label}</span>
              {groupItems.map((s) => <NavLink key={s.key} to={`${base}/${s.key}`} title={s.label}><span className="nav-icon"><StoreIcon name={NAV_ICONS[s.key]} /></span><span className="nav-label">{s.label}</span></NavLink>)}
            </div>
          })}
        </nav>
        <a className="btn primary workspace-preview" href={`/loja/${store.slug}`} target="_blank" rel="noopener noreferrer">Abrir página da loja ↗</a>
        <span className="grow" />
        <Btn kind="ghost" title="Trocar de loja" onClick={() => nav(superMode ? '/admin/lojas' : '/painel')}>Trocar de loja</Btn>
      </aside>
      <main className="workspace-main">
        <div className="workspace-topbar">
          <span className="workspace-crumb">{superMode ? 'Administração da plataforma' : 'Sua loja'} <span aria-hidden="true">/</span> {store.name}</span>
          <div className="workspace-actions"><span className={`status-pill ${store.status}`}>{STATUS_LABEL[store.status]}</span></div>
        </div>
        <div className="workspace-content">
          {storeContent}
        </div>
      </main>
    </div>
  )
}
