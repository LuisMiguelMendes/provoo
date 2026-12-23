-- Permite optar entre imagem de fundo ou imagem exibida ao lado do texto.
alter table public.banners add column if not exists image_as_background boolean not null default true;

-- Expõe a opção à vitrine pública sem alterar o restante do contrato da RPC.
do $$
declare
  definition text;
  old_fragment text := '''image_url'', b.image_url, ''link_url'', b.link_url,';
  new_fragment text := '''image_url'', b.image_url, ''image_as_background'', b.image_as_background, ''link_url'', b.link_url,';
begin
  select pg_get_functiondef('public.get_public_store(text,text,text)'::regprocedure) into definition;
  if position(old_fragment in definition) = 0 then
    raise exception 'Não foi possível localizar a composição de banners em get_public_store';
  end if;
  execute replace(definition, old_fragment, new_fragment);
end $$;

grant execute on function public.get_public_store(text, text, text) to anon, authenticated;
