import { parsePrecoBR } from '@/utils/contrato'
import { normalizarTexto } from '@/utils/produtos'
import { contar } from '@/utils/texto'

/** Tabela SUS (SIGTAP), grupo 07: órteses, próteses e materiais especiais (item 152). */
export interface ItemSus {
  codigo: string
  nome: string
  /** Soma de internação e ambulatorial: só para conferir com a API. Na tela, usar `sh` e `sa`. */
  valor: number
  /** Internação (serviço hospitalar). `null` = o banco ainda não separa os valores (migration do item 155). */
  sh: number | null
  /** Ambulatorial. */
  sa: number | null
  /** `null` = item que entrou por uma atualização mensal, ainda sem os detalhes. */
  detalhe: DetalheSus | null
}

export interface DetalheSus {
  /** Competência (AAAAMM) dos detalhes. */
  competencia: string
  descricao: string
  /** `null` = o SIGTAP diz que não se aplica. */
  qtdMaxima: number | null
  /** Em meses; `null` = sem limite. */
  idadeMin: number | null
  idadeMax: number | null
  financiamento: string
  modalidades: string[]
  registros: string[]
  habilitacoes: string[]
  exigencias: string[]
}

/** O valor vale desta competência em diante. */
export interface PontoHistorico {
  codigo: string
  competencia: string
  sh: number
  sa: number
  /** O arquivo do mês é anterior à republicação do DATASUS. */
  conferir: boolean
}

export interface CargaSus {
  competencia: string
  novos: number
  alterados: number
  removidos: number
}

/** Resposta de `/api/tabela-sus?competencia=`. */
export interface AlteracoesSus {
  competencia: string
  alterados: { codigo: string; anterior: number; sh: number; sa: number }[]
  novos: { codigo: string; nome: string; sh: number; sa: number }[]
  removidos: { codigo: string }[]
  uso: { usadas: number | null; limite: number | null }
}

/** Nomes oficiais do SIGTAP (consulta pública, 11/2026). */
export const SUBGRUPOS_SUS: Record<string, string> = {
  '0701': 'Não relacionados ao ato cirúrgico',
  '0702': 'Relacionados ao ato cirúrgico',
}

export const FORMAS_SUS: Record<string, string> = {
  '070101': 'OPM auxiliares da locomoção',
  '070102': 'OPM ortopédicas',
  '070103': 'OPM em otorrinolaringologia',
  '070104': 'OPM oftalmológicas',
  '070105': 'OPM em gastroenterologia',
  '070106': 'OPM em urologia',
  '070107': 'OPM em odontologia',
  '070108': 'OPM de anomalias buco-maxilo-facial',
  '070109': 'Substituição/troca em órteses/próteses',
  '070110': 'OPM em queimados',
  '070111': 'OPM em oncologia',
  '070201': 'OPM em neurocirurgia',
  '070202': 'OPM em cirurgia buco-maxilo-facial',
  '070203': 'OPM em ortopedia',
  '070204': 'OPM em assistência cardiovascular',
  '070205': 'OPM comuns',
  '070206': 'OPM em urologia',
  '070207': 'OPM em cirurgias oftálmicas',
  '070208': 'OPM em cirurgia plástica/reparadora',
  '070209': 'OPM em cirurgia de otorrinolaringologia',
  '070210': 'OPM em nefrologia',
  '070211': 'OPM em queimados',
  '070212': 'OPM para transplantes',
}

export const nomeForma = (codigo: string) => FORMAS_SUS[codigo.slice(0, 6)] ?? `Forma ${codigo.slice(4, 6)}`

/** Há especialidades com o mesmo nome nos dois subgrupos (ex.: urologia). */
export const nomeFormaCompleto = (codigo: string) => `${nomeForma(codigo)} (${codigo.startsWith('0702') ? 'cirúrgico' : 'não cirúrgico'})`

/** 0702050245 → 07.02.05.024-5, como o SIGTAP mostra. */
export const formatarCodigoSus = (c: string) => `${c.slice(0, 2)}.${c.slice(2, 4)}.${c.slice(4, 6)}.${c.slice(6, 9)}-${c.slice(9)}`

/** 202611 → 11/2026. */
export const rotuloCompetencia = (c: string) => `${c.slice(4)}/${c.slice(0, 4)}`

export const formatarReais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function proximaCompetencia(c: string): string {
  const ano = Number(c.slice(0, 4))
  const mes = Number(c.slice(4))
  return mes === 12 ? `${ano + 1}01` : `${ano}${String(mes + 1).padStart(2, '0')}`
}

export type OndePaga = '' | 'sh' | 'sa'

export interface FiltrosSus {
  busca: string
  /** 4 dígitos = subgrupo; 6 = especialidade. */
  forma: string
  onde: OndePaga
  /** Em reais; `null` = sem limite. */
  minimo: number | null
  maximo: number | null
}

