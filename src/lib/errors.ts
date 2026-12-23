export function errMsg(e: unknown): string {
  const m = (e as { message?: string } | null)?.message
  if (!m) return 'Não foi possível concluir a operação.'
  // nunca mostrar SQL / detalhes internos ao usuário
  if (/violates|constraint|syntax|relation|function public|PGRST|JWT/i.test(m)) {
    if (/row-level security|42501|permission denied/i.test(m)) return 'Você não tem permissão para esta operação.'
    return 'Dados inválidos ou operação não permitida.'
  }
  return m.length > 160 ? 'Não foi possível concluir a operação.' : m
}
