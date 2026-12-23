export const STORE_FONTS = [
  { id: 'archivo', name: 'Archivo', group: 'Sem serifa' },
  { id: 'inter', name: 'Inter', group: 'Sem serifa' },
  { id: 'dm-sans', name: 'DM Sans', group: 'Sem serifa' },
  { id: 'manrope', name: 'Manrope', group: 'Sem serifa' },
  { id: 'plus-jakarta-sans', name: 'Plus Jakarta Sans', group: 'Sem serifa' },
  { id: 'montserrat', name: 'Montserrat', group: 'Sem serifa' },
  { id: 'poppins', name: 'Poppins', group: 'Sem serifa' },
  { id: 'roboto', name: 'Roboto', group: 'Sem serifa' },
  { id: 'open-sans', name: 'Open Sans', group: 'Sem serifa' },
  { id: 'lato', name: 'Lato', group: 'Sem serifa' },
  { id: 'nunito-sans', name: 'Nunito Sans', group: 'Sem serifa' },
  { id: 'work-sans', name: 'Work Sans', group: 'Sem serifa' },
  { id: 'rubik', name: 'Rubik', group: 'Sem serifa' },
  { id: 'urbanist', name: 'Urbanist', group: 'Sem serifa' },
  { id: 'sora', name: 'Sora', group: 'Sem serifa' },
  { id: 'figtree', name: 'Figtree', group: 'Sem serifa' },
  { id: 'outfit', name: 'Outfit', group: 'Sem serifa' },
  { id: 'space-grotesk', name: 'Space Grotesk', group: 'Sem serifa' },
  { id: 'oswald', name: 'Oswald', group: 'Sem serifa' },
  { id: 'barlow', name: 'Barlow', group: 'Sem serifa' },
  { id: 'mulish', name: 'Mulish', group: 'Sem serifa' },
  { id: 'cabin', name: 'Cabin', group: 'Sem serifa' },
  { id: 'raleway', name: 'Raleway', group: 'Sem serifa' },
  { id: 'lexend', name: 'Lexend', group: 'Sem serifa' },
  { id: 'quicksand', name: 'Quicksand', group: 'Sem serifa' },
  { id: 'playfair-display', name: 'Playfair Display', group: 'Serifadas' },
  { id: 'cormorant-garamond', name: 'Cormorant Garamond', group: 'Serifadas' },
  { id: 'dm-serif-display', name: 'DM Serif Display', group: 'Serifadas' },
  { id: 'lora', name: 'Lora', group: 'Serifadas' },
  { id: 'merriweather', name: 'Merriweather', group: 'Serifadas' },
  { id: 'libre-baskerville', name: 'Libre Baskerville', group: 'Serifadas' },
  { id: 'bodoni-moda', name: 'Bodoni Moda', group: 'Serifadas' },
  { id: 'fraunces', name: 'Fraunces', group: 'Serifadas' },
  { id: 'instrument-serif', name: 'Instrument Serif', group: 'Serifadas' },
  { id: 'prata', name: 'Prata', group: 'Serifadas' },
  { id: 'crimson-pro', name: 'Crimson Pro', group: 'Serifadas' },
  { id: 'eb-garamond', name: 'EB Garamond', group: 'Serifadas' },
  { id: 'spectral', name: 'Spectral', group: 'Serifadas' },
  { id: 'cinzel', name: 'Cinzel', group: 'Serifadas' },
  { id: 'alegreya', name: 'Alegreya', group: 'Serifadas' },
  { id: 'bitter', name: 'Bitter', group: 'Serifadas' },
  { id: 'source-serif-4', name: 'Source Serif 4', group: 'Serifadas' },
  { id: 'newsreader', name: 'Newsreader', group: 'Serifadas' },
  { id: 'jetbrains-mono', name: 'JetBrains Mono', group: 'Monoespaçadas' },
  { id: 'ibm-plex-mono', name: 'IBM Plex Mono', group: 'Monoespaçadas' },
  { id: 'dm-mono', name: 'DM Mono', group: 'Monoespaçadas' },
  { id: 'space-mono', name: 'Space Mono', group: 'Monoespaçadas' },
  { id: 'roboto-mono', name: 'Roboto Mono', group: 'Monoespaçadas' },
  { id: 'fira-code', name: 'Fira Code', group: 'Monoespaçadas' },
] as const

const LEGACY_FONTS: Record<string, string> = {
  editorial: 'Cormorant Garamond', sans: 'Archivo', serif: 'Playfair Display',
}

export function storeFontName(id: string | null | undefined) {
  return STORE_FONTS.find((font) => font.id === id)?.name ?? LEGACY_FONTS[id ?? ''] ?? 'Archivo'
}

export function storeFontStack(id: string | null | undefined) {
  const name = storeFontName(id)
  const fallback = ['DM Mono', 'JetBrains Mono', 'IBM Plex Mono', 'Space Mono', 'Roboto Mono', 'Fira Code'].includes(name)
    ? 'ui-monospace, SFMono-Regular, Menlo, monospace'
    : ['Cormorant Garamond', 'Playfair Display', 'DM Serif Display', 'Lora', 'Merriweather', 'Libre Baskerville', 'Bodoni Moda', 'Fraunces', 'Instrument Serif', 'Prata', 'Crimson Pro', 'EB Garamond', 'Spectral', 'Cinzel', 'Alegreya', 'Bitter', 'Source Serif 4', 'Newsreader'].includes(name)
      ? 'Georgia, serif' : 'Arial, sans-serif'
  return `'${name}', ${fallback}`
}

export function loadStoreGoogleFont(id: string | null | undefined) {
  const family = storeFontName(id)
  if (typeof document === 'undefined') return
  const linkId = 'store-google-font'
  let link = document.getElementById(linkId) as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.id = linkId
    link.rel = 'stylesheet'
    document.head.append(link)
  }
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}&display=swap`
}

