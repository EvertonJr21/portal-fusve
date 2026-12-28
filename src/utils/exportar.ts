/**
 * Exportação em Excel — dynamic import do `xlsx` (SheetJS) pra não pesar o
 * bundle principal. Quem lê planilha é só `acompanhamento.ts`.
 *
 * A biblioteca vem de `vendor/xlsx-0.20.3.tgz` (item 149): a versão do npm
 * parou na 0.18.5, com falhas de segurança conhecidas, e o fabricante só
 * distribui a corrigida pelo próprio site.
 */

export interface AbaExcel {
  nome: string
  linhas: Record<string, unknown>[]
  /** Largura de cada coluna, em caracteres. */
  larguras?: number[]
}

export async function exportarExcel(nomeArquivo: string, abas: AbaExcel[]) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const aba of abas) {
    const ws = XLSX.utils.json_to_sheet(aba.linhas)
    if (aba.larguras) ws['!cols'] = aba.larguras.map((wch) => ({ wch }))
    XLSX.utils.book_append_sheet(wb, ws, aba.nome.slice(0, 31))
  }
  XLSX.writeFile(wb, `${nomeArquivo}.xlsx`)
}
