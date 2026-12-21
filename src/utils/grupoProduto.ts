import type { Produto } from '@/data/produtos'

/**
 * Categoria principal dos produtos (item 136): a Espécie do SoulMV agrupada. A subcategoria é o `cat`
 * de sempre (Sub Classe do SoulMV — AGULHAS, SONDAS, ANTIBIOTICO…).
 */
export const GRUPOS_PRODUTO = [
  'Material Médico',
  'Medicamentos',
  'Nutrição',
  'Alimentação',
  'Laboratório',
  'Odontologia',
  'Gases Medicinais',
  'Equipamentos e Acessórios',
  'Manutenção e Conservação',
  'Limpeza e Químicos',
  'Segurança do Trabalho',
  'Rouparia e Uniformes',
  'Informática',
  'Outros',
] as const

export const GRUPO_SEM_CLASSIFICACAO = 'Outros'

export interface MapaGrupos {
  porCod: Map<string, { grupo: string; cat: string }>
  /** Subcategoria → grupo mais comum dela (fallback pra parecer de produto fora da base). */
  porCat: Map<string, string>
}

export function montarMapaGrupos(produtos: Pick<Produto, 'cod' | 'cat' | 'grupo'>[]): MapaGrupos {
  const porCod = new Map<string, { grupo: string; cat: string }>()
  const contagem = new Map<string, Map<string, number>>()
  for (const p of produtos) {
    if (!p.grupo) continue
    porCod.set(p.cod, { grupo: p.grupo, cat: p.cat })
    const c = contagem.get(p.cat) ?? new Map<string, number>()
    c.set(p.grupo, (c.get(p.grupo) ?? 0) + 1)
    contagem.set(p.cat, c)
  }
  const porCat = new Map<string, string>()
  for (const [cat, c] of contagem) porCat.set(cat, [...c].sort((a, b) => b[1] - a[1])[0][0])
  return { porCod, porCat }
}

/**
 * Grupo de um parecer: pelo código do produto (quando a subcategoria do parecer bate com a do
 * produto); senão pela subcategoria do parecer; senão pelo código; senão "Outros".
 */
export function grupoDoItem(item: { cod: string; cat: string }, mapa: MapaGrupos): string {
  const produto = mapa.porCod.get(item.cod)
  if (produto && (!item.cat || produto.cat === item.cat)) return produto.grupo
  return mapa.porCat.get(item.cat) ?? produto?.grupo ?? GRUPO_SEM_CLASSIFICACAO
}

/** Ordena nomes de grupo na ordem de GRUPOS_PRODUTO (desconhecidos no fim, em ordem alfabética). */
export function ordemGrupo(a: string, b: string): number {
  const ia = (GRUPOS_PRODUTO as readonly string[]).indexOf(a)
  const ib = (GRUPOS_PRODUTO as readonly string[]).indexOf(b)
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
}
