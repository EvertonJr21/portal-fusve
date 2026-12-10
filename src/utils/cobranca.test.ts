import { describe, expect, it } from 'vitest'
import { linkOutlookCompose, MAX_CORPO_LINK } from './cobranca'

describe('linkOutlookCompose', () => {
  it('leva destinatário, assunto e corpo com quebras de linha', () => {
    const url = new URL(linkOutlookCompose('teste@exemplo.com', '[HUV] Cobrança — OC nº 1', 'Olá.\n\nLinha 2'))
    expect(url.searchParams.get('to')).toBe('teste@exemplo.com')
    expect(url.searchParams.get('subject')).toBe('[HUV] Cobrança — OC nº 1')
    expect(url.searchParams.get('body')).toBe('Olá.\n\nLinha 2')
    expect(url.href).not.toContain('+')
  })

  it('sem corpo, não manda o parâmetro', () => {
    expect(linkOutlookCompose('teste@exemplo.com', 'x')).not.toContain('body=')
  })

  it('corta corpo longo demais', () => {
    const url = new URL(linkOutlookCompose('teste@exemplo.com', 'x', 'a'.repeat(MAX_CORPO_LINK + 50)))
    expect(url.searchParams.get('body')).toHaveLength(MAX_CORPO_LINK + 1)
  })
})
