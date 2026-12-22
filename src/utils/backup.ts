import type { BucketPdf, Linha } from '@/repositories/backupRepository'

/** Montagem da cópia de segurança (item 141) — funções puras. */

function celula(v: unknown): string {
  if (v === null || v === undefined) return ''
  let t = Array.isArray(v) ? v.join(' | ') : typeof v === 'object' ? JSON.stringify(v) : String(v)
  // Texto começando com = + - @ viraria fórmula no Excel.
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`
  return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t
}

/** CSV que o Excel em português abre direto: ponto e vírgula e acentos certos. */
export function paraCsv(linhas: Linha[]): string {
  if (!linhas.length) return ''
  const colunas = Object.keys(linhas[0])
  return `\ufeff${[colunas.join(';'), ...linhas.map((l) => colunas.map((c) => celula(l[c])).join(';'))].join('\r\n')}`
}

export interface PdfDoBackup {
  bucket: BucketPdf
  caminho: string
}

/** Todos os PDFs citados nas tabelas, sem repetir. */
export function pdfsDoBackup(dados: Partial<Record<string, Linha[]>>): PdfDoBackup[] {
  const vistos = new Map<string, PdfDoBackup>()
  const juntar = (linhas: Linha[] | undefined, bucket: BucketPdf) => {
    for (const l of linhas ?? []) {
      const caminho = l.pdf_path
      if (typeof caminho === 'string' && caminho) vistos.set(`${bucket}/${caminho}`, { bucket, caminho })
    }
  }
  juntar(dados.pareceres, 'pareceres-pdfs')
  juntar(dados.parecer_anexos, 'pareceres-pdfs')
  juntar(dados.contratos, 'contratos-pdfs')
  return [...vistos.values()]
}
