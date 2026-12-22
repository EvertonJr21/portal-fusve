import type { Produto } from '@/data/produtos'

/** Remove acentos, padroniza em maiúsculas e junta espaços repetidos — o catálogo do SoulMV vem sem acento. */
export function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
}
const normalizar = normalizarTexto

/** Nomes já normalizados de cada base: a busca roda a cada letra digitada sobre ~20 mil produtos. */
const nomesNormalizados = new WeakMap<Produto[], string[]>()
function nomesDe(produtos: Produto[]): string[] {
  let nomes = nomesNormalizados.get(produtos)
  if (!nomes) {
    nomes = produtos.map((p) => normalizar(p.nome))
    nomesNormalizados.set(produtos, nomes)
  }
  return nomes
}

/**
 * Busca no catálogo SoulMV, usada pelo autocomplete de Pareceres e de Contratos.
 *
 * - Termo só com dígitos → busca por código (prefixo); o código exato vem primeiro.
 * - Termo com texto → todas as palavras precisam aparecer no nome, em qualquer ordem
 *   ("LUVA PROC M" acha "LUVA PARA PROCEDIMENTO TAM M"). Nomes que começam com a
 *   primeira palavra digitada vêm antes dos que só a contêm no meio.
 */
export function buscarProdutos(produtos: Produto[], termo: string, limite = 14): Produto[] {
  const q = normalizar(termo)
  if (!q) return []

  if (/^\d+$/.test(q)) {
    const exato = produtos.find((p) => p.cod === q)
    const prefixo = produtos.filter((p) => p.cod !== q && p.cod.startsWith(q))
    return (exato ? [exato, ...prefixo] : prefixo).slice(0, limite)
  }

  const palavras = q.split(/\s+/)
  const inicio: Produto[] = []
  const meio: Produto[] = []
  const nomes = nomesDe(produtos)
  for (const [i, p] of produtos.entries()) {
    const nome = nomes[i]
    if (!palavras.every((w) => nome.includes(w) || p.cod === w)) continue
    if (nome.startsWith(palavras[0])) inicio.push(p)
    else meio.push(p)
    if (inicio.length >= limite) break
  }
  return [...inicio, ...meio].slice(0, limite)
}
