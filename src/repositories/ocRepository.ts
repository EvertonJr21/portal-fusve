import { fmt, fromInput, getHoje, toInput } from '@/utils/date'
import type { HospitalId } from '@/constants'
import { supabase } from '@/lib/supabase'
import { exigirGravacao } from './gravacao'
import { buscarTudo, emLotes } from './paginacao'
import type { EntradaOC, OC, OrigemDataEntrega, SituacaoOC } from '@/types'
import type { Database } from '@/types/database'
import { aindaNaoExiste } from '@/utils/erro'

/**
 * Acesso ao Supabase pra `ocs` — nenhum SQL/mapeamento snake↔camel deve viver
 * em `src/hooks/useOCs.ts`, só chamadas a este arquivo (ver CLAUDE_ENGINEERING.md,
 * seções 15-17: hooks são adaptadores React, não camada de infraestrutura).
 *
 * Primeira entidade migrada pra esse padrão (Hardening P2) — as outras tabelas
 * (sols, forns, contratos, pareceres, opmes...) continuam com Supabase direto
 * dentro do hook por enquanto, migração é gradual (Strangler Pattern), não
 * big-bang.
 *
 * Fase 2 (completa) + Passo 6 da migração de datas texto→date (CLAUDE.md,
 * "Migração de Datas Texto → Date") — as 5 colunas de data de `ocs`
 * alimentam toda a lógica de prazo/risco em `src/utils/oc.ts`, por isso
 * ficaram por último no processo. Depois da Fase 2 (ler/escrever as duas
 * colunas) rodar em produção sem incidentes, o app agora só lê/escreve as
 * colunas `date` nativas (`*_date`) — as 5 colunas texto legadas
 * (`data_solic`/`previsao_forn`/`previsao_forn2`/`data_entrega_real`/
 * `ultima_movimentacao`) não são mais tocadas por este repository, só ficam
 * de fora no banco até a migration de `DROP COLUMN` (passo 6) rodar.
 * `dataSolic` nunca é alterada via `atualizarCamposOC` (só definida na
 * criação), então só precisa do tratamento em `toOC`/`toRow`/`criarOCImportada`
 * — não no mapa de patch.
 */

type OCRow = Database['public']['Tables']['ocs']['Row']
type OCInsert = Database['public']['Tables']['ocs']['Insert']
type OCUpdate = Database['public']['Tables']['ocs']['Update']

/** `DD/MM/YYYY` → `YYYY-MM-DD` (coluna `date` nativa) ou `null`. */
function paraColunaDate(texto: string | null | undefined): string | null {
  return texto ? toInput(texto) || null : null
}

/** `YYYY-MM-DD` (coluna `date` nativa) → `DD/MM/YYYY` ou `null`, preservando null (não vira ''). */
function deColunaDate(data: string | null): string | null {
  return data ? fromInput(data) : null
}

export function toOC(row: OCRow): OC {
  return {
    id: row.id,
    dataSolic: deColunaDate(row.data_solic_date),
    fornecedorNome: row.fornecedor_nome ?? '',
    fornecedorId: row.fornecedor_id,
    sit: (row.sit ?? 'Autorizada') as SituacaoOC,
    estoque: row.estoque,
    solicitacaoId: row.solicitacao_id,
    cobrado: row.cobrado ?? false,
    previsaoForn: deColunaDate(row.previsao_forn_date),
    previsaoForn2: deColunaDate(row.previsao_forn2_date),
    dataEntregaReal: deColunaDate(row.data_entrega_real_date),
    dataParcial: deColunaDate(row.data_parcial_date),
    dataEntregaOrigem: (['mv', 'manual', 'estimada'] as const).find((o) => o === row.data_entrega_origem) ?? null,
    entradaMv: row.entrada_mv ?? '',
    qtdEntradas: row.qtd_entradas ?? 0,
    diasAtraso: row.dias_atraso ?? 0,
    hospitalId: row.hospital_id as HospitalId,
    proximaAcao: row.proxima_acao,
    motivoAtraso: row.motivo_atraso,
    ultimaMovimentacao: deColunaDate(row.ultima_movimentacao_date),
    previsaoDescumprida: row.previsao_descumprida ?? false,
    ownerId: row.owner_id,
  }
}

function toRow(oc: Partial<OC> & Pick<OC, 'id' | 'dataSolic' | 'fornecedorNome' | 'hospitalId'>): OCInsert {
  return {
    id: oc.id,
    data_solic_date: paraColunaDate(oc.dataSolic),
    fornecedor_nome: oc.fornecedorNome,
    fornecedor_id: oc.fornecedorId ?? null,
    sit: oc.sit ?? 'Autorizada',
    estoque: oc.estoque ?? 'SUP CAF',
    solicitacao_id: oc.solicitacaoId ?? null,
    cobrado: oc.cobrado ?? false,
    previsao_forn_date: paraColunaDate(oc.previsaoForn),
    previsao_forn2_date: paraColunaDate(oc.previsaoForn2),
    data_entrega_real_date: paraColunaDate(oc.dataEntregaReal),
    data_parcial_date: paraColunaDate(oc.dataParcial),
    dias_atraso: oc.diasAtraso ?? 0,
    hospital_id: oc.hospitalId,
    proxima_acao: oc.proximaAcao ?? null,
    motivo_atraso: oc.motivoAtraso ?? null,
    ultima_movimentacao_date: paraColunaDate(oc.ultimaMovimentacao),
    previsao_descumprida: oc.previsaoDescumprida ?? false,
  }
}

