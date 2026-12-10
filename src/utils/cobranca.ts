import type { Fornecedor, OC, Solicitacao } from '@/types'
import { diasEntre, fmt, getHoje, parseDMY } from '@/utils/date'
import { contar } from '@/utils/texto'

/**
 * Mensagens de cobrança no estilo dos e-mails do próprio comprador (item 127):
 * curtas, "Prezados, bom dia!", pedido da previsão, "Fico no aguardo." e
 * "Atenciosamente," — a assinatura o Outlook coloca sozinho. Três tons:
 * normal (dentro do prazo), prazo passado e previsão anterior passada —
 * sempre em tom leve ("poderiam verificar…", item 128).
 * `prazoEntrega` é a data prometida (data da OC + contrato ou padrão, item 82).
 */
export function saudacao(agora: Date = new Date()): string {
  const h = agora.getHours()
  return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite'
}

function dataCurta(d: Date): string {
  return fmt(d).slice(0, 5)
}

/** Assunto no mesmo padrão dos e-mails de envio do pedido. */
export function assuntoCobranca(ocId: number, fornecedorNome: string): string {
  return `PEDIDO DE COMPRAS ${ocId} - ${fornecedorNome} | Previsão de entrega`
}

export function assuntoCobrancaLote(fornecedorNome: string, qtd: number): string {
  return `PEDIDOS DE COMPRAS - ${fornecedorNome} | Previsão de entrega (${contar(qtd, 'pedido')})`
}

export function gerarMensagemCobranca(
  oc: OC,
  sols: Solicitacao[],
  _hospitalNome: string,
  prazoEntrega: Date | null,
  agora: Date = new Date(),
): string {
  const hoje = getHoje()
  const dr = prazoEntrega ? diasEntre(hoje, prazoEntrega) : null
  const previsao = oc.previsaoForn ? parseDMY(oc.previsaoForn) : null
  const previsaoVencida = !!previsao && previsao < hoje

  const linhas = [`Prezados, ${saudacao(agora)}!`, '']

  if (previsaoVencida && oc.previsaoForn) {
    linhas.push(
      `Poderiam verificar o Pedido de Compra nº ${oc.id}, por gentileza? A previsão de entrega informada (${oc.previsaoForn.slice(0, 5)}) já passou e o material ainda não deu entrada em nosso sistema.`,
      '',
      'Se possível, me passem uma nova previsão de entrega.',
    )
  } else if (dr !== null && dr < 0 && prazoEntrega) {
    linhas.push(
      `Poderiam verificar o Pedido de Compra nº ${oc.id}, por gentileza? Já passou a previsão de entrega (${dataCurta(prazoEntrega)}) e o material ainda não deu entrada em nosso sistema.`,
      '',
      'Se possível, me passem a nova previsão de entrega.',
    )
  } else {
    linhas.push(`Podem me passar a previsão de entrega do Pedido de Compra nº ${oc.id}, por favor?`)
  }

  const sol = oc.solicitacaoId ? sols.find((s) => s.id === oc.solicitacaoId) : undefined
  if (sol?.produto) linhas.push('', `Material: ${sol.produto}`)
  if (oc.sit === 'Parcialmente Atendida') linhas.push('', 'O pedido foi atendido apenas parcialmente — preciso da previsão do saldo pendente.')

  linhas.push('', 'Fico no aguardo.', '', 'Atenciosamente,')
  return linhas.join('\n')
}

/** Cobrança em lote — todas as OCs pendentes de um fornecedor numa mensagem só. */
export function gerarMensagemCobrancaLote(
  _fornecedorNome: string,
  itens: { oc: OC; prazoEntrega: Date | null }[],
  _hospitalNome: string,
  agora: Date = new Date(),
): string {
  const hoje = getHoje()
  const algumVencido = itens.some(({ prazoEntrega }) => prazoEntrega && diasEntre(hoje, prazoEntrega) < 0)
  const linhas = [
    `Prezados, ${saudacao(agora)}!`,
    '',
    itens.length === 1 ? 'Podem me passar a previsão de entrega do pedido abaixo, por favor?' : 'Podem me passar a previsão de entrega dos pedidos abaixo, por favor?',
    '',
  ]

  for (const { oc, prazoEntrega } of itens) {
    const dr = prazoEntrega ? diasEntre(hoje, prazoEntrega) : null
    const obs = dr !== null && dr < 0 && prazoEntrega ? ` — previsão era ${dataCurta(prazoEntrega)}` : oc.sit === 'Parcialmente Atendida' ? ' — saldo pendente' : ''
    linhas.push(`• Pedido de Compra nº ${oc.id}${obs}`)
  }

  if (algumVencido) linhas.push('', 'Nos pedidos marcados, a previsão de entrega já passou e o material ainda não deu entrada em nosso sistema — poderiam verificar, por gentileza?')
  linhas.push('', 'Fico no aguardo.', '', 'Atenciosamente,')
  return linhas.join('\n')
}

/** No WhatsApp não há assinatura automática: fecha com o setor. */
export function assinaturaWhatsApp(texto: string, hospitalNome: string): string {
  return `${texto}\nSetor de Compras — ${hospitalNome}`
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