/** O que a pessoa digitou ou escolheu na tela. */
export const FILTROS_VAZIOS = { busca: '', forma: '', onde: '' as OndePaga, minimo: '', maximo: '', tipo: '', cirurgia: '', favoritos: false, mudou: false }
export type FiltrosTela = typeof FILTROS_VAZIOS

export const ROTULO_ONDE: Record<Exclude<OndePaga, ''>, string> = { sh: 'Internação', sa: 'Ambulatorial' }

/** "Internação R$ 180,00 · Ambulatorial R$ 141,52": só os que o item tem. */
export function textoValores(v: { sh: number | null; sa: number | null }): string {
  return [v.sh && `Internação ${formatarReais(v.sh)}`, v.sa && `Ambulatorial ${formatarReais(v.sa)}`].filter(Boolean).join(' · ') || formatarReais(0)
}

/** Um valor só, para ordenar e filtrar: internação e ambulatorial são de atendimentos diferentes e nunca se somam. */
export function valorPrincipal(i: ItemSus, onde: OndePaga = ''): number {
  if (i.sh === null || i.sa === null) return i.valor
  return onde ? i[onde] ?? 0 : i.sh || i.sa
}

/** Filtros por extenso, para os relatórios; vazio = nenhum. */
export function descreverFiltrosSus(f: FiltrosSus): string {
  const { minimo, maximo } = f
  const faixa =
    minimo !== null && maximo !== null ? `de ${formatarReais(minimo)} a ${formatarReais(maximo)}`
    : minimo !== null ? `a partir de ${formatarReais(minimo)}`
    : maximo !== null ? `até ${formatarReais(maximo)}`
    : ''
  return [
    f.forma.length === 4 ? SUBGRUPOS_SUS[f.forma] : f.forma && nomeFormaCompleto(f.forma),
    f.onde && `com valor de ${ROTULO_ONDE[f.onde].toLowerCase()}`,
    f.busca.trim() && `busca “${f.busca.trim()}”`,
    faixa,
  ].filter(Boolean).join(' · ')
}

const codigoDaBusca = (texto: string) => {
  const c = texto.replace(/[.\-\s]/g, '')
  return /^\d{3,}$/.test(c) ? c : null
}
const palavrasDaBusca = (texto: string) => (codigoDaBusca(texto) ? [] : normalizarTexto(texto).split(' ').filter(Boolean))

/** 3 números ou mais = trecho do código; senão, todas as palavras no nome, sem acento e em qualquer ordem. */
export function casaComBusca(o: { codigo: string; nome: string }, busca: string): boolean {
  const codigo = codigoDaBusca(busca)
  if (codigo) return o.codigo.includes(codigo)
  const nome = normalizarTexto(o.nome)
  return palavrasDaBusca(busca).every((p) => nome.includes(p))
}

/** Quem tem as palavras no começo vem antes: "stent" não pode abrir com "suSTENTação". */
export function maisRelevantes<T extends { nome: string }>(lista: readonly T[], busca: string): T[] {
  const palavras = palavrasDaBusca(busca)
  if (!palavras.length) return [...lista]
  const meio = (o: T) => {
    const nome = ` ${normalizarTexto(o.nome).replace(/[^A-Z0-9]/g, ' ')}`
    return palavras.some((p) => !nome.includes(` ${p}`)) ? 1 : 0
  }
  return [...lista].sort((a, b) => meio(a) - meio(b))
}

