-- Cor personalizável da barra superior translúcida da vitrine.
alter table public.store_themes
  add column if not exists header_color text not null default '#f2f2ef'
  check (header_color ~* '^#[0-9a-f]{6}$');

-- Garante que a preferência do banner está disponível para a RPC pública.
alter table public.banners
  add column if not exists image_as_background boolean not null default true;

do $$
declare
  definition text;
  old_theme text := $q$'accent_color', t.accent_color,$q$;
  new_theme text := $q$'accent_color', t.accent_color, 'header_color', t.header_color,$q$;
  old_banner text := $q$'image_url', b.image_url, 'link_url', b.link_url,$q$;
  new_banner text := $q$'image_url', b.image_url, 'image_as_background', b.image_as_background, 'link_url', b.link_url,$q$;
begin
  select pg_get_functiondef('public.get_public_store(text,text,text)'::regprocedure) into definition;

  if position('header_color' in definition) = 0 then
    if position(old_theme in definition) = 0 then
      raise exception 'Não foi possível localizar o tema em get_public_store';
    end if;
    definition := replace(definition, old_theme, new_theme);
  end if;

  if position('image_as_background' in definition) = 0 then
    if position(old_banner in definition) = 0 then
      raise exception 'Não foi possível localizar os banners em get_public_store';
    end if;
    definition := replace(definition, old_banner, new_banner);
  end if;

  execute definition;
end $$;

-- CREATE OR REPLACE pode acionar o guard da migration 0009.
grant execute on function public.get_public_store(text, text, text) to anon, authenticated;
