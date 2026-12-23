-- ════════════════════════════════════════════════════════════════
-- 0004 — RPCs públicas (visitantes anônimos)
-- A vitrine NUNCA lê tabelas: chama estas funções, que devolvem uma LISTA
-- EXPLÍCITA de campos públicos de uma loja ATIVA. Nada de to_jsonb(linha).
-- Dados privados (assinatura, usuários, feedbacks, cupons, logs) não aparecem.
--
-- SECURITY DEFINER é necessário porque anon não tem acesso às tabelas. Todas:
-- fixam search_path, validam entrada e filtram por loja ativa + funcionalidade ligada.
-- ATENÇÃO: submit_feedback, track_page_view e validate_coupon são VOLÁTEIS de
-- propósito. PostgREST só aceita GET para funções STABLE; mantê-las voláteis
-- obriga POST, que é o caminho vigiado pelo rate limit (0007).
-- ════════════════════════════════════════════════════════════════

create or replace function public.get_public_store(
  p_host text default null, p_slug text default null, p_token text default null
) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare
  s public.stores; ap public.access_points; feats jsonb; cat_on boolean;
begin
  if p_host is not null and char_length(p_host) between 3 and 253 then
    select st.* into s from public.stores st
      join public.store_domains d on d.store_id = st.id
     where d.domain = lower(p_host) and d.status = 'active' and st.status = 'active' limit 1;
  end if;
  if s.id is null and p_slug is not null and char_length(p_slug) <= 60 then
    select * into s from public.stores where slug = lower(p_slug) and status = 'active';
  end if;
  if s.id is null then return null; end if;

  select coalesce(jsonb_object_agg(feature_key, enabled), '{}'::jsonb) into feats
    from public.store_features where store_id = s.id;
  cat_on := coalesce((feats ->> 'catalog')::boolean, false);

  if p_token is not null and char_length(p_token) <= 64 then
    select * into ap from public.access_points
     where token = p_token and store_id = s.id and is_active;
  end if;

  return jsonb_build_object(
    'store', jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name,
               'description', s.description, 'logo_url', s.logo_url, 'cover_url', s.cover_url, 'favicon_url', s.favicon_url),
    'settings', (select jsonb_build_object(
                   'address', x.address, 'maps_url', x.maps_url, 'whatsapp', x.whatsapp,
                   'google_review_url', x.google_review_url, 'hours_text', x.hours_text, 'hours_schedule', x.hours_schedule,
                   'shipping_note', x.shipping_note, 'exchange_policy', x.exchange_policy,
                   'accepts_pickup', x.accepts_pickup, 'accepts_delivery', x.accepts_delivery,
                   'currency', x.currency)
                 from public.store_settings x where x.store_id = s.id),
    'theme', (select jsonb_build_object(
                'primary_color', t.primary_color, 'background_color', t.background_color,
                'text_color', t.text_color, 'accent_color', t.accent_color,
                'sale_color', t.sale_color, 'font', t.font, 'radius', t.radius)
              from public.store_themes t where t.store_id = s.id),
    'features', feats,
    'announcements', case when coalesce((feats ->> 'announcements')::boolean, false) then
      coalesce((select jsonb_agg(a.text order by a.position)
                  from public.announcements a where a.store_id = s.id and a.is_active), '[]'::jsonb)
      else '[]'::jsonb end,
    'banners', case when coalesce((feats ->> 'banners')::boolean, false) then
      coalesce((select jsonb_agg(jsonb_build_object(
                  'id', b.id, 'label', b.label, 'title', b.title, 'subtitle', b.subtitle,
                  'image_url', b.image_url, 'link_url', b.link_url,
                  'bg_color', b.bg_color, 'fg_color', b.fg_color) order by b.position)
                  from public.banners b where b.store_id = s.id and b.is_active), '[]'::jsonb)
      else '[]'::jsonb end,
    'links', case when coalesce((feats ->> 'links')::boolean, false) then
      coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'label', l.label, 'url', l.url) order by l.position)
                  from public.store_links l where l.store_id = s.id and l.is_active), '[]'::jsonb)
      else '[]'::jsonb end,
    'categories', case when cat_on then
      coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.position)
                  from public.categories c where c.store_id = s.id and c.is_active), '[]'::jsonb)
      else '[]'::jsonb end,
    'products', case when cat_on then
      coalesce((select jsonb_agg(jsonb_build_object(
          'id', p.id, 'category_id', p.category_id, 'sku', p.sku, 'name', p.name,
          'description', p.description, 'composition', p.composition, 'care', p.care,
          'price_cents', p.price_cents, 'promo_price_cents', p.promo_price_cents, 'promo_ends_at', p.promo_ends_at,
          'badge', p.badge, 'is_new', p.is_new, 'is_featured', p.is_featured,
          'images', (select coalesce(jsonb_agg(i.url order by i.position), '[]'::jsonb)
                       from public.product_images i where i.product_id = p.id and i.store_id = s.id),
          'colors', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', pc.id, 'name', pc.name, 'hex', pc.hex, 'hex2', pc.hex2,
                        'sizes', (select coalesce(jsonb_agg(jsonb_build_object('size', v.size, 'in_stock', v.in_stock) order by v.position), '[]'::jsonb)
                                    from public.product_variants v where v.color_id = pc.id)
                      ) order by pc.position), '[]'::jsonb)
                      from public.product_colors pc where pc.product_id = p.id and pc.store_id = s.id)
        ) order by p.position)
        from public.products p
       where p.store_id = s.id and p.is_active
         and (p.category_id is null or exists (
               select 1 from public.categories c2 where c2.id = p.category_id and c2.is_active))
      ), '[]'::jsonb)
      else '[]'::jsonb end,
    'access_point', case when ap.id is not null
                         then jsonb_build_object('label', ap.label, 'target', ap.target) else null end
  );
