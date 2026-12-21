import { supabase } from '@/lib/supabase'
import type { MarcaCategoria } from '@/types'

/**
 * Consulta pública de pareceres (item 116): link aberto, sem login, só
 * leitura. Os dados vêm da função `consulta_pareceres(token)` (security
 * definer, valida o token); os PDFs, da Edge Function `consulta-pareceres-pdf`.
 */

export interface ParecerPublico {
  cod: string
  nome: string
  cat: string
  padrao: string[]
  permitidas: string[]
  restritas: string[]
  proibidas: string[]
  requisito: string
  observacao: string
  responsavel: string
  /** AAAA-MM-DD ou null */
  data: string | null
  pdfGeral: boolean
  /** Nome do fornecedor padrão (item 138); vazio quando não há ou antes da migration 202612210001. */
  fornecedorPadrao: string
}

export interface AnexoPublico {
  id: string
  cod: string
  categoria: MarcaCategoria
  marca: string
  nome: string
}

export interface ConsultaPublica {
  nome: string
  pareceres: ParecerPublico[]
  anexos: AnexoPublico[]
}

export async function carregarConsulta(token: string): Promise<ConsultaPublica> {
  const { data, error } = await supabase.rpc('consulta_pareceres', { p_token: token })
  if (error) {
    if (/link_invalido/.test(error.message)) throw new Error('Este link não existe ou foi desativado. Peça um link novo ao setor de Compras.')
    throw error
  }
  const d = (data ?? {}) as Partial<ConsultaPublica>
  return {
    nome: d.nome ?? '',
    pareceres: (d.pareceres ?? []).map((p) => ({
      ...p,
      padrao: p.padrao ?? [],
      permitidas: p.permitidas ?? [],
      restritas: p.restritas ?? [],
      proibidas: p.proibidas ?? [],
      requisito: p.requisito ?? '',
      observacao: p.observacao ?? '',
      responsavel: p.responsavel ?? '',
      fornecedorPadrao: p.fornecedorPadrao ?? '',
    })),
    anexos: d.anexos ?? [],
  }
}

/** URL assinada (5 min) do PDF de uma marca (`anexoId`) ou do PDF geral antigo (`cod`). */
export async function urlPdfPublico(token: string, alvo: { anexoId: string } | { cod: string }): Promise<string> {
  const { data, error } = await supabase.functions.invoke('consulta-pareceres-pdf', { body: { token, ...alvo } })
  if (error) {
    const ctx = (error as { context?: Response }).context
    let msg = ''
    try {
      const corpo = ctx ? ((await ctx.json()) as { error?: string; code?: string }) : {}
      msg =
        corpo.code === 'NOT_FOUND'
          ? 'A função que abre os PDFs (consulta-pareceres-pdf) não está publicada no Supabase com esse nome.'
          : corpo.error ?? ''
    } catch {
      /* corpo não é JSON */
    }
    if (!msg && ctx?.status === 401) msg = 'A função dos PDFs está pedindo login — desligue "Verify JWT" nas configurações dela no Supabase.'
    throw new Error(msg || 'Não foi possível abrir o PDF agora.')
  }
  const url = (data as { url?: string } | null)?.url
  if (!url) throw new Error('Não foi possível abrir o PDF agora.')
  return url
}

// ───────── Administração dos links ─────────

export interface LinkConsulta {
  id: string
  token: string
  nome: string
  criadoEm: string
  revogadoEm: string | null
  ultimoAcesso: string | null
  acessos: number
}

export async function listarLinksConsulta(): Promise<LinkConsulta[]> {
  const { data, error } = await supabase.from('links_consulta_pareceres').select('*').order('criado_em', { ascending: false })
  if (error) throw error
  return data.map((r) => ({
    id: r.id,
    token: r.token,
    nome: r.nome,
    criadoEm: r.criado_em,
    revogadoEm: r.revogado_em,
    ultimoAcesso: r.ultimo_acesso,
    acessos: r.acessos,
  }))
}

export async function criarLinkConsulta(nome: string): Promise<void> {
  const { error } = await supabase.from('links_consulta_pareceres').insert({ nome: nome.trim() })
  if (error) throw error
}

export async function revogarLinkConsulta(id: string): Promise<void> {
  const { error } = await supabase.from('links_consulta_pareceres').update({ revogado_em: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

export function urlDoLink(token: string): string {
  return `${window.location.origin}/consulta/pareceres/${token}`
}
