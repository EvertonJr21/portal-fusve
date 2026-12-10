import { contar } from './texto'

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
  /** Código do produto (só no relatório do Bionexo). */
  codigo?: string
}

/** Colunas de fornecedor que cabem na planilha impressa (E..I e AF..AH). */
export const MAX_FORNECEDORES_COTACAO = 8

/** Resposta de um fornecedor a um item, lida do relatório do Bionexo (item 122). */
export interface RespostaBionexo {
  /** Item da tela a que a resposta se refere. */
  itemId: string
  fornecedor: string
  item: string
  marca: string
  embalagem: string
  quantidade: number | null
  preco: number | null
  total: number | null
  status: string
  observacao: string
}

export interface DadosBionexo {
  formaPagamento: string
  respostas: RespostaBionexo[]
  /** Fornecedores que vão para a planilha, na ordem das colunas (até 8). */
  fornecedores: string[]
}

/** Resumo de um fornecedor do Bionexo, pra escolher quem vai pra planilha. */
export interface ResumoFornecedor {
  nome: string
  /** Itens (marcados) que ele cotou. */
  itens: number
  /** Itens em que tem o menor preço (empate conta pros dois). */
  vitorias: number
  /** Soma de preço × quantidade dos itens que cotou. */
  total: number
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
  /** Respostas dos fornecedores, quando veio do relatório do Bionexo (item 122). */
  bionexo?: DadosBionexo
}

/** Como a função da Vercel devolve cada solicitação. */
export interface SolicitacaoLida {
  numero: number | null
  solicitante?: string
  centro_custos?: string
  itens: { seq: number; descricao: string; quantidade: number; unidade: string; codigo?: string; precos?: (number | null)[] }[]
  /** Só no envio (a leitura do PDF não traz). */
  condicoes?: { rotulo: string; valor: string }[]
  /** Só na leitura do relatório do Bionexo. */
  bionexo?: {
    forma_pagamento: string
    respostas: {
      seq: number
      fornecedor: string
      item: string
      marca: string
      embalagem: string
      quantidade: number | null
      preco: number | null
      total: number | null
      status: string
      observacao: string
    }[]
  }
  /** Só no envio: nomes na linha 4 e a aba "Respostas". */
  fornecedores?: string[]
  respostas?: RespostaEnvio[]
}

/** Linha da aba "Respostas" da planilha. */
export interface RespostaEnvio {
  item: number
  codigo: string
  produto: string
  fornecedor: string
  marca: string
  ofertado: string
  embalagem: string
  quantidade: number | null
  preco: number | null
  total: number | null
  na_planilha: boolean
  menor: boolean
  status: string
  observacao: string
}

function novoId(): string {
  return crypto.randomUUID()
}

export function deSolicitacaoLida(s: SolicitacaoLida, arquivo: string): SolicitacaoCotacao {
  const itens: ItemCotacao[] = s.itens.map((it) => ({
    id: novoId(),
    seq: it.seq,
    descricao: it.descricao,
    quantidade: String(it.quantidade).replace('.', ','),
    unidade: it.unidade,
    incluir: true,
    ...(it.codigo ? { codigo: it.codigo } : {}),
  }))
  const sol: SolicitacaoCotacao = {
    id: novoId(),
    numero: s.numero == null ? '' : String(s.numero),
    solicitante: s.solicitante ?? '',
    centroCustos: s.centro_custos ?? '',
    arquivo,
    condicoes: condicoesPadrao(),
    itens,
  }
  if (s.bionexo) {
    const porSeq = new Map(itens.map((i) => [i.seq, i.id]))
    const respostas: RespostaBionexo[] = s.bionexo.respostas.flatMap((r) => {
      const itemId = porSeq.get(r.seq)
      return itemId ? [{ ...r, itemId }] : []
    })
    sol.bionexo = { formaPagamento: s.bionexo.forma_pagamento, respostas, fornecedores: [] }
    sol.bionexo.fornecedores = fornecedoresPadrao(sol)
    const pagto = sol.condicoes.find((c) => c.rotulo === 'Forma Pagto')
    if (pagto) pagto.valor = s.bionexo.forma_pagamento
  }
  return sol
}

/** Menor preço de cada fornecedor por item (só respostas com preço). */
function precosPorItem(s: SolicitacaoCotacao): Map<string, Map<string, number>> {
  const mapa = new Map<string, Map<string, number>>()
  for (const r of s.bionexo?.respostas ?? []) {
    if (r.preco == null || !r.fornecedor) continue
    const doItem = mapa.get(r.itemId) ?? new Map<string, number>()
    const atual = doItem.get(r.fornecedor)
    if (atual == null || r.preco < atual) doItem.set(r.fornecedor, r.preco)
    mapa.set(r.itemId, doItem)
  }
  return mapa
}

/**
 * Fornecedores do Bionexo, do mais vantajoso pro menos: mais itens com o menor
 * preço, depois mais itens cotados, depois menor total. Só itens marcados.
 */
export function resumoFornecedores(s: SolicitacaoCotacao): ResumoFornecedor[] {
  const precos = precosPorItem(s)
  const resumo = new Map<string, ResumoFornecedor>()
  for (const r of s.bionexo?.respostas ?? []) {
    if (r.fornecedor && !resumo.has(r.fornecedor)) resumo.set(r.fornecedor, { nome: r.fornecedor, itens: 0, vitorias: 0, total: 0 })
  }
  for (const it of itensIncluidos(s)) {
    const doItem = precos.get(it.id)
    if (!doItem) continue
    const menor = Math.min(...doItem.values())
    const qtd = lerQuantidade(it.quantidade) ?? 0
    for (const [nome, preco] of doItem) {
      const f = resumo.get(nome)!
      f.itens++
      f.total += preco * qtd
      if (preco === menor) f.vitorias++
    }
  }
  return [...resumo.values()].sort(
    (a, b) => b.vitorias - a.vitorias || b.itens - a.itens || a.total - b.total || a.nome.localeCompare(b.nome),
  )
}

