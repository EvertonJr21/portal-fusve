import type { SolicitacaoLida } from '@/utils/cotacao'

/**
 * Chamadas às funções Python da Vercel do módulo Cotações (item 120).
 * Não usa o Supabase — os PDFs e as planilhas não são guardados.
 */

async function lerErro(resp: Response, padrao: string): Promise<string> {
  if (resp.status === 404) return 'A função de cotação não está disponível neste endereço (só funciona no site publicado na Vercel).'
  try {
    const corpo = (await resp.json()) as { erro?: string }
    if (corpo.erro) return corpo.erro
  } catch {
    /* corpo não é JSON */
  }
  return `${padrao} (erro ${resp.status}).`
}

export async function lerSolicitacoesPdf(arquivo: File): Promise<SolicitacaoLida[]> {
  const resp = await fetch('/api/extrair-solicitacoes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/pdf' },
    body: arquivo,
  })
  if (!resp.ok) throw new Error(await lerErro(resp, 'Não foi possível ler o PDF'))
  const corpo = (await resp.json()) as { solicitacoes?: SolicitacaoLida[] }
  return corpo.solicitacoes ?? []
}

export async function gerarPlanilhaCotacao(solicitacao: SolicitacaoLida): Promise<Blob> {
  const resp = await fetch('/api/gerar-cotacao', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(solicitacao),
  })
  if (!resp.ok) throw new Error(await lerErro(resp, 'Não foi possível gerar a planilha'))
  return resp.blob()
}
