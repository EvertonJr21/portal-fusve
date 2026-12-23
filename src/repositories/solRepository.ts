import type { HospitalId } from '@/constants'
import { fromInput, toInput } from '@/utils/date'
import { supabase } from '@/lib/supabase'
import { exigirGravacao } from './gravacao'
import { buscarTudo } from './paginacao'
import type { Solicitacao } from '@/types'
import type { Database } from '@/types/database'

/**
 * Acesso ao Supabase pra `sols` — mesmo padrão de `ocRepository.ts` (Hardening P2).
 *
 * Fase 2 (completa) + Passo 6 da migração de datas texto→date (CLAUDE.md,
 * "Migração de Datas Texto → Date"): depois da Fase 2 rodar em produção sem
 * incidentes, o app só lê/escreve `data_date` (coluna `date` nativa) — a
 * coluna texto legada `data` não é mais tocada por este repository, só fica
 * de fora no banco até a migration de `DROP COLUMN` (passo 6) rodar. Mesmo
 * padrão já aplicado em `parecerRepository.ts`/`ocRepository.ts`.
 */

type SolRow = Database['public']['Tables']['sols']['Row']
type SolUpdate = Database['public']['Tables']['sols']['Update']

export function toSolicitacao(row: SolRow): Solicitacao {
  return {
    id: row.id,
    data: row.data_date ? fromInput(row.data_date) : null,
    produto: row.produto ?? '',
    motivo: row.motivo ?? '',
    solicitante: row.solicitante ?? '',
    qtd: row.qtd ?? 0,
    sit: row.sit ?? 'Aberta',
    hospitalId: row.hospital_id as HospitalId,
  }
}

export async function listarSols(hospitalId: HospitalId): Promise<Solicitacao[]> {
  const rows = await buscarTudo<SolRow>((de, ate) =>
    supabase
      .from('sols')
      .select('*')
      .eq('hospital_id', hospitalId)
      .is('deleted_at', null)
      .order('id', { ascending: false })
      .range(de, ate),
  )
  return rows.map(toSolicitacao)
}

export interface SalvarSolInput {
  id: number
  data: string
  produto: string
  motivo: string
  solicitante: string
  qtd: number
  sit: string
  hospitalId: HospitalId
}

function linhaSol(input: SalvarSolInput) {
  return {
    id: input.id,
    data_date: input.data ? toInput(input.data) || null : null,
    produto: input.produto,
    motivo: input.motivo,
    solicitante: input.solicitante,
    qtd: input.qtd,
    sit: input.sit,
    hospital_id: input.hospitalId,
  }
}

/** Só insere: número que já existe dá erro, em vez de gravar por cima da solicitação cadastrada. */
export async function criarSol(input: SalvarSolInput): Promise<void> {
  await criarSols([input])
}

/** Várias solicitações numa chamada só (importação em lote): entram todas ou nenhuma. */
export async function criarSols(inputs: SalvarSolInput[]): Promise<void> {
  if (!inputs.length) return
  const { error } = await supabase.from('sols').insert(inputs.map(linhaSol))
  if (error) throw error
}

export async function atualizarSituacaoSol(id: number, sit: string): Promise<void> {
  await atualizarCamposSol(id, { sit })
}

const PATCH_FIELD_MAP: Partial<Record<keyof Solicitacao, keyof SolRow>> = {
  produto: 'produto',
  motivo: 'motivo',
  solicitante: 'solicitante',
  qtd: 'qtd',
  sit: 'sit',
}

/** Atualização parcial (usada na reconciliação de importação — só preenche campos vazios). */
export async function atualizarCamposSol(id: number, patch: Partial<Solicitacao>): Promise<void> {
  const row: SolUpdate = {}
  for (const [key, value] of Object.entries(patch)) {
    const column = PATCH_FIELD_MAP[key as keyof Solicitacao]
    if (column) (row as Record<string, unknown>)[column] = value
  }
  if ('data' in patch) row.data_date = patch.data ? toInput(patch.data) || null : null
  if (!Object.keys(row).length) return
  const { data, error } = await supabase.from('sols').update(row).eq('id', id).select('id')
  if (error) throw error
  exigirGravacao(data)
}

export async function excluirSol(id: number): Promise<void> {
  const { data, error } = await supabase
    .from('sols')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  exigirGravacao(data)
}

/** Hospital de cada solicitação (por id), sem filtrar pelo hospital ativo — ver `hospitaisDasOCs`. */
export async function hospitaisDasSols(ids: number[]): Promise<Map<number, HospitalId>> {
  const mapa = new Map<number, HospitalId>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('sols').select('id, hospital_id').in('id', ids.slice(i, i + 200))
    if (error) throw error
    for (const r of data ?? []) mapa.set(r.id, r.hospital_id as HospitalId)
  }
  return mapa
}
