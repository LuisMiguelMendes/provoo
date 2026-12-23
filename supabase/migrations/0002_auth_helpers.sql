-- ════════════════════════════════════════════════════════════════
-- 0002 — Funções de autorização (usadas por RLS) e proteção de colunas
--
-- Por que SECURITY DEFINER aqui: as políticas de RLS consultam admin_users e
-- store_users, que o próprio usuário não pode ler por inteiro. Cada função:
--   • fixa search_path (sem objetos "sequestráveis"),
--   • deriva a identidade SOMENTE de auth.uid() (nunca de argumentos),
--   • retorna apenas boolean (não vaza linhas),
--   • tem EXECUTE limitado a "authenticated" (ver 0008).
-- ════════════════════════════════════════════════════════════════

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid())
$$;

-- Leitura: membro ativo de loja não arquivada (ou Super Admin).
create or replace function public.is_member(sid uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.is_super_admin() or exists (
    select 1 from public.store_users su
      join public.stores s on s.id = su.store_id
     where su.store_id = sid and su.user_id = auth.uid()
       and su.active and s.status <> 'archived')
$$;

-- Escrita / áreas privadas: associação ativa + LOJA ATIVA + permissão da área.
-- Proprietário (role admin) tem todas as áreas; funcionário só as marcadas.
create or replace function public.has_perm(sid uuid, perm text) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.is_super_admin() or exists (
    select 1 from public.store_users su
      join public.stores s on s.id = su.store_id
     where su.store_id = sid and su.user_id = auth.uid()
       and su.active and s.status = 'active'
       and (su.role = 'admin' or coalesce((su.permissions ->> perm) = 'true', false)))
$$;

-- Proprietário ativo da loja ativa (ou Super Admin): pode convidar/gerir funcionários.
create or replace function public.is_store_owner(sid uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.is_super_admin() or exists (
    select 1 from public.store_users su
      join public.stores s on s.id = su.store_id
     where su.store_id = sid and su.user_id = auth.uid()
       and su.role = 'admin' and su.active and s.status = 'active')
$$;

-- ── Colunas protegidas da tabela stores ─────────────────────────
-- A política de UPDATE deixa passar quem tem 'info' OU 'theme'; este trigger
-- restringe QUAIS colunas cada permissão pode mudar (vale também para a API REST).
create or replace function public.protect_store_columns() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if public.is_super_admin() then return new; end if;

  if new.id is distinct from old.id or new.slug is distinct from old.slug
     or new.status is distinct from old.status or new.created_at is distinct from old.created_at
     or new.updated_at is distinct from old.updated_at then
    raise exception 'Apenas o Super Admin pode alterar identificador, slug ou status'
      using errcode = '42501';
  end if;
  if (new.name is distinct from old.name or new.description is distinct from old.description)
     and not public.has_perm(old.id, 'info') then
    raise exception 'Sem permissão para alterar as informações da loja' using errcode = '42501';
  end if;
  if (new.logo_url is distinct from old.logo_url or new.cover_url is distinct from old.cover_url)
     and not public.has_perm(old.id, 'theme') then
    raise exception 'Sem permissão para alterar a identidade visual' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_stores_protect before update on public.stores
  for each row execute function public.protect_store_columns();

-- ── Anti-autoelevação em store_users ────────────────────────────
-- Gravações diretas em store_users já são restritas ao Super Admin pela RLS.
-- Este trigger é a 2ª barreira. Ele é SECURITY INVOKER de propósito: dentro de
-- uma função SECURITY DEFINER legítima (invite_staff etc.) current_user é o
-- dono da função; numa chamada direta da API é "authenticated"/"anon".
-- Assim, nenhum usuário da API consegue alterar store_users fora das RPCs
-- validadas (e não existe "flag" de sessão que um cliente possa ligar).
create or replace function public.protect_store_users() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    raise exception 'Operação não permitida em store_users' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_store_users_protect before insert or update or delete on public.store_users
  for each row execute function public.protect_store_users();
