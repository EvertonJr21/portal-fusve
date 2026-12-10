import { supabase } from '@/lib/supabase'
import type { Fornecedor } from '@/types'
import type { Database } from '@/types/database'
import { buscarTudo } from './paginacao'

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

export async function salvarFornecedor(forn: Fornecedor): Promise<void> {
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
  const { error } = await supabase.from('forns').upsert(payload)
  if (error) throw error
}

export async function excluirFornecedor(id: number): Promise<void> {
  const { error } = await supabase
    .from('forns')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}
