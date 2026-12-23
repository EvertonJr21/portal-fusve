import { conferirTamanho, LIMITE_PDF } from '@/utils/arquivo'
import { fromInput, toInput } from '@/utils/date'
import { supabase } from '@/lib/supabase'
import { buscarTudo } from './paginacao'
import type { Parecer } from '@/types'
import type { Database } from '@/types/database'

/**
 * Acesso ao Supabase pra `pareceres` — mesmo padrão de `ocRepository.ts` (Hardening P2).
 *
 * Exclusão por `deleted_at` desde a migration 202612230001 (item 149). Sem ela,
 * `excluirParecer` recusa em vez de apagar de verdade.
 *
 * Fase 2 (completa) + Passo 6 da migração de datas texto→date (CLAUDE.md,
 * "Migração de Datas Texto → Date"): depois da Fase 2 rodar em produção sem
 * incidentes, o app só lê/escreve `data_parecer_date` (coluna `date`
 * nativa) — a coluna texto legada `data_parecer` não é mais tocada por este
 * repository, só fica de fora no banco até a migration de `DROP COLUMN`
 * (passo 6) rodar.
 *
 * Storage pra PDF (CLAUDE_ENGINEERING.md seção 12, "PDF não deve ser
 * armazenado em base64 no Postgres"): PDF novo vai pro bucket
 * `pareceres-pdfs` do Supabase Storage (`uploadPdf`/`obterUrlAssinadaPdf`),
 * e o caminho fica em `pdf_path`. `pdf_data_url` (base64) é mantido como
 * fallback de leitura só pra pareceres antigos que ainda não migraram —
 * `toParecer` não escolhe um dos dois, devolve os dois campos, quem decide
 * qual usar é a UI (prefere `pdfPath`, cai pro `pdfDataUrl` se não tiver).
 */

type ParecerRow = Database['public']['Tables']['pareceres']['Row']

/** Exportado pra `parecerAnexoRepository.ts` reusar o mesmo bucket (anexos por marca vivem nele também). */
export const BUCKET_PDFS = 'pareceres-pdfs'

/**
 * O Storage do Supabase rejeita chave com acento/caractere especial ("Invalid
 * key") — bug real achado em produção (21/09/2026): nome de marca com espaço
 * ("BIOMEDICAL SP") e nome de arquivo com acento ("PARECER TÉCNICO...")
 * quebravam o upload. Sanitiza só o *caminho* no Storage — o nome exibido na
 * UI (`nome_arquivo`/`parecer`, gravado à parte no banco) continua com
 * acento normal, sem perda de legibilidade.
 */
export function sanitizarParaStorage(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
}

export function toParecer(row: ParecerRow): Parecer {
  return {
    cod: row.cod,
    nome: row.nome,
    cat: row.cat,
    padrao: row.padrao ?? [],
    permitidas: row.permitidas ?? [],
    restritas: row.restritas ?? [],
    proibidas: row.proibidas ?? [],
    requisitoTecnico: row.requisito_tecnico ?? '',
    observacao: row.observacao ?? '',
    responsavel: row.responsavel ?? '',
    dataParecer: row.data_parecer_date ? fromInput(row.data_parecer_date) : '',
    parecer: row.parecer ?? '',
    pdfDataUrl: row.pdf_data_url,
    pdfPath: row.pdf_path,
    // Sem a coluna (migration 202612180001 ainda não rodada) fica `undefined`,
    // e `toRow` não a envia.
    fornecedorPadraoId: 'fornecedor_padrao_id' in row ? row.fornecedor_padrao_id : undefined,
  }
}

function toRow(p: Parecer) {
  const row: Database['public']['Tables']['pareceres']['Insert'] = {
    cod: p.cod,
    nome: p.nome,
    cat: p.cat,
    padrao: p.padrao,
    permitidas: p.permitidas,
    restritas: p.restritas,
    proibidas: p.proibidas,
    requisito_tecnico: p.requisitoTecnico.trim(),
    observacao: p.observacao,
    responsavel: p.responsavel,
    data_parecer_date: p.dataParecer ? toInput(p.dataParecer) || null : null,
    parecer: p.parecer,
    pdf_data_url: p.pdfDataUrl,
    pdf_path: p.pdfPath,
  }
  if (p.fornecedorPadraoId !== undefined) row.fornecedor_padrao_id = p.fornecedorPadraoId
  return row
}

/** Envia o PDF pro Storage e devolve o `path` pra gravar em `pareceres.pdf_path`. */
export async function uploadPdf(cod: string, file: File): Promise<string> {
  conferirTamanho(file, LIMITE_PDF)
  const path = `${sanitizarParaStorage(cod)}/${Date.now()}-${sanitizarParaStorage(file.name)}`
  const { error } = await supabase.storage.from(BUCKET_PDFS).upload(path, file, {
    contentType: 'application/pdf',
    upsert: false,
  })
  if (error) throw error
  return path
}

/** URL temporária (5 min) pra abrir/baixar um PDF do bucket privado. */
export async function obterUrlAssinadaPdf(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET_PDFS).createSignedUrl(path, 300)
  if (error) throw error
  return data.signedUrl
}

/** Pareceres são compartilhados entre hospitais — sem filtro de hospital_id. */
export async function listarPareceres(): Promise<Parecer[]> {
  const rows = await buscarTudo<ParecerRow>((de, ate) => supabase.from('pareceres').select('*').order('cod').range(de, ate))
  // Filtro aqui, e não na consulta, porque a coluna pode ainda não existir (migration 202612230001).
  return rows.filter((r) => !r.deleted_at).map(toParecer)
}

export async function buscarParecer(cod: string): Promise<Parecer | null> {
  const { data, error } = await supabase.from('pareceres').select('*').eq('cod', cod).maybeSingle()
  if (error) throw error
  return data && !data.deleted_at ? toParecer(data as ParecerRow) : null
}

/**
 * O código do produto é a chave: cadastrar de novo um parecer excluído reativa a
 * linha (`deleted_at: null`). Se ela é de outra conta, o banco recusa (42501);
 * `assumir_parecer_excluido` a entrega em branco e o salvamento é refeito.
 */
export async function salvarParecer(p: Parecer): Promise<void> {
  const row = toRow(p)
  const gravar = () => supabase.from('pareceres').upsert({ ...row, deleted_at: null })
  let { error } = await gravar()
  if (error?.code === 'PGRST204' && error.message.includes('deleted_at')) {
    ;({ error } = await supabase.from('pareceres').upsert(row))
  } else if (error?.code === '42501') {
    const { data: assumiu } = await supabase.rpc('assumir_parecer_excluido', { p_cod: p.cod })
    if (assumiu) ({ error } = await gravar())
  }
  if (error) throw error
}

export async function excluirParecer(cod: string): Promise<void> {
  const { data, error } = await supabase
    .from('pareceres')
    .update({ deleted_at: new Date().toISOString() })
    .eq('cod', cod)
    .select('cod')
  if (error) throw error
  if (!data.length) throw new Error('Sem permissão para excluir este parecer.')
}