export async function listarOCs(hospitalId: HospitalId): Promise<OC[]> {
  const rows = await buscarTudo<OCRow>((de, ate) =>
    supabase
      .from('ocs')
      .select('*')
      .eq('hospital_id', hospitalId)
      .is('deleted_at', null)
      .order('id', { ascending: false })
      .range(de, ate),
  )
  return rows.map(toOC)
}

/** Entrada do "Nova OC". Editar usa `atualizarCamposOC` só com o que mudou (item 151). */
export interface NovaOCInput extends Partial<OC> {
  id: number
  dataSolic: string
  fornecedorNome: string
  sit: SituacaoOC
  hospitalId: HospitalId
}

/** Só insere: número que já existe dá erro, em vez de gravar por cima da OC cadastrada. */
export async function criarOC(input: NovaOCInput): Promise<void> {
  const { error } = await supabase
    .from('ocs')
    .insert(toRow({ ...input, fornecedorNome: input.fornecedorNome.trim().toUpperCase() }))
  if (error) throw error
}

/**
 * Troca a situação da OC pelo seletor rápido da tabela. Quando a nova
 * situação é "Parcialmente Atendida" e a OC ainda não tem `dataParcial`
 * registrada, grava a data de hoje junto — primeira vez só, nunca
 * sobrescreve uma data já registrada (ver `OCImportadaInput.dataParcial`
 * pro mesmo tratamento no fluxo de importação CSV).
 */
export async function atualizarSituacaoOC(id: number, sit: SituacaoOC): Promise<void> {
  const row: OCUpdate = { sit }
  if (sit === 'Parcialmente Atendida') {
    const { data: atual, error: erroLeitura } = await supabase
      .from('ocs')
      .select('data_parcial_date')
      .eq('id', id)
      .single()
    if (erroLeitura) throw erroLeitura
    if (!atual?.data_parcial_date) row.data_parcial_date = paraColunaDate(fmt(getHoje()))
  }
  const { data, error } = await supabase.from('ocs').update(row).eq('id', id).select('id')
  if (error) throw error
  exigirGravacao(data)
}

export interface OCImportadaInput {
  id: number
  dataSolic: string | null
  fornecedorNome: string
  fornecedorId: number
  sit: string
  estoque: string
  solicitacaoId: number | null
  previsaoForn: string | null
  diasAtraso: number
  hospitalId: HospitalId
  ultimaMovimentacao: string | null
  dataEntregaReal?: string | null
  dataParcial?: string | null
  dataEntregaOrigem?: OrigemDataEntrega | null
}

/**
 * Cria uma OC a partir de importação (CSV novo ou vínculo do PDF de
 * Acompanhamento) — defaults (`cobrado: false`, `proxima_acao`/`motivo_atraso`
 * vazios, `previsao_descumprida: false`) são intencionalmente diferentes dos
 * de `criarOC` (formulário manual usa `null`), então não reaproveita
 * `toRow`/`criarOC` pra não mudar esse comportamento silenciosamente.
 */
function linhaImportada(input: OCImportadaInput): OCInsert {
  return {
    id: input.id,
    data_solic_date: paraColunaDate(input.dataSolic),
    fornecedor_nome: input.fornecedorNome,
    // 0 = o relatório não trouxe o código (PDF). Guardar 0 apontaria para um fornecedor que não existe.
    fornecedor_id: input.fornecedorId || null,
    sit: input.sit,
    estoque: input.estoque,
    solicitacao_id: input.solicitacaoId,
    cobrado: false,
    previsao_forn_date: paraColunaDate(input.previsaoForn),
    dias_atraso: input.diasAtraso,
    hospital_id: input.hospitalId,
    proxima_acao: '',
    motivo_atraso: '',
    ultima_movimentacao_date: paraColunaDate(input.ultimaMovimentacao),
    previsao_descumprida: false,
    data_entrega_real_date: paraColunaDate(input.dataEntregaReal ?? null),
    data_parcial_date: paraColunaDate(input.dataParcial ?? null),
    data_entrega_origem: input.dataEntregaOrigem ?? null,
  }
}

export async function criarOCImportada(input: OCImportadaInput): Promise<void> {
  const { error } = await supabase.from('ocs').insert(linhaImportada(input))
  if (error) throw error
}

/**
 * Várias OCs novas numa chamada só (importação em lote) — mesmos defaults de
 * `criarOCImportada`. Um lote é tudo-ou-nada no banco: se falhar, quem chama
 * decide se tenta uma a uma pra isolar a linha com problema.
 */
