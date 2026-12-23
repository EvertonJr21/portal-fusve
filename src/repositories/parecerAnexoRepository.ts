import { supabase } from '@/lib/supabase'
import { conferirTamanho, LIMITE_PDF } from '@/utils/arquivo'
import { exigirGravacao } from './gravacao'
import { buscarTudo } from './paginacao'
import { BUCKET_PDFS, sanitizarParaStorage } from './parecerRepository'
import type { ParecerAnexo, MarcaCategoria } from '@/types'
import type { Database } from '@/types/database'

/**
 * Acesso ao Supabase pra `parecer_anexos` — PDFs vinculados a uma marca
 * específica de um parecer (não ao parecer inteiro, como `pareceres.pdf_path`
 * legado). Um parecer pode ter vários — um por marca proibida/restrita, por
 * exemplo. Mesmo padrão de repository do resto do projeto (Hardening P2).
 *
 * Soft delete (regra 6 do CLAUDE.md).
 */

type AnexoRow = Database['public']['Tables']['parecer_anexos']['Row']

function toParecerAnexo(row: AnexoRow): ParecerAnexo {
  return {
    id: row.id,
    parecerCod: row.parecer_cod,
    categoria: row.categoria as MarcaCategoria,
    marca: row.marca,
    pdfPath: row.pdf_path,
    nomeArquivo: row.nome_arquivo,
    createdAt: row.created_at ?? '',
  }
}

/** Envia o PDF pro Storage (mesmo bucket de `pareceres.pdf_path`) e devolve o `path`. */
export async function uploadPdf(cod: string, categoria: MarcaCategoria, marca: string, file: File): Promise<string> {
  conferirTamanho(file, LIMITE_PDF)
  const path = `${sanitizarParaStorage(cod)}/${categoria}/${sanitizarParaStorage(marca)}/${Date.now()}-${sanitizarParaStorage(file.name)}`
  const { error } = await supabase.storage.from(BUCKET_PDFS).upload(path, file, {
    contentType: 'application/pdf',
    upsert: false,
  })
  if (error) throw error
  return path
}

/** Todos os anexos de todos os pareceres — pareceres é uma tabela pequena e sem paginação, mesmo padrão de `listarPareceres`. */
export async function listarTodosAnexos(): Promise<ParecerAnexo[]> {
  const rows = await buscarTudo<AnexoRow>((de, ate) =>
    supabase.from('parecer_anexos').select('*').is('deleted_at', null).order('created_at').order('id').range(de, ate),
  )
  return rows.map(toParecerAnexo)
}

export async function listarAnexosPorParecer(cod: string): Promise<ParecerAnexo[]> {
  const { data, error } = await supabase
    .from('parecer_anexos')
    .select('*')
    .eq('parecer_cod', cod)
    .is('deleted_at', null)
    .order('created_at')
  if (error) throw error
  return (data as AnexoRow[]).map(toParecerAnexo)
}

interface SalvarAnexoInput {
  parecerCod: string
  categoria: MarcaCategoria
  marca: string
  file: File
}

export async function salvarAnexo({ parecerCod, categoria, marca, file }: SalvarAnexoInput): Promise<void> {
  const path = await uploadPdf(parecerCod, categoria, marca, file)
  const { error } = await supabase.from('parecer_anexos').insert({
    parecer_cod: parecerCod,
    categoria,
    marca,
    pdf_path: path,
    nome_arquivo: file.name,
  })
  if (error) {
    // Sem o registro, o arquivo ficaria no Storage sem ninguém enxergar.
    await supabase.storage.from(BUCKET_PDFS).remove([path])
    throw error
  }
}

export async function excluirAnexo(id: string): Promise<void> {
  const { data, error } = await supabase.from('parecer_anexos').update({ deleted_at: new Date().toISOString() }).eq('id', id).select('id')
  if (error) throw error
  exigirGravacao(data)
}

/**
 * Renomear uma marca no parecer: os PDFs já salvos dela passam a apontar pro
 * nome novo (o arquivo no Storage não muda — o caminho não é lido de volta).
 */
export async function renomearMarcaAnexos(parecerCod: string, categoria: MarcaCategoria, de: string, para: string): Promise<void> {
  const { error } = await supabase
    .from('parecer_anexos')
    .update({ marca: para })
    .eq('parecer_cod', parecerCod)
    .eq('categoria', categoria)
    .eq('marca', de)
    .is('deleted_at', null)
  if (error) throw error
}
