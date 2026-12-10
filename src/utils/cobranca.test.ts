import { describe, expect, it } from 'vitest'
import type { OC } from '@/types'
import { addDias, fmt, getHoje } from '@/utils/date'
import { assuntoCobranca, despedida, gerarMensagemCobranca, gerarMensagemCobrancaLote, linkOutlookCompose, MAX_CORPO_LINK, saudacao } from './cobranca'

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

function oc(p: Partial<OC> = {}): OC {
  return {
    id: 80000, dataSolic: '03/11/2026', fornecedorNome: 'Fornecedor Teste', fornecedorId: 1, sit: 'Autorizada', estoque: 'SUP CAF',
    solicitacaoId: null, cobrado: false, previsaoForn: null, previsaoForn2: null, dataEntregaReal: null, dataParcial: null,
    dataEntregaOrigem: null, entradaMv: '', qtdEntradas: 0, diasAtraso: 0, hospitalId: 'huv', proximaAcao: null,
    motivoAtraso: null, ultimaMovimentacao: null, previsaoDescumprida: false, ...p,
  } as OC
}
const manha = new Date(2026, 11, 10, 9)

describe('mensagens de cobrança', () => {
  it('saudação pelo horário', () => {
    expect(saudacao(manha)).toBe('bom dia')
    expect(saudacao(new Date(2026, 11, 10, 14))).toBe('boa tarde')
    expect(saudacao(new Date(2026, 11, 10, 19))).toBe('boa noite')
  })

  it('dentro do prazo: pedido simples da previsão, sem assinatura', () => {
    const m = gerarMensagemCobranca(oc(), [], 'HUV', addDias(getHoje(), 5), manha)
    expect(m).toBe('Prezados, bom dia!\n\nPodem me passar a previsão de entrega do Pedido de Compra nº 80000, por favor?\n\nFico no aguardo. Tenha um ótimo dia!\n\nAtenciosamente,')
  })

  it('prazo passado: tom leve com a data', () => {
    const venc = addDias(getHoje(), -3)
    const m = gerarMensagemCobranca(oc(), [], 'HUV', venc, manha)
    expect(m).toContain(`A previsão de entrega (${fmt(venc).slice(0, 5)}) já passou`)
    expect(m).toContain('ainda não deu entrada em nosso sistema')
  })

  it('previsão descumprida tem prioridade sobre prazo', () => {
    const prev = fmt(addDias(getHoje(), -2))
    const m = gerarMensagemCobranca(oc({ previsaoForn: prev }), [], 'HUV', addDias(getHoje(), 5), manha)
    expect(m).toContain(`(${prev.slice(0, 5)}) já passou`)
  })

  it('lote lista os pedidos', () => {
    const m = gerarMensagemCobrancaLote('F', [{ oc: oc({ id: 1 }), prazoEntrega: addDias(getHoje(), -1) }, { oc: oc({ id: 2 }), prazoEntrega: null }], 'HUV', manha)
    expect(m).toContain('• Pedido de Compra nº 1 — previsão era')
    expect(m).toContain('• Pedido de Compra nº 2\n')
    expect(m).toContain('poderiam verificar')
  })

  it('WhatsApp: "Oii" com o nome do contato e fecha só com "Fico no aguardo."', () => {
    const m = gerarMensagemCobranca(oc(), [], 'HUV', addDias(getHoje(), -2), new Date(2026, 11, 10, 15), 'wpp', 'ANA PAULA')
    expect(m.startsWith('Oii, Ana, boa tarde! Tudo bem?')).toBe(true)
    expect(m).toContain('Poderiam verificar o pedido nº 80000')
    expect(m).toContain('Consegue me passar uma nova previsão?')
    expect(m.endsWith('\n\nFico no aguardo.')).toBe(true)
  })

  it('WhatsApp sem nome do contato', () => {
    const m = gerarMensagemCobranca(oc(), [], 'HUV', null, new Date(2026, 11, 10, 9), 'wpp')
    expect(m.startsWith('Oii, bom dia! Tudo bem?')).toBe(true)
    const l = gerarMensagemCobrancaLote('F', [{ oc: oc({ id: 1 }), prazoEntrega: null }], 'HUV', new Date(2026, 11, 10, 9), 'wpp', ' joão ')
    expect(l.startsWith('Oii, João, bom dia! Tudo bem?')).toBe(true)
    expect(l.endsWith('Fico no aguardo.')).toBe(true)
  })

  it('despedida pela hora e pelo dia', () => {
    expect(despedida(new Date(2026, 11, 10, 9))).toBe('Tenha um ótimo dia!') // quinta
    expect(despedida(new Date(2026, 11, 10, 20))).toBe('Tenha uma ótima noite!')
    expect(despedida(new Date(2026, 11, 11, 15))).toBe('Tenha um ótimo fim de semana!') // sexta à tarde
    expect(despedida(new Date(2026, 11, 11, 9))).toBe('Tenha um ótimo dia!') // sexta de manhã
  })

  it('assunto no padrão do pedido', () => {
    expect(assuntoCobranca(82112, 'FORNECEDOR')).toBe('PEDIDO DE COMPRAS 82112 - FORNECEDOR | Previsão de entrega')
  })
  it('lote usa a previsão do fornecedor quando ela já passou', () => {
    const prev = fmt(addDias(getHoje(), -3))
    const m = gerarMensagemCobrancaLote('F', [{ oc: oc({ id: 7, previsaoForn: prev }), prazoEntrega: addDias(getHoje(), 10) }], 'HUV', manha)
    expect(m).toContain(`• Pedido de Compra nº 7 — previsão era ${prev.slice(0, 5)}`)
    expect(m).toContain('poderiam verificar')
  })
  it('link do WhatsApp abre no aplicativo ou no WhatsApp Web', async () => {
    const { linkWhatsApp } = await import('./cobranca')
    expect(linkWhatsApp('5524999999999', 'Oi a&b', 'app')).toBe('whatsapp://send?phone=5524999999999&text=Oi%20a%26b')
    expect(linkWhatsApp('5524999999999', 'Oi', 'web')).toBe('https://web.whatsapp.com/send?phone=5524999999999&text=Oi')
  })
})
