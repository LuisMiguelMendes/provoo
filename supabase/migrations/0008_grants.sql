-- ════════════════════════════════════════════════════════════════
-- 0008 — Privilégios mínimos (tabelas, sequências, funções)
-- Estratégia "negar por padrão": remove TUDO dos papéis de API e concede só o
-- necessário. (REVOKE FROM PUBLIC sozinho não basta no Supabase: os default
-- privileges concedem EXECUTE/ACL diretamente a anon/authenticated/service_role.)
-- Idempotente: pode ser reaplicada.
-- ════════════════════════════════════════════════════════════════

-- ── Tabelas ─────────────────────────────────────────────────────
revoke all on all tables    in schema public from public, anon, authenticated, service_role;
revoke all on all sequences in schema public from public, anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

-- authenticated: operações SQL permitidas; a RLS decide QUAIS linhas.
grant select, insert, update, delete on
  public.stores, public.store_settings, public.store_themes, public.store_features,
  public.store_users, public.store_domains, public.categories, public.products,
  public.product_images, public.product_colors, public.product_variants, public.banners,
  public.announcements, public.coupons, public.store_links, public.access_points,
  public.subscriptions, public.admin_users
  to authenticated;
grant select, update, delete on public.feedbacks to authenticated;   -- INSERT só pela RPC pública
grant select on public.page_views, public.audit_logs to authenticated;

-- service_role: apenas servidor (ignora RLS por ser BYPASSRLS). Nunca no navegador.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

-- anon: nenhum acesso direto a tabelas.

-- ── Funções ─────────────────────────────────────────────────────
revoke execute on all functions in schema public from public, anon, authenticated, service_role;

-- Vitrine pública
grant execute on function public.get_public_store(text, text, text) to anon, authenticated;
grant execute on function public.track_page_view(uuid, text, text, text) to anon, authenticated;
grant execute on function public.submit_feedback(uuid, integer, text, text, text) to anon, authenticated;
grant execute on function public.validate_coupon(uuid, text, integer) to anon, authenticated;

-- Pre-request do PostgREST roda sob o papel do chamador (após impersonação).
grant execute on function public.enforce_rate_limit() to anon, authenticated, service_role;

-- Auxiliares usadas por RLS/Storage e CHECK: precisam de EXECUTE do papel que escreve.
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_perm(uuid, text) to authenticated;
grant execute on function public.is_store_owner(uuid) to authenticated;
grant execute on function public.can_manage_assets(text) to authenticated;
grant execute on function public.valid_permissions(jsonb) to authenticated, service_role;

-- RPCs autenticadas (cada corpo revalida o papel)
grant execute on function public.create_store(text, text, text, integer) to authenticated;
grant execute on function public.add_store_user(uuid, text, text, jsonb) to authenticated;
grant execute on function public.invite_staff(uuid, text, jsonb) to authenticated;
grant execute on function public.set_staff_permissions(uuid, uuid, jsonb) to authenticated;
grant execute on function public.set_staff_active(uuid, uuid, boolean) to authenticated;
grant execute on function public.remove_staff(uuid, uuid) to authenticated;
grant execute on function public.list_store_users(uuid) to authenticated;
grant execute on function public.replace_product_variants(uuid, jsonb) to authenticated;
grant execute on function public.list_audit_logs(uuid, integer) to authenticated;
grant execute on function public.store_metrics(uuid) to authenticated;
grant execute on function public.platform_metrics() to authenticated;

-- Funções de trigger (set_updated_at, prevent_store_id_change, audit_trigger,
-- protect_store_columns) ficam SEM EXECUTE para a API: triggers não precisam dele.
-- Obs.: set_updated_at e prevent_store_id_change são SECURITY INVOKER sem acesso a dados.

-- Storage: policies chamam can_manage_assets como "authenticated" (concedido acima).
