import { describe, expect, it } from 'vitest'
import {
  CAPACIDADE_COTACAO,
  MAX_CONDICOES,
  MAX_FORNECEDORES_COTACAO,
  alternarFornecedor,
  respostasDoItem,
  resumoFornecedores,
  novaCondicao,
  deSolicitacaoLida,
  juntarSolicitacoes,
  lerQuantidade,
  paraEnvio,
  problemasSolicitacao,
} from './cotacao'

const lida = {
  numero: 90001,
  solicitante: 'FULANA',
  centro_custos: 'FUSVE - HUV/CIS',
  itens: [
    { seq: 1, descricao: 'LUVA', quantidade: 12, unidade: 'CX' },
    { seq: 2, descricao: 'SERINGA', quantidade: 2.5, unidade: 'UND' },
  ],
}

describe('cotacao', () => {
  it('converte o que a função leu e manda de volta só os itens marcados, renumerados', () => {
    const s = deSolicitacaoLida(lida, 'a.pdf')
    expect(s.itens[1].quantidade).toBe('2,5')
    s.itens[0].incluir = false
    expect(paraEnvio(s)).toEqual({
      numero: 90001,
      solicitante: 'FULANA',
      centro_custos: 'FUSVE - HUV/CIS',
      itens: [{ seq: 1, descricao: 'SERINGA', quantidade: 2.5, unidade: 'UND' }],
      condicoes: [
        { rotulo: 'Data Entrega', valor: '' },
        { rotulo: 'Frete R$', valor: '' },
        { rotulo: 'Forma Pagto', valor: '' },
        { rotulo: 'Disponibilidade', valor: '' },
      ],
    })
  })

  it('lê quantidade em formato brasileiro', () => {
    expect(lerQuantidade('1.200,5')).toBe(1200.5)
    expect(lerQuantidade('0')).toBeNull()
    expect(lerQuantidade('abc')).toBeNull()
  })

  it('aponta o que impede gerar', () => {
    const s = deSolicitacaoLida(lida, 'a.pdf')
    expect(problemasSolicitacao(s)).toEqual([])
    s.numero = ''
    s.itens[0].descricao = ' '
    s.itens[1].quantidade = 'x'
    expect(problemasSolicitacao(s)).toHaveLength(3)
    const grande = deSolicitacaoLida(
      { ...lida, itens: Array.from({ length: CAPACIDADE_COTACAO + 2 }, (_, i) => ({ seq: i + 1, descricao: 'X', quantidade: 1, unidade: 'UND' })) },
      'b.pdf',
    )
    expect(problemasSolicitacao(grande)[0]).toContain('desmarque 2')
  })

  it('o mesmo número lido de novo substitui o anterior', () => {
    const a = deSolicitacaoLida(lida, 'a.pdf')
    const b = deSolicitacaoLida({ ...lida, numero: 90002 }, 'b.pdf')
    const a2 = deSolicitacaoLida(lida, 'a2.pdf')
    const r = juntarSolicitacoes([a, b], [a2])
    expect(r.lista.map((s) => s.arquivo)).toEqual(['a2.pdf', 'b.pdf'])
    expect(r.substituidas).toEqual(['90001'])
  })

  it('rodapé: campos extras vão no envio, sem nome com valor ou demais bloqueiam', () => {
    const s = deSolicitacaoLida(lida, 'a.pdf')
    expect(s.condicoes.find((c) => c.fixo)?.rotulo).toBe('Frete R$')
    s.condicoes[2].valor = ' 28 dias '
    s.condicoes.push({ ...novaCondicao('Marca'), valor: 'X' }, novaCondicao(''))
    expect(paraEnvio(s).condicoes?.slice(2)).toEqual([
      { rotulo: 'Forma Pagto', valor: '28 dias' },
      { rotulo: 'Disponibilidade', valor: '' },
      { rotulo: 'Marca', valor: 'X' },
    ])
    expect(problemasSolicitacao(s)).toEqual([])
    s.condicoes.push({ ...novaCondicao(''), valor: 'sem nome' })
    while (s.condicoes.filter((c) => c.rotulo).length <= MAX_CONDICOES) s.condicoes.push(novaCondicao('Extra'))
    expect(problemasSolicitacao(s)).toHaveLength(2)
  })

  it('ler o mesmo número de novo mantém o rodapé editado', () => {
    const a = deSolicitacaoLida(lida, 'a.pdf')
    a.condicoes[0].valor = '20/12/2026'
    const r = juntarSolicitacoes([a], [deSolicitacaoLida(lida, 'a2.pdf')])
    expect(r.lista[0].arquivo).toBe('a2.pdf')
    expect(r.lista[0].condicoes[0].valor).toBe('20/12/2026')
  })
})

