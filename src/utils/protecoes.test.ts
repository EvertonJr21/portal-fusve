import { describe, expect, it } from 'vitest'
import { conferirTamanho, LIMITE_PDF, problemaTamanho } from './arquivo'
import { semSegredos } from './semSegredos'

describe('tamanho do arquivo', () => {
  it('aceita até o limite e recusa acima dele', () => {
    expect(problemaTamanho({ name: 'a.pdf', size: LIMITE_PDF }, LIMITE_PDF)).toBeNull()
    expect(problemaTamanho({ name: 'a.pdf', size: 25.5 * 1024 * 1024 }, LIMITE_PDF)).toBe('O arquivo "a.pdf" tem 25,5 MB. O limite é 20 MB.')
  })
  it('recusa arquivo vazio', () => {
    expect(() => conferirTamanho({ name: 'a.csv', size: 0 }, LIMITE_PDF)).toThrow('vazio')
  })
})

describe('semSegredos', () => {
  const token = 'ab12'.repeat(16)
  it('esconde o código do link dos médicos em endereço e em pilha de erro', () => {
    expect(semSegredos(`/consulta/pareceres/${token}`)).toBe('/consulta/pareceres/[oculto]')
    expect(semSegredos(`Error em https://x.app/consulta/pareceres/${token}?a=1`)).not.toContain(token)
    expect(semSegredos(`link ${token} inválido`)).toBe('link [oculto] inválido')
  })
  it('esconde tokens de sessão', () => {
    expect(semSegredos('/#access_token=abc.def&type=recovery')).toBe('/#access_token=[oculto]&type=recovery')
    expect(semSegredos('Bearer eyJhbGci.eyJzdWIi.x-y_z')).toBe('Bearer [oculto]')
  })
  it('não mexe em endereço comum', () => {
    expect(semSegredos('/ocs/ordens?visao=cobrar&q=78842')).toBe('/ocs/ordens?visao=cobrar&q=78842')
  })
})
