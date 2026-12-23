-- ════════════════════════════════════════════════════════════════
-- 0007 — Rate limit por IP para operações públicas (pre-request do PostgREST)
--
-- Limites (janela de 10 min, por IP e por "bucket"):
--   track_page_view 120 · submit_feedback 10 · validate_coupon 30 · invite_staff 20
-- O contador é GLOBAL por IP — nunca usa identificador enviado pelo cliente
-- (ex.: store_id) como identidade.
--
-- LIMITAÇÃO CONHECIDA (não comprovada): a identidade do cliente vem do header
-- cf-connecting-ip. O Postgres não consegue provar que o header foi reescrito pela
-- borda da Supabase. Só é confiável se (1) toda requisição passa pelo ingress gerido
-- da Supabase e (2) ele sobrescreve esse header. Antes de confiar, rode
-- scripts/test-tenant-rest.mjs contra um projeto de staging com um header forjado.
-- Sem IP válido a requisição é RECUSADA (fail closed).
-- ════════════════════════════════════════════════════════════════

create schema if not exists private_loja_saas;
revoke all on schema private_loja_saas from public, anon, authenticated, service_role;

create table if not exists private_loja_saas.rate_events (
  bucket       text        not null,
  client_ip    inet        not null,
  requested_at timestamptz not null
);
create index if not exists rate_events_lookup_idx
  on private_loja_saas.rate_events (bucket, client_ip, requested_at desc);
create index if not exists rate_events_time_idx
  on private_loja_saas.rate_events (requested_at);
alter table private_loja_saas.rate_events enable row level security;
revoke all on table private_loja_saas.rate_events from public, anon, authenticated, service_role;

create or replace function public.enforce_rate_limit() returns void
language plpgsql security definer set search_path = pg_catalog, public as $function$
declare
  v_method text := current_setting('request.method', true);
  v_path   text := regexp_replace(coalesce(current_setting('request.path', true), ''), '^/+', '');
  v_bucket text; v_limit integer;
  v_headers jsonb; v_ip_text text; v_ip inet; v_now timestamptz; v_count bigint;
begin
  if v_method is null or v_method not in ('POST', 'GET') then return; end if;
  select b.bucket, b.lim into v_bucket, v_limit
    from (values ('rpc/track_page_view', 'page_view', 120),
                 ('rpc/submit_feedback', 'feedback',   10),
                 ('rpc/validate_coupon', 'coupon',     30),
                 ('rpc/invite_staff',    'invite',     20)) as b(path, bucket, lim)
   where b.path = v_path;
  if v_bucket is null then return; end if;           -- endpoint não vigiado

  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
    v_ip_text := nullif(v_headers ->> 'cf-connecting-ip', '');
    if v_ip_text is null then
      raise sqlstate 'PGRST' using
        message = '{"code":"PGRST","message":"A trusted client IP is required"}',
        detail  = '{"status":400,"status_text":"Bad Request","headers":{}}';
    end if;
    v_ip := v_ip_text::inet;
  exception when invalid_text_representation then
    raise sqlstate 'PGRST' using
      message = '{"code":"PGRST","message":"The client IP header is invalid"}',
      detail  = '{"status":400,"status_text":"Bad Request","headers":{}}';
  end;

  -- apenas endereço de host (rejeita CIDR como 10.0.0.0/8)
  if (family(v_ip) = 4 and masklen(v_ip) <> 32) or (family(v_ip) = 6 and masklen(v_ip) <> 128) then
    raise sqlstate 'PGRST' using
      message = '{"code":"PGRST","message":"The client IP header must contain one host address"}',
      detail  = '{"status":400,"status_text":"Bad Request","headers":{}}';
  end if;

  -- trava por (bucket, IP) para serializar requisições concorrentes
  perform pg_advisory_xact_lock(hashtextextended(v_bucket || '|' || host(v_ip), 0));
  v_now := clock_timestamp();
  select count(*) into v_count from private_loja_saas.rate_events r
   where r.bucket = v_bucket and r.client_ip = v_ip and r.requested_at > v_now - interval '10 minutes';
  if v_count >= v_limit then
    raise sqlstate 'PGRST' using
      message = '{"code":"PGRST","message":"Rate limit exceeded"}',
      detail  = '{"status":429,"status_text":"Too Many Requests","headers":{}}';
  end if;
  insert into private_loja_saas.rate_events (bucket, client_ip, requested_at) values (v_bucket, v_ip, v_now);
end $function$;

-- Limpeza de eventos antigos. Preferência: pg_cron (quando disponível).
create or replace function private_loja_saas.purge_rate_events() returns void
language sql security definer set search_path = pg_catalog as $$
  delete from private_loja_saas.rate_events
   where ctid in (select ctid from private_loja_saas.rate_events
                   where requested_at < clock_timestamp() - interval '24 hours'
                   order by requested_at limit 5000)
$$;
revoke all on function private_loja_saas.purge_rate_events() from public, anon, authenticated, service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('loja-saas-rate-events-cleanup', '*/15 * * * *',
                          'select private_loja_saas.purge_rate_events()');
  else
    raise warning 'pg_cron NÃO instalado: ative a extensão (Supabase → Database → Extensions) e agende private_loja_saas.purge_rate_events() a cada 15 min. Sem isso a tabela de eventos cresce.';
  end if;
end $$;

-- Registro do hook. Se já existir outro pre-request, recusa (encadeie manualmente).
do $$
declare v_existing text;
begin
  select regexp_replace(cfg.setting, '^pgrst\.db_pre_request=', '') into v_existing
    from pg_db_role_setting s cross join lateral unnest(s.setconfig) as cfg(setting)
   where s.setrole = to_regrole('authenticator') and cfg.setting like 'pgrst.db_pre_request=%' limit 1;
  if v_existing is not null and regexp_replace(v_existing, '\(\)$', '') <> 'public.enforce_rate_limit' then
    raise exception 'authenticator já tem pgrst.db_pre_request=%; encadeie os hooks manualmente', v_existing;
  end if;
  if to_regrole('authenticator') is not null then
    execute format('alter role authenticator in database %I set pgrst.db_pre_request to %L',
                   current_database(), 'public.enforce_rate_limit');
  end if;
end $$;
notify pgrst, 'reload config';
