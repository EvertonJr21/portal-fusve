import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { baixarPdf, lerTabelaInteira, TABELAS_BACKUP, type Linha, type TabelaBackup } from '@/repositories/backupRepository'
import { paraCsv, pdfsDoBackup } from '@/utils/backup'

const CHAVE = 'fusve:ultimoBackup'

export function ultimoBackup(): string | null {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

export interface ResultadoBackup {
  linhas: number
  pdfs: number
  /** PDFs que o banco cita mas não puderam ser baixados. */
  falhas: string[]
}

/**
 * Monta o .zip no navegador e baixa. Se uma tabela falhar, nada é gerado: cópia
 * pela metade engana. PDF que falha não impede o resto, mas é listado.
 */
export function useBackup() {
  const [etapa, setEtapa] = useState('')
  const [ultimo, setUltimo] = useState(ultimoBackup)

  const gerar = useMutation({
    mutationFn: async (comPdfs: boolean): Promise<ResultadoBackup> => {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const agora = new Date()
      const dados: Partial<Record<TabelaBackup, Linha[]>> = {}
      let linhas = 0
      for (const tabela of Object.keys(TABELAS_BACKUP) as TabelaBackup[]) {
        setEtapa(`Lendo ${tabela}…`)
        const l = await lerTabelaInteira(tabela)
        dados[tabela] = l
        linhas += l.length
        zip.file(`dados/${tabela}.json`, JSON.stringify(l))
        zip.file(`planilhas/${tabela}.csv`, paraCsv(l))
      }

      const falhas: string[] = []
      let pdfs = 0
      if (comPdfs) {
        const fila = pdfsDoBackup(dados)
        const total = fila.length
        let feitos = 0
        const baixar = async () => {
          for (let p = fila.shift(); p; p = fila.shift()) {
            try {
              zip.file(`pdfs/${p.bucket}/${p.caminho}`, await baixarPdf(p.bucket, p.caminho))
              pdfs++
            } catch {
              falhas.push(p.caminho)
            }
            setEtapa(`Baixando PDFs: ${++feitos} de ${total}…`)
          }
        }
        await Promise.all([baixar(), baixar(), baixar(), baixar()])
      }

      setEtapa('Montando o arquivo…')
      zip.file(
        'LEIA-ME.txt',
        [
          `Cópia de segurança do Portal FUSVE, gerada em ${agora.toLocaleString('pt-BR')}.`,
          '',
          'dados/      cada tabela completa, para restaurar o sistema.',
          'planilhas/  as mesmas tabelas em CSV, para abrir no Excel.',
          comPdfs ? 'pdfs/       PDFs dos pareceres e contratos.' : 'Os PDFs não foram incluídos.',
          '',
          'Contém nome de paciente (OPME) e contatos de fornecedores: guarde em local seguro.',
          '',
          ...(Object.entries(dados) as [string, Linha[]][]).map(([t, l]) => `${t}: ${l.length} linhas`),
          ...(falhas.length ? ['', 'PDFs que não puderam ser baixados:', ...falhas] : []),
        ].join('\r\n'),
      )
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `backup-portal-fusve-${agora.toLocaleDateString('sv-SE')}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      return { linhas, pdfs, falhas }
    },
    onSuccess: () => {
      const iso = new Date().toISOString()
      try {
        localStorage.setItem(CHAVE, iso)
      } catch {
        /* sem storage: só não lembra a data */
      }
      setUltimo(iso)
    },
    onSettled: () => setEtapa(''),
  })
  return { gerar, etapa, ultimo }
}
