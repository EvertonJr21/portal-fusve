import type { ParecerAnexo } from '@/types'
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

/** PDFs agrupados por parecer, no formato do portal (`ParecerAnexo`), pra usar o mesmo `MarcasBadge` da Base. */
export function anexosPublicosPorCod(anexos: AnexoPublico[]): Map<string, ParecerAnexo[]> {
  const m = new Map<string, ParecerAnexo[]>()
  for (const a of anexos) {
    const item: ParecerAnexo = { id: a.id, parecerCod: a.cod, categoria: a.categoria, marca: a.marca, pdfPath: '', nomeArquivo: a.nome, createdAt: '' }
    m.set(a.cod, [...(m.get(a.cod) ?? []), item])
  }
  return m
}
