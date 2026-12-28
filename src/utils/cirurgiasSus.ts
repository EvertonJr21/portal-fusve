/**
 * Ligação entre procedimento e OPME da tabela SUS (itens 154 e 155): quais
 * materiais o SUS aceita em cada cirurgia ou procedimento, e quantos. Vem do
 * SIGTAP; a API UniSUS não traz.
 */
export interface CirurgiaSus {
  codigo: string
  nome: string
  /** Forma de organização do SIGTAP, ex.: "Cirurgia vascular". */
  tipo: string
  /** Subgrupo do SIGTAP, ex.: "Cirurgia em oncologia". */
  area: string
  habilitacoes: string[]
}

export type AtendimentoSus = 'internacao' | 'ambulatorial' | 'ambos'

export interface CompatibilidadeSus {
  cirurgia: string
  opme: string
  /** Quantidade que o SUS permite; nula ou 0 = ele não informa. */
  quantidade: number | null
  obrigatorio: boolean
  atendimento: AtendimentoSus
}

export interface UsoSus extends Omit<CompatibilidadeSus, 'cirurgia'> {
  cirurgia: CirurgiaSus
}

/** Área do SIGTAP com os tipos de cirurgia que aceitam algum OPME. */
export interface AreaCirurgia {
  /** 4 primeiros dígitos do código. */
  codigo: string
  nome: string
  cirurgias: number
  /** `codigo`: 6 primeiros dígitos. */
  tipos: { codigo: string; nome: string; cirurgias: number }[]
}

export interface LigacoesSus {
  cirurgias: CirurgiaSus[]
  areas: AreaCirurgia[]
  /** Código do OPME → procedimentos em que é aceito, em ordem alfabética. */
  porOpme: Map<string, UsoSus[]>
  /** Código do procedimento → OPMEs aceitos. */
  porCirurgia: Map<string, UsoSus[]>
}

/** Nomes curtos das áreas, para caber na lista. O oficial aparece no filtro e no painel. */
const AREA_CURTA: Record<string, string> = {
  '0301': 'Acompanhamento', '0303': 'Tratamento clínico', '0304': 'Oncologia clínica', '0305': 'Diálise', '0307': 'Odontologia', '0309': 'Terapias especializadas',
  '0401': 'Pele', '0403': 'Neurocirurgia', '0404': 'Face, cabeça e pescoço', '0405': 'Olhos', '0406': 'Circulatório', '0407': 'Aparelho digestivo', '0408': 'Ortopedia',
  '0409': 'Urinário e genital', '0410': 'Mama', '0412': 'Tórax', '0413': 'Cirurgia reparadora', '0414': 'Bucomaxilofacial', '0416': 'Oncologia', '0418': 'Nefrologia',
  '0503': 'Doação para transplante', '0504': 'Tecidos para transplante', '0907': 'Saúde bucal',
}

export const areaCurta = (c: Pick<CirurgiaSus, 'codigo' | 'area'>) => AREA_CURTA[c.codigo.slice(0, 4)] ?? c.area

/** "Oncologia › Urologia": sem a área, "Urologia" esconde que são só cirurgias de câncer. */
export function rotuloTipo(c: Pick<CirurgiaSus, 'codigo' | 'area' | 'tipo'>): string {
  const area = areaCurta(c)
  return area ? `${area} › ${c.tipo}` : c.tipo
}

/** Quantidade aceita por extenso; vazio = o SIGTAP não informa. Zero também é "não informa". */
export function rotuloUso(u: Pick<UsoSus, 'quantidade' | 'obrigatorio' | 'atendimento'>): string {
  return [!!u.quantidade && `até ${u.quantidade}`, u.obrigatorio && 'obrigatório', u.atendimento === 'ambulatorial' && 'só ambulatorial'].filter(Boolean).join(' · ')
}

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR')

/** Só entram procedimentos que aceitam algum OPME. */
export function montarLigacoes(cirurgias: readonly CirurgiaSus[], compat: readonly CompatibilidadeSus[]): LigacoesSus {
  const porCodigo = new Map(cirurgias.map((c) => [c.codigo, c]))
  const porOpme = new Map<string, UsoSus[]>()
  const porCirurgia = new Map<string, UsoSus[]>()
  const incluir = (m: Map<string, UsoSus[]>, chave: string, uso: UsoSus) => {
    const lista = m.get(chave)
    if (lista) lista.push(uso)
    else m.set(chave, [uso])
  }
  for (const c of compat) {
    const cirurgia = porCodigo.get(c.cirurgia)
    if (!cirurgia) continue
    const uso = { ...c, cirurgia }
    incluir(porOpme, c.opme, uso)
    incluir(porCirurgia, c.cirurgia, uso)
  }
  for (const usos of porOpme.values()) usos.sort((a, b) => porNome(a.cirurgia, b.cirurgia))
  const comOpme = cirurgias.filter((c) => porCirurgia.has(c.codigo)).sort(porNome)
  const areas = new Map<string, AreaCirurgia>()
  for (const c of comOpme) {
    const codigo = c.codigo.slice(0, 4)
    const area = areas.get(codigo) ?? { codigo, nome: c.area || c.tipo, cirurgias: 0, tipos: [] }
    const tipo = area.tipos.find((t) => t.codigo === c.codigo.slice(0, 6))
    if (tipo) tipo.cirurgias++
    else area.tipos.push({ codigo: c.codigo.slice(0, 6), nome: c.tipo, cirurgias: 1 })
    area.cirurgias++
    areas.set(codigo, area)
  }
  for (const a of areas.values()) a.tipos.sort(porNome)
  return { cirurgias: comOpme, areas: [...areas.values()].sort(porNome), porOpme, porCirurgia }
}
