import type { CapacidadePeriodo, FreteTipo, HospitalId, SituacaoOC, StatusContrato, StatusOpme, TipoContrato } from '@/constants'

export type { SituacaoOC } from '@/constants'

/**
 * Tipos de domínio, em camelCase, derivados das tabelas do Supabase
 * (ver `src/types/database.ts`, gerado por `supabase gen types`).
 * Hoje definidos manualmente enquanto o CLI do Supabase não é gerado —
 * devem ser conferidos contra `database.ts` assim que ele existir.
 */

export type OrigemDataEntrega = 'mv' | 'manual' | 'estimada'

export interface OC {
  id: number
  dataSolic: string | null
  fornecedorNome: string
  fornecedorId: number | null
  sit: SituacaoOC
  estoque: string | null
  solicitacaoId: number | null
  cobrado: boolean
  previsaoForn: string | null
  previsaoForn2: string | null
  dataEntregaReal: string | null
  /** Data em que a OC entrou pela primeira vez em "Parcialmente Atendida" — nunca sobrescrita depois. */
  dataParcial: string | null
  /**
   * De onde veio `dataEntregaReal`: 'mv' (Dt. Entrada do Acompanhamento de Compras),
   * 'manual' (digitada no Histórico) ou 'estimada' (dia em que a importação viu a OC
   * Atendida). `null` = data anterior a esse controle, tratada como estimada.
   */
  dataEntregaOrigem: OrigemDataEntrega | null
  /** Número(s) da entrada no MV, separados por vírgula ('' = nenhuma conhecida). */
  entradaMv: string
  /** Quantas entradas o MV registrou pra OC — mais de 1 = entrega fracionada. */
  qtdEntradas: number
  diasAtraso: number
  hospitalId: HospitalId
  proximaAcao: string | null
  motivoAtraso: string | null
  ultimaMovimentacao: string | null
  previsaoDescumprida: boolean
  /** Conta de quem cadastrou/importou — só leitura (o banco preenche); serve pro admin separar por comprador. */
  ownerId?: string | null
}

export interface Solicitacao {
  id: number
  data: string | null
  produto: string
  motivo: string
  solicitante: string
  qtd: number
  sit: string
  hospitalId: HospitalId
}

export interface Fornecedor {
  id: number
  nome: string
  email: string
  wpp: string
  /** CNPJ oficial (`00.000.000/0000-00`) — vem do cadastro do SoulMV, não do formulário manual. `undefined` = não coletado ainda. */
  cnpj?: string | null
  /** Nome de quem atende a cobrança (usado no "Oii, <nome>" do WhatsApp). `undefined` = coluna ainda não existe no banco. */
  contatoNome?: string | null
}

export interface HistOC {
  hid: number
  ocId: number
  ts: number
  canal: 'mail' | 'wpp' | 'mail (lote)' | 'lembrete'
  resposta: string
  tipo: 'individual' | 'lote' | 'lembrete'
  respondidoEm: number | null
}

export type MarcaCategoria = 'padrao' | 'permitidas' | 'restritas' | 'proibidas'

export interface Parecer {
  cod: string
  nome: string
  cat: string
  padrao: string[]
  permitidas: string[]
  restritas: string[]
  proibidas: string[]
  /** Exigência de compra que vale pra qualquer marca (ex: "só se for de silicone"). */
  requisitoTecnico: string
  observacao: string
  responsavel: string
  dataParecer: string
  parecer: string
  pdfDataUrl: string | null
  pdfPath: string | null
  /**
   * Fornecedor de quem o produto é comprado por padrão (ex.: distribuidor com
   * acordo comercial). Opcional — `undefined` = não mexer na coluna ao salvar
   * (o app funciona antes da migration 202612180001); `null` = sem fornecedor.
   */
  fornecedorPadraoId?: number | null
}

/** PDF vinculado a uma marca específica de um parecer — um parecer pode ter vários (um por marca). */
export interface ParecerAnexo {
  id: string
  parecerCod: string
  categoria: MarcaCategoria
  marca: string
  pdfPath: string
  nomeArquivo: string
  createdAt: string
}

export interface Opme {
  id: string
  paciente: string
  dataCirurgia: string
  fornecedorId: number | null
  hospitalId: HospitalId
  status: StatusOpme
  observacao: string
  /** ISO — só leitura (página do OPME). */
  criadoEm?: string | null
  atualizadoEm?: string | null
}

export interface ContratoHeader {
  id: string
  /** Nome do acordo (ex.: "Stent", "Cateter balão") — distingue vários contratos do mesmo fornecedor. '' = sem título. */
  titulo: string
  tipo: TipoContrato
  status: StatusContrato
  fornecedorNome: string
  fornecedorCnpj: string
  contatoNome: string
  contatoEmail: string
  contatoWhatsapp: string
  freteTipo: FreteTipo | ''
  prazoMedioDias: number | null
  origemEmbarque: string
  toleranciaAtrasoDias: number | null
  horarioCutoff: string
  gatilhoDesconto: string
  reajusteRegra: string
  /** Condição de pagamento do contrato inteiro (ex.: "Boleto 28 dias") — item 85. */
  condicaoPagamento: string
  vigenciaInicio: string | null
  vigenciaFim: string | null
  avisoRenovacaoDias: number
  renovacaoAutomatica: boolean
  hospitalId: HospitalId | 'ambos'
  classificacao: string
  observacoes: string
  /** PDF do contrato assinado no bucket `contratos-pdfs` (item 98). Gravado à parte, por `definirPdfContrato`. */
  pdfPath?: string | null
  pdfNome?: string | null
}

/** Uma alteração registrada pelo banco em OC/contrato (tabela `historico_alteracoes`, item 93). */
export interface AlteracaoHistorico {
  id: number
  campo: string
  de: string | null
  para: string | null
  userEmail: string
  /** ISO. */
  em: string
}

/** Equipamento deixado pelo fornecedor em comodato, vinculado ao contrato (item 83). */
export interface ContratoComodato {
  id: string
  contratoId: string
  equipamento: string
  fabricanteModelo: string
  numeroSerie: string
  patrimonio: string
  quantidade: number
  localInstalacao: string
  /** yyyy-mm-dd (mesmo formato das vigências do contrato) */
  dataInstalacao: string | null
  valorEstimado: number | null
  observacao: string
}

export interface ContratoProduto {
  id: string
  contratoId: string
  sku: string
  descricao: string
  codSoulmv: string
  precoUnitario: number
  unidade: string
  moq: number | null
  capacidadeFornecimento: number | null
  capacidadePeriodo: CapacidadePeriodo
  meioPagamento: string
}

/** Uma entrada (recebimento) da OC no MV. `data` é nula no que foi importado antes de a data ser guardada. */
export interface EntradaOC {
  numero: string
  data: string | null
}

/** Um relatório do MV importado (item 150). */
export interface Importacao {
  id: number
  tipo: 'ocs' | 'sols' | 'acompanhamento'
  situacao: 'concluida' | 'com_erros' | 'erro' | 'outro_hospital'
  /** `programa` = pelo programa instalado no computador (botão ou horário marcado). */
  origem: 'tela' | 'programa'
  hospitalId: HospitalId
  arquivos: string[]
  novas: number
  atualizadas: number
  semMudanca: number
  ignoradas: number
  falhas: number
  resumo: string
  userEmail: string
  em: string
}

export interface NovaImportacao extends Omit<Importacao, 'id' | 'userEmail' | 'em'> {
  /** O registro linha a linha mostrado na tela. */
  detalhes: string[]
}
