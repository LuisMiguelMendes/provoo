-- Testes de isolamento multi-tenant, permissões, RPCs, Storage e rate limit.
-- Roda em Postgres local descartável (scripts/test-db.sh). Cada verificação grava
-- uma linha na matriz: cenário, ator, operação, esperado, observado, status.
-- Um 200/ausência de erro NÃO conta como aprovação: conferimos linhas afetadas/retornadas
-- e, nos casos de negação, que o estado original permaneceu intacto.
\set ON_ERROR_STOP on
\set QUIET on
\pset format unaligned
\pset tuples_only on
set client_min_messages = warning;

begin;
create schema t;
grant usage on schema t to public;
create table t.results (n serial, scenario text, actor text, op text, expected text, observed text, ok boolean);
grant all on t.results to public;
grant usage on sequence t.results_n_seq to public;

-- ator corrente: define papel do Postgres + claim do JWT
create function t.as_user(p_role text, p_uid uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  if p_role <> 'postgres' then execute format('set local role %I', p_role); end if;
end $$;

create function t.rec(p_sc text, p_actor text, p_op text, p_exp text, p_obs text) returns void
language plpgsql as $$
begin insert into t.results (scenario, actor, op, expected, observed, ok) values (p_sc, p_actor, p_op, p_exp, p_obs, coalesce(p_exp = p_obs, false)); end $$;

-- nº de linhas visíveis de um SELECT
create function t.expect_rows(p_sc text, p_actor text, p_op text, p_stmt text, p_exp bigint) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute 'select count(*) from (' || p_stmt || ') x' into n;
  exception when others then perform t.rec(p_sc, p_actor, p_op, p_exp::text || ' linhas', 'erro: ' || sqlstate); return; end;
  perform t.rec(p_sc, p_actor, p_op, p_exp::text || ' linhas', n::text || ' linhas');
end $$;

-- DML que deve afetar exatamente N linhas (0 = silenciosamente filtrado pela RLS)
create function t.expect_affected(p_sc text, p_actor text, p_op text, p_stmt text, p_exp bigint) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute p_stmt; get diagnostics n = row_count;
  exception when others then perform t.rec(p_sc, p_actor, p_op, p_exp::text || ' afetadas', 'erro: ' || sqlstate); return; end;
  perform t.rec(p_sc, p_actor, p_op, p_exp::text || ' afetadas', n::text || ' afetadas');
end $$;

-- a operação deve ser NEGADA com erro (RLS/privilégio/trigger/check)
create function t.expect_denied(p_sc text, p_actor text, p_op text, p_stmt text) returns void language plpgsql as $$
begin
  begin execute p_stmt;
  exception when others then perform t.rec(p_sc, p_actor, p_op, 'negado', 'negado'); return; end;
  perform t.rec(p_sc, p_actor, p_op, 'negado', 'PERMITIDO (falha)');
end $$;

-- a operação deve ser PERMITIDA (sem erro)
create function t.expect_allowed(p_sc text, p_actor text, p_op text, p_stmt text) returns void language plpgsql as $$
begin
  begin execute p_stmt;
  exception when others then perform t.rec(p_sc, p_actor, p_op, 'permitido', 'erro: ' || sqlstate || ' ' || sqlerrm); return; end;
  perform t.rec(p_sc, p_actor, p_op, 'permitido', 'permitido');
end $$;

-- valor escalar esperado
create function t.expect_val(p_sc text, p_actor text, p_op text, p_stmt text, p_exp text) returns void language plpgsql as $$
declare v text;
begin
  begin execute p_stmt into v;
  exception when others then perform t.rec(p_sc, p_actor, p_op, p_exp, 'erro: ' || sqlstate || ' ' || sqlerrm); return; end;
  perform t.rec(p_sc, p_actor, p_op, p_exp, coalesce(v, 'NULL'));
end $$;
grant execute on all functions in schema t to public;

-- ═════════ Fixtures (como superusuário) ═════════
\o /dev/null
select t.as_user('postgres', null);
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a001', 'super@x.com'),
  ('00000000-0000-0000-0000-00000000a002', 'ownerA@x.com'),
  ('00000000-0000-0000-0000-00000000a003', 'staffA@x.com'),   -- funcionário de A: só 'catalog'
  ('00000000-0000-0000-0000-00000000b002', 'ownerB@x.com'),
  ('00000000-0000-0000-0000-00000000c001', 'nobody@x.com'),   -- sem vínculo
  ('00000000-0000-0000-0000-00000000d002', 'ownerC@x.com'),   -- loja inativa
  ('00000000-0000-0000-0000-00000000a004', 'newstaff@x.com'), -- será convidado
  ('00000000-0000-0000-0000-00000000a005', 'staffA2@x.com');  -- funcionário de A: 'feedbacks' + 'coupons'
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-00000000a001');

-- usa a própria RPC como Super Admin para criar as lojas
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a001');
select set_config('t.A', public.create_store('Loja A', 'loja-a', 'pro', 9900)::text, false);
select set_config('t.B', public.create_store('Loja B', 'loja-b', 'basic', 4900)::text, false);
select set_config('t.C', public.create_store('Loja C', 'loja-c', 'basic', 0)::text, false);
select public.add_store_user(current_setting('t.A')::uuid, 'ownerA@x.com', 'admin');
select public.add_store_user(current_setting('t.A')::uuid, 'staffA@x.com', 'staff', '{"catalog":true}');
select public.add_store_user(current_setting('t.A')::uuid, 'staffA2@x.com', 'staff', '{"feedbacks":true,"coupons":true}');
select public.add_store_user(current_setting('t.B')::uuid, 'ownerB@x.com', 'admin');
select public.add_store_user(current_setting('t.C')::uuid, 'ownerC@x.com', 'admin');
select t.as_user('postgres', '00000000-0000-0000-0000-00000000a001');
update public.stores set status = 'inactive' where id = current_setting('t.C')::uuid;

-- dados: categoria/produto/cor/variante/cupom/feedback/ponto de acesso em A e B
do $$
declare a uuid := current_setting('t.A')::uuid; b uuid := current_setting('t.B')::uuid;
        ca uuid; cb uuid; pa uuid; pb uuid; cla uuid;
begin
  insert into public.categories (store_id, name) values (a, 'Camisetas A') returning id into ca;
  insert into public.categories (store_id, name) values (b, 'Camisetas B') returning id into cb;
  insert into public.products (store_id, category_id, name, price_cents, promo_price_cents) values (a, ca, 'Camiseta A', 12990, 9990) returning id into pa;
  insert into public.products (store_id, category_id, name, price_cents) values (b, cb, 'Camiseta B', 8000) returning id into pb;
  insert into public.products (store_id, name, price_cents, is_active) values (a, 'Rascunho A', 5000, false);
  insert into public.product_colors (store_id, product_id, name, hex) values (a, pa, 'Preto', '#111111') returning id into cla;
  insert into public.product_variants (store_id, product_id, color_id, size, in_stock) values (a, pa, cla, 'M', true), (a, pa, cla, 'G', false);
  insert into public.product_images (store_id, product_id, url) values (a, pa, 'https://exemplo.com/a.jpg');
  insert into public.coupons (store_id, code, percent) values (a, 'PRIMEIRA10', 10), (b, 'BLACKB', 20);
  insert into public.coupons (store_id, code, percent, ends_at, starts_at) values (a, 'EXPIRADO', 15, now() - interval '1 day', now() - interval '10 days');
  insert into public.coupons (store_id, code, percent, min_order_cents) values (a, 'MIN200', 5, 20000);
  insert into public.store_links (store_id, label, url) values (a, 'Instagram A', 'https://instagram.com/a'), (b, 'Instagram B', 'https://instagram.com/b');
  insert into public.announcements (store_id, text) values (a, 'Frete grátis A'), (b, 'Aviso B');
  insert into public.access_points (store_id, label, token) values (a, 'Vitrine A', 'tokenA0000000000000000000000000001'), (b, 'Vitrine B', 'tokenB0000000000000000000000000001');
  insert into public.feedbacks (store_id, rating, comment) values (a, 5, 'ótimo A'), (b, 2, 'ruim B');
  insert into public.page_views (store_id, source) values (a, 'qr'), (b, 'nfc');
end $$;

-- ids de apoio
select set_config('t.PA', (select id::text from public.products where name = 'Camiseta A'), false);
select set_config('t.PB', (select id::text from public.products where name = 'Camiseta B'), false);
select set_config('t.CA', (select id::text from public.categories where name = 'Camiseta A' or name = 'Camisetas A'), false);
select set_config('t.CB', (select id::text from public.categories where store_id = current_setting('t.B')::uuid), false);
select set_config('t.FB', (select id::text from public.feedbacks where store_id = current_setting('t.B')::uuid), false);
select set_config('t.FA', (select id::text from public.feedbacks where store_id = current_setting('t.A')::uuid), false);

\o
\o /dev/null
-- ═════════ S1. Privilégios: negar por padrão ═════════
select t.as_user('postgres', null);
select t.rec('S1', 'catálogo', 'anon tem algum privilégio de tabela em public?', 'nenhum',
  (select case when count(*) = 0 then 'nenhum' else count(*) || ' tabelas' end
     from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
        or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))));
