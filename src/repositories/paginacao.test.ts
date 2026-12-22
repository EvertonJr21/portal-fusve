import { describe, expect, it } from 'vitest'
import { buscarTudo, emLotes, TAMANHO_PAGINA } from './paginacao'

/** Simula o PostgREST: devolve no máximo 1.000 linhas por pedido, como o Supabase. */
function tabelaFalsa(total: number) {
  const pedidos: [number, number][] = []
  const consulta = (de: number, ate: number) => {
    pedidos.push([de, ate])
    const fim = Math.min(ate, de + TAMANHO_PAGINA - 1, total - 1)
    const data = fim >= de ? Array.from({ length: fim - de + 1 }, (_, i) => de + i) : []
    return Promise.resolve({ data, error: null })
  }
  return { consulta, pedidos }
}

describe('buscarTudo', () => {
  it('junta todas as páginas além do limite de 1.000 linhas', async () => {
    const { consulta, pedidos } = tabelaFalsa(2500)
    const linhas = await buscarTudo(consulta)
    expect(linhas).toHaveLength(2500)
    expect(new Set(linhas).size).toBe(2500)
    expect(linhas).toEqual([...linhas].sort((a, b) => a - b)) // ordem preservada mesmo em paralelo
    expect(pedidos.slice(0, 3)).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('com exatamente 1.000 linhas, confere a página seguinte vazia', async () => {
    const { consulta, pedidos } = tabelaFalsa(1000)
    expect(await buscarTudo(consulta)).toHaveLength(1000)
    expect(pedidos.length).toBeGreaterThan(1)
  })

  it('tabela que passa de um bloco de páginas em paralelo', async () => {
    const linhas = await buscarTudo(tabelaFalsa(7300).consulta)
    expect(linhas).toEqual(Array.from({ length: 7300 }, (_, i) => i))
  })

  it('tabela pequena faz um pedido só', async () => {
    const { consulta, pedidos } = tabelaFalsa(40)
    await buscarTudo(consulta)
    expect(pedidos).toHaveLength(1)
  })

  it('tabela vazia e erro do banco', async () => {
    expect(await buscarTudo(tabelaFalsa(0).consulta)).toEqual([])
    const erro = { code: '42501', message: 'sem permissão' }
    await expect(buscarTudo(() => Promise.resolve({ data: null, error: erro }))).rejects.toBe(erro)
  })
})

describe('emLotes', () => {
  it('divide sem perder nem repetir ids', () => {
    const ids = Array.from({ length: 320 }, (_, i) => i)
    const lotes = emLotes(ids)
    expect(lotes.map((l) => l.length)).toEqual([150, 150, 20])
    expect(lotes.flat()).toEqual(ids)
    expect(emLotes([])).toEqual([])
  })
})
