import { expect, it } from 'vitest'
import type { Fornecedor, OC } from '@/types'
import { fornecedoresSemContato } from './fornecedores'

const f = (id: number, email = '', wpp = ''): Fornecedor => ({ id, nome: `FORNECEDOR ${id}`, email, wpp })
const o = (fornecedorId: number, sit: string) => ({ fornecedorId, sit }) as OC

it('só conta fornecedor com OC aberta e sem nenhum contato, mais OCs primeiro', () => {
  const r = fornecedoresSemContato(
    [f(1), f(2, 'a@exemplo.com'), f(3), f(4), f(5, '', '5524999999999')],
    [o(1, 'Autorizada'), o(2, 'Autorizada'), o(3, 'Atendida'), o(4, 'Autorizada'), o(4, 'Parcialmente Atendida'), o(5, 'Aberta')],
  )
  expect(r.map((x) => [x.forn.id, x.abertas])).toEqual([[4, 2], [1, 1]])
})
