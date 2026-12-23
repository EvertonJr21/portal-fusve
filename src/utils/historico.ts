import type { AlteracaoHistorico } from '@/types'
import { fromInput } from './date'

const ROTULO: Record<string, string> = {
  sit: 'Situação',
  status: 'Status',
  previsao_forn_date: 'Previsão',
  previsao_forn2_date: '2ª previsão',
  data_entrega_real_date: 'Data de entrega',
  data_parcial_date: 'Data da 1ª entrega parcial',
  motivo_atraso: 'Motivo',
  solicitacao_id: 'Solicitação vinculada',
  titulo: 'Título',
  vigencia_inicio: 'Início da vigência',
  vigencia_fim: 'Fim da vigência',
  prazo_medio_dias: 'Prazo médio (dias)',
  condicao_pagamento: 'Condição de pagamento',
  fornecedor_nome: 'Fornecedor',
  data_solic_date: 'Data da OC',
  pdf_nome: 'PDF do contrato',
  padrao: 'Marcas padrão',
  permitidas: 'Marcas permitidas',
  restritas: 'Marcas restritas',
  proibidas: 'Marcas proibidas',
  requisito_tecnico: 'Requisito técnico',
  observacao: 'Observação',
  responsavel: 'Responsável',
  data_parecer_date: 'Data do parecer',
  fornecedor_padrao_id: 'Fornecedor padrão (código)',
  data_cirurgia: 'Data da cirurgia',
  fornecedor_id: 'Fornecedor (código)',
  hospital_id: 'Hospital',
  data_date: 'Data da solicitação',
  produto: 'Produto',
  qtd: 'Quantidade',
  motivo: 'Motivo',
  solicitante: 'Solicitante',
  nome: 'Nome',
  cnpj: 'CNPJ',
  contato_nome: 'Nome do contato',
  email: 'E-mail',
  wpp: 'WhatsApp',
}

const valor = (v: string | null): string => {
  if (v === null || v === '') return 'vazio'
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return fromInput(v)
  return v
}

/** Lista de marcas guardada como texto ('["A", "B"]'). `null` se não for lista. */
function lista(v: string | null): string[] | null {
  if (!v?.startsWith('[')) return null
  try {
    const l: unknown = JSON.parse(v)
    return Array.isArray(l) ? l.map(String) : null
  } catch {
    return null
  }
}

const preco = (v: string | null) => (v === null ? 'vazio' : `R$ ${Number(v).toFixed(2).replace('.', ',')}`)

/** Frase legível de uma linha de `historico_alteracoes` (ex.: "Previsão: 10/11/2026 → 14/11/2026"). */
export function descreverAlteracao(a: AlteracaoHistorico): string {
  if (a.campo === 'deleted_at') return a.para ? 'Excluído' : 'Exclusão desfeita'
  if (a.campo === 'produto_removido') return `Produto removido: ${a.de ?? ''}`
  if (a.campo.startsWith('preco_unitario: ')) return `Preço de ${a.campo.slice(16)}: ${preco(a.de)} → ${preco(a.para)}`
  // O nome do paciente não vai para o histórico: só o fato de ter mudado.
  if (a.campo === 'paciente') return 'Nome do paciente alterado'
  if (a.campo === 'pdf_anexado') return `PDF anexado: ${a.para ?? ''}`
  if (a.campo === 'pdf_removido') return `PDF removido: ${a.para ?? ''}`
  const [antes, depois] = [lista(a.de), lista(a.para)]
  if (antes && depois) {
    const entrou = depois.filter((m) => !antes.includes(m))
    const saiu = antes.filter((m) => !depois.includes(m))
    const partes = [entrou.length && `entrou ${entrou.join(', ')}`, saiu.length && `saiu ${saiu.join(', ')}`].filter(Boolean)
    return `${ROTULO[a.campo] ?? a.campo}: ${partes.join('; ') || 'mudou a ordem'}`
  }
  return `${ROTULO[a.campo] ?? a.campo}: ${valor(a.de)} → ${valor(a.para)}`
}

/** "11/11/2026 14:32". */
export function dataHora(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}
