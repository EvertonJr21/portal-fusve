import { normalizarTexto } from '@/utils/produtos'

/** Tabela SUS (SIGTAP), grupo 07: órteses, próteses e materiais especiais (item 152). */
export interface ItemSus {
  codigo: string
  nome: string
  valor: number
  /** Valor antes da última mudança; `null` se não mudou desde a carga inicial. */
  valorAnterior: number | null
  /** Competência (AAAAMM) da última mudança de valor. */
  alteradoEm: string | null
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
  alterados: { codigo: string; anterior: number; valor: number }[]
  novos: { codigo: string; nome: string; valor: number }[]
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

export interface FiltrosSus {
  busca: string
  subgrupo: string
  forma: string
  /** Em reais; `null` = sem limite. */
  minimo: number | null
  maximo: number | null
}

/** Filtros por extenso, para o relatório; vazio = nenhum. */
export function descreverFiltrosSus(f: FiltrosSus): string {
  const { minimo, maximo } = f
  const faixa =
    minimo !== null && maximo !== null ? `de ${formatarReais(minimo)} a ${formatarReais(maximo)}`
    : minimo !== null ? `a partir de ${formatarReais(minimo)}`
    : maximo !== null ? `até ${formatarReais(maximo)}`
    : ''
  return [
    f.forma ? nomeFormaCompleto(f.forma) : f.subgrupo && SUBGRUPOS_SUS[f.subgrupo],
    f.busca.trim() && `busca “${f.busca.trim()}”`,
    faixa,
  ].filter(Boolean).join(' · ')
}

export type OrdemSus = 'codigo' | 'nome' | 'valor'

/** Só números, pontos e traços = busca pelo começo do código; senão, todas as palavras no nome, em qualquer ordem. */
export function filtrarTabelaSus(itens: readonly ItemSus[], f: FiltrosSus): ItemSus[] {
  const texto = f.busca.trim()
  const codigo = /^[\d.\-\s]+$/.test(texto) ? texto.replace(/\D/g, '') : null
  const palavras = codigo === null ? normalizarTexto(texto).split(' ').filter(Boolean) : []
  return itens.filter((i) => {
    if (f.subgrupo && !i.codigo.startsWith(f.subgrupo)) return false
    if (f.forma && !i.codigo.startsWith(f.forma)) return false
    if (f.minimo !== null && i.valor < f.minimo) return false
    if (f.maximo !== null && i.valor > f.maximo) return false
    if (codigo) return i.codigo.startsWith(codigo)
    if (!palavras.length) return true
    const nome = normalizarTexto(i.nome)
    return palavras.every((p) => nome.includes(p))
  })
}

export function ordenarTabelaSus(itens: readonly ItemSus[], ordem: OrdemSus, direcao: 1 | -1): ItemSus[] {
  return [...itens].sort((a, b) => {
    const d = ordem === 'valor' ? a.valor - b.valor : ordem === 'nome' ? a.nome.localeCompare(b.nome, 'pt-BR') : 0
    return (d || a.codigo.localeCompare(b.codigo)) * direcao
  })
}

export interface PreviaSus {
  alterados: { codigo: string; nome: string; anterior: number; valor: number }[]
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
    return { codigo: x.codigo, nome: item?.nome ?? '', anterior: item?.valor ?? x.anterior, valor: x.valor }
  })
  for (const n of a.novos) if (atuais.has(n.codigo)) problemas.push(`${formatarCodigoSus(n.codigo)} vem como novo, mas já está na nossa tabela.`)
  const removidos = a.removidos.map((r) => {
    const item = atuais.get(r.codigo)
    if (!item) problemas.push(`${formatarCodigoSus(r.codigo)} saiu da tabela do SUS, mas não está na nossa.`)
    return { codigo: r.codigo, nome: item?.nome ?? '' }
  })
  return { alterados, novos: a.novos, removidos, problemas }
}
