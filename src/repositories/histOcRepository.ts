import { supabase } from '@/lib/supabase'
import { buscarTudo, emLotes } from './paginacao'
import type { HistOC } from '@/types'
import type { Database } from '@/types/database'

/** Acesso ao Supabase pra `hist_oc` — mesmo padrão de `ocRepository.ts` (Hardening P2). */

type HistOCRow = Database['public']['Tables']['hist_oc']['Row']

export function toHistOC(row: HistOCRow): HistOC {
  return {
    hid: row.hid,
    ocId: row.oc_id ?? 0,
    ts: row.ts ?? 0,
    canal: (row.canal ?? 'mail') as HistOC['canal'],
    resposta: row.resposta ?? '',
    tipo: (row.tipo ?? 'individual') as HistOC['tipo'],
    respondidoEm: row.respondido_em ? new Date(row.respondido_em).getTime() : null,
  }
}

export async function listarHistOC(ocId: number): Promise<HistOC[]> {
  const { data, error } = await supabase
    .from('hist_oc')
    .select('*')
    .eq('oc_id', ocId)
    .order('ts', { ascending: false })
    .limit(50)
  if (error) throw error
  return (data as HistOCRow[]).map(toHistOC)
}

/** Última cobrança de cada OC, numa query só — evita N+1 ao popular os cards da Central de Pendências. */
export async function listarHistoricoRecentePorOC(ocIds: number[]): Promise<Map<number, HistOC>> {
  const rows: HistOCRow[] = []
  for (const lote of emLotes(ocIds)) {
    rows.push(
      ...(await buscarTudo<HistOCRow>((de, ate) =>
        supabase
          .from('hist_oc')
          .select('*')
          .in('oc_id', lote)
          .order('ts', { ascending: false })
          .order('hid', { ascending: false })
          .range(de, ate),
      )),
    )
  }
  rows.sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0) || b.hid - a.hid)
  const mapa = new Map<number, HistOC>()
  for (const row of rows) {
    const ocId = row.oc_id ?? 0
    if (!mapa.has(ocId)) mapa.set(ocId, toHistOC(row))
  }
  return mapa
}

/** Toda a tabela hist_oc — só pra agregação de score de fornecedor, não pro dia a dia. */
export async function listarHistoricoTodos(): Promise<HistOC[]> {
  // Antes era `.limit(5000)`, mas o Supabase corta em 1.000 de qualquer jeito.
  const rows = await buscarTudo<HistOCRow>((de, ate) =>
    supabase.from('hist_oc').select('*').order('ts', { ascending: false }).order('hid', { ascending: false }).range(de, ate),
  )
  return rows.map(toHistOC)
}

export interface RegistrarCobrancaInput {
  ocId: number
  canal: HistOC['canal']
  resposta?: string
  tipo: HistOC['tipo']
}

export async function registrarCobranca(input: RegistrarCobrancaInput): Promise<void> {
  const { error } = await supabase.from('hist_oc').insert({
    oc_id: input.ocId,
    ts: Date.now(),
    canal: input.canal,
    resposta: input.resposta ?? '',
    tipo: input.tipo,
  })
  if (error) throw error
}

/** Marca a cobrança como respondida pelo fornecedor — ação rápida de 1 clique (spec item 15). */
export async function marcarRespondida(hid: number): Promise<void> {
  const { error } = await supabase
    .from('hist_oc')
    .update({ respondido_em: new Date().toISOString() })
    .eq('hid', hid)
  if (error) throw error
}