/** O texto em pedaços, com os trechos que casam com a busca marcados. */
export function trechosDaBusca(texto: string, busca: string): { texto: string; marcado: boolean }[] {
  const letras = [...texto]
  const base = letras.map((c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase())
  const marcado = letras.map(() => false)
  for (const p of palavrasDaBusca(busca))
    for (let i = 0; i + p.length <= letras.length; i++) if (base.slice(i, i + p.length).join('') === p) marcado.fill(true, i, i + p.length)
  const partes: { texto: string; marcado: boolean }[] = []
  letras.forEach((c, i) => {
    const ultima = partes[partes.length - 1]
    if (ultima?.marcado === marcado[i]) ultima.texto += c
    else partes.push({ texto: c, marcado: marcado[i] })
  })
  return partes
}

/** Texto do campo de valor em reais; `null` = vazio. Aceita "1.000" e "1000,50". */
export function lerLimite(texto: string): number | null {
  if (!/\d/.test(texto)) return null
  return parsePrecoBR(/^\d{1,3}(\.\d{3})+$/.test(texto.trim()) ? texto.replace(/\./g, '') : texto)
}

export type OrdemSus = 'codigo' | 'nome' | 'maior' | 'menor'

export function filtrarTabelaSus(itens: readonly ItemSus[], f: FiltrosSus): ItemSus[] {
  return itens.filter((i) => {
    if (f.forma && !i.codigo.startsWith(f.forma)) return false
    if (f.onde && !i[f.onde]) return false
    const valor = valorPrincipal(i, f.onde)
    if (f.minimo !== null && valor < f.minimo) return false
    if (f.maximo !== null && valor > f.maximo) return false
    return casaComBusca(i, f.busca)
  })
}

export function ordenarTabelaSus(itens: readonly ItemSus[], ordem: OrdemSus, onde: OndePaga = ''): ItemSus[] {
  return [...itens].sort((a, b) => {
    const d = ordem === 'nome' ? a.nome.localeCompare(b.nome, 'pt-BR')
      : ordem === 'maior' ? valorPrincipal(b, onde) - valorPrincipal(a, onde)
      : ordem === 'menor' ? valorPrincipal(a, onde) - valorPrincipal(b, onde)
      : 0
    return d || a.codigo.localeCompare(b.codigo)
  })
}

/** Idades do SIGTAP (em meses) por extenso; vazio = sem limite. */
export function rotuloIdade(min: number | null, max: number | null): string {
  const t = (m: number) => (m < 24 ? contar(m, 'mês', 'meses') : contar(Math.floor(m / 12), 'ano'))
  if (min === null && max === null) return ''
  if (max === null) return `a partir de ${t(min!)}`
  return min === null ? `até ${t(max)}` : `de ${t(min)} a ${t(max)}`
}

export interface MesHistorico {
  competencia: string
  sh: number
  sa: number
  conferir: boolean
}

export interface HistoricoSus {
  /** Um registro por mês, do primeiro ao atual. */
  meses: MesHistorico[]
  /** Entrou na tabela depois do primeiro mês do histórico. */
  novo: boolean
  mudou: boolean
}

/** Histórico de cada item, mês a mês. `ate` = competência atual da tabela. */
export function montarHistorico(pontos: readonly PontoHistorico[], ate: string): Map<string, HistoricoSus> {
  const inicio = pontos.reduce((m, p) => (p.competencia < m ? p.competencia : m), ate)
  const porItem = new Map<string, PontoHistorico[]>()
  for (const p of pontos) porItem.set(p.codigo, [...(porItem.get(p.codigo) ?? []), p])
  return new Map(
    [...porItem].map(([codigo, lista]) => {
      const ordenados = lista.sort((a, b) => a.competencia.localeCompare(b.competencia))
      const meses: MesHistorico[] = []
      for (let c = ordenados[0].competencia; c <= ate; c = proximaCompetencia(c)) {
        const { sh, sa, conferir } = ordenados.filter((p) => p.competencia <= c).at(-1)!
        meses.push({ competencia: c, sh, sa, conferir })
      }
      return [codigo, { meses, novo: ordenados[0].competencia > inicio, mudou: ordenados.length > 1 }]
    }),
  )
}

/** Variação em % do primeiro ao último mês, no valor principal do item. `null` = não dá para comparar. */
export function variacaoHistorico(h: HistoricoSus): { campo: 'sh' | 'sa'; de: number; para: number; pct: number | null } {
  const ultimo = h.meses[h.meses.length - 1]
  const campo = ultimo.sh ? 'sh' : 'sa'
  const de = h.meses[0][campo]
  const para = ultimo[campo]
  return { campo, de, para, pct: de ? (para / de - 1) * 100 : null }
}

export interface PreviaSus {
  alterados: { codigo: string; nome: string; antes: ItemSus | undefined; sh: number; sa: number }[]
  novos: AlteracoesSus['novos']
  removidos: { codigo: string; nome: string }[]
  /** Diferenças entre a nossa tabela e a da API: com alguma delas não dá para confiar na atualização. */
  problemas: string[]
}

/** Confronta o que a API diz que mudou com o que está gravado aqui. */
export function montarPreviaSus(itens: readonly ItemSus[], a: AlteracoesSus): PreviaSus {
  const atuais = new Map(itens.map((i) => [i.codigo, i]))
  const problemas: string[] = []
  const alterados = a.alterados.map((x) => {
    const item = atuais.get(x.codigo)
    if (!item) problemas.push(`${formatarCodigoSus(x.codigo)} mudou de valor, mas não está na nossa tabela.`)
    else if (Math.abs(item.valor - x.anterior) > 0.004)
      problemas.push(`${formatarCodigoSus(x.codigo)} está aqui com ${formatarReais(item.valor)}, mas a API diz que era ${formatarReais(x.anterior)}.`)
    return { codigo: x.codigo, nome: item?.nome ?? '', antes: item, sh: x.sh, sa: x.sa }
  })
  for (const n of a.novos) if (atuais.has(n.codigo)) problemas.push(`${formatarCodigoSus(n.codigo)} vem como novo, mas já está na nossa tabela.`)
  const removidos = a.removidos.map((r) => {
    const item = atuais.get(r.codigo)
    if (!item) problemas.push(`${formatarCodigoSus(r.codigo)} saiu da tabela do SUS, mas não está na nossa.`)
    return { codigo: r.codigo, nome: item?.nome ?? '' }
  })
  return { alterados, novos: a.novos, removidos, problemas }
}
