import { describe, expect, it } from 'vitest'
import {
  descreverFiltrosSus, filtrarTabelaSus, formatarCodigoSus, lerLimite, maisRelevantes, montarHistorico, montarPreviaSus, ordenarTabelaSus, proximaCompetencia, rotuloCompetencia, rotuloIdade, textoValores,
  trechosDaBusca, valorPrincipal, variacaoHistorico, type AlteracoesSus, type FiltrosSus, type ItemSus,
} from './tabelaSus'

const item = (codigo: string, nome: string, sh: number, sa = 0): ItemSus => ({ codigo, nome, valor: sh + sa, sh, sa, detalhe: null })
const itens = [
  item('0702050270', 'GRAMPEADOR LINEAR', 1033),
  item('0702050032', 'CARGA P/ GRAMPEADOR LINEAR', 254),
  item('0701020512', 'PRÓTESE MAMÁRIA', 0, 159.6),
  item('0701010185', 'ADAPTAÇÃO DE OPM', 0),
]
const f = (p: Partial<FiltrosSus>) => filtrarTabelaSus(itens, { busca: '', forma: '', onde: '', minimo: null, maximo: null, ...p }).map((i) => i.codigo)

describe('filtrarTabelaSus', () => {
  it('ignora acento, maiúsculas, espaços e a ordem das palavras', () => {
    expect(f({ busca: 'mamaria  protese' })).toEqual(['0701020512'])
    expect(f({ busca: 'Adaptação' })).toEqual(['0701010185'])
    expect(f({ busca: 'gramp' })).toEqual(['0702050270', '0702050032'])
  })
  it('acha pelo código com ou sem pontuação, inteiro ou só um pedaço', () => {
    expect(f({ busca: '07.02.05.027-0' })).toEqual(['0702050270'])
    expect(f({ busca: '070205' })).toHaveLength(2)
    expect(f({ busca: '5027' })).toEqual(['0702050270'])
  })
  it('combina especialidade, onde é pago e faixa de valor', () => {
    expect(f({ forma: '0702', maximo: 300 })).toEqual(['0702050032'])
    expect(f({ forma: '070205', minimo: 254 })).toHaveLength(2)
    expect(f({ maximo: 0 })).toEqual(['0701010185'])
    expect(f({ onde: 'sa' })).toEqual(['0701020512'])
  })
})

it('ordena por valor nos dois sentidos sem mexer na lista original', () => {
  expect(ordenarTabelaSus(itens, 'maior').map((i) => i.valor)).toEqual([1033, 254, 159.6, 0])
  expect(itens[0].valor).toBe(1033)
})

it('descreve os filtros do relatório', () => {
  const nada: FiltrosSus = { busca: ' ', forma: '', onde: '', minimo: null, maximo: null }
  const limpo = (p: Partial<FiltrosSus>) => descreverFiltrosSus({ ...nada, ...p }).replace(/\s/g, ' ')
  expect(limpo({})).toBe('')
  expect(limpo({ forma: '070204', busca: 'stent' })).toBe('OPM em assistência cardiovascular (cirúrgico) · busca “stent”')
  expect(limpo({ forma: '0701', minimo: 10, maximo: 20 })).toBe('Não relacionados ao ato cirúrgico · de R$ 10,00 a R$ 20,00')
  expect(limpo({ maximo: 0 })).toBe('até R$ 0,00')
})

it('nunca soma internação e ambulatorial', () => {
  const dois = item('0702060011', 'CATETER', 180, 141.52)
  expect(valorPrincipal(dois)).toBe(180)
  expect(valorPrincipal(dois, 'sa')).toBe(141.52)
  expect(textoValores(dois).replace(/\s/g, ' ')).toBe('Internação R$ 180,00 · Ambulatorial R$ 141,52')
  // Banco ainda sem a separação: só existe a soma.
  expect(valorPrincipal({ ...dois, sh: null, sa: null })).toBe(321.52)
})

it('põe na frente quem começa com a palavra e marca o trecho', () => {
  const lista = [{ nome: 'TELA P/ SUSTENTAÇÃO' }, { nome: 'STENT VASCULAR' }]
  expect(maisRelevantes(lista, 'stent').map((i) => i.nome)).toEqual(['STENT VASCULAR', 'TELA P/ SUSTENTAÇÃO'])
  expect(trechosDaBusca('PRÓTESE MAMÁRIA', 'protese').map((t) => [t.texto, t.marcado])).toEqual([['PRÓTESE', true], [' MAMÁRIA', false]])
  expect(trechosDaBusca('STENT', '0702')).toEqual([{ texto: 'STENT', marcado: false }])
})

it('lê o valor digitado, com ou sem ponto de milhar', () => {
  expect(['', '1.000', '1000,50', '1.234,5', '0'].map(lerLimite)).toEqual([null, 1000, 1000.5, 1234.5, 0])
})

it('escreve a idade do SIGTAP, que vem em meses', () => {
  expect(rotuloIdade(null, null)).toBe('')
  expect(rotuloIdade(144, null)).toBe('a partir de 12 anos')
  expect(rotuloIdade(1, 23)).toBe('de 1 mês a 23 meses')
  expect(rotuloIdade(null, 24)).toBe('até 2 anos')
})

it('monta o histórico mês a mês a partir das mudanças', () => {
  const p = (codigo: string, competencia: string, sh: number, conferir = false) => ({ codigo, competencia, sh, sa: 0, conferir })
  const h = montarHistorico([p('A', '202611', 1500), p('A', '202610', 744, true), p('B', '202611', 10), p('A', '202609', 1000), p('C', '202609', 5)], '202701')
  expect(h.get('A')!.meses.map((m) => [m.competencia, m.sh, m.conferir])).toEqual([['202609', 1000, false], ['202610', 744, true], ['202611', 1500, false], ['202612', 1500, false], ['202701', 1500, false]])
  expect(variacaoHistorico(h.get('A')!)).toEqual({ campo: 'sh', de: 1000, para: 1500, pct: 50 })
  expect(h.get('B')).toMatchObject({ novo: true, mudou: false })
  expect(h.get('C')).toMatchObject({ novo: false, mudou: false })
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
    const p = montarPreviaSus(itens, { ...vazio, alterados: [{ codigo: '0702050270', anterior: 1033, sh: 1100, sa: 0 }], removidos: [{ codigo: '0701020512' }] })
    expect(p.problemas).toEqual([])
    expect(p.alterados[0]).toMatchObject({ nome: 'GRAMPEADOR LINEAR', sh: 1100, sa: 0, antes: { sh: 1033 } })
    expect(p.removidos[0].nome).toBe('PRÓTESE MAMÁRIA')
  })
  it('acusa valor de partida diferente, item desconhecido e novo repetido', () => {
    const p = montarPreviaSus(itens, {
      ...vazio,
      alterados: [{ codigo: '0702050270', anterior: 999, sh: 1100, sa: 0 }, { codigo: '0702999999', anterior: 1, sh: 2, sa: 0 }],
      novos: [{ codigo: '0701020512', nome: 'X', sh: 1, sa: 0 }],
      removidos: [{ codigo: '0702999998' }],
    })
    expect(p.problemas).toHaveLength(4)
  })
})
