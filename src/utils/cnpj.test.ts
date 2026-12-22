import { afterEach, describe, expect, it, vi } from 'vitest'
import { consultarContatoCNPJ, contatoBrasilApi, contatoCnpjWs, ehCelular, formatarTelefone } from './cnpj'

afterEach(() => vi.unstubAllGlobals())

const resposta = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status })

describe('contato pela Receita', () => {
  it('lê as duas fontes, sem telefone vazio ou repetido', () => {
    expect(
      contatoCnpjWs({
        estabelecimento: { email: 'Vendas@Exemplo.com ', ddd1: '24', telefone1: '33334444', ddd2: '24', telefone2: '33334444', situacao_cadastral: 'Ativa' },
      }),
    ).toEqual({ email: 'vendas@exemplo.com', telefones: ['2433334444'], situacao: 'Ativa' })
    expect(contatoBrasilApi({ email: null, ddd_telefone_1: '21999998888', ddd_telefone_2: '', descricao_situacao_cadastral: 'BAIXADA' })).toEqual({
      email: '',
      telefones: ['21999998888'],
      situacao: 'Baixada',
    })
    expect(contatoCnpjWs({})).toEqual({ email: '', telefones: [], situacao: '' })
  })

  it('celular e formatação', () => {
    expect(ehCelular('21999998888')).toBe(true)
    expect(ehCelular('2433334444')).toBe(false)
    expect(formatarTelefone('21999998888')).toBe('(21) 99999-8888')
    expect(formatarTelefone('2433334444')).toBe('(24) 3333-4444')
  })

  it('limite de consultas na primeira fonte cai para a segunda', async () => {
    const pedidos: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      pedidos.push(url)
      return url.includes('cnpj.ws') ? resposta(429, {}) : resposta(200, { ddd_telefone_1: '2433334444' })
    })
    expect((await consultarContatoCNPJ('00.000.000/0001-00')).telefones).toEqual(['2433334444'])
    expect(pedidos).toHaveLength(2)
  })

  it('CNPJ inexistente e formato errado viram mensagem clara', async () => {
    vi.stubGlobal('fetch', async () => resposta(404, {}))
    await expect(consultarContatoCNPJ('00000000000100')).rejects.toThrow('não encontrado')
    await expect(consultarContatoCNPJ('123')).rejects.toThrow('14 dígitos')
  })
})
