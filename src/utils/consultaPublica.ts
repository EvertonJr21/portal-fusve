import type { Parecer, ParecerAnexo } from '@/types'
import { fromInput } from '@/utils/date'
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

/** Converte o parecer da consulta pública pro formato do portal, pra gerar o mesmo PDF da Base de Pareceres. */
export function parecerPublicoParaParecer(p: ParecerPublico): Parecer {
  return {
    cod: p.cod,
    nome: p.nome,
    cat: p.cat,
    padrao: p.padrao,
    permitidas: p.permitidas,
    restritas: p.restritas,
    proibidas: p.proibidas,
    requisitoTecnico: p.requisito,
    observacao: p.observacao,
    responsavel: '',
    dataParecer: p.data ? fromInput(p.data) : '',
    parecer: '',
    pdfDataUrl: null,
    pdfPath: null,
  }
}
