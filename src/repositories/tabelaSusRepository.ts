import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { montarLigacoes, type AtendimentoSus, type LigacoesSus } from '@/utils/cirurgiasSus'
import { aindaNaoExiste, colunaNaoExiste } from '@/utils/erro'
import { montarHistorico, type AlteracoesSus, type CargaSus, type HistoricoSus, type ItemSus } from '@/utils/tabelaSus'
import { buscarTudo, emLotes } from './paginacao'

/** Tabela SUS dos itens de OPME (itens 152, 154 e 155): base própria, consultada sem gastar a API. */

type Row = Omit<Database['public']['Tables']['tabela_sus_opme']['Row'], 'valor_anterior' | 'alterado_em' | 'removido_em' | 'cids' | 'cbos'>

export function toItemSus(r: Row): ItemSus {
  return {
    codigo: r.codigo,
    nome: r.nome,
    valor: r.valor,
    sh: r.valor_sh,
    sa: r.valor_sa,
    detalhe: r.detalhe_em ? {
      competencia: r.detalhe_em,
      descricao: r.descricao,
      qtdMaxima: r.qtd_maxima,
      idadeMin: r.idade_min,
      idadeMax: r.idade_max,
      financiamento: r.financiamento,
      modalidades: r.modalidades,
      registros: r.registros,
      habilitacoes: r.habilitacoes,
      exigencias: r.exigencias,
    } : null,
  }
}

export interface TabelaSusCompleta {
  itens: ItemSus[]
  carga: CargaSus | null
  historico: Map<string, HistoricoSus>
  /** Código → materiais que o SUS não aceita cobrar junto com ele. */
  excludentes: Map<string, string[]>
}

const lerCarga = async (): Promise<CargaSus | null> => {
  const { data, error } = await supabase.from('tabela_sus_cargas').select('competencia, novos, alterados, removidos').order('competencia', { ascending: false }).limit(1)
  if (error) throw error
  return data[0] ?? null
}

/** Itens em vigor, histórico e a última competência carregada. `null` = a primeira migration ainda não rodou. */
export async function lerTabelaSus(): Promise<TabelaSusCompleta | null> {
  try {
    const [linhas, carga, pontos, pares] = await Promise.all([
      buscarTudo<Row>((de, ate) =>
        supabase.from('tabela_sus_opme')
          .select('codigo, nome, valor, valor_sh, valor_sa, descricao, qtd_maxima, idade_min, idade_max, financiamento, modalidades, registros, habilitacoes, exigencias, detalhe_em')
          .is('removido_em', null).order('codigo').range(de, ate),
      ),
      lerCarga(),
      buscarTudo((de, ate) => supabase.from('tabela_sus_historico').select('codigo, competencia, valor_sh, valor_sa, conferir').order('codigo').order('competencia').range(de, ate)),
      buscarTudo((de, ate) => supabase.from('tabela_sus_excludentes').select('item_a, item_b').order('item_a').order('item_b').range(de, ate)),
    ])
    const excludentes = new Map<string, string[]>()
    for (const { item_a, item_b } of pares) {
      excludentes.set(item_a, [...(excludentes.get(item_a) ?? []), item_b])
      excludentes.set(item_b, [...(excludentes.get(item_b) ?? []), item_a])
    }
    const historico = montarHistorico(pontos.map((p) => ({ codigo: p.codigo, competencia: p.competencia, sh: p.valor_sh, sa: p.valor_sa, conferir: p.conferir })), carga?.competencia ?? '')
    return { itens: linhas.map(toItemSus), carga, historico, excludentes }
  } catch (err) {
    if (colunaNaoExiste(err) || aindaNaoExiste(err)) return lerTabelaSusAntiga()
    throw err
  }
}

/** Banco sem a migration 202612280001: só a soma dos valores. */
async function lerTabelaSusAntiga(): Promise<TabelaSusCompleta | null> {
  try {
    const [linhas, carga] = await Promise.all([
      buscarTudo((de, ate) => supabase.from('tabela_sus_opme').select('codigo, nome, valor').is('removido_em', null).order('codigo').range(de, ate)),
      lerCarga(),
    ])
    return { itens: linhas.map((r) => ({ ...r, sh: null, sa: null, detalhe: null })), carga, historico: new Map(), excludentes: new Map() }
  } catch (err) {
    if (aindaNaoExiste(err)) return null
    throw err
  }
}

