-- Logo independente para o cabeçalho/rodapé do catálogo público.
alter table public.stores add column if not exists catalog_logo_url text
  check (catalog_logo_url is null or (catalog_logo_url ~* '^https?://' and char_length(catalog_logo_url) <= 600));

-- Inclui a nova URL na resposta pública, mantendo o contrato e as demais regras da RPC.
do $$
declare
  definition text;
  old_fragment text := '''favicon_url'', s.favicon_url)';
  new_fragment text := '''favicon_url'', s.favicon_url, ''catalog_logo_url'', s.catalog_logo_url)';
begin
  select pg_get_functiondef('public.get_public_store(text,text,text)'::regprocedure) into definition;
  if position(old_fragment in definition) = 0 then
    raise exception 'Não foi possível localizar a composição de store em get_public_store';
  end if;
  execute replace(definition, old_fragment, new_fragment);
end $$;

grant execute on function public.get_public_store(text, text, text) to anon, authenticated;
