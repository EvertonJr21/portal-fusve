/**
 * Regras puras do módulo Cotações (item 120): solicitação lida do PDF do
 * SoulMV, revisada na tela e enviada pra gerar a planilha da FUSVE.
 */

/** Linhas de item que a planilha de cotação comporta (6–155). */
export const CAPACIDADE_COTACAO = 150

export interface ItemCotacao {
  /** Chave local, só pra lista da tela. */
  id: string
  seq: number
  descricao: string
  quantidade: string
  unidade: string
  incluir: boolean
}

export interface SolicitacaoCotacao {
  /** Chave local (o nº pode ser editado na revisão). */
  id: string
  numero: string
  solicitante: string
  centroCustos: string
  itens: ItemCotacao[]
  /** Arquivo de onde veio. */
  arquivo: string
}

/** Como a função da Vercel devolve cada solicitação. */
export interface SolicitacaoLida {
  numero: number
  solicitante?: string
  centro_custos?: string
  itens: { seq: number; descricao: string; quantidade: number; unidade: string }[]
}

function novoId(): string {
  return crypto.randomUUID()
}

export function deSolicitacaoLida(s: SolicitacaoLida, arquivo: string): SolicitacaoCotacao {
  return {
    id: novoId(),
    numero: String(s.numero),
    solicitante: s.solicitante ?? '',
    centroCustos: s.centro_custos ?? '',
    arquivo,
    itens: s.itens.map((it) => ({
      id: novoId(),
      seq: it.seq,
      descricao: it.descricao,
      quantidade: String(it.quantidade).replace('.', ','),
      unidade: it.unidade,
      incluir: true,
    })),
  }
}

export function itemVazio(seq: number): ItemCotacao {
  return { id: novoId(), seq, descricao: '', quantidade: '1', unidade: 'UND', incluir: true }
}

export function lerQuantidade(texto: string): number | null {
  const limpo = texto.trim().replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(limpo)) return null
  const n = Number(limpo)
  return n > 0 ? n : null
}

export function itensIncluidos(s: SolicitacaoCotacao): ItemCotacao[] {
  return s.itens.filter((i) => i.incluir)
}

/** Problemas que impedem gerar a planilha (lista vazia = pode gerar). */
export function problemasSolicitacao(s: SolicitacaoCotacao): string[] {
  const erros: string[] = []
  if (!/^\d+$/.test(s.numero.trim())) erros.push('Informe o número da solicitação (só dígitos).')
  const itens = itensIncluidos(s)
  if (!itens.length) erros.push('Marque ao menos um item.')
  if (itens.length > CAPACIDADE_COTACAO)
    erros.push(`A planilha comporta até ${CAPACIDADE_COTACAO} itens — desmarque ${itens.length - CAPACIDADE_COTACAO}.`)
  const semDescricao = itens.filter((i) => !i.descricao.trim()).length
  if (semDescricao) erros.push(`${semDescricao} item(ns) sem descrição.`)
  const qtdRuim = itens.filter((i) => lerQuantidade(i.quantidade) === null).length
  if (qtdRuim) erros.push(`${qtdRuim} item(ns) com quantidade inválida.`)
  return erros
}

/** Corpo enviado pra /api/gerar-cotacao. */
export function paraEnvio(s: SolicitacaoCotacao): SolicitacaoLida {
  return {
    numero: Number(s.numero.trim()),
    solicitante: s.solicitante.trim(),
    centro_custos: s.centroCustos.trim(),
    itens: itensIncluidos(s).map((it, i) => ({
      seq: i + 1,
      descricao: it.descricao.trim(),
      quantidade: lerQuantidade(it.quantidade) ?? 0,
      unidade: it.unidade.trim().toUpperCase() || 'UND',
    })),
  }
}

export function nomeArquivoCotacao(numero: string): string {
  return `Cotacao_${numero.trim() || 'sem-numero'}.xlsx`
}

/**
 * Junta as solicitações recém-lidas às que já estão na tela. O mesmo nº lido de
 * novo substitui a anterior (o PDF mais novo vale); devolve quais foram trocadas.
 */
export function juntarSolicitacoes(
  atuais: SolicitacaoCotacao[],
  novas: SolicitacaoCotacao[],
): { lista: SolicitacaoCotacao[]; substituidas: string[] } {
  const substituidas: string[] = []
  const lista = [...atuais]
  for (const n of novas) {
    const i = lista.findIndex((s) => s.numero === n.numero)
    if (i >= 0) {
      lista[i] = n
      substituidas.push(n.numero)
    } else lista.push(n)
  }
  return { lista, substituidas }
}
