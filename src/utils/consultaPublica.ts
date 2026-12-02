import type { AnexoPublico, ParecerPublico } from '@/repositories/consultaPublicaRepository'
import { normalizarTexto } from '@/utils/produtos'

/** Filtra os pareceres da consulta pública: várias palavras, sem acento, em código/nome/categoria/marcas/requisito. */
export function filtrarPareceresPublicos(lista: ParecerPublico[], termo: string, categoria: string): ParecerPublico[] {
  const palavras = normalizarTexto(termo).split(' ').filter(Boolean)
  return lista.filter((p) => {
    if (categoria && p.cat !== categoria) return false
    if (!palavras.length) return true
    const texto = normalizarTexto(
      [p.cod, p.nome, p.cat, p.requisito, ...p.padrao, ...p.permitidas, ...p.restritas, ...p.proibidas].join(' '),
    )
    return palavras.every((w) => texto.includes(w))
  })
}

/** PDFs por parecer e por marca: `mapa.get(cod)?.get('categoria|marca')`. */
export function agruparAnexosPublicos(anexos: AnexoPublico[]): Map<string, Map<string, AnexoPublico[]>> {
  const m = new Map<string, Map<string, AnexoPublico[]>>()
  for (const a of anexos) {
    const porMarca = m.get(a.cod) ?? new Map<string, AnexoPublico[]>()
    const chave = `${a.categoria}|${a.marca}`
    porMarca.set(chave, [...(porMarca.get(chave) ?? []), a])
    m.set(a.cod, porMarca)
  }
  return m
}
