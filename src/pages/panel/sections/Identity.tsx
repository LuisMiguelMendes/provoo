import { useEffect, useState } from 'react'
import { supabase, errMsg } from '../../../lib/supabase'
import { Btn, Card, Field, Loading, useFlash } from '../../../components/ui'
import ImageUpload from '../../../components/ImageUpload'
import type { StoreTheme } from '../../../lib/types'
import { STORE_FONTS, loadStoreGoogleFont, storeFontStack } from '../../../lib/store-fonts'
import type { SectionProps } from '../StoreManager'

const COLORS: [keyof StoreTheme, string][] = [['primary_color', 'Cor principal'], ['background_color', 'Fundo'], ['text_color', 'Texto'], ['accent_color', 'Destaque'], ['sale_color', 'Promoção'], ['header_color', 'Barra superior da vitrine']]
export default function Identity({ storeId, store, reload }: SectionProps) {
  const [t, setT] = useState<StoreTheme | null>(null)
  const [flash, say] = useFlash()
  useEffect(() => { supabase.from('store_themes').select('*').eq('store_id', storeId).maybeSingle().then(({ data, error }) => error ? say('err', errMsg(error)) : setT(data ? { ...data, header_color: data.header_color ?? '#f2f2ef' } as StoreTheme : null)) }, [storeId])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (t) loadStoreGoogleFont(t.font) }, [t?.font])
  if (!t) return <Loading />
  async function saveTheme() {
    const { error } = await supabase.from('store_themes').update({ primary_color: t!.primary_color, background_color: t!.background_color, text_color: t!.text_color,
      accent_color: t!.accent_color, sale_color: t!.sale_color, header_color: t!.header_color, font: t!.font, radius: t!.radius }).eq('store_id', storeId)
    say(error ? 'err' : 'ok', error ? errMsg(error) : 'Tema salvo.')
  }
  async function setImg(col: 'logo_url' | 'catalog_logo_url' | 'cover_url' | 'favicon_url', url: string | null) {
    const { error } = await supabase.from('stores').update({ [col]: url }).eq('id', storeId)
    if (error) say('err', errMsg(error)); else { say('ok', 'Imagem atualizada.'); reload() }
  }
  return (
    <div className="stack">
      <h1>Aparência da loja</h1>{flash}
      <Card title="Logo e capa">
        <div className="grid">
          {(['logo', 'cover'] as const).map((k) => {
            const col = `${k}_url` as 'logo_url' | 'cover_url'
            return <div key={k} className="stack">{store[col] && <img className="thumb" src={store[col]!} alt={k} />}
              <div className="row"><ImageUpload storeId={storeId} kind={k} label={k === 'logo' ? 'Enviar logo' : 'Enviar capa'} onUploaded={(u) => void setImg(col, u)} />
                {store[col] && <Btn kind="ghost" onClick={() => void setImg(col, null)}>Remover</Btn>}</div></div>
          })}
        </div>
        <p className="muted">As imagens dos destaques são enviadas diretamente na seção “Banners”. Ative “Usar imagem como fundo do banner” para preencher a capa com a foto.</p>
      </Card>
      <Card title="Logo da página da vitrine" >
        <p className="muted">Use um logo separado para o cabeçalho e rodapé do catálogo. PNG transparente funciona bem; se não enviar outro, a vitrine usa o logo principal.</p>
        <div className="favicon-setting">
          <div className="catalog-logo-preview">{store.catalog_logo_url ? <img src={store.catalog_logo_url} alt="Logo atual do catálogo" /> : <span>Sem logo alternativo</span>}</div>
          <div className="stack favicon-controls">
            <ImageUpload storeId={storeId} kind="logo" label={store.catalog_logo_url ? 'Trocar logo da vitrine' : 'Enviar logo da vitrine'} onUploaded={(u) => void setImg('catalog_logo_url', u)} />
            {store.catalog_logo_url && <Btn kind="ghost" onClick={() => void setImg('catalog_logo_url', null)}>Usar logo principal</Btn>}
          </div>
        </div>
      </Card>
      <Card title="Favicon do site">
        <p className="muted">O favicon aparece na aba do navegador e nos favoritos. Use um ícone quadrado em PNG para ficar nítido em tamanhos pequenos.</p>
        <div className="favicon-setting">
          <div className="favicon-preview">{store.favicon_url ? <img src={store.favicon_url} alt="Favicon atual da loja" /> : <span>{store.name.slice(0, 1).toUpperCase()}</span>}</div>
          <div className="stack favicon-controls">
            <ImageUpload storeId={storeId} kind="favicon" label={store.favicon_url ? 'Trocar favicon' : 'Enviar favicon'} onUploaded={(u) => void setImg('favicon_url', u)} />
            {store.favicon_url && <Btn kind="ghost" onClick={() => void setImg('favicon_url', null)}>Remover favicon</Btn>}
          </div>
        </div>
      </Card>
      <div className="identity-design-grid">
        <Card title="Cores e estilo">
          <div className="grid">
            {COLORS.map(([k, l]) => <Field key={k} label={l}><input type="color" value={t[k] as string} onChange={(e) => setT({ ...t, [k]: e.target.value })} /></Field>)}
            <Field label="Fonte do site" hint="Escolha entre dezenas de fontes do Google Fonts."><select value={t.font} onChange={(e) => setT({ ...t, font: e.target.value })}>
              {[...new Set(STORE_FONTS.map((font) => font.group))].map((group) => <optgroup key={group} label={group}>{STORE_FONTS.filter((font) => font.group === group).map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}</optgroup>)}
              {!STORE_FONTS.some((font) => font.id === t.font) && <option value={t.font}>{t.font === 'editorial' ? 'Cormorant Garamond (atual)' : t.font === 'serif' ? 'Playfair Display (atual)' : 'Archivo (atual)'}</option>}
            </select></Field>
            <Field label="Cantos dos cartões"><select value={t.radius} onChange={(e) => setT({ ...t, radius: e.target.value as StoreTheme['radius'] })}>{[['none','Retos'],['sm','Levemente arredondados'],['md','Arredondados'],['lg','Bem arredondados']].map(([r,l]) => <option key={r} value={r}>{l}</option>)}</select></Field>
          </div>
          <Btn kind="primary" onClick={() => void saveTheme()}>Salvar aparência</Btn>
        </Card>
        <Card title="Prévia da vitrine">
          <div className="identity-preview" style={{ color: t.text_color, backgroundColor: t.background_color, borderRadius: ({ none: '0px', sm: '8px', md: '14px', lg: '22px' } as Record<string, string>)[t.radius] }}>
            <div className="identity-preview-cover">
              {store.cover_url ? <img className="identity-preview-cover-image" src={store.cover_url} alt="Capa da vitrine" /> : <span>Nova coleção</span>}
              {store.logo_url && <img className="identity-preview-logo" src={store.logo_url} alt="Logo da loja" />}
            </div>
            <div className="identity-preview-body" style={{ fontFamily: storeFontStack(t.font) }}>
              <small>VITRINE DA LOJA</small>
              <h2>{store.name}</h2>
              <p>{store.description || 'Sua descrição aparece aqui.'}</p>
              <button type="button" style={{ color: '#fff', backgroundColor: t.primary_color, borderRadius: ({ none: '0px', sm: '6px', md: '12px', lg: '999px' } as Record<string, string>)[t.radius] }}>Ver coleção</button>
              <div className="identity-preview-products"><span /><span /><span /></div>
              <small style={{ color: t.accent_color }}>DESTAQUES DA COLEÇÃO</small>
            </div>
          </div>
          <p className="muted">A prévia acompanha as cores, a fonte, o logo e a capa escolhidos.</p>
        </Card>
      </div>
    </div>
  )
}
