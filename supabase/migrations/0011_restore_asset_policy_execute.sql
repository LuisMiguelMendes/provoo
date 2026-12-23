-- Restaura a permissão necessária após can_manage_assets ser recriada.
-- O event trigger da migration 0009 revoga EXECUTE em CREATE OR REPLACE FUNCTION.
grant execute on function public.can_manage_assets(text) to authenticated;
