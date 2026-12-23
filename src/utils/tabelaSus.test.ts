import { describe, expect, it } from 'vitest'
import { descreverFiltrosSus, filtrarTabelaSus, formatarCodigoSus, montarPreviaSus, ordenarTabelaSus, proximaCompetencia, rotuloCompetencia, type AlteracoesSus, type FiltrosSus, type ItemSus } from './tabelaSus'

const item = (codigo: string, nome: string, valor: number): ItemSus => ({ codigo, nome, valor, valorAnterior: null, alteradoEm: null })
const itens = [
  item('0702050270', 'GRAMPEADOR LINEAR', 1033),
  item('0702050032', 'CARGA P/ GRAMPEADOR LINEAR', 254),
  item('0701020512', 'PRÓTESE MAMÁRIA', 159.6),
  item('0701010185', 'ADAPTAÇÃO DE OPM', 0),
]
const f = (p: Partial<FiltrosSus>) => filtrarTabelaSus(itens, { busca: '', subgrupo: '', forma: '', minimo: null, maximo: null, ...p }).map((i) => i.codigo)

describe('filtrarTabelaSus', () => {
  it('ignora acento, maiúsculas, espaços e a ordem das palavras', () => {
    expect(f({ busca: 'mamaria  protese' })).toEqual(['0701020512'])
    expect(f({ busca: 'Adaptação' })).toEqual(['0701010185'])
    expect(f({ busca: 'gramp' })).toEqual(['0702050270', '0702050032'])
  })
  it('acha pelo código com ou sem pontuação, inteiro ou só o começo', () => {
    expect(f({ busca: '07.02.05.027-0' })).toEqual(['0702050270'])
    expect(f({ busca: '070205' })).toHaveLength(2)
    expect(f({ busca: '5027' })).toEqual([])
  })
  it('combina subgrupo, forma e faixa de valor', () => {
    expect(f({ subgrupo: '0702', maximo: 300 })).toEqual(['0702050032'])
    expect(f({ forma: '070205', minimo: 254 })).toHaveLength(2)
    expect(f({ maximo: 0 })).toEqual(['0701010185'])
  })
})

it('ordena por valor nos dois sentidos sem mexer na lista original', () => {
  expect(ordenarTabelaSus(itens, 'valor', -1).map((i) => i.valor)).toEqual([1033, 254, 159.6, 0])
  expect(itens[0].valor).toBe(1033)
})

it('descreve os filtros do relatório', () => {
  const nada: FiltrosSus = { busca: ' ', subgrupo: '', forma: '', minimo: null, maximo: null }
  const limpo = (p: Partial<FiltrosSus>) => descreverFiltrosSus({ ...nada, ...p }).replace(/\s/g, ' ')
  expect(limpo({})).toBe('')
  expect(limpo({ subgrupo: '0702', forma: '070204', busca: 'stent' })).toBe('OPM em assistência cardiovascular (cirúrgico) · busca “stent”')
  expect(limpo({ subgrupo: '0701', minimo: 10, maximo: 20 })).toBe('Não relacionados ao ato cirúrgico · de R$ 10,00 a R$ 20,00')
  expect(limpo({ maximo: 0 })).toBe('até R$ 0,00')
})

it('formata código e competência, e vira o ano', () => {
  expect(formatarCodigoSus('0702050245')).toBe('07.02.05.024-5')
  expect(rotuloCompetencia('202611')).toBe('11/2026')
  expect(proximaCompetencia('202611')).toBe('202612')
  expect(proximaCompetencia('202612')).toBe('202701')
})

describe('montarPreviaSus', () => {
  const vazio: AlteracoesSus = { competencia: '202612', alterados: [], novos: [], removidos: [], uso: { usadas: 1, limite: 100 } }
  it('sem problema quando a API parte do mesmo valor que temos', () => {
    const p = montarPreviaSus(itens, { ...vazio, alterados: [{ codigo: '0702050270', anterior: 1033, valor: 1100 }], removidos: [{ codigo: '0701020512' }] })
    expect(p.problemas).toEqual([])
    expect(p.alterados[0]).toMatchObject({ nome: 'GRAMPEADOR LINEAR', anterior: 1033, valor: 1100 })
    expect(p.removidos[0].nome).toBe('PRÓTESE MAMÁRIA')
  })
  it('acusa valor de partida diferente, item desconhecido e novo repetido', () => {
    const p = montarPreviaSus(itens, {
      ...vazio,
      alterados: [{ codigo: '0702050270', anterior: 999, valor: 1100 }, { codigo: '0702999999', anterior: 1, valor: 2 }],
      novos: [{ codigo: '0701020512', nome: 'X', valor: 1 }],
      removidos: [{ codigo: '0702999998' }],
    })
    expect(p.problemas).toHaveLength(4)
  })
})
