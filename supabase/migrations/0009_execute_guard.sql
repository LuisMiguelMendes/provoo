-- ════════════════════════════════════════════════════════════════
-- 0009 — Guard: funções NOVAS criadas em public nascem sem EXECUTE para a API
-- (o default do PostgreSQL concede EXECUTE a PUBLIC e o Supabase a anon/authenticated).
-- Um event trigger revoga automaticamente; cada RPC nova precisa de GRANT explícito.
-- Requer superusuário/dono com permissão de criar event trigger. Se o ambiente
-- negar, a migration AVISA e segue — a proteção das funções atuais (0008) continua
-- valendo, mas funções futuras exigirão REVOKE manual. Verifique no seu projeto.
-- ════════════════════════════════════════════════════════════════

create or replace function private_loja_saas.revoke_api_execute_on_public_routines()
returns event_trigger
language plpgsql security definer set search_path = pg_catalog as $function$
declare r record;
begin
  for r in
    select c.objid::regprocedure as ident
      from pg_event_trigger_ddl_commands() c
     where c.classid = 'pg_catalog.pg_proc'::regclass and c.objid <> 0 and c.schema_name = 'public'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', r.ident);
  end loop;
end $function$;
revoke all on function private_loja_saas.revoke_api_execute_on_public_routines()
  from public, anon, authenticated, service_role;

do $$
begin
  if not exists (select 1 from pg_event_trigger where evtname = 'public_routine_execute_guard') then
    create event trigger public_routine_execute_guard on ddl_command_end
      when tag in ('CREATE FUNCTION', 'CREATE AGGREGATE')
      execute function private_loja_saas.revoke_api_execute_on_public_routines();
  end if;
exception when insufficient_privilege then
  raise warning 'Sem permissão para criar event trigger: funções futuras NÃO serão fechadas automaticamente.';
end $$;
