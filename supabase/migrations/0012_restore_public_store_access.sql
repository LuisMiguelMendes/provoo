-- 0010 recriou funções após o guard de EXECUTE da migration 0009.
-- Sem estes grants, o upload e a consulta pública da loja falham.
grant execute on function public.can_manage_assets(text) to authenticated;
grant execute on function public.get_public_store(text, text, text) to anon, authenticated;
