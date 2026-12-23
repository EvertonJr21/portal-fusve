import { describe, expect, it } from 'vitest'
import { buscarCirurgias, montarLigacoes, usosNoFiltro } from './cirurgiasSus'

const cirurgias = [
  { codigo: '0406020094', nome: 'PONTE FEMORAL', tipo: 'Cirurgia vascular' },
  { codigo: '0406020010', nome: 'CORREÇÃO DE ANEURISMA', tipo: 'Cirurgia vascular' },
  { codigo: '0406010951', nome: 'REVASCULARIZAÇÃO MIOCÁRDICA', tipo: 'Cirurgia cardiovascular' },
  { codigo: '0401010015', nome: 'CURATIVO', tipo: 'Pequenas cirurgias' },
]
const l = montarLigacoes(cirurgias, [
  { cirurgia: '0406020094', opme: '0702040150', quantidade: 1, obrigatorio: false },
  { cirurgia: '0406020010', opme: '0702040150', quantidade: 2, obrigatorio: true },
  { cirurgia: '0406010951', opme: '0702040150', quantidade: null, obrigatorio: false },
  { cirurgia: '0406010951', opme: '0702050067', quantidade: 1, obrigatorio: false },
  { cirurgia: '0499999999', opme: '0702050067', quantidade: 1, obrigatorio: false },
])

describe('ligação entre cirurgia e OPME', () => {
  it('só traz cirurgias que aceitam OPME, contadas por tipo', () => {
    expect(l.cirurgias.map((c) => c.nome)).toEqual(['CORREÇÃO DE ANEURISMA', 'PONTE FEMORAL', 'REVASCULARIZAÇÃO MIOCÁRDICA'])
    expect(l.tipos).toEqual([
      { codigo: '040601', nome: 'Cirurgia cardiovascular', cirurgias: 1 },
      { codigo: '040602', nome: 'Cirurgia vascular', cirurgias: 2 },
    ])
    expect(l.porOpme.get('0702050067')).toHaveLength(1)
  })

  it('filtra por cirurgia ou por tipo', () => {
    expect(usosNoFiltro(l, '0702040150', '')).toHaveLength(3)
    expect(usosNoFiltro(l, '0702040150', '040602')).toHaveLength(2)
    expect(usosNoFiltro(l, '0702040150', '0406020010')).toMatchObject([{ quantidade: 2, obrigatorio: true }])
    expect(usosNoFiltro(l, '0702050067', '040602')).toEqual([])
    expect(usosNoFiltro(l, '0700000000', '')).toEqual([])
  })

  it('busca por código com pontos e por palavras sem acento', () => {
    expect(buscarCirurgias(cirurgias, '04.06.02', '')).toHaveLength(2)
    expect(buscarCirurgias(cirurgias, 'miocardica revasc', '')).toHaveLength(1)
    expect(buscarCirurgias(cirurgias, '', '040601')).toHaveLength(1)
    expect(buscarCirurgias(cirurgias, 'ponte', '040601')).toEqual([])
  })
})
