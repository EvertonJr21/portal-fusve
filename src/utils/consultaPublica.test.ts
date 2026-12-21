import { describe, expect, it } from 'vitest'
import type { ParecerPublico } from '@/repositories/consultaPublicaRepository'
import { anexosPublicosPorCod, filtrarPareceresPublicos } from './consultaPublica'

const base: ParecerPublico = {
  cod: '1', nome: 'PRODUTO TESTE A', cat: 'CATEGORIA X', padrao: ['MARCA UM'], permitidas: [], restritas: [], proibidas: ['MARCA DOIS'],
  requisito: '', observacao: '', responsavel: '', data: null, pdfGeral: false, fornecedorPadrao: '',
}
const lista: ParecerPublico[] = [base, { ...base, cod: '2', nome: 'OUTRO ITEM', cat: 'CATEGORIA Y', padrao: [], proibidas: [], requisito: 'Só silicone' }]

describe('consulta pública de pareceres', () => {
  it('busca por várias palavras, sem acento, inclusive marca e requisito', () => {
    expect(filtrarPareceresPublicos(lista, 'teste marca dois', '').map((p) => p.cod)).toEqual(['1'])
    expect(filtrarPareceresPublicos(lista, 'silicone', '').map((p) => p.cod)).toEqual(['2'])
    expect(filtrarPareceresPublicos(lista, '', 'CATEGORIA Y').map((p) => p.cod)).toEqual(['2'])
    expect(filtrarPareceresPublicos(lista, '', '')).toHaveLength(2)
  })
  it('agrupa os PDFs por parecer e marca', () => {
    const m = anexosPublicosPorCod([
      { id: 'a', cod: '1', categoria: 'proibidas', marca: 'MARCA DOIS', nome: 'x.pdf' },
      { id: 'b', cod: '1', categoria: 'proibidas', marca: 'MARCA DOIS', nome: 'y.pdf' },
    ])
    expect(m.get('1')).toHaveLength(2)
    expect(m.get('1')?.[0]).toMatchObject({ id: 'a', marca: 'MARCA DOIS', nomeArquivo: 'x.pdf' })
  })
})

describe('parecerPublicoParaParecer', () => {
  it('converte data e requisito pro formato do portal', async () => {
    const { parecerPublicoParaParecer } = await import('./consultaPublica')
    const p = parecerPublicoParaParecer({ cod: '1', nome: 'X', cat: 'C', padrao: ['A'], permitidas: [], restritas: [], proibidas: [], requisito: 'silicone', observacao: '', responsavel: 'Fulano', data: '2026-03-05', pdfGeral: false, fornecedorPadrao: '' })
    expect(p.dataParecer).toBe('05/03/2026')
    expect(p.requisitoTecnico).toBe('silicone')
    expect(p.responsavel).toBe('')
  })
})