end $$;

-- Cupom: devolve só {valid, percent}. Nunca lista cupons; resposta idêntica
-- para código inexistente, expirado ou de outra loja (não permite "descobrir" códigos).
create or replace function public.validate_coupon(
  p_store_id uuid, p_code text, p_subtotal_cents integer default 0
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare c public.coupons; v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if p_store_id is null or v_code !~ '^[A-Z0-9_-]{3,24}$' then
    return jsonb_build_object('valid', false);
  end if;
  select cp.* into c from public.coupons cp
    join public.stores st on st.id = cp.store_id
   where cp.store_id = p_store_id and cp.code = v_code and cp.is_active and st.status = 'active'
     and coalesce((select enabled from public.store_features f
                    where f.store_id = cp.store_id and f.feature_key = 'coupons'), false)
     and (cp.starts_at is null or cp.starts_at <= now())
     and (cp.ends_at   is null or cp.ends_at   >  now())
     and cp.min_order_cents <= greatest(coalesce(p_subtotal_cents, 0), 0);
  if c.id is null then return jsonb_build_object('valid', false); end if;
  return jsonb_build_object('valid', true, 'code', c.code, 'percent', c.percent);
end $$;

create or replace function public.track_page_view(
  p_store_id uuid, p_token text default null, p_path text default null, p_source text default 'direct'
) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare apid uuid; src text := case when p_source in ('qr','nfc') then p_source else 'direct' end;
begin
  if not exists (select 1 from public.stores where id = p_store_id and status = 'active') then return; end if;
  if p_token is not null and char_length(p_token) <= 64 then
    select a.id into apid from public.access_points a
     where a.token = p_token and a.store_id = p_store_id and a.is_active;
  end if;
  insert into public.page_views (store_id, access_point_id, path, source)
  values (p_store_id, apid, left(p_path, 200), src);
end $$;

create or replace function public.submit_feedback(
  p_store_id uuid, p_rating integer, p_comment text default null,
  p_contact text default null, p_token text default null
) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare apid uuid;
begin
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Nota inválida'; end if;
  if char_length(coalesce(p_comment, '')) > 1000 then raise exception 'Comentário muito longo'; end if;
  if char_length(coalesce(p_contact, '')) > 160 then raise exception 'Contato muito longo'; end if;
  if not exists (select 1 from public.stores where id = p_store_id and status = 'active') then
    raise exception 'Loja indisponível';
  end if;
  if not coalesce((select enabled from public.store_features
                    where store_id = p_store_id and feature_key = 'feedback'), false) then
    raise exception 'Feedback desativado para esta loja';
  end if;
  -- teto global por loja (anti-flood). O teto por IP fica no pre-request (0007).
  if (select count(*) from public.feedbacks
       where store_id = p_store_id and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitos envios recentes. Tente novamente em alguns minutos.';
  end if;
  if p_token is not null and char_length(p_token) <= 64 then
    select a.id into apid from public.access_points a
     where a.token = p_token and a.store_id = p_store_id and a.is_active;
  end if;
  insert into public.feedbacks (store_id, access_point_id, rating, comment, contact)
  values (p_store_id, apid, p_rating, nullif(btrim(p_comment), ''), nullif(btrim(p_contact), ''));
end $$;