select t.rec('S1', 'catálogo', 'EXECUTE de anon limitado às 4 RPCs públicas + rate limit', '5 funções',
  (select count(*) || ' funções' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')));
select t.rec('S1', 'catálogo', 'PUBLIC não tem EXECUTE em nenhuma função de public', '0',
  (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')));
select t.rec('S1', 'catálogo', 'funções de trigger sem EXECUTE para authenticated', '0',
  (select count(*)::text from unnest(array['audit_trigger()','protect_store_columns()','set_updated_at()','prevent_store_id_change()']) f
    where has_function_privilege('authenticated', 'public.' || f, 'execute')));
select t.rec('S1', 'catálogo', 'feedback/validate_coupon/track_page_view são VOLÁTEIS (só POST → rate limit)', '3',
  (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('submit_feedback','validate_coupon','track_page_view') and provolatile = 'v'));
select t.rec('S1', 'catálogo', 'todas as tabelas de public têm RLS ativa', '0 sem RLS',
  (select count(*) || ' sem RLS' from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity));
select t.rec('S1', 'catálogo', 'event trigger guard instalado', 'sim',
  (select case when exists (select 1 from pg_event_trigger where evtname = 'public_routine_execute_guard') then 'sim' else 'não' end));
-- função futura não herda EXECUTE
create function public._probe() returns integer language sql as $$ select 1 $$;
select t.rec('S1', 'catálogo', 'função nova em public não herda EXECUTE (anon/authenticated/service_role)', 'nenhum',
  (select case when has_function_privilege('anon','public._probe()','execute') or has_function_privilege('authenticated','public._probe()','execute')
                 or has_function_privilege('service_role','public._probe()','execute') then 'HERDOU' else 'nenhum' end));
drop function public._probe();


-- ═════════ S2. anon (visitante) ═════════
select t.as_user('anon', null);
select t.expect_denied('S2', 'anon', 'SELECT stores', 'select * from public.stores');
select t.expect_denied('S2', 'anon', 'SELECT products', 'select * from public.products');
select t.expect_denied('S2', 'anon', 'SELECT coupons', 'select * from public.coupons');
select t.expect_denied('S2', 'anon', 'SELECT feedbacks', 'select * from public.feedbacks');
select t.expect_denied('S2', 'anon', 'SELECT subscriptions', 'select * from public.subscriptions');
select t.expect_denied('S2', 'anon', 'SELECT store_users', 'select * from public.store_users');
select t.expect_denied('S2', 'anon', 'SELECT audit_logs', 'select * from public.audit_logs');
select t.expect_denied('S2', 'anon', 'SELECT page_views', 'select * from public.page_views');
select t.expect_denied('S2', 'anon', 'INSERT feedbacks direto', format($q$insert into public.feedbacks (store_id, rating) values (%L, 5)$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'INSERT page_views direto', format($q$insert into public.page_views (store_id) values (%L)$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'RPC create_store', $$select public.create_store('x','xx-xx')$$);
select t.expect_denied('S2', 'anon', 'RPC platform_metrics', 'select public.platform_metrics()');
select t.expect_denied('S2', 'anon', 'RPC list_audit_logs', 'select * from public.list_audit_logs()');
select t.expect_denied('S2', 'anon', 'RPC store_metrics', format('select public.store_metrics(%L)', current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'RPC invite_staff', format($q$select public.invite_staff(%L,'ownerB@x.com','{}')$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'RPC is_super_admin()', 'select public.is_super_admin()');
select t.expect_denied('S2', 'anon', 'Storage INSERT', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/' || gen_random_uuid() || '.png'));
select t.expect_rows('S2', 'anon', 'Storage SELECT (listagem do bucket)', 'select * from storage.objects', 0);
select t.expect_val('S2', 'anon', 'get_public_store(A) devolve a loja', format($q$select (public.get_public_store(null, 'loja-a', null) -> 'store' ->> 'name')$q$), 'Loja A');
select t.expect_val('S2', 'anon', 'get_public_store(loja inativa C) = NULL', $q$select public.get_public_store(null, 'loja-c', null)::text$q$, 'NULL');
select t.expect_val('S2', 'anon', 'produtos públicos de A (rascunho oculto)', $q$select jsonb_array_length(public.get_public_store(null, 'loja-a', null) -> 'products')::text$q$, '1');
select t.expect_val('S2', 'anon', 'vitrine A não contém chaves privadas', $q$select (public.get_public_store(null, 'loja-a', null)::text ~ '(subscription|permissions|password|feedback_|price_cents":0,"status|audit|invited_by|PRIMEIRA10|MIN200)')::text$q$, 'false');
select t.expect_val('S2', 'anon', 'vitrine A não contém dados da loja B', $q$select (public.get_public_store(null, 'loja-a', null)::text ~ '(Loja B|Camiseta B|BLACKB|Aviso B|Instagram B)')::text$q$, 'false');
select t.expect_val('S2', 'anon', 'token da loja B em slug A é ignorado', $q$select coalesce(public.get_public_store(null, 'loja-a', 'tokenB0000000000000000000000000001') ->> 'access_point', 'NULL')$q$, 'NULL');
select t.expect_val('S2', 'anon', 'token da loja A em slug A resolve ponto', $q$select public.get_public_store(null, 'loja-a', 'tokenA0000000000000000000000000001') -> 'access_point' ->> 'label'$q$, 'Vitrine A');

-- cupons (RPC pública)
select t.expect_val('S2', 'anon', 'cupom válido de A', format($q$select (public.validate_coupon(%L, 'primeira10', 0) ->> 'percent')$q$, current_setting('t.A')), '10');
select t.expect_val('S2', 'anon', 'cupom de B usado na loja A → inválido', format($q$select (public.validate_coupon(%L, 'BLACKB', 0) ->> 'valid')$q$, current_setting('t.A')), 'false');
select t.expect_val('S2', 'anon', 'cupom expirado → inválido', format($q$select (public.validate_coupon(%L, 'EXPIRADO', 0) ->> 'valid')$q$, current_setting('t.A')), 'false');
select t.expect_val('S2', 'anon', 'cupom com pedido mínimo não atingido → inválido', format($q$select (public.validate_coupon(%L, 'MIN200', 5000) ->> 'valid')$q$, current_setting('t.A')), 'false');
select t.expect_val('S2', 'anon', 'cupom com pedido mínimo atingido → válido', format($q$select (public.validate_coupon(%L, 'MIN200', 25000) ->> 'valid')$q$, current_setting('t.A')), 'true');
select t.expect_val('S2', 'anon', 'cupom inexistente → mesma resposta (sem pistas)', format($q$select public.validate_coupon(%L, 'NAOEXISTE', 0)::text$q$, current_setting('t.A')), '{"valid": false}');
select t.expect_val('S2', 'anon', 'cupom com injeção/caracteres inválidos → inválido', format($q$select public.validate_coupon(%L, $c$X' or 1=1 --$c$, 0)::text$q$, current_setting('t.A')), '{"valid": false}');

-- feedback e page view (RPCs públicas)
select t.expect_allowed('S2', 'anon', 'submit_feedback nota 5', format($q$select public.submit_feedback(%L, 5, 'adorei', 'x@y.com', null)$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'submit_feedback nota 9', format($q$select public.submit_feedback(%L, 9, null, null, null)$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'submit_feedback comentário > 1000', format($q$select public.submit_feedback(%L, 5, repeat('x', 1001), null, null)$q$, current_setting('t.A')));
select t.expect_denied('S2', 'anon', 'submit_feedback em loja inativa', format($q$select public.submit_feedback(%L, 5, null, null, null)$q$, current_setting('t.C')));
select t.expect_allowed('S2', 'anon', 'track_page_view loja A', format($q$select public.track_page_view(%L, 'tokenA0000000000000000000000000001', '/x', 'qr')$q$, current_setting('t.A')));

-- ═════════ S3. Isolamento A × B (usuário autenticado) ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a002');   -- ownerA
select t.expect_rows('S3', 'ownerA', 'SELECT products de A', format('select 1 from public.products where store_id = %L', current_setting('t.A')), 2);
select t.expect_rows('S3', 'ownerA', 'SELECT products de B', format('select 1 from public.products where store_id = %L', current_setting('t.B')), 0);
select t.expect_rows('S3', 'ownerA', 'SELECT stores (só A)', 'select 1 from public.stores', 1);
select t.expect_rows('S3', 'ownerA', 'SELECT coupons de B', format('select 1 from public.coupons where store_id = %L', current_setting('t.B')), 0);
select t.expect_rows('S3', 'ownerA', 'SELECT feedbacks de B', format('select 1 from public.feedbacks where store_id = %L', current_setting('t.B')), 0);
select t.expect_rows('S3', 'ownerA', 'SELECT access_points de B', format('select 1 from public.access_points where store_id = %L', current_setting('t.B')), 0);
select t.expect_rows('S3', 'ownerA', 'SELECT page_views de B', format('select 1 from public.page_views where store_id = %L', current_setting('t.B')), 0);
select t.expect_rows('S3', 'ownerA', 'SELECT store_users (só a própria linha)', 'select 1 from public.store_users', 1);
select t.expect_rows('S3', 'ownerA', 'SELECT subscriptions', 'select 1 from public.subscriptions', 0);
select t.expect_rows('S3', 'ownerA', 'SELECT audit_logs', 'select 1 from public.audit_logs', 0);
select t.expect_rows('S3', 'ownerA', 'SELECT admin_users', 'select 1 from public.admin_users', 0);
select t.expect_rows('S3', 'ownerA', 'SELECT store_features de B', format('select 1 from public.store_features where store_id = %L', current_setting('t.B')), 0);

select t.expect_affected('S3', 'ownerA', 'UPDATE produto de B', format($q$update public.products set name = 'HACK' where id = %L$q$, current_setting('t.PB')), 0);
select t.expect_affected('S3', 'ownerA', 'DELETE produto de B', format('delete from public.products where id = %L', current_setting('t.PB')), 0);
select t.expect_affected('S3', 'ownerA', 'DELETE categoria de B', format('delete from public.categories where id = %L', current_setting('t.CB')), 0);
select t.expect_affected('S3', 'ownerA', 'UPDATE feedback de B (marcar lido)', format('update public.feedbacks set is_read = true where id = %L', current_setting('t.FB')), 0);
select t.expect_affected('S3', 'ownerA', 'DELETE feedback de B', format('delete from public.feedbacks where id = %L', current_setting('t.FB')), 0);
select t.expect_affected('S3', 'ownerA', 'UPDATE loja B (nome)', format($q$update public.stores set name = 'HACK' where id = %L$q$, current_setting('t.B')), 0);
select t.expect_affected('S3', 'ownerA', 'UPDATE settings de B', format($q$update public.store_settings set address = 'HACK' where store_id = %L$q$, current_setting('t.B')), 0);
select t.expect_denied('S3', 'ownerA', 'INSERT produto com store_id de B', format($q$insert into public.products (store_id, name, price_cents) values (%L, 'HACK', 100)$q$, current_setting('t.B')));
select t.expect_denied('S3', 'ownerA', 'INSERT cupom com store_id de B', format($q$insert into public.coupons (store_id, code, percent) values (%L, 'HACK10', 10)$q$, current_setting('t.B')));
select t.expect_denied('S3', 'ownerA', 'INSERT link com store_id de B', format($q$insert into public.store_links (store_id, label, url) values (%L, 'x', 'https://x.com')$q$, current_setting('t.B')));
select t.expect_denied('S3', 'ownerA', 'INSERT imagem em produto de B (FK composta)', format($q$insert into public.product_images (store_id, product_id, url) values (%L, %L, 'https://x.com/a.png')$q$, current_setting('t.A'), current_setting('t.PB')));
select t.expect_denied('S3', 'ownerA', 'INSERT produto de A em categoria de B (FK composta)', format($q$insert into public.products (store_id, category_id, name, price_cents) values (%L, %L, 'x', 100)$q$, current_setting('t.A'), current_setting('t.CB')));
select t.expect_denied('S3', 'ownerA', 'UPDATE produto de A trocando store_id para B', format('update public.products set store_id = %L where id = %L', current_setting('t.B'), current_setting('t.PA')));
select t.expect_denied('S3', 'ownerA', 'UPDATE produto de A trocando store_id (mesmo se fosse A)', format('update public.products set store_id = gen_random_uuid() where id = %L', current_setting('t.PA')));
select t.expect_denied('S3', 'ownerA', 'UPDATE categoria trocando store_id', format('update public.categories set store_id = %L where id = %L', current_setting('t.B'), current_setting('t.CA')));
select t.expect_denied('S3', 'ownerA', 'UPDATE settings de A trocando store_id', format('update public.store_settings set store_id = %L where store_id = %L', current_setting('t.B'), current_setting('t.A')));
select t.expect_denied('S3', 'ownerA', 'RPC replace_product_variants em produto de B', format($q$select public.replace_product_variants(%L, '[{"name":"x","hex":"#000000","sizes":[]}]')$q$, current_setting('t.PB')));
select t.expect_denied('S3', 'ownerA', 'RPC store_metrics de B', format('select public.store_metrics(%L)', current_setting('t.B')));
select t.expect_denied('S3', 'ownerA', 'RPC invite_staff na loja B', format($q$select public.invite_staff(%L, 'nobody@x.com', '{}')$q$, current_setting('t.B')));
select t.expect_denied('S3', 'ownerA', 'RPC list_store_users de B', format('select * from public.list_store_users(%L)', current_setting('t.B')));
-- Estado de B permaneceu intacto?
select t.as_user('postgres', null);
select t.rec('S3', 'verificação', 'estado de B intacto após tentativas de A', 'intacto',
  (select case when
      (select name from public.products where id = current_setting('t.PB')::uuid) = 'Camiseta B'
  and (select count(*) from public.feedbacks where store_id = current_setting('t.B')::uuid and not is_read) = 1
  and (select name from public.stores where id = current_setting('t.B')::uuid) = 'Loja B'
  and (select count(*) from public.products where store_id = current_setting('t.B')::uuid) = 1
  and (select count(*) from public.coupons where store_id = current_setting('t.B')::uuid) = 1
  and (select address from public.store_settings where store_id = current_setting('t.B')::uuid) is null
  then 'intacto' else 'ALTERADO' end));

-- ownerA realiza operações legítimas em A
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a002');
select t.expect_affected('S3', 'ownerA', 'UPDATE produto de A (legítimo)', format($q$update public.products set name = 'Camiseta A v2' where id = %L$q$, current_setting('t.PA')), 1);
select t.expect_allowed('S3', 'ownerA', 'INSERT cupom em A (legítimo)', format($q$insert into public.coupons (store_id, code, percent) values (%L, 'NOVO15', 15)$q$, current_setting('t.A')));
select t.expect_allowed('S3', 'ownerA', 'replace_product_variants em produto de A', format($q$select public.replace_product_variants(%L, '[{"name":"Preto","hex":"#111111","sizes":[{"size":"P","in_stock":true},{"size":"M","in_stock":false}]},{"name":"Azul","hex":"#2438e8","hex2":"#ffffff","sizes":[{"size":"M"}]}]')$q$, current_setting('t.PA')));
select t.expect_rows('S3', 'ownerA', 'variantes após replace (3)', format('select 1 from public.product_variants where product_id = %L', current_setting('t.PA')), 3);
select t.expect_denied('S3', 'ownerA', 'URL javascript: em link', format($q$insert into public.store_links (store_id, label, url) values (%L, 'x', 'javascript:alert(1)')$q$, current_setting('t.A')));
select t.expect_denied('S3', 'ownerA', 'cor inválida no tema', format($q$update public.store_themes set primary_color = 'red; background:url(x)' where store_id = %L$q$, current_setting('t.A')));
select t.expect_denied('S3', 'ownerA', 'preço promocional ≥ preço', format($q$update public.products set promo_price_cents = 99999 where id = %L$q$, current_setting('t.PA')));
select t.expect_denied('S3', 'ownerA', 'cupom com 100%', format($q$insert into public.coupons (store_id, code, percent) values (%L, 'FREE100', 100)$q$, current_setting('t.A')));

-- colunas protegidas da loja
select t.expect_denied('S3', 'ownerA', 'UPDATE stores.slug (só Super Admin)', format($q$update public.stores set slug = 'hack-a' where id = %L$q$, current_setting('t.A')));
select t.expect_denied('S3', 'ownerA', 'UPDATE stores.status (só Super Admin)', format($q$update public.stores set status = 'archived' where id = %L$q$, current_setting('t.A')));
select t.expect_affected('S3', 'ownerA', 'UPDATE stores.name (permissão info)', format($q$update public.stores set name = 'Loja A Renomeada' where id = %L$q$, current_setting('t.A')), 1);

-- ═════════ S4. Funcionário com permissões limitadas ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a003');   -- staffA: catalog
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE produto de A', format($q$update public.products set name = 'Camiseta A v3' where id = %L$q$, current_setting('t.PA')), 1);
select t.expect_allowed('S4', 'staffA(catalog)', 'INSERT categoria em A', format($q$insert into public.categories (store_id, name) values (%L, 'Nova')$q$, current_setting('t.A')));
select t.expect_denied('S4', 'staffA(catalog)', 'INSERT cupom (sem permissão coupons)', format($q$insert into public.coupons (store_id, code, percent) values (%L, 'STAFF10', 10)$q$, current_setting('t.A')));
select t.expect_rows('S4', 'staffA(catalog)', 'SELECT coupons (sem permissão)', 'select 1 from public.coupons', 0);
select t.expect_rows('S4', 'staffA(catalog)', 'SELECT feedbacks (sem permissão)', 'select 1 from public.feedbacks', 0);
select t.expect_rows('S4', 'staffA(catalog)', 'SELECT page_views (sem metrics)', 'select 1 from public.page_views', 0);
select t.expect_rows('S4', 'staffA(catalog)', 'SELECT access_points (sem permissão)', 'select 1 from public.access_points', 0);
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE tema (sem permissão theme)', format($q$update public.store_themes set primary_color = '#ff0000' where store_id = %L$q$, current_setting('t.A')), 0);
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE settings (sem permissão info)', format($q$update public.store_settings set address = 'x' where store_id = %L$q$, current_setting('t.A')), 0);
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE stores (sem info/theme)', format($q$update public.stores set name = 'x' where id = %L$q$, current_setting('t.A')), 0);
select t.expect_denied('S4', 'staffA(catalog)', 'INSERT banner (theme)', format($q$insert into public.banners (store_id, title) values (%L, 'x')$q$, current_setting('t.A')));
select t.expect_denied('S4', 'staffA(catalog)', 'RPC invite_staff (não é proprietário)', format($q$select public.invite_staff(%L, 'nobody@x.com', '{"catalog":true}')$q$, current_setting('t.A')));
select t.expect_denied('S4', 'staffA(catalog)', 'RPC list_store_users', format('select * from public.list_store_users(%L)', current_setting('t.A')));
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE a própria permissão (store_users)', $q$update public.store_users set permissions = '{"catalog":true,"coupons":true}' where user_id = auth.uid()$q$, 0);
select t.expect_affected('S4', 'staffA(catalog)', 'UPDATE a própria role → admin', $q$update public.store_users set role = 'admin' where user_id = auth.uid()$q$, 0);
select t.expect_denied('S4', 'staffA(catalog)', 'INSERT store_users (vincular-se a B)', format($q$insert into public.store_users (store_id, user_id, role) values (%L, auth.uid(), 'admin')$q$, current_setting('t.B')));
select t.expect_denied('S4', 'staffA(catalog)', 'INSERT admin_users (virar Super Admin)', $q$insert into public.admin_users (user_id) values (auth.uid())$q$);
select t.expect_val('S4', 'staffA(catalog)', 'is_super_admin()', 'select public.is_super_admin()::text', 'false');
select t.expect_rows('S4', 'staffA(catalog)', 'SELECT produtos de A (leitura de membro)', 'select 1 from public.products', 2);

select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a005');   -- staffA2: feedbacks + coupons
select t.expect_rows('S4', 'staffA2(feedbacks,coupons)', 'SELECT feedbacks de A', 'select 1 from public.feedbacks', 2);
select t.expect_affected('S4', 'staffA2(feedbacks,coupons)', 'marcar feedback de A como lido', format('update public.feedbacks set is_read = true where id = %L', current_setting('t.FA')), 1);
select t.expect_allowed('S4', 'staffA2(feedbacks,coupons)', 'INSERT cupom em A', format($q$insert into public.coupons (store_id, code, percent) values (%L, 'STAFF20', 20)$q$, current_setting('t.A')));
select t.expect_denied('S4', 'staffA2(feedbacks,coupons)', 'INSERT produto (sem catalog)', format($q$insert into public.products (store_id, name, price_cents) values (%L, 'x', 100)$q$, current_setting('t.A')));
select t.expect_val('S4', 'staffA2(feedbacks,coupons)', 'store_metrics expõe feedbacks mas não views', format($q$select (public.store_metrics(%L) ? 'feedbacks')::text || '/' || (public.store_metrics(%L) ? 'views_7d')::text$q$, current_setting('t.A'), current_setting('t.A')), 'true/false');

-- ═════════ S5. Gestão de equipe pelo proprietário (RPCs) ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a002');   -- ownerA
select t.expect_allowed('S5', 'ownerA', 'invite_staff newstaff c/ catalog', format($q$select public.invite_staff(%L, 'newstaff@x.com', '{"catalog":true}')$q$, current_setting('t.A')));
select t.expect_val('S5', 'ownerA', 'convite criou vínculo como staff (nunca admin)', format($q$select role from public.list_store_users(%L) where email = 'newstaff@x.com'$q$, current_setting('t.A')), 'staff');
select t.expect_denied('S5', 'ownerA', 'invite_staff com permissão inexistente (superadmin)', format($q$select public.invite_staff(%L, 'newstaff@x.com', '{"superadmin":true}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'invite_staff com valor não booleano', format($q$select public.invite_staff(%L, 'newstaff@x.com', '{"catalog":"yes"}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'invite_staff convidando a si mesmo', format($q$select public.invite_staff(%L, 'ownerA@x.com', '{}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'invite_staff e-mail inexistente (msg genérica)', format($q$select public.invite_staff(%L, 'ninguem@x.com', '{}')$q$, current_setting('t.A')));

select t.expect_allowed('S5', 'ownerA', 'set_staff_permissions (newstaff → links)', format($q$select public.set_staff_permissions(%L, '00000000-0000-0000-0000-00000000a004', '{"links":true}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'set_staff_permissions na própria conta', format($q$select public.set_staff_permissions(%L, '00000000-0000-0000-0000-00000000a002', '{}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'set_staff_permissions em usuário de B', format($q$select public.set_staff_permissions(%L, '00000000-0000-0000-0000-00000000b002', '{}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'set_staff_active na própria conta', format($q$select public.set_staff_active(%L, '00000000-0000-0000-0000-00000000a002', false)$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'remove_staff na própria conta', format($q$select public.remove_staff(%L, '00000000-0000-0000-0000-00000000a002')$q$, current_setting('t.A')));
select t.expect_rows('S5', 'ownerA', 'list_store_users de A (4: 1 owner + 3 staff)', format('select 1 from public.list_store_users(%L)', current_setting('t.A')), 4);
select t.expect_denied('S5', 'ownerA', 'INSERT direto em store_users (dono tentando via tabela)', format($q$insert into public.store_users (store_id, user_id, role) values (%L, '00000000-0000-0000-0000-00000000c001', 'staff')$q$, current_setting('t.A')));
select t.expect_affected('S5', 'ownerA', 'UPDATE direto em store_users (via tabela)', format($q$update public.store_users set permissions = '{"catalog":true}' where store_id = %L and user_id = '00000000-0000-0000-0000-00000000a003'$q$, current_setting('t.A')), 0);
select t.expect_denied('S5', 'ownerA', 'INSERT admin_users', $q$insert into public.admin_users (user_id) values (auth.uid())$q$);
select t.expect_denied('S5', 'ownerA', 'RPC create_store (só Super Admin)', $$select public.create_store('Hack', 'hack-store')$$);
select t.expect_denied('S5', 'ownerA', 'RPC add_store_user (só Super Admin)', format($q$select public.add_store_user(%L, 'nobody@x.com', 'admin')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerA', 'RPC platform_metrics', 'select public.platform_metrics()');
select t.expect_denied('S5', 'ownerA', 'RPC list_audit_logs', 'select * from public.list_audit_logs()');
select t.expect_allowed('S5', 'ownerA', 'set_staff_active(newstaff, false)', format($q$select public.set_staff_active(%L, '00000000-0000-0000-0000-00000000a004', false)$q$, current_setting('t.A')));
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a004');   -- newstaff desativado
select t.expect_rows('S5', 'newstaff(inativo)', 'SELECT products com vínculo desativado', 'select 1 from public.products', 0);
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a002');
select t.expect_allowed('S5', 'ownerA', 'remove_staff(newstaff)', format($q$select public.remove_staff(%L, '00000000-0000-0000-0000-00000000a004')$q$, current_setting('t.A')));
-- ownerB não consegue mexer em funcionários de A
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000b002');
select t.expect_denied('S5', 'ownerB', 'set_staff_permissions em staff de A', format($q$select public.set_staff_permissions(%L, '00000000-0000-0000-0000-00000000a003', '{"catalog":true,"info":true}')$q$, current_setting('t.A')));
select t.expect_denied('S5', 'ownerB', 'remove_staff de A', format($q$select public.remove_staff(%L, '00000000-0000-0000-0000-00000000a003')$q$, current_setting('t.A')));
select t.as_user('postgres', null);
select t.rec('S5', 'verificação', 'permissões de staffA inalteradas após tentativas', '{"catalog": true}',
  (select permissions::text from public.store_users where user_id = '00000000-0000-0000-0000-00000000a003'));
select t.rec('S5', 'verificação', 'ninguém além do Super Admin está em admin_users', '1',
  (select count(*)::text from public.admin_users));

-- ═════════ S6. Loja inativa e usuário sem vínculo ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000d002');   -- ownerC (loja inativa)
select t.expect_rows('S6', 'ownerC(loja inativa)', 'SELECT stores (leitura permitida)', 'select 1 from public.stores', 1);
select t.expect_denied('S6', 'ownerC(loja inativa)', 'INSERT categoria em loja inativa', format($q$insert into public.categories (store_id, name) values (%L, 'x')$q$, current_setting('t.C')));
select t.expect_denied('S6', 'ownerC(loja inativa)', 'RPC invite_staff em loja inativa', format($q$select public.invite_staff(%L, 'nobody@x.com', '{}')$q$, current_setting('t.C')));
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000c001');   -- sem vínculo
select t.expect_rows('S6', 'sem vínculo', 'SELECT stores', 'select 1 from public.stores', 0);
select t.expect_rows('S6', 'sem vínculo', 'SELECT products', 'select 1 from public.products', 0);
select t.expect_denied('S6', 'sem vínculo', 'INSERT products', format($q$insert into public.products (store_id, name, price_cents) values (%L, 'x', 1)$q$, current_setting('t.A')));
select t.expect_denied('S6', 'sem vínculo', 'RPC store_metrics', format('select public.store_metrics(%L)', current_setting('t.A')));
select t.expect_denied('S6', 'sem vínculo', 'RPC platform_metrics', 'select public.platform_metrics()');

-- ═════════ S7. Super Admin ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a001');
select t.expect_rows('S7', 'Super Admin', 'SELECT stores (todas)', 'select 1 from public.stores', 3);
select t.expect_rows('S7', 'Super Admin', 'SELECT subscriptions', 'select 1 from public.subscriptions', 3);
select t.expect_affected('S7', 'Super Admin', 'UPDATE stores.status (suspender loja B)', format($q$update public.stores set status = 'inactive' where id = %L$q$, current_setting('t.B')), 1);
select t.expect_affected('S7', 'Super Admin', 'UPDATE stores.status (reativar loja B)', format($q$update public.stores set status = 'active' where id = %L$q$, current_setting('t.B')), 1);
select t.expect_val('S7', 'Super Admin', 'platform_metrics lê lojas', $q$select (public.platform_metrics() ->> 'stores_total')$q$, '3');
select t.expect_allowed('S7', 'Super Admin', 'list_audit_logs', 'select * from public.list_audit_logs(null, 5)');
select t.expect_denied('S7', 'Super Admin', 'store_id continua imutável (até para Super Admin)', format('update public.products set store_id = %L where id = %L', current_setting('t.B'), current_setting('t.PA')));
select t.expect_denied('S7', 'Super Admin', 'UPDATE audit_logs (append-only: sem privilégio)', $q$update public.audit_logs set action = 'x'$q$);
select t.expect_denied('S7', 'Super Admin', 'INSERT page_views direto', format($q$insert into public.page_views (store_id) values (%L)$q$, current_setting('t.A')));
select t.expect_denied('S7', 'Super Admin', 'INSERT feedbacks direto (só via RPC)', format($q$insert into public.feedbacks (store_id, rating) values (%L, 5)$q$, current_setting('t.A')));
select t.expect_val('S7', 'Super Admin', 'ações do Super Admin foram auditadas', $q$select (count(*) > 0)::text from public.audit_logs where action = 'UPDATE' and table_name = 'stores'$q$, 'true');

-- ═════════ S8. service_role ═════════
select t.as_user('service_role', null);
select t.expect_rows('S8', 'service_role', 'SELECT stores (ignora RLS: BYPASSRLS)', 'select 1 from public.stores', 3);
select t.expect_denied('S8', 'service_role', 'EXECUTE create_store (sem grant; usa SQL direto)', $$select public.create_store('x','xx-xx')$$);
select t.expect_denied('S8', 'service_role', 'schema private_loja_saas inacessível', 'select 1 from private_loja_saas.rate_events');

-- ═════════ S9. Storage (caminho → loja + permissão) ═════════
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a002');   -- ownerA
select t.expect_allowed('S9', 'ownerA', 'upload product em A', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/' || gen_random_uuid() || '.jpg'));
select t.expect_allowed('S9', 'ownerA', 'upload logo em A', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/logo/' || gen_random_uuid() || '.png'));
select t.expect_denied('S9', 'ownerA', 'upload product em B', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.B') || '/product/' || gen_random_uuid() || '.jpg'));
select t.expect_denied('S9', 'ownerA', 'upload com subpasta extra', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/x/' || gen_random_uuid() || '.jpg'));
select t.expect_denied('S9', 'ownerA', 'upload com path traversal', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/../' || current_setting('t.B') || '/product/' || gen_random_uuid() || '.jpg'));
select t.expect_denied('S9', 'ownerA', 'upload .svg', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/' || gen_random_uuid() || '.svg'));
select t.expect_denied('S9', 'ownerA', 'upload tipo desconhecido (secrets/)', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/secrets/' || gen_random_uuid() || '.jpg'));
select t.expect_denied('S9', 'ownerA', 'upload sem prefixo de loja', $q$insert into storage.objects (bucket_id, name) values ('store-assets', 'qualquer.jpg')$q$);
select t.expect_denied('S9', 'ownerA', 'upload em outro bucket', format($q$insert into storage.objects (bucket_id, name) values ('outro', %L)$q$, current_setting('t.A') || '/product/' || gen_random_uuid() || '.jpg'));
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000b002');   -- ownerB
select t.expect_denied('S9', 'ownerB', 'upload logo em A', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/logo/' || gen_random_uuid() || '.png'));
select t.expect_rows('S9', 'ownerB', 'SELECT objetos de A (listar/baixar via API)', format($q$select 1 from storage.objects where name like %L$q$, current_setting('t.A') || '/%'), 0);
select t.expect_affected('S9', 'ownerB', 'UPDATE (substituir) objeto de A', format($q$update storage.objects set name = name where name like %L$q$, current_setting('t.A') || '/%'), 0);
select t.expect_affected('S9', 'ownerB', 'DELETE objeto de A', format($q$delete from storage.objects where name like %L$q$, current_setting('t.A') || '/%'), 0);
select t.as_user('authenticated', '00000000-0000-0000-0000-00000000a003');   -- staffA (catalog)
select t.expect_allowed('S9', 'staffA(catalog)', 'upload product em A', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/product/' || gen_random_uuid() || '.webp'));
select t.expect_denied('S9', 'staffA(catalog)', 'upload logo (exige theme)', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/logo/' || gen_random_uuid() || '.png'));
select t.expect_denied('S9', 'staffA(catalog)', 'upload banner (exige theme)', format($q$insert into storage.objects (bucket_id, name) values ('store-assets', %L)$q$, current_setting('t.A') || '/banner/' || gen_random_uuid() || '.png'));
select t.as_user('postgres', null);
select t.rec('S9', 'verificação', 'bucket: público, 5 MB, só jpeg/png/webp', 'ok',
  (select case when public and file_size_limit = 5242880 and allowed_mime_types = array['image/jpeg','image/png','image/webp'] then 'ok' else 'DIFERENTE' end
     from storage.buckets where id = 'store-assets'));

-- ═════════ S10. Rate limit (pre-request) ═════════
select t.as_user('postgres', null);
create function t.rl(p_path text, p_ip text, p_method text default 'POST') returns text language plpgsql as $$
begin
  perform set_config('request.method', p_method, true);
  perform set_config('request.path', p_path, true);
  perform set_config('request.headers', case when p_ip is null then '{}' else json_build_object('cf-connecting-ip', p_ip)::text end, true);
  begin perform public.enforce_rate_limit(); return 'ok';
  exception when sqlstate 'PGRST' then return t.message_text_json(sqlerrm); end;
end $$;
-- helper para extrair o status do erro
create function t.message_text_json(m text) returns text language sql immutable as $$ select coalesce((m::jsonb)->>'message', m) $$;
grant execute on all functions in schema t to public;

select t.as_user('anon', null);
do $$
declare i int; r text; allowed int := 0;
begin
  for i in 1..10 loop if t.rl('/rpc/submit_feedback', '203.0.113.10') = 'ok' then allowed := allowed + 1; end if; end loop;
  perform t.rec('S10', 'anon', 'submit_feedback: 10 chamadas do mesmo IP', '10 permitidas', allowed || ' permitidas');
  perform t.rec('S10', 'anon', 'submit_feedback: 11ª chamada (mesmo IP)', 'Rate limit exceeded', t.rl('/rpc/submit_feedback', '203.0.113.10'));
  perform t.rec('S10', 'anon', 'submit_feedback: IP independente (outro IP)', 'ok', t.rl('/rpc/submit_feedback', '203.0.113.11'));
  perform t.rec('S10', 'anon', 'bucket independente: coupon no IP já bloqueado em feedback', 'ok', t.rl('/rpc/validate_coupon', '203.0.113.10'));
  allowed := 0;
  for i in 1..30 loop if t.rl('/rpc/validate_coupon', '198.51.100.7') = 'ok' then allowed := allowed + 1; end if; end loop;
  perform t.rec('S10', 'anon', 'validate_coupon: 30 chamadas do mesmo IP', '30 permitidas', allowed || ' permitidas');
  perform t.rec('S10', 'anon', 'validate_coupon: 31ª chamada', 'Rate limit exceeded', t.rl('/rpc/validate_coupon', '198.51.100.7'));
  perform t.rec('S10', 'anon', 'validate_coupon via GET também é contado', 'Rate limit exceeded', t.rl('/rpc/validate_coupon', '198.51.100.7', 'GET'));
  perform t.rec('S10', 'anon', 'IP ausente (fail closed)', 'A trusted client IP is required', t.rl('/rpc/track_page_view', null));
  perform t.rec('S10', 'anon', 'IP inválido', 'The client IP header is invalid', t.rl('/rpc/track_page_view', 'não-é-ip'));
  perform t.rec('S10', 'anon', 'IP em formato CIDR (10.0.0.0/8) recusado', 'The client IP header must contain one host address', t.rl('/rpc/track_page_view', '10.0.0.0/8'));
  perform t.rec('S10', 'anon', 'endpoint não vigiado (get_public_store) sem IP', 'ok', t.rl('/rpc/get_public_store', null));
  perform t.rec('S10', 'anon', 'endpoint de tabela (/stores) não passa pelo limite', 'ok', t.rl('/stores', null, 'GET'));
  perform t.rec('S10', 'anon', 'IPv6 válido aceito', 'ok', t.rl('/rpc/track_page_view', '2001:db8::1'));
end $$;
select t.as_user('postgres', null);
select t.rec('S10', 'catálogo', 'limite NÃO usa store_id/identificador do cliente', 'sim',
  (select case when pg_get_functiondef('public.enforce_rate_limit()'::regprocedure) !~* 'store_id|p_store' then 'sim' else 'não' end));
select t.rec('S10', 'catálogo', 'rate_events inacessível a anon/authenticated/service_role', 'negado',
  (select case when has_table_privilege('anon','private_loja_saas.rate_events','select')
                 or has_table_privilege('authenticated','private_loja_saas.rate_events','select')
                 or has_table_privilege('service_role','private_loja_saas.rate_events','select') then 'ACESSÍVEL' else 'negado' end));
select t.rec('S10', 'infra', 'cf-connecting-ip é reescrito pela borda Supabase? (hosted)', 'NÃO EXECUTADO', 'NÃO EXECUTADO');
select t.rec('S10', 'infra', 'pg_cron agendando limpeza (hosted)', 'NÃO EXECUTADO', 'NÃO EXECUTADO');

\o
-- ═════════ Resultado ═════════
select t.as_user('postgres', null);
\pset format aligned
\pset tuples_only off
\echo
\echo '=== MATRIZ DE TESTES ==='
select n, scenario as cen, actor as "usuário/role", op as "operação", expected as "esperado", observed as "observado",
       case when expected = 'NÃO EXECUTADO' then 'NÃO EXECUTADO' when ok then 'OK' else 'FALHA' end as status
  from t.results order by n;
\pset format unaligned
\pset tuples_only on
select 'TOTAL: ' || count(*) filter (where ok and expected <> 'NÃO EXECUTADO') || ' OK, '
       || count(*) filter (where not ok) || ' FALHA, '
       || count(*) filter (where expected = 'NÃO EXECUTADO') || ' NÃO EXECUTADO' from t.results;
select 'FALHA: ' || scenario || ' | ' || actor || ' | ' || op || ' | esperado=' || expected || ' | observado=' || observed
  from t.results where not ok order by n;
rollback;