describe('relatório do Bionexo (item 122)', () => {
  const resp = (seq: number, fornecedor: string, preco: number | null) => ({
    seq, fornecedor, item: 'X', marca: `M-${fornecedor}`, embalagem: '1 - UN', quantidade: 1, preco,
    total: preco, status: 'Para análise', observacao: '',
  })
  const lida = (respostas: ReturnType<typeof resp>[]) => ({
    numero: 500,
    centro_custos: 'HOSPITAL FICTICIO',
    itens: [
      { seq: 1, codigo: '9001', descricao: 'ITEM A', quantidade: 10, unidade: 'UND' },
      { seq: 2, codigo: '9002', descricao: 'ITEM B', quantidade: 1, unidade: 'CX' },
    ],
    bionexo: { forma_pagamento: '30 ddl - Boleto', respostas },
  })

  it('ordena por menor preço e escolhe os fornecedores, com a forma de pagamento no rodapé', () => {
    const s = deSolicitacaoLida(lida([resp(1, 'ALFA', 2), resp(1, 'BETA', 1), resp(2, 'ALFA', 5), resp(2, 'GAMA', 9)]), 'b.pdf')
    expect(resumoFornecedores(s).map((f) => [f.nome, f.vitorias, f.itens])).toEqual([
      ['ALFA', 1, 2],
      ['BETA', 1, 1],
      ['GAMA', 0, 1],
    ])
    expect(s.bionexo!.fornecedores).toEqual(['ALFA', 'BETA', 'GAMA'])
    expect(s.condicoes.find((c) => c.rotulo === 'Forma Pagto')!.valor).toBe('30 ddl - Boleto')
    expect(s.itens[0].codigo).toBe('9001')
  })

  it('limita a 8 fornecedores', () => {
    const muitos = Array.from({ length: 10 }, (_, i) => resp(1, `F${i}`, i + 1))
    const s = deSolicitacaoLida(lida(muitos), 'b.pdf')
    expect(s.bionexo!.fornecedores).toHaveLength(MAX_FORNECEDORES_COTACAO)
    expect(s.bionexo!.fornecedores).not.toContain('F9')
    expect(alternarFornecedor(s, 'F9').bionexo!.fornecedores).toHaveLength(MAX_FORNECEDORES_COTACAO)
    const menos = alternarFornecedor(s, 'F0')
    expect(menos.bionexo!.fornecedores).not.toContain('F0')
    expect(alternarFornecedor(menos, 'F9').bionexo!.fornecedores).toContain('F9')
  })

  it('envia preços alinhados aos fornecedores e as respostas para a aba de marcas', () => {
    let s = deSolicitacaoLida(lida([resp(1, 'ALFA', 2), resp(1, 'BETA', 1), resp(2, 'ALFA', 5)]), 'b.pdf')
    s = alternarFornecedor(s, 'BETA')
    const e = paraEnvio(s)
    expect(e.fornecedores).toEqual(['ALFA'])
    expect(e.itens.map((i) => i.precos)).toEqual([[2], [5]])
    expect(e.respostas!.map((r) => [r.item, r.fornecedor, r.na_planilha, r.menor, r.marca])).toEqual([
      [1, 'BETA', false, true, 'M-BETA'],
      [1, 'ALFA', true, false, 'M-ALFA'],
      [2, 'ALFA', true, true, 'M-ALFA'],
    ])
    expect(respostasDoItem(s, s.itens[0].id)).toEqual({ respostas: 2, menor: 1 })
  })

  it('ler o Bionexo depois do PDF do SoulMV mantém o solicitante', () => {
    const soul = deSolicitacaoLida({ numero: 500, solicitante: 'FULANA', itens: [] }, 's.pdf')
    const bnx = deSolicitacaoLida(lida([resp(1, 'ALFA', 2)]), 'b.pdf')
    const { lista } = juntarSolicitacoes([soul], [bnx])
    expect(lista).toHaveLength(1)
    expect(lista[0].solicitante).toBe('FULANA')
    expect(lista[0].bionexo).toBeDefined()
    expect(lista[0].condicoes.find((c) => c.rotulo === 'Forma Pagto')!.valor).toBe('30 ddl - Boleto')
  })
})
