import { describe, expect, it } from 'vitest'
import { ehFeriado, pascoa } from './feriados'
import { diasUteisEntre } from './ocLista'

describe('feriados', () => {
  it('Páscoa e feriados móveis', () => {
    expect(pascoa(2026)).toEqual(new Date(2026, 3, 5))
    expect(pascoa(2027)).toEqual(new Date(2027, 2, 28))
    for (const [m, d] of [[1, 16], [1, 17], [3, 3], [5, 4]]) expect(ehFeriado(new Date(2026, m, d))).toBe(true)
    expect(ehFeriado(new Date(2026, 1, 18))).toBe(false) // quarta de cinzas
  })

  it('dias úteis pulam Natal e Ano Novo', () => {
    // quarta 23/12 → segunda 28/12: conta só 24 e 28 (25 é Natal)
    expect(diasUteisEntre(new Date(2026, 11, 23), new Date(2026, 11, 28))).toBe(2)
    expect(diasUteisEntre(new Date(2026, 11, 31), new Date(2027, 0, 4))).toBe(1)
  })
})
