-- ════════════════════════════════════════════════════════════════
-- 0001 — Schema multi-tenant para lojas de roupa
-- Toda tabela de negócio tem store_id. A integridade entre tenants é garantida
-- por FKs compostas (id, store_id): um produto de A nunca referencia categoria,
-- cor ou imagem de B, mesmo que alguém tente gravar isso diretamente.
-- ════════════════════════════════════════════════════════════════

create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin new.updated_at = pg_catalog.now(); return new; end $$;

-- Chaves de permissão aceitas para funcionários. Qualquer outra chave é rejeitada
-- pelo banco (evita "permissões fantasma" gravadas pelo navegador).
create or replace function public.valid_permissions(p jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select p is not null and jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where e.key <> all (array['catalog','info','theme','links','access','feedbacks','coupons','metrics'])
        or jsonb_typeof(e.value) <> 'boolean')
$$;

-- ── Lojas ───────────────────────────────────────────────────────
create table public.stores (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique
              check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}[a-z0-9]$')
              check (slug not in ('www','app','admin','api','painel','login','loja','assets','static')),
  name        text not null check (char_length(name) between 2 and 120),
  description text check (char_length(description) <= 1000),
  logo_url    text check (logo_url  is null or (logo_url  ~* '^https?://' and char_length(logo_url)  <= 600)),
  cover_url   text check (cover_url is null or (cover_url ~* '^https?://' and char_length(cover_url) <= 600)),
    favicon_url text check (favicon_url is null or (favicon_url ~* '^https?://' and char_length(favicon_url) <= 600)),
  status      text not null default 'active' check (status in ('active','inactive','archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_stores_updated before update on public.stores
  for each row execute function public.set_updated_at();
create index stores_status_idx on public.stores (status);

create table public.store_settings (
  store_id          uuid primary key references public.stores(id) on delete cascade,
  address           text check (char_length(address) <= 300),
  maps_url          text check (maps_url is null or (maps_url ~* '^https?://' and char_length(maps_url) <= 500)),
  whatsapp          text check (whatsapp is null or whatsapp ~ '^[0-9]{10,15}$'),
  google_review_url text check (google_review_url is null or (google_review_url ~* '^https?://' and char_length(google_review_url) <= 500)),
  hours_text        text check (char_length(hours_text) <= 500),
  hours_schedule    jsonb check (hours_schedule is null or (jsonb_typeof(hours_schedule) = 'object' and pg_column_size(hours_schedule) <= 4096)),
  shipping_note     text check (char_length(shipping_note) <= 300),
  exchange_policy   text check (char_length(exchange_policy) <= 600),
  accepts_pickup    boolean not null default true,
  accepts_delivery  boolean not null default true,
  currency          text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  updated_at        timestamptz not null default now()
);
create trigger trg_settings_updated before update on public.store_settings
  for each row execute function public.set_updated_at();

create table public.store_themes (
  store_id         uuid primary key references public.stores(id) on delete cascade,
  primary_color    text not null default '#0c0c0e' check (primary_color    ~* '^#[0-9a-f]{6}$'),
  background_color text not null default '#f2f2ef' check (background_color ~* '^#[0-9a-f]{6}$'),
  text_color       text not null default '#0c0c0e' check (text_color       ~* '^#[0-9a-f]{6}$'),
  accent_color     text not null default '#2438e8' check (accent_color     ~* '^#[0-9a-f]{6}$'),
  sale_color       text not null default '#d92d20' check (sale_color       ~* '^#[0-9a-f]{6}$'),
  font             text not null default 'editorial' check (font in ('editorial','sans','serif')),
  radius           text not null default 'lg' check (radius in ('none','sm','md','lg')),
  updated_at       timestamptz not null default now()
);
create trigger trg_themes_updated before update on public.store_themes
  for each row execute function public.set_updated_at();

create table public.store_features (
  store_id    uuid not null references public.stores(id) on delete cascade,
  feature_key text not null check (feature_key in
    ('catalog','bag','coupons','banners','announcements','links','feedback','access_points','custom_domain')),
  enabled     boolean not null default true,
  primary key (store_id, feature_key)
);

-- ── Usuários e permissões ───────────────────────────────────────
create table public.admin_users (            -- Super Admin da plataforma
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.store_users (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'staff' check (role in ('admin','staff')),   -- admin = proprietário
  permissions jsonb not null default '{}'::jsonb check (public.valid_permissions(permissions)),
  active      boolean not null default true,
  invited_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (store_id, user_id)
);
create index store_users_user_idx on public.store_users (user_id);

create table public.store_domains (
  id                uuid primary key default gen_random_uuid(),
  store_id          uuid not null references public.stores(id) on delete cascade,
  domain            text not null unique
                    check (domain = lower(domain))
                    check (domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$'),
  status            text not null default 'pending'
                    check (status in ('pending','awaiting_dns','verifying','ssl_pending','active','error')),
  is_primary        boolean not null default false,
  error_message     text check (char_length(error_message) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create trigger trg_domains_updated before update on public.store_domains
  for each row execute function public.set_updated_at();
create index store_domains_store_idx on public.store_domains (store_id);
create unique index store_domains_one_primary on public.store_domains (store_id) where is_primary;

-- ── Catálogo ────────────────────────────────────────────────────
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (id, store_id)
);
create index categories_store_idx on public.categories (store_id, position);

create table public.products (
  id                uuid primary key default gen_random_uuid(),
  store_id          uuid not null references public.stores(id) on delete cascade,
  category_id       uuid,
  sku               text check (char_length(sku) <= 40),
  name              text not null check (char_length(name) between 1 and 120),
  description       text check (char_length(description) <= 1000),
  composition       text check (char_length(composition) <= 400),   -- "100% algodão…"
  care              text check (char_length(care) <= 400),          -- instruções de lavagem
  price_cents       integer not null check (price_cents >= 0 and price_cents <= 100000000),
  promo_price_cents integer check (promo_price_cents is null or (promo_price_cents >= 0 and promo_price_cents < price_cents)),
  promo_ends_at     timestamptz,
  badge             text check (char_length(badge) <= 24),
  is_new            boolean not null default false,
  is_featured       boolean not null default false,
  is_active         boolean not null default true,                  -- false = rascunho, não aparece na vitrine
  position          integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, store_id),
  foreign key (category_id, store_id) references public.categories (id, store_id)
    on delete set null (category_id)
);
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();
create index products_store_idx on public.products (store_id, category_id, position);

create table public.product_images (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null,
  product_id uuid not null,
  url        text not null check (url ~* '^https?://' and char_length(url) <= 600),
  position   integer not null default 0,
  foreign key (product_id, store_id) references public.products (id, store_id) on delete cascade
);
create index product_images_product_idx on public.product_images (product_id, position);

create table public.product_colors (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null,
  product_id uuid not null,
  name       text not null check (char_length(name) between 1 and 40),
  hex        text not null check (hex ~* '^#[0-9a-f]{6}$'),
  hex2       text check (hex2 is null or hex2 ~* '^#[0-9a-f]{6}$'),  -- 2ª cor (listrado/bicolor)
  position   integer not null default 0,
  foreign key (product_id, store_id) references public.products (id, store_id) on delete cascade,
  unique (id, product_id, store_id)
);
create index product_colors_product_idx on public.product_colors (product_id, position);

create table public.product_variants (       -- cor × tamanho com disponibilidade
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null,
  product_id uuid not null,
  color_id   uuid not null,
  size       text not null check (char_length(size) between 1 and 8),
  in_stock   boolean not null default true,
  position   integer not null default 0,
  foreign key (color_id, product_id, store_id)
    references public.product_colors (id, product_id, store_id) on delete cascade,
  unique (color_id, size)
);
create index product_variants_product_idx on public.product_variants (product_id);

-- ── Vitrine: banners, avisos, cupons, links ─────────────────────
create table public.banners (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores(id) on delete cascade,
  label      text check (char_length(label) <= 40),
  title      text not null check (char_length(title) between 1 and 80),
  subtitle   text check (char_length(subtitle) <= 160),
  image_url  text check (image_url is null or (image_url ~* '^https?://' and char_length(image_url) <= 600)),
  link_url   text check (link_url  is null or (link_url  ~* '^https?://' and char_length(link_url)  <= 500)),
  bg_color   text not null default '#2438e8' check (bg_color ~* '^#[0-9a-f]{6}$'),
  fg_color   text not null default '#ffffff' check (fg_color ~* '^#[0-9a-f]{6}$'),
  position   integer not null default 0,
  is_active  boolean not null default true
);
create index banners_store_idx on public.banners (store_id, position);

create table public.announcements (
  id        uuid primary key default gen_random_uuid(),
  store_id  uuid not null references public.stores(id) on delete cascade,
  text      text not null check (char_length(text) between 1 and 120),
  position  integer not null default 0,
  is_active boolean not null default true
);
create index announcements_store_idx on public.announcements (store_id, position);

create table public.coupons (
  id                uuid primary key default gen_random_uuid(),
  store_id          uuid not null references public.stores(id) on delete cascade,
  code              text not null check (code ~ '^[A-Z0-9_-]{3,24}$'),
  percent           smallint not null check (percent between 1 and 90),
  min_order_cents   integer not null default 0 check (min_order_cents >= 0),
  starts_at         timestamptz,
  ends_at           timestamptz,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  unique (store_id, code),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table public.store_links (
  id        uuid primary key default gen_random_uuid(),
  store_id  uuid not null references public.stores(id) on delete cascade,
  kind      text not null default 'custom'
            check (kind in ('instagram','whatsapp','tiktok','website','maps','google_review','facebook','youtube','pinterest','custom')),
  label     text not null check (char_length(label) between 1 and 60),
  url       text not null check (url ~* '^https?://' and char_length(url) <= 500),
  position  integer not null default 0,
  is_active boolean not null default true
);
create index store_links_store_idx on public.store_links (store_id, position);

-- ── Pontos de acesso (placas de acrílico com QR Code / NFC) ─────
-- Token aleatório de 122 bits: impossível de adivinhar ou incrementar.
create table public.access_points (
  id        uuid primary key default gen_random_uuid(),
  store_id  uuid not null references public.stores(id) on delete cascade,
  label     text not null check (char_length(label) between 1 and 60),   -- "Vitrine", "Provador 2", "Caixa"
  token     text not null unique default replace(gen_random_uuid()::text, '-', ''),
  target    text not null default 'home' check (target in ('home','catalog','promo')),
  nfc_uid   text check (nfc_uid is null or char_length(nfc_uid) <= 64),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, store_id)
);
create index access_points_store_idx on public.access_points (store_id);

-- ── Feedback e métricas ─────────────────────────────────────────
create table public.feedbacks (
  id              uuid primary key default gen_random_uuid(),
  store_id        uuid not null references public.stores(id) on delete cascade,
  access_point_id uuid,
  rating          smallint not null check (rating between 1 and 5),
  comment         text check (char_length(comment) <= 1000),
  contact         text check (char_length(contact) <= 160),
  is_read         boolean not null default false,
  created_at      timestamptz not null default now(),
  foreign key (access_point_id, store_id) references public.access_points (id, store_id) on delete set null (access_point_id)
);
create index feedbacks_store_idx on public.feedbacks (store_id, created_at desc);

create table public.page_views (
  id              bigint generated always as identity primary key,
  store_id        uuid not null references public.stores(id) on delete cascade,
  access_point_id uuid,
  path            text check (char_length(path) <= 200),
  source          text not null default 'direct' check (source in ('direct','qr','nfc')),
  created_at      timestamptz not null default now()
);
create index page_views_store_idx on public.page_views (store_id, created_at desc);
create index page_views_created_idx on public.page_views (created_at desc);

-- ── Assinaturas e auditoria (privadas) ──────────────────────────
create table public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null unique references public.stores(id) on delete cascade,
  plan          text not null default 'basic' check (char_length(plan) between 1 and 40),
  price_cents   integer not null default 0 check (price_cents >= 0),
  status        text not null default 'trial' check (status in ('trial','active','past_due','canceled')),
  billing_day   smallint check (billing_day between 1 and 28),
  next_due_date date,
  notes         text check (char_length(notes) <= 1000),
  updated_at    timestamptz not null default now()
);
create trigger trg_subs_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

create table public.audit_logs (
  id         bigint generated always as identity primary key,
  store_id   uuid,                       -- sem FK: o histórico sobrevive à exclusão da loja
  actor_id   uuid,
  action     text not null,
  table_name text not null,
  record_id  text,
  changes    jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_store_idx on public.audit_logs (store_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ── Triggers ────────────────────────────────────────────────────
-- (1) store_id é imutável em toda tabela de tenant: mesmo um usuário com
--     permissão nas lojas A e B não consegue "mover" uma linha entre elas.
create or replace function public.prevent_store_id_change() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.store_id is distinct from old.store_id then
    raise exception 'store_id é imutável' using errcode = '42501';
  end if;
  return new;
end $$;

-- (2) auditoria
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare rec jsonb; sid uuid;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  sid := case when tg_table_name = 'stores' then (rec->>'id')::uuid
              else nullif(rec->>'store_id','')::uuid end;
  insert into public.audit_logs (store_id, actor_id, action, table_name, record_id, changes)
  values (sid, auth.uid(), tg_op, tg_table_name,
          coalesce(rec->>'id', rec->>'store_id', rec->>'user_id'),
          case when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', rec) else rec end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'store_settings','store_themes','store_features','store_users','store_domains','categories',
    'products','product_images','product_colors','product_variants','banners','announcements',
    'coupons','store_links','access_points','subscriptions'
  ] loop
    execute format('create trigger trg_nochange_store before update on public.%I
                      for each row execute function public.prevent_store_id_change()', t);
  end loop;
  foreach t in array array[
    'stores','store_settings','store_themes','store_features','store_users','store_domains',
    'categories','products','banners','announcements','coupons','store_links',
    'access_points','subscriptions','admin_users'
  ] loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$I
                      for each row execute function public.audit_trigger()', t);
  end loop;
end $$;
