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

/**
 * Linha do rodapé da planilha (item 121): nome do campo e um valor opcional,
 * repetido na coluna de todos os fornecedores (vazio = o fornecedor preenche).
 */
export interface CondicaoCotacao {
  id: string
  rotulo: string
  valor: string
  /** O frete não sai nem muda de nome: a fórmula do total soma a linha dele. */
  fixo?: boolean
}

/** Linhas do rodapé que a planilha comporta (161–170), contando o frete. */
export const MAX_CONDICOES = 10
export const CONDICOES_PADRAO = ['Data Entrega', 'Frete R$', 'Forma Pagto', 'Disponibilidade'] as const
export const SUGESTOES_CONDICAO = ['Marca', 'Medida', 'Fabricante', 'Registro ANVISA', 'Validade da proposta'] as const

export function condicoesPadrao(): CondicaoCotacao[] {
  return CONDICOES_PADRAO.map((rotulo) => ({ id: novoId(), rotulo, valor: '', fixo: rotulo === 'Frete R$' || undefined }))
}

export function novaCondicao(rotulo = ''): CondicaoCotacao {
  return { id: novoId(), rotulo, valor: '' }
}

/** Cópia das condições (ids novos) — pra "usar em todas as solicitações". */
export function copiarCondicoes(lista: CondicaoCotacao[]): CondicaoCotacao[] {
  return lista.map((c) => ({ ...c, id: novoId() }))
}

export interface SolicitacaoCotacao {
  /** Chave local (o nº pode ser editado na revisão). */
  id: string
  numero: string
  solicitante: string
  centroCustos: string
  itens: ItemCotacao[]
  condicoes: CondicaoCotacao[]
  /** Arquivo de onde veio. */
  arquivo: string
}

/** Como a função da Vercel devolve cada solicitação. */
export interface SolicitacaoLida {
  numero: number
  solicitante?: string
  centro_custos?: string
  itens: { seq: number; descricao: string; quantidade: number; unidade: string }[]
  /** Só no envio (a leitura do PDF não traz). */
  condicoes?: { rotulo: string; valor: string }[]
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
    condicoes: condicoesPadrao(),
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
  const condicoes = s.condicoes.filter((c) => c.rotulo.trim())
  if (s.condicoes.some((c) => !c.rotulo.trim() && c.valor.trim()))
    erros.push('Dê um nome a todo campo do rodapé que tem valor (ex.: Marca).')
  if (condicoes.length > MAX_CONDICOES)
    erros.push(`O rodapé comporta até ${MAX_CONDICOES} campos — tire ${condicoes.length - MAX_CONDICOES}.`)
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
    condicoes: s.condicoes
      .filter((c) => c.rotulo.trim())
      .map((c) => ({ rotulo: c.rotulo.trim(), valor: c.valor.trim() })),
  }
}

export function nomeArquivoCotacao(numero: string): string {
  return `Cotacao_${numero.trim() || 'sem-numero'}.xlsx`
}

/**
 * Junta as solicitações recém-lidas às que já estão na tela. O mesmo nº lido de
 * novo substitui a anterior (o PDF mais novo vale, mas o rodapé já editado é
 * mantido); devolve quais foram trocadas.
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
      lista[i] = { ...n, condicoes: lista[i].condicoes }
      substituidas.push(n.numero)
    } else lista.push(n)
  }
  return { lista, substituidas }
}
