-- 0015 — Expande as fontes disponíveis para personalização das vitrines.
alter table public.store_themes drop constraint if exists store_themes_font_check;

alter table public.store_themes
  add constraint store_themes_font_check check (font in (
    'editorial', 'sans', 'serif',
    'archivo', 'inter', 'dm-sans', 'manrope', 'plus-jakarta-sans', 'montserrat', 'poppins',
    'roboto', 'open-sans', 'lato', 'nunito-sans', 'work-sans', 'rubik', 'urbanist', 'sora',
    'figtree', 'outfit', 'space-grotesk', 'oswald', 'barlow', 'mulish', 'cabin', 'raleway',
    'lexend', 'quicksand',
    'playfair-display', 'cormorant-garamond', 'dm-serif-display', 'lora', 'merriweather',
    'libre-baskerville', 'bodoni-moda', 'fraunces', 'instrument-serif', 'prata', 'crimson-pro',
    'eb-garamond', 'spectral', 'cinzel', 'alegreya', 'bitter', 'source-serif-4', 'newsreader',
    'jetbrains-mono', 'ibm-plex-mono', 'dm-mono', 'space-mono', 'roboto-mono', 'fira-code'
  ));
