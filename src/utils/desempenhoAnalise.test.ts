import { describe, expect, it } from 'vitest'
import type { OC } from '@/types'
import {
  distribuicaoTempo, filtrarLista, folga, fraseResumo, intervalos, noIntervalo, ordenarLista, pesoNasFalhas, rotuloMes,
  serieMensal, soDatasReais, ultimasEntregas, variacao,
} from './desempenhoAnalise'
import { avaliarOCs, desempenhoPorFornecedor, resumir } from './kpis'

const HOJE = new Date(2026, 10, 20) // 20/11/2026
let seq = 1
function oc(dataSolic: string, entrega: string | null, p: Partial<OC> = {}): OC {
  return {
    id: seq++, dataSolic, fornecedorNome: 'FORNECEDOR TESTE', fornecedorId: 1, sit: entrega ? 'Atendida' : 'Autorizada',
    estoque: 'SUP CAF', solicitacaoId: null, cobrado: false, previsaoForn: null, previsaoForn2: null, dataEntregaReal: entrega,
    dataParcial: null, dataEntregaOrigem: entrega ? 'mv' : null, entradaMv: '', qtdEntradas: 1, diasAtraso: 0, hospitalId: 'huv',
    proximaAcao: null, motivoAtraso: null, ultimaMovimentacao: null, previsaoDescumprida: false, ...p,
  }
}
const av = (...ocs: OC[]) => avaliarOCs(ocs, new Map(), 15, HOJE)

describe('intervalos', () => {
  it('o período anterior tem o mesmo tamanho e não se sobrepõe', () => {
    const { atual, anterior } = intervalos('30', null, HOJE)
    expect(atual!.de).toEqual(new Date(2026, 9, 21))
    expect(anterior!.ate).toEqual(new Date(2026, 9, 20))
    expect(anterior!.de).toEqual(new Date(2026, 8, 20))
  })
  it('mês escolhido manda no período e compara com o mês anterior, inclusive na virada do ano', () => {
    const { atual, anterior } = intervalos('90', '2026-01', HOJE)
    expect([atual!.de, atual!.ate]).toEqual([new Date(2026, 0, 1), new Date(2026, 0, 31)])
    expect([anterior!.de, anterior!.ate]).toEqual([new Date(2025, 11, 1), new Date(2025, 11, 31)])
  })
  it('todo o período não compara e não filtra', () => {
    expect(intervalos('tudo', null, HOJE)).toEqual({ atual: null, anterior: null })
    expect(noIntervalo(av(oc('01/01/2020', '03/01/2020')), null)).toHaveLength(1)
  })
})

describe('soDatasReais', () => {
  it('tira as estimadas e mantém as abertas', () => {
    const r = soDatasReais(av(oc('01/10/2026', '05/10/2026'), oc('01/10/2026', '30/10/2026', { dataEntregaOrigem: 'estimada' }), oc('01/10/2026', null)))
    expect(r.lista).toHaveLength(2)
    expect(r.fora).toBe(1)
  })
  it('sem nenhuma data real, não esvazia a tela', () => {
    const r = soDatasReais(av(oc('01/10/2026', '05/10/2026', { dataEntregaOrigem: null })))
    expect(r).toMatchObject({ fora: 0, temReais: false })
    expect(r.lista).toHaveLength(1)
  })
})

describe('serieMensal', () => {
  it('começa no primeiro mês com OC, mantém mês vazio no meio e marca o que ainda pode mudar', () => {
    const s = serieMensal(av(oc('10/08/2026', '12/08/2026'), oc('10/10/2026', '14/10/2026'), oc('15/11/2026', null)), HOJE)
    expect(s.map((m) => m.chave)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11'])
    expect(s[1].resumo.otif).toBeNull()
    expect(s.map((m) => m.emAndamento)).toEqual([false, false, false, true])
    expect(rotuloMes('2026-08')).toBe('ago/26')
  })
})

describe('distribuição e lista', () => {
  const lista = av(oc('01/09/2026', '04/09/2026'), oc('01/09/2026', '16/09/2026', { qtdEntradas: 2 }), oc('01/09/2026', '17/09/2026'), oc('01/09/2026', null))
  it('separa no prazo e atrasada por faixa; aberta não entra', () => {
    const d = distribuicaoTempo(lista)
    expect(d.find((f) => f.id === '0-3')).toMatchObject({ noPrazo: 1, atrasadas: 0 })
    expect(d.find((f) => f.id === '12-15')).toMatchObject({ noPrazo: 1, atrasadas: 0 })
    expect(d.find((f) => f.id === '16-20')).toMatchObject({ noPrazo: 0, atrasadas: 1 })
    expect(d.reduce((n, f) => n + f.total, 0)).toBe(3)
  })
  it('filtra por situação e põe o maior atraso primeiro', () => {
    expect(filtrarLista(lista, 'todas')).toHaveLength(4)
    expect(filtrarLista(lista, 'fracionada')).toHaveLength(1)
    expect(ordenarLista(lista, 'atraso')[0].status).toBe('aberta_vencida')
    expect(folga(lista[0])).toBe(12)
    expect(folga(lista[2])).toBe(-1)
  })
  it('conta cada falha uma vez por fornecedor', () => {
    const p = pesoNasFalhas(desempenhoPorFornecedor(lista, []))
    expect(p[0]).toMatchObject({ atrasos: 2, fracionadas: 1, falhas: 3, avaliadas: 4 })
    const r = resumir(lista)
    expect(p[0].falhas).toBe(r.avaliadas - r.perfeitas)
  })
  it('últimas entregas em ordem de chegada', () => {
    expect(ultimasEntregas(lista, 2).map((a) => a.oc.dataEntregaReal)).toEqual(['16/09/2026', '17/09/2026'])
  })
})

describe('variacao', () => {
  const bom = resumir(av(...Array.from({ length: 5 }, () => oc('01/09/2026', '03/09/2026'))))
  const pior = resumir(av(...Array.from({ length: 5 }, (_, i) => oc('01/09/2026', i ? '08/09/2026' : '30/09/2026'))))
  it('percentual em pontos, tempo em dias (menos é melhor)', () => {
    expect(variacao(bom, pior, 'otif')).toMatchObject({ diferenca: 20, melhorou: true, texto: '20 pontos' })
    expect(variacao(bom, pior, 'tempo')).toMatchObject({ diferenca: -5, melhorou: true, texto: '5 dias' })
    expect(variacao(bom, bom, 'otif')).toMatchObject({ melhorou: null, texto: 'igual' })
  })
  it('amostra pequena não compara', () => {
    expect(variacao(bom, resumir(av(oc('01/09/2026', '03/09/2026'))), 'otif')).toBeNull()
    expect(variacao(bom, null, 'otif')).toBeNull()
  })
})

it('fraseResumo concorda em número e aguenta recorte vazio', () => {
  expect(fraseResumo(resumir([]), [])).toBe('Nenhuma OC avaliada neste recorte.')
  expect(fraseResumo(resumir(av(oc('01/09/2026', '02/09/2026'))), [])).toBe('De 1 OC avaliada, 1 chegou no prazo; metade das entregas leva até 1 dia.')
})
