import type { Fornecedor, OC, Solicitacao } from '@/types'
import { diasEntre, fmt, getHoje } from '@/utils/date'
import { contar, plural } from '@/utils/texto'

/**
 * Mensagem de cobrança individual de uma OC. `prazoEntrega` é a data prometida
 * (data da OC + prazo do contrato ou padrão — a mesma da lista e do Desempenho
 * de Entrega, item 82), não mais solicitação + 15.
 */
export function gerarMensagemCobranca(oc: OC, sols: Solicitacao[], hospitalNome: string, prazoEntrega: Date | null): string {
  const dr = prazoEntrega ? diasEntre(getHoje(), prazoEntrega) : null

  const linhas = [
    `Olá, ${oc.fornecedorNome}.`,
    '',
    `Gostaríamos de obter uma atualização sobre a OC nº ${oc.id}.`,
  ]

  if (oc.solicitacaoId) {
    const sol = sols.find((s) => s.id === oc.solicitacaoId)
    if (sol) linhas.push(`Referente à Solicitação nº ${sol.id} — ${sol.produto}.`)
  }

  linhas.push('')
  linhas.push(`Situação atual: ${oc.sit}`)
  if (prazoEntrega) linhas.push(`Prazo de entrega: ${fmt(prazoEntrega)}`)
  if (dr !== null) {
    linhas.push(dr < 0 ? `Prazo vencido há ${contar(Math.abs(dr), 'dia')}.` : `${plural(dr, 'Falta', 'Faltam')} ${contar(dr, 'dia')} para o prazo.`)
  }
  if (oc.previsaoForn) linhas.push(`Previsão anteriormente confirmada: ${oc.previsaoForn}`)

  linhas.push(
    '',
    'Caso o pedido já tenha sido despachado, pedimos gentileza em nos informar a previsão de chegada.',
    '',
    'Permanecemos à disposição para qualquer esclarecimento.',
    '',
    'Atenciosamente,',
    `Setor de Compras — ${hospitalNome}`,
  )

  return linhas.join('\n')
}

/** Mensagem de cobrança em lote — todas as OCs pendentes de um fornecedor. */
export function gerarMensagemCobrancaLote(
  fornecedorNome: string,
  itens: { oc: OC; prazoEntrega: Date | null }[],
  hospitalNome: string,
): string {
  const linhas = [`Olá, ${fornecedorNome}.`, '', 'Gostaríamos de obter uma atualização sobre as seguintes OCs em aberto:', '']

  for (const { oc, prazoEntrega } of itens) {
    const dr = prazoEntrega ? diasEntre(getHoje(), prazoEntrega) : null
    const situacaoPrazo = dr === null ? '' : dr < 0 ? ` (vencida há ${Math.abs(dr)}d)` : ` (${dr}d restantes)`
    linhas.push(`• OC ${oc.id} — ${oc.sit}${situacaoPrazo}`)
  }

  linhas.push(
    '',
    'Pedimos gentileza em nos informar a previsão de entrega de cada uma.',
    '',
    'Atenciosamente,',
    `Setor de Compras — ${hospitalNome}`,
  )

  return linhas.join('\n')
}

export function linkWhatsApp(numero: string, texto: string): string {
  return `https://web.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(texto)}`
}

/**
 * Abre o "Novo e-mail" do Outlook na web já com destinatário, assunto e corpo.
 * Antes o corpo não ia no link (só era copiado pra área de transferência), e o
 * e-mail abria em branco. O texto continua sendo copiado como reserva.
 * Corpo muito longo é cortado pra caber no limite de tamanho do endereço.
 */
export const MAX_CORPO_LINK = 6000

export function linkOutlookCompose(email: string, assunto: string, corpo?: string): string {
  let url = `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(email)}&subject=${encodeURIComponent(assunto)}`
  if (corpo) {
    const texto = corpo.length > MAX_CORPO_LINK ? `${corpo.slice(0, MAX_CORPO_LINK)}…` : corpo
    url += `&body=${encodeURIComponent(texto)}`
  }
  return url
}

export function fornecedorTemContato(forn: Fornecedor | undefined | null): boolean {
  return !!forn && (!!forn.email || !!forn.wpp)
}
