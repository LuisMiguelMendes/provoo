-- ════════════════════════════════════════════════════════════════
-- 0003 — Row Level Security
-- • "anon" não recebe NENHUM acesso direto a tabelas (a vitrine usa RPCs).
-- • "authenticated" só enxerga/altera linhas da(s) própria(s) loja(s), e só nas
--   áreas para as quais tem permissão. Todo INSERT/UPDATE valida o tenant no
--   WITH CHECK, e store_id é imutável (trigger 0001).
-- • Políticas separadas para SELECT / INSERT / UPDATE / DELETE.
-- ════════════════════════════════════════════════════════════════

do $$
declare t text;
begin
  foreach t in array array[
    'stores','store_settings','store_themes','store_features','admin_users','store_users',
    'store_domains','categories','products','product_images','product_colors','product_variants',
    'banners','announcements','coupons','store_links','access_points','feedbacks','page_views',
    'subscriptions','audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Cria as 4 políticas de uma tabela de tenant.
--   read_expr / write_expr: expressões SQL sobre store_id
create or replace function pg_temp.tenant_policies(tbl text, read_expr text, write_expr text) returns void
language plpgsql as $$
begin
  execute format('create policy %I on public.%I for select to authenticated using (%s)', tbl||'_select', tbl, read_expr);
  execute format('create policy %I on public.%I for insert to authenticated with check (%s)', tbl||'_insert', tbl, write_expr);
  execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', tbl||'_update', tbl, write_expr, write_expr);
  execute format('create policy %I on public.%I for delete to authenticated using (%s)', tbl||'_delete', tbl, write_expr);
end $$;

-- ── Lojas ───────────────────────────────────────────────────────
create policy stores_select on public.stores for select to authenticated
  using (public.is_member(id));
create policy stores_insert on public.stores for insert to authenticated
  with check (public.is_super_admin());
create policy stores_update on public.stores for update to authenticated
  using (public.has_perm(id, 'info') or public.has_perm(id, 'theme'))
  with check (public.has_perm(id, 'info') or public.has_perm(id, 'theme'));
create policy stores_delete on public.stores for delete to authenticated
  using (public.is_super_admin());

-- ── Identidade, informações, catálogo, vitrine ──────────────────
select pg_temp.tenant_policies('store_settings', 'public.is_member(store_id)', $$public.has_perm(store_id, 'info')$$);
select pg_temp.tenant_policies('store_themes',   'public.is_member(store_id)', $$public.has_perm(store_id, 'theme')$$);
select pg_temp.tenant_policies('categories',     'public.is_member(store_id)', $$public.has_perm(store_id, 'catalog')$$);
select pg_temp.tenant_policies('products',       'public.is_member(store_id)', $$public.has_perm(store_id, 'catalog')$$);
select pg_temp.tenant_policies('product_images', 'public.is_member(store_id)', $$public.has_perm(store_id, 'catalog')$$);
select pg_temp.tenant_policies('product_colors', 'public.is_member(store_id)', $$public.has_perm(store_id, 'catalog')$$);
select pg_temp.tenant_policies('product_variants','public.is_member(store_id)', $$public.has_perm(store_id, 'catalog')$$);
select pg_temp.tenant_policies('banners',        'public.is_member(store_id)', $$public.has_perm(store_id, 'theme')$$);
select pg_temp.tenant_policies('announcements',  'public.is_member(store_id)', $$public.has_perm(store_id, 'theme')$$);
select pg_temp.tenant_policies('store_links',    'public.is_member(store_id)', $$public.has_perm(store_id, 'links')$$);

-- Cupons e pontos de acesso: nem a LEITURA é aberta a todo membro.
select pg_temp.tenant_policies('coupons',       $$public.has_perm(store_id, 'coupons')$$, $$public.has_perm(store_id, 'coupons')$$);
select pg_temp.tenant_policies('access_points', $$public.has_perm(store_id, 'access')$$,  $$public.has_perm(store_id, 'access')$$);

-- ── Funcionalidades, domínios, assinaturas: só o Super Admin escreve ──
select pg_temp.tenant_policies('store_features', 'public.is_member(store_id)', 'public.is_super_admin()');
select pg_temp.tenant_policies('store_domains',  'public.is_member(store_id)', 'public.is_super_admin()');
select pg_temp.tenant_policies('subscriptions',  'public.is_super_admin()',    'public.is_super_admin()');

-- ── Usuários: o próprio usuário vê a sua linha; escrita só Super Admin ──
-- (O proprietário gere funcionários por RPC — 0005 — que valida regra por regra.)
create policy admin_users_select on public.admin_users for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
create policy admin_users_insert on public.admin_users for insert to authenticated
  with check (public.is_super_admin());
create policy admin_users_delete on public.admin_users for delete to authenticated
  using (public.is_super_admin());

create policy store_users_select on public.store_users for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());
create policy store_users_insert on public.store_users for insert to authenticated
  with check (public.is_super_admin());
create policy store_users_update on public.store_users for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy store_users_delete on public.store_users for delete to authenticated
  using (public.is_super_admin());

-- ── Feedbacks (INSERT somente pela RPC pública), métricas, auditoria ──
create policy feedbacks_select on public.feedbacks for select to authenticated
  using (public.has_perm(store_id, 'feedbacks'));
create policy feedbacks_update on public.feedbacks for update to authenticated
  using (public.has_perm(store_id, 'feedbacks')) with check (public.has_perm(store_id, 'feedbacks'));
create policy feedbacks_delete on public.feedbacks for delete to authenticated
  using (public.has_perm(store_id, 'feedbacks'));

create policy page_views_select on public.page_views for select to authenticated
  using (public.has_perm(store_id, 'metrics'));

create policy audit_select on public.audit_logs for select to authenticated
  using (public.is_super_admin());
