import { normalizarTexto } from '@/utils/produtos'

/**
 * Ligação entre cirurgia e OPME da tabela SUS (item 154): quais materiais o SUS
 * aceita em cada cirurgia, e quantos. Vem da consulta pública de
 * compatibilidades do SIGTAP; a API UniSUS não traz.
 */
export interface CirurgiaSus {
  codigo: string
  nome: string
  /** Forma de organização do SIGTAP, ex.: "Cirurgia vascular". */
  tipo: string
}

export interface CompatibilidadeSus {
  cirurgia: string
  opme: string
  /** Quantidade que o SUS permite na cirurgia; `null` quando ele não informa. */
  quantidade: number | null
  obrigatorio: boolean
}

export interface UsoSus {
  cirurgia: CirurgiaSus
  quantidade: number | null
  obrigatorio: boolean
}

export interface TipoCirurgia {
  /** 6 primeiros dígitos do código (forma de organização). */
  codigo: string
  nome: string
  cirurgias: number
}

export interface LigacoesSus {
  cirurgias: CirurgiaSus[]
  tipos: TipoCirurgia[]
  /** Código do OPME → cirurgias em que é aceito, em ordem alfabética. */
  porOpme: Map<string, UsoSus[]>
}

/** Só entram cirurgias que aceitam algum OPME. */
export function montarLigacoes(cirurgias: readonly CirurgiaSus[], compat: readonly CompatibilidadeSus[]): LigacoesSus {
  const porCodigo = new Map(cirurgias.map((c) => [c.codigo, c]))
  const porOpme = new Map<string, UsoSus[]>()
  const usadas = new Set<string>()
  for (const c of compat) {
    const cirurgia = porCodigo.get(c.cirurgia)
    if (!cirurgia) continue
    usadas.add(cirurgia.codigo)
    const usos = porOpme.get(c.opme) ?? []
    usos.push({ cirurgia, quantidade: c.quantidade, obrigatorio: c.obrigatorio })
    porOpme.set(c.opme, usos)
  }
  for (const usos of porOpme.values()) usos.sort((a, b) => a.cirurgia.nome.localeCompare(b.cirurgia.nome, 'pt-BR'))
  const comOpme = cirurgias.filter((c) => usadas.has(c.codigo)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const tipos = new Map<string, TipoCirurgia>()
  for (const c of comOpme) {
    const codigo = c.codigo.slice(0, 6)
    const t = tipos.get(codigo) ?? { codigo, nome: c.tipo, cirurgias: 0 }
    t.cirurgias++
    tipos.set(codigo, t)
  }
  return { cirurgias: comOpme, tipos: [...tipos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), porOpme }
}

/** Uso do OPME na cirurgia (código de 10 dígitos) ou em qualquer uma do tipo (6 dígitos). */
export function usosNoFiltro(l: LigacoesSus, opme: string, filtro: string): UsoSus[] {
  const usos = l.porOpme.get(opme) ?? []
  return filtro ? usos.filter((u) => u.cirurgia.codigo.startsWith(filtro)) : usos
}

/** Busca por código (com ou sem pontos) ou por todas as palavras do nome, sem acento e em qualquer ordem. */
export function buscarCirurgias(cirurgias: readonly CirurgiaSus[], texto: string, tipo: string): CirurgiaSus[] {
  const t = texto.trim()
  const codigo = /^[\d.\-\s]+$/.test(t) ? t.replace(/\D/g, '') : ''
  const palavras = codigo ? [] : normalizarTexto(t).split(' ').filter(Boolean)
  return cirurgias.filter((c) => {
    if (tipo && !c.codigo.startsWith(tipo)) return false
    if (codigo) return c.codigo.startsWith(codigo)
    const nome = normalizarTexto(c.nome)
    return palavras.every((p) => nome.includes(p))
  })
}
