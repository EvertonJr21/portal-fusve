import type { HospitalId } from '@/constants'
import { supabase } from '@/lib/supabase'
import type { Importacao, NovaImportacao } from '@/types'
import type { Database } from '@/types/database'
import { aindaNaoExiste } from '@/utils/erro'

/** Histórico das importações de relatórios (item 150). A linha não muda depois de gravada. */

type Row = Omit<Database['public']['Tables']['importacoes']['Row'], 'detalhes' | 'user_id'>

const COLUNAS =
  'id, tipo, situacao, origem, hospital_id, arquivos, novas, atualizadas, sem_mudanca, ignoradas, falhas, resumo, user_email, created_at'

/** Um relatório com milhares de linhas não precisa ir inteiro para o banco. */
export const MAX_DETALHES = 3000

export function toImportacao(row: Row): Importacao {
  return {
    id: row.id,
    tipo: row.tipo as Importacao['tipo'],
    situacao: row.situacao as Importacao['situacao'],
    origem: row.origem as Importacao['origem'],
    hospitalId: row.hospital_id as HospitalId,
    arquivos: row.arquivos,
    novas: row.novas,
    atualizadas: row.atualizadas,
    semMudanca: row.sem_mudanca,
    ignoradas: row.ignoradas,
    falhas: row.falhas,
    resumo: row.resumo,
    userEmail: row.user_email,
    em: row.created_at,
  }
}

/** As mais recentes primeiro. `null` = o banco ainda não tem o histórico. */
export async function listarImportacoes(hospitalId: HospitalId, limite: number): Promise<Importacao[] | null> {
  const { data, error } = await supabase
    .from('importacoes')
    .select(COLUNAS)
    .eq('hospital_id', hospitalId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limite)
  if (error) {
    if (aindaNaoExiste(error)) return null
    throw error
  }
  return data.map(toImportacao)
}

/** O registro linha a linha, só buscado quando a pessoa abre a importação. */
export async function detalhesDaImportacao(id: number): Promise<string[]> {
  const { data, error } = await supabase.from('importacoes').select('detalhes').eq('id', id).single()
  if (error) throw error
  return data.detalhes
}

export async function registrarImportacao(i: NovaImportacao): Promise<void> {
  const sobra = i.detalhes.length - MAX_DETALHES
  const { error } = await supabase.from('importacoes').insert({
    tipo: i.tipo,
    situacao: i.situacao,
    origem: i.origem,
    hospital_id: i.hospitalId,
    arquivos: i.arquivos,
    novas: i.novas,
    atualizadas: i.atualizadas,
    sem_mudanca: i.semMudanca,
    ignoradas: i.ignoradas,
    falhas: i.falhas,
    resumo: i.resumo,
    detalhes: sobra > 0 ? [...i.detalhes.slice(0, MAX_DETALHES), `… e mais ${sobra} linhas`] : i.detalhes,
  })
  if (error && !aindaNaoExiste(error)) throw error
}
