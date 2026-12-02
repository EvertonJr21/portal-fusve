/**
 * Texto legível de qualquer erro mostrado na tela. O erro do Supabase é um
 * objeto comum (não `instanceof Error`), então sem isso a tela só mostrava o
 * texto genérico ("Erro ao salvar parecer") e escondia o motivo real.
 */
export function textoErro(err: unknown, padrao = 'Erro desconhecido'): string {
  if (err instanceof Error && err.message && !('code' in err)) return err.message
  if (err && typeof err === 'object') {
    const e = err as { message?: unknown; code?: unknown; details?: unknown }
    const msg = typeof e.message === 'string' ? e.message : ''
    const coluna = /Could not find the '([^']+)' column/.exec(msg) ?? /column "?([\w.]+)"? does not exist/.exec(msg)
    if (e.code === 'PGRST204' || e.code === '42703' || coluna) {
      return `O banco ainda não tem a coluna "${coluna?.[1] ?? '?'}" — falta rodar uma migration no Supabase.`
    }
    if (e.code === '42501' || /row-level security/i.test(msg)) {
      return 'Sem permissão para gravar esses dados (verifique suas permissões no módulo).'
    }
    if (msg) return typeof e.details === 'string' && e.details ? `${msg} (${e.details})` : msg
  }
  if (typeof err === 'string' && err) return err
  return padrao
}
