-- ════════════════════════════════════════════════════════════════
-- 0006 — Storage: bucket público de imagens, escrita restrita por loja
--
-- Caminho EXATO do objeto:  {store_id}/{logo|cover|banner|favicon|product}/{uuid}.{jpg|jpeg|png|webp}
-- O servidor extrai a loja e o tipo do próprio caminho e valida a permissão:
--   product → 'catalog'    logo | cover | banner | favicon → 'theme'
-- Caminhos fora do padrão (subpastas extras, "../", outro formato) são recusados.
-- Bucket público = qualquer pessoa pode LER um arquivo se souber a URL (imagens
-- da vitrine). Não há política de SELECT para anon: ninguém consegue LISTAR o bucket.
-- Limites: 5 MB e apenas JPEG/PNG/WebP (sem SVG, que pode carregar script).
-- ════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('store-assets', 'store-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_manage_assets(object_path text) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare m text[];
begin
  m := pg_catalog.regexp_match(object_path,
    '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/(logo|cover|banner|favicon|product)/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
  if m is null then return false; end if;
  if m[2] = 'product' then return public.has_perm(m[1]::uuid, 'catalog'); end if;
  return public.has_perm(m[1]::uuid, 'theme');
end $$;

-- Quem escreve também precisa "enxergar" o objeto (upsert/replace/delete).
create policy store_assets_select on storage.objects for select to authenticated
  using (bucket_id = 'store-assets' and public.can_manage_assets(name));
create policy store_assets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'store-assets' and public.can_manage_assets(name));
create policy store_assets_update on storage.objects for update to authenticated
  using (bucket_id = 'store-assets' and public.can_manage_assets(name))
  with check (bucket_id = 'store-assets' and public.can_manage_assets(name));
create policy store_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'store-assets' and public.can_manage_assets(name));
