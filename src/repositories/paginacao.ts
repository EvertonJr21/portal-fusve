/**
 * Leitura completa de tabelas grandes (item 125 — regra de back end 2).
 *
 * O PostgREST do Supabase devolve no máximo 1.000 linhas por pedido, mesmo sem
 * `.limit()` e sem avisar que cortou. Bug real duas vezes: `forns` (item 41) e
 * `ocs`/`sols` (item 125 — as OCs mais antigas sumiam das telas e da
 * comparação "já existe?" da importação). Toda listagem de tabela que pode
 * passar de 1.000 linhas passa por aqui.
 *
 * A consulta **precisa** ter uma ordenação com desempate único (a chave
 * primária por último): sem isso `.range()` pode pular ou repetir linha entre
 * as páginas.
 */

export const TAMANHO_PAGINA = 1000

/** Quantos ids vão num `.in()` — mantém o endereço do pedido curto. */
export const TAMANHO_LOTE_IDS = 150

type Pagina<T> = PromiseLike<{ data: T[] | null; error: unknown }>

export async function buscarTudo<T>(consulta: (de: number, ate: number) => Pagina<T>): Promise<T[]> {
  const todas: T[] = []
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA) {
    const { data, error } = await consulta(inicio, inicio + TAMANHO_PAGINA - 1)
    if (error) throw error
    const pagina = data ?? []
    todas.push(...pagina)
    if (pagina.length < TAMANHO_PAGINA) return todas
  }
}

/** Divide uma lista de ids em lotes para usar em `.in()`. */
export function emLotes<T>(itens: readonly T[], tamanho = TAMANHO_LOTE_IDS): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho))
  return lotes
}
