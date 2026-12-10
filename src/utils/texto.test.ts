import { describe, expect, it } from 'vitest'
import { contar, plural } from './texto'

describe('plural/contar', () => {
  it('usa o singular só para 1', () => {
    expect(contar(1, 'OC')).toBe('1 OC')
    expect(contar(0, 'OC')).toBe('0 OCs')
    expect(contar(-1, 'dia')).toBe('-1 dia')
  })
  it('aplica a regra comum em cada palavra', () => {
    expect(plural(2, 'solicitação')).toBe('solicitações')
    expect(plural(2, 'item')).toBe('itens')
    expect(plural(2, 'fornecedor')).toBe('fornecedores')
    expect(plural(2, 'OC criada')).toBe('OCs criadas')
    expect(plural(2, 'aberta vencida')).toBe('abertas vencidas')
  })
  it('respeita a forma plural explícita e formata milhar', () => {
    expect(contar(3, 'item sem descrição', 'itens sem descrição')).toBe('3 itens sem descrição')
    expect(contar(1500, 'registro')).toBe('1.500 registros')
  })
})
