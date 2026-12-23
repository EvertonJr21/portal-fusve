/**
 * Limite de tamanho dos arquivos enviados (item 149). O maior relatório real do
 * MV tem poucos MB; um arquivo muito maior é engano e travaria o navegador.
 */
const MB = 1024 * 1024

export const LIMITE_RELATORIO = 20 * MB
/** Igual ao limite dos buckets de PDF no Supabase (migration 202612230001). */
export const LIMITE_PDF = 20 * MB

export function tamanhoLegivel(bytes: number): string {
  return `${(bytes / MB).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}

/** Motivo pra recusar o arquivo, ou `null` se o tamanho está certo. */
export function problemaTamanho(file: Pick<File, 'name' | 'size'>, limite: number): string | null {
  if (file.size === 0) return `O arquivo "${file.name}" está vazio.`
  if (file.size > limite) return `O arquivo "${file.name}" tem ${tamanhoLegivel(file.size)}. O limite é ${tamanhoLegivel(limite)}.`
  return null
}

export function conferirTamanho(file: Pick<File, 'name' | 'size'>, limite: number): void {
  const problema = problemaTamanho(file, limite)
  if (problema) throw new Error(problema)
}
