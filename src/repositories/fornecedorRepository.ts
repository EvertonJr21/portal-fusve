import { supabase } from '@/lib/supabase'
import type { Fornecedor } from '@/types'
import type { Database } from '@/types/database'
import { exigirGravacao } from './gravacao'
import { buscarTudo, emLotes } from './paginacao'

/** Acesso ao Supabase pra `forns` — mesmo padrão de `ocRepository.ts` (Hardening P2). */

type FornRow = Database['public']['Tables']['forns']['Row']

export function toFornecedor(row: FornRow): Fornecedor {
  return {
    id: row.id,
    nome: row.nome,
    email: row.email ?? '',
    wpp: row.wpp ?? '',
    cnpj: row.cnpj,
    contatoNome: row.contato_nome,
  }
}

/** Fornecedores são compartilhados entre hospitais — sem filtro de hospital_id. */
export async function listarFornecedores(): Promise<Fornecedor[]> {
  const rows = await buscarTudo<FornRow>((from, to) =>
    supabase
      .from('forns')
      .select('*')
      .is('deleted_at', null)
      .order('nome', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  )
  return rows.map(toFornecedor)
}

/** `novo` só insere: código que já existe dá erro, em vez de apagar o contato de quem está cadastrado. */
export async function salvarFornecedor({ novo, ...forn }: Fornecedor & { novo: boolean }): Promise<void> {
  // `cnpj` só entra no payload se vier explicitamente definido — o formulário
  // manual (FornecedorForm) não tem esse campo, e um upsert incondicional com
  // `cnpj: undefined || null` apagaria o CNPJ trazido pela importação do
  // R_FORNEC.csv toda vez que alguém editasse e-mail/WhatsApp pela tela.
  const payload: Database['public']['Tables']['forns']['Insert'] = {
    id: forn.id,
    nome: forn.nome.trim().toUpperCase(),
    email: forn.email || '',
    wpp: forn.wpp.replace(/\D/g, ''),
  }
  if (forn.cnpj !== undefined) payload.cnpj = forn.cnpj
  // Mesmo cuidado pro nome do contato: só vai quando o formulário mexeu nele,
  // então salvar continua funcionando antes da migration 202612100002 rodar.
  if (forn.contatoNome !== undefined) payload.contato_nome = forn.contatoNome?.trim() || null
  if (novo) {
    const { error } = await supabase.from('forns').insert(payload)
    if (error) throw error
    return
  }
  const { data, error } = await supabase.from('forns').update(payload).eq('id', forn.id).select('id')
  if (error) throw error
  exigirGravacao(data)
}

export async function excluirFornecedor(id: number): Promise<void> {
  const { data, error } = await supabase
    .from('forns')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  exigirGravacao(data)
}

export interface FornecedorDoRelatorio {
  id: number
  nome: string
}

/** Dos fornecedores citados num relatório, os que ainda não existem (excluído conta como existente). */
export async function fornecedoresFaltando(lista: FornecedorDoRelatorio[]): Promise<FornecedorDoRelatorio[]> {
  const conhecidos = new Set<number>()
  for (const ids of emLotes(lista.map((f) => f.id))) {
    const { data, error } = await supabase.from('forns').select('id').in('id', ids)
    if (error) throw error
    for (const r of data) conhecidos.add(r.id)
  }
  return lista.filter((f) => !conhecidos.has(f.id))
}

/** Cadastra só com código e nome. Quem já existe fica como está. */
export async function cadastrarFornecedores(lista: FornecedorDoRelatorio[]): Promise<void> {
  if (!lista.length) return
  const { error } = await supabase
    .from('forns')
    .upsert(
      lista.map((f) => ({ id: f.id, nome: f.nome.trim().toUpperCase(), email: '', wpp: '' })),
      { onConflict: 'id', ignoreDuplicates: true },
    )
  if (error) throw error
}
