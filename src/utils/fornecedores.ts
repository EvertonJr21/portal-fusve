import { FINAL_SIT } from '@/constants'
import type { Fornecedor, OC } from '@/types'

export interface FornecedorSemContato {
  forn: Fornecedor
  abertas: number
}

/** Fornecedores com OC aberta e sem e-mail nem WhatsApp, dos que têm mais OCs abertas pros que têm menos. */
export function fornecedoresSemContato(forns: Fornecedor[], ocs: OC[]): FornecedorSemContato[] {
  const abertas = new Map<number, number>()
  for (const o of ocs) {
    if (o.fornecedorId && !(FINAL_SIT as readonly string[]).includes(o.sit)) abertas.set(o.fornecedorId, (abertas.get(o.fornecedorId) ?? 0) + 1)
  }
  return forns
    .filter((f) => abertas.has(f.id) && !f.email.trim() && !f.wpp.trim())
    .map((forn) => ({ forn, abertas: abertas.get(forn.id)! }))
    .sort((a, b) => b.abertas - a.abertas || a.forn.nome.localeCompare(b.forn.nome))
}
