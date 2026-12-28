import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { aindaNaoExiste } from '@/utils/erro'
import { BUCKET_PDFS } from './parecerRepository'
import { buscarTudo } from './paginacao'

/**
 * Leitura completa do banco pra cópia de segurança (item 141). O plano gratuito
 * do Supabase não faz backup. Só admin enxerga tudo (RLS); inclui os excluídos
 * (`deleted_at`). Ficam de fora os links dos médicos (o endereço dá acesso) e
 * os erros de tela.
 */
type Tabela = keyof Database['public']['Tables']
export type Linha = Record<string, unknown>

/** Tabela → chave primária, separada por vírgula quando é composta (a paginação precisa de ordem única). */
export const TABELAS_BACKUP = {
  ocs: 'id',
  sols: 'id',
  forns: 'id',
  hist_oc: 'hid',
  oc_entradas: 'oc_id,numero',
  importacoes: 'id',
  pareceres: 'cod',
  parecer_anexos: 'id',
  marcas_sugeridas: 'id',
  contratos: 'id',
  contrato_produtos: 'id',
  contrato_comodatos: 'id',
  opmes: 'id',
  tabela_sus_opme: 'codigo',
  tabela_sus_cargas: 'competencia',
  tabela_sus_cirurgias: 'codigo',
  tabela_sus_compatibilidades: 'cirurgia,opme',
  tabela_sus_historico: 'codigo,competencia',
  tabela_sus_excludentes: 'item_a,item_b',
  tabela_sus_nomes: 'tipo,codigo',
  profiles: 'id',
  permissoes_modulo: 'id',
  historico_alteracoes: 'id',
  admin_auditoria: 'id',
} as const satisfies Partial<Record<Tabela, string>>

export type TabelaBackup = keyof typeof TABELAS_BACKUP

export async function lerTabelaInteira(tabela: TabelaBackup): Promise<Linha[]> {
  try {
    return await buscarTudo<Linha>((de, ate) => {
      // O tipo gerado não cobre "qualquer tabela"; aqui as linhas só são copiadas, não interpretadas.
      let consulta = supabase.from(tabela as 'ocs').select('*')
      for (const coluna of TABELAS_BACKUP[tabela].split(',')) consulta = consulta.order(coluna as 'id')
      return consulta.range(de, ate) as unknown as PromiseLike<{ data: Linha[] | null; error: unknown }>
    })
  } catch (err) {
    // Tabela que ainda não foi criada não tem o que copiar; qualquer outro erro interrompe a cópia.
    if (aindaNaoExiste(err)) return []
    throw err
  }
}

export type BucketPdf = 'pareceres-pdfs' | 'contratos-pdfs'

export async function baixarPdf(bucket: BucketPdf, caminho: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(bucket).download(caminho)
  if (error) throw error
  return data
}

export const BUCKET_PARECERES: BucketPdf = BUCKET_PDFS