export async function criarOCsImportadas(inputs: OCImportadaInput[]): Promise<void> {
  if (!inputs.length) return
  const { error } = await supabase.from('ocs').insert(inputs.map(linhaImportada))
  if (error) throw error
}

const PATCH_FIELD_MAP: Partial<Record<keyof OC, keyof OCRow>> = {
  solicitacaoId: 'solicitacao_id',
  cobrado: 'cobrado',
  diasAtraso: 'dias_atraso',
  proximaAcao: 'proxima_acao',
  motivoAtraso: 'motivo_atraso',
  previsaoDescumprida: 'previsao_descumprida',
  sit: 'sit',
  estoque: 'estoque',
  fornecedorNome: 'fornecedor_nome',
  fornecedorId: 'fornecedor_id',
  dataEntregaOrigem: 'data_entrega_origem',
  entradaMv: 'entrada_mv',
  qtdEntradas: 'qtd_entradas',
}

/** Campos de data com coluna `_date` irmã — mantidos em sincronia em todo patch parcial. */
const DATE_PATCH_FIELD_MAP: Partial<Record<keyof OC, keyof OCRow>> = {
  dataSolic: 'data_solic_date',
  previsaoForn: 'previsao_forn_date',
  previsaoForn2: 'previsao_forn2_date',
  dataEntregaReal: 'data_entrega_real_date',
  dataParcial: 'data_parcial_date',
  ultimaMovimentacao: 'ultima_movimentacao_date',
}

/** Atualização parcial de campos operacionais (histórico, vínculo, cobrança) — não é o form de criar/editar. */
export async function atualizarCamposOC(id: number, patch: Partial<OC>): Promise<void> {
  await atualizarCamposOCs([id], patch)
}

/** O mesmo patch em várias OCs — uma chamada por lote de ids, em vez de uma por OC. */
export async function atualizarCamposOCs(ids: number[], patch: Partial<OC>): Promise<void> {
  const row: OCUpdate = {}
  for (const [key, value] of Object.entries(patch)) {
    const column = PATCH_FIELD_MAP[key as keyof OC]
    if (column) (row as Record<string, unknown>)[column] = value
    const dateColumn = DATE_PATCH_FIELD_MAP[key as keyof OC]
    if (dateColumn) (row as Record<string, unknown>)[dateColumn] = paraColunaDate(value as string | null)
  }
  if (!Object.keys(row).length) return
  const gravadas: { id: number }[] = []
  for (const lote of emLotes(ids)) {
    const { data, error } = await supabase.from('ocs').update(row).in('id', lote).select('id')
    if (error) throw error
    gravadas.push(...data)
  }
  exigirGravacao(gravadas, ids.length)
}

export async function excluirOC(id: number): Promise<void> {
  const { data, error } = await supabase
    .from('ocs')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  exigirGravacao(data)
}

/**
 * Hospital de cada OC (por id), sem filtrar pelo hospital ativo — usado na
 * importação pra detectar relatório de um hospital sendo importado no outro
 * (`ocs.id` é único no banco inteiro). Inclui excluídas: também colidem no insert.
 */
export async function hospitaisDasOCs(ids: number[]): Promise<Map<number, HospitalId>> {
  const mapa = new Map<number, HospitalId>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('ocs').select('id, hospital_id').in('id', ids.slice(i, i + 200))
    if (error) throw error
    for (const r of data ?? []) mapa.set(r.id, r.hospital_id as HospitalId)
  }
  return mapa
}

/** Entradas da OC, da mais antiga para a mais nova (sem data primeiro: são anteriores à última). */
export async function listarEntradasOC(ocId: number): Promise<EntradaOC[]> {
  const { data, error } = await supabase
    .from('oc_entradas')
    .select('numero, data')
    .eq('oc_id', ocId)
    .order('data', { ascending: true, nullsFirst: true })
    .order('numero', { ascending: true })
  if (error) {
    if (aindaNaoExiste(error)) return []
    throw error
  }
  return data.map((e) => ({ numero: e.numero, data: deColunaDate(e.data) }))
}

export interface EntradasDaOC {
  ocId: number
  entradas: { numero: string; data: string }[]
}

/**
 * Grava as entradas lidas do Acompanhamento. Cada OC fica com o que está no
 * relatório. Devolve quantas são novas ou mudaram de data (0 se o banco ainda
 * não tem a tabela).
 */
export async function gravarEntradasOC(ocs: EntradasDaOC[]): Promise<number> {
  const linhas = ocs.flatMap((o) => o.entradas.map((e) => ({ oc_id: o.ocId, numero: e.numero, data: paraColunaDate(e.data) })))
  if (!linhas.length) return 0
  const { data, error } = await supabase.rpc('gravar_entradas_oc', { p_entradas: linhas })
  if (error) {
    if (aindaNaoExiste(error)) return 0
    throw error
  }
  return data ?? 0
}
