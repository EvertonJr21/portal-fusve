import { OTIF_AMOSTRA_MIN } from '@/constants'
import { addDias, diasEntre, fmt } from './date'
import type { PeriodoEntrega } from './desempenhoUi'
import { resumir, type AvaliacaoOC, type DesempenhoFornecedor, type ResumoEntrega } from './kpis'
import { contar } from './texto'

/**
 * Recortes da tela Desempenho de Entrega (item 147): período, comparação com o
 * anterior, série por mês, distribuição do tempo de entrega e quem mais pesa nas
 * falhas. Nenhuma definição nova de indicador — tudo passa por `resumir()` (kpis.ts).
 * O período é sempre pela data da OC.
 */

export interface Intervalo {
  de: Date
  ate: Date
}

export function chaveMes(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** `2026-08` → "ago/26". */
export function rotuloMes(chave: string): string {
  const [a, m] = chave.split('-')
  return `${MESES[Number(m) - 1] ?? m}/${a.slice(2)}`
}

function intervaloDoMes(chave: string, deslocar = 0): Intervalo {
  const [a, m] = chave.split('-').map(Number)
  return { de: new Date(a, m - 1 + deslocar, 1), ate: new Date(a, m + deslocar, 0) }
}

/** Período escolhido e o anterior de mesmo tamanho. Um mês escolhido manda no período. `null` = tudo. */
export function intervalos(
  periodo: PeriodoEntrega,
  mes: string | null,
  hoje: Date,
): { atual: Intervalo | null; anterior: Intervalo | null } {
  if (mes) return { atual: intervaloDoMes(mes), anterior: intervaloDoMes(mes, -1) }
  if (periodo === 'tudo') return { atual: null, anterior: null }
  const dias = Number(periodo)
  const de = addDias(hoje, -dias)
  return { atual: { de, ate: hoje }, anterior: { de: addDias(de, -dias - 1), ate: addDias(de, -1) } }
}

export function noIntervalo(avaliacoes: AvaliacaoOC[], i: Intervalo | null): AvaliacaoOC[] {
  if (!i) return avaliacoes
  return avaliacoes.filter((a) => a.dataOC && a.dataOC >= i.de && a.dataOC <= i.ate)
}

export function rotuloIntervalo(i: Intervalo): string {
  return `${fmt(i.de)} a ${fmt(i.ate)}`
}

const entregue = (a: AvaliacaoOC) => a.status === 'no_prazo' || a.status === 'atrasada'

/**
 * Tira da conta as entregas com data estimada (dia da importação), que fazem o
 * fornecedor parecer mais lento do que foi. Sem nenhuma data real, devolve tudo:
 * melhor um número aproximado e avisado do que uma tela vazia.
 */
export function soDatasReais(avaliacoes: AvaliacaoOC[]): { lista: AvaliacaoOC[]; fora: number; temReais: boolean } {
  const temReais = avaliacoes.some((a) => entregue(a) && a.confirmada)
  if (!temReais) return { lista: avaliacoes, fora: 0, temReais }
  const lista = avaliacoes.filter((a) => !entregue(a) || a.confirmada)
  return { lista, fora: avaliacoes.length - lista.length, temReais }
}

export interface MesEntrega {
  chave: string
  rotulo: string
  resumo: ResumoEntrega
  /** Ainda há OC do mês dentro do prazo, sem entrega: o número pode mudar. */
  emAndamento: boolean
}

/** Últimos `n` meses até hoje, sem os meses vazios do começo. */
export function serieMensal(avaliacoes: AvaliacaoOC[], hoje: Date, n = 12): MesEntrega[] {
  const porMes = new Map<string, AvaliacaoOC[]>()
  for (const a of avaliacoes) {
    if (!a.dataOC || a.status === 'cancelada') continue
    const k = chaveMes(a.dataOC)
    porMes.set(k, [...(porMes.get(k) ?? []), a])
  }
  const meses: MesEntrega[] = []
  for (let i = n - 1; i >= 0; i--) {
    const chave = chaveMes(new Date(hoje.getFullYear(), hoje.getMonth() - i, 1))
    const lista = porMes.get(chave) ?? []
    if (!lista.length && !meses.length) continue
    const resumo = resumir(lista)
    meses.push({ chave, rotulo: rotuloMes(chave), resumo, emAndamento: i === 0 || resumo.abertasNoPrazo > 0 })
  }
  return meses
}

export const FAIXAS_TEMPO = [
  { id: '0-3', rotulo: '0–3', min: 0, max: 3 },
  { id: '4-7', rotulo: '4–7', min: 4, max: 7 },
  { id: '8-11', rotulo: '8–11', min: 8, max: 11 },
  { id: '12-15', rotulo: '12–15', min: 12, max: 15 },
  { id: '16-20', rotulo: '16–20', min: 16, max: 20 },
  { id: '21-30', rotulo: '21–30', min: 21, max: 30 },
  { id: '31-45', rotulo: '31–45', min: 31, max: 45 },
  { id: '46', rotulo: '46+', min: 46, max: Infinity },
] as const

export function naFaixa(a: AvaliacaoOC, faixaId: string): boolean {
  const f = FAIXAS_TEMPO.find((x) => x.id === faixaId)
  return !!f && a.leadTimeDias !== null && a.leadTimeDias >= f.min && a.leadTimeDias <= f.max
}

export function distribuicaoTempo(avaliacoes: AvaliacaoOC[]) {
  return FAIXAS_TEMPO.map((f) => {
    const lista = avaliacoes.filter((a) => entregue(a) && naFaixa(a, f.id))
    const atrasadas = lista.filter((a) => a.status === 'atrasada').length
    return { id: f.id, rotulo: f.rotulo, noPrazo: lista.length - atrasadas, atrasadas, total: lista.length }
  })
}

/** OC que chegou no prazo, mas em mais de uma entrega. */
export function fracionadaNoPrazo(a: AvaliacaoOC): boolean {
  return a.status === 'no_prazo' && a.inFull === false
}

export interface PesoFornecedor {
  fornecedorId: number
  fornecedorNome: string
  /** Entregues com atraso + abertas além da data prometida. */
  atrasos: number
  /** No prazo, mas em mais de uma entrega. */
  fracionadas: number
  falhas: number
  avaliadas: number
}

/** Fornecedores que mais derrubam o OTIF, do que mais pesa pro que menos pesa. */
export function pesoNasFalhas(lista: DesempenhoFornecedor[]): PesoFornecedor[] {
  return lista
    .map((f) => {
      const atrasos = f.resumo.atrasadas + f.resumo.abertasVencidas
      const fracionadas = f.avaliacoes.filter(fracionadaNoPrazo).length
      return {
        fornecedorId: f.fornecedorId,
        fornecedorNome: f.fornecedorNome,
        atrasos,
        fracionadas,
        falhas: atrasos + fracionadas,
        avaliadas: f.resumo.avaliadas,
      }
    })
    .filter((f) => f.falhas > 0)
    .sort((a, b) => b.falhas - a.falhas || b.atrasos - a.atrasos || a.fornecedorNome.localeCompare(b.fornecedorNome))
}

/** Entregas mais recentes, da mais antiga pra mais nova (lê da esquerda pra direita). */
export function ultimasEntregas(avaliacoes: AvaliacaoOC[], n = 10): AvaliacaoOC[] {
  return avaliacoes
    .filter(entregue)
    .sort((a, b) => b.dataEntrega!.getTime() - a.dataEntrega!.getTime() || b.oc.id - a.oc.id)
    .slice(0, n)
    .reverse()
}

export type MetricaEntrega = 'otif' | 'prazo' | 'completas' | 'tempo'

export function valorMetrica(r: ResumoEntrega, m: MetricaEntrega): number | null {
  if (m === 'otif') return r.otif
  if (m === 'prazo') return r.onTime
  if (m === 'completas') return r.inFull
  return r.leadTimeMediana
}

export interface Variacao {
  /** Pontos percentuais, ou dias no tempo de entrega. */
  diferenca: number
  melhorou: boolean | null
  texto: string
}

/** Variação contra o período anterior. `null` com menos OCs que a amostra mínima em qualquer um dos lados. */
export function variacao(atual: ResumoEntrega, anterior: ResumoEntrega | null, m: MetricaEntrega): Variacao | null {
  if (!anterior || atual.avaliadas < OTIF_AMOSTRA_MIN || anterior.avaliadas < OTIF_AMOSTRA_MIN) return null
  const a = valorMetrica(atual, m)
  const b = valorMetrica(anterior, m)
  if (a === null || b === null) return null
  // Diferença entre os números como aparecem na tela, pra conta bater com o que se lê.
  const diferenca = m === 'tempo' ? Math.round((a - b) * 10) / 10 : Math.round(a * 100) - Math.round(b * 100)
  const abs = Math.abs(diferenca)
  const num = abs.toLocaleString('pt-BR')
  const unidade = m === 'tempo' ? (abs === 1 ? 'dia' : 'dias') : abs === 1 ? 'ponto' : 'pontos'
  return {
    diferenca,
    melhorou: diferenca === 0 ? null : m === 'tempo' ? diferenca < 0 : diferenca > 0,
    texto: diferenca === 0 ? 'igual' : `${num} ${unidade}`,
  }
}

export type SituacaoLista = 'todas' | 'no_prazo' | 'atrasada' | 'aberta_vencida' | 'fracionada'
export type OrdemLista = 'atraso' | 'recente' | 'tempo'

export function filtrarLista(avaliacoes: AvaliacaoOC[], s: SituacaoLista): AvaliacaoOC[] {
  if (s === 'todas') return avaliacoes.filter((a) => entregue(a) || a.status === 'aberta_vencida')
  if (s === 'fracionada') return avaliacoes.filter((a) => entregue(a) && a.inFull === false)
  return avaliacoes.filter((a) => a.status === s)
}

export function ordenarLista(avaliacoes: AvaliacaoOC[], o: OrdemLista): AvaliacaoOC[] {
  const data = (a: AvaliacaoOC) => a.dataOC?.getTime() ?? 0
  return [...avaliacoes].sort((a, b) => {
    if (o === 'atraso' && a.diasAtraso !== b.diasAtraso) return b.diasAtraso - a.diasAtraso
    if (o === 'tempo' && a.leadTimeDias !== b.leadTimeDias) return (b.leadTimeDias ?? -1) - (a.leadTimeDias ?? -1)
    return data(b) - data(a) || b.oc.id - a.oc.id
  })
}

/** Dias que faltaram (negativo) ou sobraram até a data prometida. */
export function folga(a: AvaliacaoOC): number | null {
  return a.dataEntrega && a.dataPrometida ? diasEntre(a.dataEntrega, a.dataPrometida) : null
}

/** Uma frase com o que mais importa no recorte. */
export function fraseResumo(r: ResumoEntrega, pesos: PesoFornecedor[]): string {
  if (!r.avaliadas) return 'Nenhuma OC avaliada neste recorte.'
  const partes = [
    `De ${contar(r.avaliadas, 'OC avaliada')}, ${r.noPrazo.toLocaleString('pt-BR')} ${r.noPrazo === 1 ? 'chegou' : 'chegaram'} no prazo`,
  ]
  if (r.leadTimeMediana !== null) {
    partes[0] += `; metade das entregas leva até ${contar(Math.round(r.leadTimeMediana), 'dia')}`
  }
  const total = pesos.reduce((n, p) => n + p.falhas, 0)
  if (pesos.length > 3 && total >= OTIF_AMOSTRA_MIN) {
    const tres = pesos.slice(0, 3).reduce((n, p) => n + p.falhas, 0)
    partes.push(`Três fornecedores somam ${Math.round((tres / total) * 100)}% dos atrasos e entregas fracionadas`)
  }
  return `${partes.join('. ')}.`
}
