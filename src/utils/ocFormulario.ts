import type { Fornecedor, OC, Solicitacao } from '@/types'
import { getHoje, parseDMY } from './date'
import { normalizarTexto } from './produtos'

/**
 * Regras do formulário de OC (item 110) — reaproveitar o que já está no
 * portal em vez de digitar de novo: fornecedores e estoques já usados,
 * solicitação de origem e o último pedido do mesmo fornecedor.
 */

/** Quantas OCs cada fornecedor (código SoulMV) já tem — sobe na busca do formulário. */
export function usoFornecedoresEmOCs(ocs: OC[]): Map<number, number> {
  const uso = new Map<number, number>()
  for (const o of ocs) if (o.fornecedorId !== null) uso.set(o.fornecedorId, (uso.get(o.fornecedorId) ?? 0) + 1)
  return uso
}

/** Estoques já usados, do mais frequente pro menos (sugestões do campo Estoque). */
export function estoquesMaisUsados(ocs: OC[], limite = 30): string[] {
  const cont = new Map<string, number>()
  for (const o of ocs) {
    const e = (o.estoque ?? '').trim().toUpperCase()
    if (e) cont.set(e, (cont.get(e) ?? 0) + 1)
  }
  return [...cont.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limite)
    .map(([e]) => e)
}

/** OC mais recente do fornecedor (por código; sem código, pelo nome). */
export function ultimaOCDoFornecedor(ocs: OC[], fornecedorId: number | null, nome: string, ignorarId?: number): OC | null {
  const chave = normalizarTexto(nome)
  const doForn = ocs.filter(
    (o) => o.id !== ignorarId && (fornecedorId !== null ? o.fornecedorId === fornecedorId : !!chave && normalizarTexto(o.fornecedorNome) === chave),
  )
  if (!doForn.length) return null
  const t = (o: OC) => parseDMY(o.dataSolic)?.getTime() ?? 0
  return doForn.sort((a, b) => t(b) - t(a) || b.id - a.id)[0]
}

/** Fornecedor do cadastro com exatamente esse nome (sem acento/maiúsculas). */
export function acharFornecedorPorNome(cadastro: Fornecedor[], nome: string): Fornecedor | null {
  const chave = normalizarTexto(nome)
  return chave ? (cadastro.find((f) => normalizarTexto(f.nome) === chave) ?? null) : null
}

/** Solicitações pelo número (começando pelo que foi digitado) ou por palavras do produto/solicitante. */
export function buscarSolicitacoes(sols: Solicitacao[], termo: string, limite = 8): Solicitacao[] {
  const t = termo.trim()
  if (!t) return []
  if (/^\d+$/.test(t)) return sols.filter((s) => String(s.id).startsWith(t)).sort((a, b) => b.id - a.id).slice(0, limite)
  const palavras = normalizarTexto(t).split(' ').filter(Boolean)
  return sols
    .filter((s) => {
      const alvo = normalizarTexto(`${s.produto} ${s.solicitante}`)
      return palavras.every((p) => alvo.includes(p))
    })
    .sort((a, b) => b.id - a.id)
    .slice(0, limite)
}

/**
 * Só o que o formulário mudou na OC. Gravar a linha inteira desfazia o que outra
 * pessoa, ou uma importação, tivesse gravado enquanto o formulário estava aberto.
 */
export function alteracoesOC(antes: OC, depois: Partial<OC>): Partial<OC> {
  const vazio = (v: unknown) => (v === '' || v === undefined ? null : v)
  return Object.fromEntries(
    Object.entries(depois).filter(([campo, valor]) => vazio(valor) !== vazio(antes[campo as keyof OC])),
  ) as Partial<OC>
}

/**
 * Data de entrega que não pode estar certa. Só confere a que foi digitada agora: o
 * MV tem entradas anteriores à OC (compra regularizada depois), e elas ficam como estão.
 */
export function problemaDatasEntrega(oc: OC, nova: { total: string | null; parcial: string | null }): string | null {
  const emissao = parseDMY(oc.dataSolic)
  const conferir = (texto: string | null, atual: string | null, nome: string) => {
    const d = texto !== atual ? parseDMY(texto) : null
    if (!d) return null
    if (d > getHoje()) return `A ${nome} não pode ser no futuro.`
    if (emissao && d < emissao) return `A ${nome} é anterior à data da OC (${oc.dataSolic}). Confira o ano.`
    return null
  }
  return conferir(nova.total, oc.dataEntregaReal, 'entrega total') ?? conferir(nova.parcial, oc.dataParcial, '1ª entrega parcial')
}
