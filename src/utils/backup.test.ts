import { describe, expect, it } from 'vitest'
import { paraCsv, pdfsDoBackup } from './backup'

describe('backup', () => {
  it('CSV com aspas, listas, vazio e sem fórmula ativa', () => {
    const csv = paraCsv([
      { id: 1, nome: 'LUVA; "M"', marcas: ['A', 'B'], obs: null, valor: -5 },
      { id: 2, nome: '=1+1', marcas: [], obs: 'linha 1\nlinha 2', valor: 2 },
    ])
    expect(csv).toBe('\ufeffid;nome;marcas;obs;valor\r\n1;"LUVA; ""M""";A | B;;-5\r\n2;\'=1+1;;"linha 1\nlinha 2";2')
    expect(paraCsv([])).toBe('')
  })

  it('PDFs sem repetir e no lugar certo', () => {
    expect(
      pdfsDoBackup({
        pareceres: [{ pdf_path: null }, { pdf_path: '1/a.pdf' }],
        parecer_anexos: [{ pdf_path: '1/a.pdf' }, { pdf_path: '1/b.pdf' }],
        contratos: [{ pdf_path: 'c/x.pdf' }],
      }),
    ).toEqual([
      { bucket: 'pareceres-pdfs', caminho: '1/a.pdf' },
      { bucket: 'pareceres-pdfs', caminho: '1/b.pdf' },
      { bucket: 'contratos-pdfs', caminho: 'c/x.pdf' },
    ])
  })
})
