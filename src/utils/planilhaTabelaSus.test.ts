import { expect, it } from 'vitest'
import { planilhaTabelaSus } from './planilhaTabelaSus'
import type { ItemSus } from './tabelaSus'

const item: ItemSus = { codigo: '0702060011', nome: 'CATETER', valor: 321.52, sh: 180, sa: 141.52, detalhe: null }
const base = { competencia: '202611', filtro: '', ligacoes: null, favoritos: new Set(['0702060011']) }

it('separa internação e ambulatorial e diz os filtros', () => {
  const [aba, sobre] = planilhaTabelaSus({ ...base, itens: [item], filtro: 'favoritos' })
  expect(aba.linhas[0]).toMatchObject({ 'Código SUS': '07.02.06.001-1', 'Internação (R$)': 180, 'Ambulatorial (R$)': 141.52, Favorito: 'Sim' })
  expect(aba.larguras).toHaveLength(Object.keys(aba.linhas[0]).length)
  expect(sobre.linhas).toContainEqual({ Informação: 'Filtros', Valor: 'favoritos' })
})

it('banco ainda sem a separação: diz que é a soma', () => {
  const [aba] = planilhaTabelaSus({ ...base, itens: [{ ...item, sh: null, sa: null }] })
  expect(aba.linhas[0]).toMatchObject({ 'Internação + ambulatorial (R$)': 321.52 })
  expect(aba.linhas[0]).not.toHaveProperty('Internação (R$)')
})
