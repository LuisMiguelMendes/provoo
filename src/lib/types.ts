export type Status = 'active' | 'inactive' | 'archived'
export type PermKey = 'catalog' | 'info' | 'theme' | 'links' | 'access' | 'feedbacks' | 'coupons' | 'metrics'
export type Perms = Partial<Record<PermKey, boolean>>

export interface Store {
  id: string; slug: string; name: string; description: string | null
  logo_url: string | null; catalog_logo_url?: string | null; cover_url: string | null; favicon_url: string | null; status: Status
}
export interface Membership { store_id: string; role: 'admin' | 'staff'; permissions: Perms; active: boolean; stores: Store }

export interface StoreSettings {
  store_id: string; address: string | null; maps_url: string | null; whatsapp: string | null
  google_review_url: string | null; hours_text: string | null; hours_schedule: StoreHoursSchedule | null; shipping_note: string | null
  exchange_policy: string | null; accepts_pickup: boolean; accepts_delivery: boolean; currency: string
}
export type StoreHoursDay = { open: string; close: string; closed: boolean }
export type StoreHoursSchedule = Partial<Record<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday', StoreHoursDay>>
export interface StoreTheme {
  primary_color: string; background_color: string; text_color: string; accent_color: string
  sale_color: string; header_color: string; font: string; radius: 'none' | 'sm' | 'md' | 'lg'
}

// Formato devolvido por get_public_store (lista explícita de campos públicos)
export interface PublicSize { size: string; in_stock: boolean }
export interface PublicColor { id: string; name: string; hex: string; hex2: string | null; sizes: PublicSize[] }
export interface PublicProduct {
  id: string; category_id: string | null; sku: string | null; name: string
  description: string | null; composition: string | null; care: string | null
  price_cents: number; promo_price_cents: number | null; promo_ends_at?: string | null; badge: string | null
  is_new: boolean; is_featured: boolean; images: string[]; colors: PublicColor[]
}
export interface PublicBanner {
  id: string; label: string | null; title: string; subtitle: string | null
  image_url: string | null; image_as_background?: boolean; link_url: string | null; bg_color: string; fg_color: string
}
export interface PublicLink { id: string; kind: string; label: string; url: string }
export interface PublicStore {
  store: { id: string; slug: string; name: string; description: string | null; logo_url: string | null; catalog_logo_url?: string | null; cover_url: string | null; favicon_url: string | null }
  settings: Omit<StoreSettings, 'store_id'> | null
  theme: StoreTheme | null
  features: Record<string, boolean>
  announcements: string[]
  banners: PublicBanner[]
  links: PublicLink[]
  categories: { id: string; name: string }[]
  products: PublicProduct[]
  access_point: { label: string; target: 'home' | 'catalog' | 'promo' } | null
}
