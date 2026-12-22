import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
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

/** Tabela → chave primária (a paginação precisa de ordem única). */
export const TABELAS_BACKUP = {
  ocs: 'id',
  sols: 'id',
  forns: 'id',
  hist_oc: 'hid',
  pareceres: 'cod',
  parecer_anexos: 'id',
  marcas_sugeridas: 'id',
  contratos: 'id',
  contrato_produtos: 'id',
  contrato_comodatos: 'id',
  opmes: 'id',
  profiles: 'id',
  permissoes_modulo: 'id',
  historico_alteracoes: 'id',
  admin_auditoria: 'id',
} as const satisfies Partial<Record<Tabela, string>>

export type TabelaBackup = keyof typeof TABELAS_BACKUP

export async function lerTabelaInteira(tabela: TabelaBackup): Promise<Linha[]> {
  return buscarTudo<Linha>(
    (de, ate) =>
      // O tipo gerado não cobre "qualquer tabela"; aqui as linhas só são copiadas, não interpretadas.
      supabase.from(tabela as 'ocs').select('*').order(TABELAS_BACKUP[tabela] as 'id').range(de, ate) as unknown as PromiseLike<{
        data: Linha[] | null
        error: unknown
      }>,
  )
}

export type BucketPdf = 'pareceres-pdfs' | 'contratos-pdfs'

export async function baixarPdf(bucket: BucketPdf, caminho: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(bucket).download(caminho)
  if (error) throw error
  return data
}

export const BUCKET_PARECERES: BucketPdf = BUCKET_PDFS
