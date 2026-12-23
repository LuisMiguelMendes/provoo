-- Reaplica o EXECUTE exigido pela policy do bucket store-assets.
-- O upload continua restrito pela função, que confere loja, usuário e área.
grant execute on function public.can_manage_assets(text) to authenticated;
