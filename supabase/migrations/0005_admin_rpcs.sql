-- ════════════════════════════════════════════════════════════════
-- 0005 — RPCs administrativas e de gestão de equipe
--
-- Como Super Admin e service_role "atravessam" a RLS (explicação completa em
-- docs/SEGURANCA.md):
--   • Super Admin NÃO é um papel do Postgres. É um usuário comum do Supabase Auth
--     (role "authenticated") listado em admin_users. As políticas liberam o acesso
--     via is_super_admin(), que consulta o banco a cada operação.
--   • service_role É um papel do Postgres com BYPASSRLS: ignora toda RLS. Só pode
--     existir no servidor (Edge Functions/scripts); nunca no navegador.
--
-- Todas as RPCs abaixo derivam a identidade de auth.uid() e revalidam a
-- associação no banco; nenhum papel/permissão vindo do navegador é aceito.
-- ════════════════════════════════════════════════════════════════

-- ── Super Admin: criar loja com configuração padrão ─────────────
create or replace function public.create_store(
  p_name text, p_slug text, p_plan text default 'basic', p_price_cents integer default 0
) returns uuid
language plpgsql security definer set search_path = pg_catalog, public as $$
declare sid uuid;
begin
  if not public.is_super_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  insert into public.stores (name, slug) values (btrim(p_name), lower(btrim(p_slug))) returning id into sid;
  insert into public.store_settings (store_id) values (sid);
  insert into public.store_themes (store_id) values (sid);
  insert into public.store_features (store_id, feature_key, enabled)
    select sid, k, k <> 'custom_domain'
    from unnest(array['catalog','bag','coupons','banners','announcements','links','feedback','access_points','custom_domain']) as k;
  insert into public.subscriptions (store_id, plan, price_cents, status)
    values (sid, coalesce(nullif(btrim(p_plan), ''), 'basic'), greatest(coalesce(p_price_cents, 0), 0), 'trial');
  return sid;
end $$;