/** Procedimentos e os OPMEs que o SUS aceita em cada um. `null` = a migration ainda não rodou. */
export async function lerLigacoesSus(): Promise<LigacoesSus | null> {
  const antiga = async () => {
    const [cirurgias, compat] = await Promise.all([
      buscarTudo((de, ate) => supabase.from('tabela_sus_cirurgias').select('codigo, nome, tipo').order('codigo').range(de, ate)),
      buscarTudo((de, ate) => supabase.from('tabela_sus_compatibilidades').select('cirurgia, opme, quantidade, obrigatorio').order('cirurgia').order('opme').range(de, ate)),
    ])
    return montarLigacoes(cirurgias.map((c) => ({ ...c, area: '', habilitacoes: [] })), compat.map((c) => ({ ...c, atendimento: 'internacao' })))
  }
  try {
    const [cirurgias, compat] = await Promise.all([
      buscarTudo((de, ate) => supabase.from('tabela_sus_cirurgias').select('codigo, nome, tipo, area, habilitacoes').order('codigo').range(de, ate)),
      buscarTudo((de, ate) => supabase.from('tabela_sus_compatibilidades').select('cirurgia, opme, quantidade, obrigatorio, atendimento').order('cirurgia').order('opme').range(de, ate)),
    ])
    return montarLigacoes(cirurgias, compat.map((c) => ({ ...c, atendimento: c.atendimento as AtendimentoSus })))
  } catch (err) {
    if (colunaNaoExiste(err)) return antiga()
    if (aindaNaoExiste(err)) return null
    throw err
  }
}

export interface NomeSus {
  codigo: string
  nome: string
}

async function lerNomes(tipo: 'hab' | 'cid' | 'cbo', codigos: string[]): Promise<NomeSus[]> {
  const partes = await Promise.all(
    emLotes(codigos).map(async (lote) => {
      const { data, error } = await supabase.from('tabela_sus_nomes').select('codigo, nome').eq('tipo', tipo).in('codigo', lote)
      if (error) throw error
      return data
    }),
  )
  return partes.flat().sort((a, b) => a.codigo.localeCompare(b.codigo))
}

export const lerHabilitacoesSus = (codigos: string[]) => lerNomes('hab', codigos)

/** CIDs e profissionais de um item: só quando o painel dele abre, porque há item com mais de 700 CIDs. */
export async function lerCidsECbosSus(codigo: string): Promise<{ cids: NomeSus[]; cbos: NomeSus[] }> {
  const { data, error } = await supabase.from('tabela_sus_opme').select('cids, cbos').eq('codigo', codigo).single()
  if (error) throw error
  const [cids, cbos] = await Promise.all([lerNomes('cid', data.cids), lerNomes('cbo', data.cbos)])
  return { cids, cbos }
}

/** A chave da API fica só no servidor: a tela fala com a função `/api/tabela-sus`, que exige admin. */
async function chamarFuncao<T>(consulta: string): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const resp = await fetch(`/api/tabela-sus${consulta}`, {
    headers: data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {},
  })
  let corpo: unknown
  try {
    corpo = await resp.json()
  } catch {
    throw new Error('A atualização da tabela SUS só funciona no site publicado.')
  }
  if (!resp.ok) throw new Error((corpo as { erro?: string }).erro ?? `Não foi possível consultar a tabela SUS (erro ${resp.status}).`)
  return corpo as T
}

/** Competência mais recente publicada (não gasta requisição da API). */
export async function competenciaDisponivel(): Promise<string> {
  return (await chamarFuncao<{ disponivel: string }>('')).disponivel
}

/** O que mudou no mês: gasta 1 requisição, mais 1 por item novo ou alterado. */
export function buscarAlteracoes(competencia: string): Promise<AlteracoesSus> {
  return chamarFuncao<AlteracoesSus>(`?competencia=${competencia}`)
}

export async function aplicarAlteracoes(a: AlteracoesSus): Promise<void> {
  const { error } = await supabase.rpc('aplicar_tabela_sus', {
    p_competencia: a.competencia,
    p_alterados: a.alterados.map(({ codigo, sh, sa }) => ({ codigo, sh, sa })),
    p_novos: a.novos,
    p_removidos: a.removidos,
  })
  if (error) throw error
}