/** Os 8 primeiros do resumo — quem tem o menor preço de algum item entra antes. */
export function fornecedoresPadrao(s: SolicitacaoCotacao): string[] {
  return resumoFornecedores(s)
    .slice(0, MAX_FORNECEDORES_COTACAO)
    .map((f) => f.nome)
}

/** Marca/desmarca um fornecedor; a ordem das colunas segue o resumo. */
export function alternarFornecedor(s: SolicitacaoCotacao, nome: string): SolicitacaoCotacao {
  if (!s.bionexo) return s
  const atuais = new Set(s.bionexo.fornecedores)
  if (atuais.has(nome)) atuais.delete(nome)
  else if (atuais.size < MAX_FORNECEDORES_COTACAO) atuais.add(nome)
  const ordem = resumoFornecedores(s).map((f) => f.nome)
  return { ...s, bionexo: { ...s.bionexo, fornecedores: ordem.filter((n) => atuais.has(n)) } }
}

/** Quantas respostas o item recebeu e o menor preço entre elas. */
export function respostasDoItem(s: SolicitacaoCotacao, itemId: string): { respostas: number; menor: number | null } {
  const doItem = (s.bionexo?.respostas ?? []).filter((r) => r.itemId === itemId)
  const precos = doItem.map((r) => r.preco).filter((p): p is number => p != null)
  return { respostas: doItem.length, menor: precos.length ? Math.min(...precos) : null }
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
  if (semDescricao) erros.push(`${contar(semDescricao, 'item sem descrição', 'itens sem descrição')}.`)
  const qtdRuim = itens.filter((i) => lerQuantidade(i.quantidade) === null).length
  if (qtdRuim) erros.push(`${contar(qtdRuim, 'item com quantidade inválida', 'itens com quantidade inválida')}.`)
  const condicoes = s.condicoes.filter((c) => c.rotulo.trim())
  if (s.condicoes.some((c) => !c.rotulo.trim() && c.valor.trim()))
    erros.push('Dê um nome a todo campo do rodapé que tem valor (ex.: Marca).')
  if (condicoes.length > MAX_CONDICOES)
    erros.push(`O rodapé comporta até ${MAX_CONDICOES} campos — tire ${condicoes.length - MAX_CONDICOES}.`)
  if (s.bionexo && s.bionexo.fornecedores.length > MAX_FORNECEDORES_COTACAO)
    erros.push(`A planilha comporta até ${MAX_FORNECEDORES_COTACAO} fornecedores.`)
  return erros
}

/** Corpo enviado pra /api/gerar-cotacao. */
export function paraEnvio(s: SolicitacaoCotacao): SolicitacaoLida {
  const incluidos = itensIncluidos(s)
  const fornecedores = s.bionexo?.fornecedores ?? []
  const precos = precosPorItem(s)
  const envio: SolicitacaoLida = {
    numero: Number(s.numero.trim()),
    solicitante: s.solicitante.trim(),
    centro_custos: s.centroCustos.trim(),
    itens: incluidos.map((it, i) => ({
      seq: i + 1,
      descricao: it.descricao.trim(),
      quantidade: lerQuantidade(it.quantidade) ?? 0,
      unidade: it.unidade.trim().toUpperCase() || 'UND',
      ...(fornecedores.length ? { precos: fornecedores.map((f) => precos.get(it.id)?.get(f) ?? null) } : {}),
    })),
    condicoes: s.condicoes
      .filter((c) => c.rotulo.trim())
      .map((c) => ({ rotulo: c.rotulo.trim(), valor: c.valor.trim() })),
  }
  if (s.bionexo) {
    envio.fornecedores = fornecedores
    const escolhidos = new Set(fornecedores)
    envio.respostas = incluidos.flatMap((it, i) => {
      const doItem = precos.get(it.id)
      const menor = doItem?.size ? Math.min(...doItem.values()) : null
      return s
        .bionexo!.respostas.filter((r) => r.itemId === it.id)
        .sort((a, b) => (a.preco ?? Infinity) - (b.preco ?? Infinity))
        .map((r) => ({
          item: i + 1,
          codigo: it.codigo ?? '',
          produto: it.descricao.trim(),
          fornecedor: r.fornecedor,
          marca: r.marca,
          ofertado: r.item,
          embalagem: r.embalagem,
          quantidade: r.quantidade,
          preco: r.preco,
          total: r.total,
          na_planilha: escolhidos.has(r.fornecedor),
          menor: r.preco != null && r.preco === menor,
          status: r.status,
          observacao: r.observacao,
        }))
    })
  }
  return envio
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
      const antiga = lista[i]
      const condicoes = antiga.condicoes.map((c) =>
        // o relatório do Bionexo traz a forma de pagamento; só preenche se estava vazia
        n.bionexo && c.rotulo === 'Forma Pagto' && !c.valor.trim() ? { ...c, valor: n.bionexo.formaPagamento } : c,
      )
      // o Bionexo não traz o solicitante: mantém o do PDF do SoulMV lido antes
      lista[i] = { ...n, condicoes, solicitante: n.solicitante || antiga.solicitante }
      substituidas.push(n.numero)
    } else lista.push(n)
  }
  return { lista, substituidas }
}
