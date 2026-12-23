import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { montarLigacoes, type LigacoesSus } from '@/utils/cirurgiasSus'
import { aindaNaoExiste } from '@/utils/erro'
import type { AlteracoesSus, CargaSus, ItemSus } from '@/utils/tabelaSus'
import { buscarTudo } from './paginacao'

/** Tabela SUS dos itens de OPME (item 152): base própria, consultada sem gastar a API. */

type Row = Pick<Database['public']['Tables']['tabela_sus_opme']['Row'], 'codigo' | 'nome' | 'valor' | 'valor_anterior' | 'alterado_em'>

export function toItemSus(r: Row): ItemSus {
  return { codigo: r.codigo, nome: r.nome, valor: r.valor, valorAnterior: r.valor_anterior, alteradoEm: r.alterado_em }
}

/** Itens em vigor e a última competência carregada. `null` = a migration ainda não rodou. */
export async function lerTabelaSus(): Promise<{ itens: ItemSus[]; carga: CargaSus | null } | null> {
  try {
    const [linhas, cargas] = await Promise.all([
      buscarTudo<Row>((de, ate) =>
        supabase.from('tabela_sus_opme').select('codigo, nome, valor, valor_anterior, alterado_em').is('removido_em', null).order('codigo').range(de, ate),
      ),
      supabase.from('tabela_sus_cargas').select('competencia, novos, alterados, removidos').order('competencia', { ascending: false }).limit(1),
    ])
    if (cargas.error) throw cargas.error
    return { itens: linhas.map(toItemSus), carga: cargas.data[0] ?? null }
  } catch (err) {
    if (aindaNaoExiste(err)) return null
    throw err
  }
}

/** Cirurgias e os OPMEs que o SUS aceita em cada uma. `null` = a migration ainda não rodou. */
export async function lerLigacoesSus(): Promise<LigacoesSus | null> {
  try {
    const [cirurgias, compat] = await Promise.all([
      buscarTudo((de, ate) => supabase.from('tabela_sus_cirurgias').select('codigo, nome, tipo').order('codigo').range(de, ate)),
      buscarTudo((de, ate) =>
        supabase.from('tabela_sus_compatibilidades').select('cirurgia, opme, quantidade, obrigatorio').order('cirurgia').order('opme').range(de, ate),
      ),
    ])
    return montarLigacoes(cirurgias, compat)
  } catch (err) {
    if (aindaNaoExiste(err)) return null
    throw err
  }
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

/** O que mudou no mês: gasta 1 requisição, mais 1 por item novo. */
export function buscarAlteracoes(competencia: string): Promise<AlteracoesSus> {
  return chamarFuncao<AlteracoesSus>(`?competencia=${competencia}`)
}

export async function aplicarAlteracoes(a: AlteracoesSus): Promise<void> {
  const { error } = await supabase.rpc('aplicar_tabela_sus', {
    p_competencia: a.competencia,
    p_alterados: a.alterados.map(({ codigo, valor }) => ({ codigo, valor })),
    p_novos: a.novos,
    p_removidos: a.removidos,
  })
  if (error) throw error
}