-- ── Super Admin: vincular usuário (proprietário ou funcionário) ──
create or replace function public.add_store_user(
  p_store_id uuid, p_email text, p_role text default 'admin', p_permissions jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare uid uuid; rid uuid;
begin
  if not public.is_super_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_role not in ('admin','staff') then raise exception 'Perfil inválido'; end if;
  if not public.valid_permissions(coalesce(p_permissions, '{}'::jsonb)) then raise exception 'Permissões inválidas'; end if;
  select id into uid from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
  if uid is null then
    raise exception 'Usuário não encontrado. Peça para a pessoa criar a conta na tela de login primeiro.';
  end if;
  insert into public.store_users (store_id, user_id, role, permissions, invited_by)
  values (p_store_id, uid, p_role, coalesce(p_permissions, '{}'::jsonb), auth.uid())
  on conflict (store_id, user_id)
  do update set role = excluded.role, permissions = excluded.permissions, active = true
  returning id into rid;
  return rid;
end $$;

-- ── Proprietário: gestão de funcionários ────────────────────────
-- Regras (todas no banco):
--  1. só o proprietário ativo da loja ativa (ou Super Admin) executa;
--  2. o alvo sempre vira/continua 'staff' — nunca 'admin';
--  3. ninguém altera a própria linha nem a de outro proprietário;
--  4. cada permissão concedida precisa ser uma que o chamador também possui;
--  5. mensagens de erro genéricas (não confirmam se um e-mail tem conta).
create or replace function public.invite_staff(
  p_store_id uuid, p_email text, p_permissions jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, auth as $$
declare uid uuid; rid uuid; perm text; existing public.store_users;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  p_permissions := coalesce(p_permissions, '{}'::jsonb);
  if not public.valid_permissions(p_permissions) then raise exception 'Permissões inválidas'; end if;
  for perm in select key from jsonb_each(p_permissions) where value = 'true'::jsonb loop
    if not public.has_perm(p_store_id, perm) then
      raise exception 'Você não pode conceder uma permissão que não possui' using errcode = '42501';
    end if;
  end loop;

  select id into uid from auth.users where lower(email) = lower(btrim(coalesce(p_email, ''))) limit 1;
  if uid is null or uid = auth.uid() then
    raise exception 'Não foi possível vincular este e-mail.';
  end if;
  select * into existing from public.store_users where store_id = p_store_id and user_id = uid;
  if existing.id is not null and existing.role = 'admin' then
    raise exception 'Não foi possível vincular este e-mail.';
  end if;

  insert into public.store_users (store_id, user_id, role, permissions, invited_by)
  values (p_store_id, uid, 'staff', p_permissions, auth.uid())
  on conflict (store_id, user_id)
  do update set permissions = excluded.permissions, active = true
  returning id into rid;
  return rid;
end $$;

create or replace function public.set_staff_permissions(
  p_store_id uuid, p_user_id uuid, p_permissions jsonb
) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare perm text; n integer;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'Você não pode alterar as próprias permissões' using errcode = '42501'; end if;
  if not public.valid_permissions(coalesce(p_permissions, '{}'::jsonb)) then raise exception 'Permissões inválidas'; end if;
  for perm in select key from jsonb_each(p_permissions) where value = 'true'::jsonb loop
    if not public.has_perm(p_store_id, perm) then
      raise exception 'Você não pode conceder uma permissão que não possui' using errcode = '42501';
    end if;
  end loop;
  update public.store_users set permissions = p_permissions
   where store_id = p_store_id and user_id = p_user_id and role = 'staff';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Funcionário não encontrado'; end if;
end $$;

create or replace function public.set_staff_active(p_store_id uuid, p_user_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare n integer;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'Você não pode alterar o próprio acesso' using errcode = '42501'; end if;
  update public.store_users set active = coalesce(p_active, false)
   where store_id = p_store_id and user_id = p_user_id and role = 'staff';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Funcionário não encontrado'; end if;
end $$;

create or replace function public.remove_staff(p_store_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare n integer;
begin
  if not public.is_store_owner(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if p_user_id = auth.uid() then raise exception 'Você não pode remover o próprio acesso' using errcode = '42501'; end if;
  delete from public.store_users where store_id = p_store_id and user_id = p_user_id and role = 'staff';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Funcionário não encontrado'; end if;
end $$;

create or replace function public.list_store_users(p_store_id uuid)
returns table (id uuid, user_id uuid, email text, role text, permissions jsonb, active boolean)
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if not public.is_store_owner(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
    select su.id, su.user_id, u.email::text, su.role, su.permissions, su.active
      from public.store_users su join auth.users u on u.id = su.user_id
     where su.store_id = p_store_id order by su.role, u.email;
end $$;

-- ── Catálogo: troca atômica de cores/tamanhos de um produto ─────
-- SECURITY INVOKER: roda com a identidade do chamador, portanto a RLS de
-- product_colors / product_variants (permissão 'catalog') é aplicada normalmente.
create or replace function public.replace_product_variants(p_product_id uuid, p_colors jsonb)
returns void
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare sid uuid; c jsonb; s jsonb; cid uuid; ci integer := 0; si integer;
begin
  select store_id into sid from public.products where id = p_product_id;
  if sid is null then raise exception 'Produto não encontrado' using errcode = '42501'; end if;
  if jsonb_typeof(p_colors) <> 'array' or jsonb_array_length(p_colors) > 30 then
    raise exception 'Lista de cores inválida';
  end if;
  delete from public.product_colors where product_id = p_product_id;
  for c in select * from jsonb_array_elements(p_colors) loop
    insert into public.product_colors (store_id, product_id, name, hex, hex2, position)
    values (sid, p_product_id, c->>'name', c->>'hex', nullif(c->>'hex2', ''), ci)
    returning id into cid;
    ci := ci + 1; si := 0;
    if jsonb_typeof(coalesce(c->'sizes', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(c->'sizes', '[]'::jsonb)) > 20 then
      raise exception 'Lista de tamanhos inválida';
    end if;
    for s in select * from jsonb_array_elements(coalesce(c->'sizes', '[]'::jsonb)) loop
      insert into public.product_variants (store_id, product_id, color_id, size, in_stock, position)
      values (sid, p_product_id, cid, s->>'size', coalesce((s->>'in_stock')::boolean, true), si);
      si := si + 1;
    end loop;
  end loop;
end $$;

-- ── Auditoria e métricas ────────────────────────────────────────
create or replace function public.list_audit_logs(p_store_id uuid default null, p_limit integer default 100)
returns table (id bigint, store_id uuid, actor_email text, action text, table_name text,
               record_id text, changes jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = pg_catalog, public, auth as $$
begin
  if not public.is_super_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
    select a.id, a.store_id, u.email::text, a.action, a.table_name, a.record_id, a.changes, a.created_at
      from public.audit_logs a left join auth.users u on u.id = a.actor_id
     where p_store_id is null or a.store_id = p_store_id
     order by a.created_at desc, a.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

create or replace function public.store_metrics(p_store_id uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare res jsonb;
begin
  if not public.is_member(p_store_id) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  res := jsonb_build_object(
    'products',   (select count(*) from public.products   where store_id = p_store_id),
    'categories', (select count(*) from public.categories where store_id = p_store_id));
  if public.has_perm(p_store_id, 'feedbacks') then
    res := res || jsonb_build_object(
      'feedbacks',        (select count(*) from public.feedbacks where store_id = p_store_id),
      'unread_feedbacks', (select count(*) from public.feedbacks where store_id = p_store_id and not is_read),
      'feedback_avg',     (select round(avg(rating)::numeric, 2) from public.feedbacks where store_id = p_store_id));
  end if;
  if public.has_perm(p_store_id, 'metrics') then
    res := res || jsonb_build_object(
      'views_7d',  (select count(*) from public.page_views where store_id = p_store_id and created_at > now() - interval '7 days'),
      'views_30d', (select count(*) from public.page_views where store_id = p_store_id and created_at > now() - interval '30 days'),
      'by_source', (select coalesce(jsonb_object_agg(source, n), '{}'::jsonb)
                      from (select source, count(*) n from public.page_views
                             where store_id = p_store_id and created_at > now() - interval '30 days'
                             group by source) x),
      'by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'views', n) order by d), '[]'::jsonb)
                   from (select (created_at at time zone 'America/Sao_Paulo')::date d, count(*) n
                           from public.page_views
                          where store_id = p_store_id and created_at > now() - interval '30 days'
                          group by 1) x));
  end if;
  return res;
end $$;

create or replace function public.platform_metrics() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_super_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return jsonb_build_object(
    'stores_total',    (select count(*) from public.stores),
    'stores_active',   (select count(*) from public.stores where status = 'active'),
    'stores_inactive', (select count(*) from public.stores where status = 'inactive'),
    'stores_archived', (select count(*) from public.stores where status = 'archived'),
    'views_7d',  (select count(*) from public.page_views where created_at > now() - interval '7 days'),
    'views_30d', (select count(*) from public.page_views where created_at > now() - interval '30 days'),
    'mrr_cents', (select coalesce(sum(s.price_cents), 0) from public.subscriptions s
                    join public.stores st on st.id = s.store_id
                   where s.status = 'active' and st.status <> 'archived'),
    'subs_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                         from (select status, count(*) n from public.subscriptions group by status) x),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'views', v) order by v desc), '[]'::jsonb)
              from (select st.id, st.name, count(pv.id) v
                      from public.stores st
                      left join public.page_views pv on pv.store_id = st.id and pv.created_at > now() - interval '30 days'
                     group by st.id, st.name order by v desc limit 5) t));
end $$;
