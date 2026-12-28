import { expect, it } from 'vitest'
import { montarLigacoes, rotuloTipo, rotuloUso, type CompatibilidadeSus } from './cirurgiasSus'

const c = (codigo: string, nome: string, tipo: string, area: string) => ({ codigo, nome, tipo, area, habilitacoes: [] })
const cirurgias = [
  c('0406020094', 'PONTE FEMORAL', 'Cirurgia vascular', 'Cirurgia do aparelho circulatório'),
  c('0406020010', 'CORREÇÃO DE ANEURISMA', 'Cirurgia vascular', 'Cirurgia do aparelho circulatório'),
  c('0416010075', 'NEFRECTOMIA', 'Urologia', 'Cirurgia em oncologia'),
  c('0401010015', 'CURATIVO', 'Pequenas cirurgias', 'Pequenas cirurgias'),
]
const u = (cirurgia: string, opme: string, p: Partial<CompatibilidadeSus> = {}): CompatibilidadeSus => ({ cirurgia, opme, quantidade: 1, obrigatorio: false, atendimento: 'internacao', ...p })

it('liga nos dois sentidos, só com procedimentos que aceitam OPME', () => {
  const l = montarLigacoes(cirurgias, [u('0406020094', 'A'), u('0406020010', 'A', { quantidade: 2 }), u('0416010075', 'B'), u('0499999999', 'B')])
  expect(l.cirurgias.map((x) => x.nome)).toEqual(['CORREÇÃO DE ANEURISMA', 'NEFRECTOMIA', 'PONTE FEMORAL'])
  expect(l.areas).toMatchObject([
    { codigo: '0406', cirurgias: 2, tipos: [{ codigo: '040602', cirurgias: 2 }] },
    { codigo: '0416', nome: 'Cirurgia em oncologia', cirurgias: 1 },
  ])
  expect(l.porOpme.get('A')!.map((x) => x.cirurgia.nome)).toEqual(['CORREÇÃO DE ANEURISMA', 'PONTE FEMORAL'])
  expect(l.porCirurgia.get('0416010075')).toHaveLength(1)
})

it('mostra a área junto do tipo', () => {
  expect(rotuloTipo(cirurgias[2])).toBe('Oncologia › Urologia')
  // Banco ainda sem a área e código que não está na lista curta.
  expect(rotuloTipo({ codigo: '0499010015', tipo: 'Outra', area: '' })).toBe('Outra')
})

it('quantidade zero ou nula é "não informa"', () => {
  expect(rotuloUso(u('x', 'y', { quantidade: 0 }))).toBe('')
  expect(rotuloUso(u('x', 'y', { quantidade: 2, obrigatorio: true, atendimento: 'ambulatorial' }))).toBe('até 2 · obrigatório · só ambulatorial')
})
