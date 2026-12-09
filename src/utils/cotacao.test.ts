import { describe, expect, it } from 'vitest'
import {
  CAPACIDADE_COTACAO,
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
})
