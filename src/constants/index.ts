// Cor institucional de cada hospital vive só nos tokens --color-huv/--color-hmk
// (src/index.css) — não duplicar aqui em hex, ver classes bg-huv/bg-hmk.
export const HOSPITAIS = {
  huv: {
    id: 'huv',
    nome: 'HUV',
    nomeCompleto: 'Hospital Universitário de Vassouras — HUV',
    sigla: 'HUV',
  },
  mkr: {
    id: 'mkr',
    nome: 'HMK',
    nomeCompleto: 'Hospital Mario Kroeff — HMK',
    sigla: 'HMK',
  },
} as const

export type HospitalId = keyof typeof HOSPITAIS

/** Prazo institucional, em dias, a partir da data da solicitação (não da OC). */
export const PRAZO = 15

export const FINAL_SIT = ['Atendida', 'Cancelada', 'Fechada'] as const

/**
 * Hierarquia de situações de OC — parsers de importação nunca retrocedem
 * a situação de uma OC existente com base nesse ranking.
 */
export const SIT_RANK: Record<string, number> = {
  Aberta: 0,
  Autorizada: 1,
  'Parcialmente Atendida': 2,
  Atendida: 3,
  Cancelada: 3,
  Fechada: 3,
}

export const SITUACOES_OC = [
  'Autorizada',
  'Parcialmente Atendida',
  'Atendida',
  'Aberta',
  'Cancelada',
  'Fechada',
] as const
export type SituacaoOC = (typeof SITUACOES_OC)[number]

export const TIPOS_CONTRATO = ['Contrato', 'Acordo Comercial'] as const
export type TipoContrato = (typeof TIPOS_CONTRATO)[number]

export const STATUS_CONTRATO = ['Ativo', 'Inativo', 'Em Negociação', 'Suspenso'] as const
export type StatusContrato = (typeof STATUS_CONTRATO)[number]

export const FRETE_TIPOS = ['CIF', 'FOB'] as const
export type FreteTipo = (typeof FRETE_TIPOS)[number]

export const CAPACIDADE_PERIODOS = ['semana', 'mes'] as const
export type CapacidadePeriodo = (typeof CAPACIDADE_PERIODOS)[number]

export const UNIDADES_PRODUTO = ['UNIDADE', 'CAIXA', 'PACOTE', 'KIT', 'PAR', 'ROLO', 'FRASCO', 'AMPOLA', 'ENVELOPE', 'LITRO'] as const

export const AVISO_RENOVACAO_OPCOES = [30, 60, 90] as const

export const STATUS_OPME = ['pendente', 'finalizado'] as const
export type StatusOpme = (typeof STATUS_OPME)[number]

/**
 * Módulos isoláveis por usuário (22/09/2026) — chave usada em
 * `permissoes_modulo.modulo` e nas policies de RLS (`pode_ver_modulo()`/
 * `pode_editar_modulo()`). Deliberadamente uma lista TS fixa aqui pra UI da
 * tela /admin, mas a coluna no banco é texto livre (não enum fechado) —
 * um módulo novo no futuro ganha entrada aqui e já funciona, sem migration
 * de schema pra "cadastrar" o módulo em si (só pras tabelas de dados dele).
 * Fornecedores não entra aqui de propósito — fica compartilhado entre todos
 * os módulos, sem "dono" (decisão do Everton, 22/09/2026).
 */
export const MODULOS = [
  { chave: 'ocs', label: 'Controle de OCs' },
  { chave: 'pareceres', label: 'Parecer Técnico' },
  { chave: 'contratos', label: 'Gestão de Contratos' },
  { chave: 'opmes', label: 'Controle de OPME' },
  { chave: 'cotacoes', label: 'Cotações' },
] as const
export type ModuloChave = (typeof MODULOS)[number]['chave']

export const CLASSIFICACOES_CONTRATO = [
  'OPME',
  'CME',
  'Farmácia',
  'Infraestrutura',
  'Equipamentos',
  'Material Hospitalar',
  'Laboratório',
  'Radiologia',
  'Outros',
] as const

/** Alertas de vencimento de contrato, em dias restantes até `vigencia_fim`. */
export const ALERTA_VENCIMENTO_DIAS = 90
export const ALERTA_CRITICO_DIAS = 30

/** Motivo estruturado de ocorrência (spec de Evolução de OCs, Fase 3 — item 17). */
export const MOTIVOS_OCORRENCIA = [
  'Atraso do fornecedor',
  'Falta de produto',
  'Problema logístico',
  'Problema com transportadora',
  'Entrega parcial',
  'Fornecedor não respondeu',
  'Previsão alterada',
  'Cancelamento',
  'Outro',
] as const

/**
 * Alvo do SLA interno (Solicitação → OC), em dias. O sistema só tem o prazo
 * institucional de 15 dias pro ciclo completo (Solicitação → Entrega); não
 * existe um alvo formal só pra essa etapa — 3 dias é uma suposição inicial,
 * ajustável aqui se o número certo for outro.
 */
export const SLA_INTERNO_DIAS = 3

/**
 * Indicadores de entrega (OTIF) — ver `src/utils/kpis.ts`. Prazo padrão usado
 * como data prometida quando o fornecedor não tem contrato ativo com prazo
 * médio (ajustável na tela Desempenho de Entrega). Nota A–D pelo OTIF, sem nota
 * abaixo da amostra mínima. Faixas iniciais (referência de mercado: OTIF ≥ 90%),
 * não uma norma hospitalar.
 */
export const PRAZO_PADRAO_ENTREGA_DIAS = 15
export const OTIF_AMOSTRA_MIN = 5
export const OTIF_META = 0.9
export const OTIF_CLASSES = [
  { min: 90, classe: 'A', acao: 'Manter' },
  { min: 75, classe: 'B', acao: 'Monitorar' },
  { min: 60, classe: 'C', acao: 'Plano de ação' },
  { min: 0, classe: 'D', acao: 'Reavaliar fornecedor' },
] as const

/**
 * Paleta de cores pra séries de gráfico (barras de categoria em Pareceres/Dashboard
 * e OCs/AnaliseCausas) — antes cada tela tinha seu próprio array de hex, parcialmente
 * sobreposto mas divergente. Union das duas paletas antigas, único ponto de verdade agora.
 */
export const CORES_GRAFICO = [
  '#3182CE',
  '#38A169',
  '#DD6B20',
  '#E53E3E',
  '#805AD5',
  '#00B5D8',
  '#D69E2E',
  '#DD2C6C',
  '#4A5568',
] as const
