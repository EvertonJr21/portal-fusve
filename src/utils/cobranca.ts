import type { Fornecedor, OC, Solicitacao } from '@/types'
import { diasEntre, fmt, getHoje, parseDMY } from '@/utils/date'
import { contar } from '@/utils/texto'

/**
 * Mensagens de cobrança no estilo dos e-mails do próprio comprador (item 127):
 * curtas, pedido da previsão, "Fico no aguardo." — no e-mail a assinatura o
 * Outlook coloca sozinho. Prazo passado sempre em tom leve ("poderiam
 * verificar…", item 128). O WhatsApp tem versão própria, mais conversada
 * ("Olá, bom dia! Tudo bem?"), fechando com o setor (item 129).
 * Saudação e despedida mudam com a hora e o dia (`saudacao`, `despedida`).
 * `prazoEntrega` é a data prometida (data da OC + contrato ou padrão, item 82).
 */
export type CanalCobranca = 'mail' | 'wpp'

export function saudacao(agora: Date = new Date()): string {
  const h = agora.getHours()
  return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite'
}

/** Votos de fechamento: dia, tarde, noite; sexta à tarde, fim de semana. */
export function despedida(agora: Date = new Date()): string {
  const h = agora.getHours()
  const dia = agora.getDay() // 0 dom … 5 sex, 6 sáb
  if ((dia === 5 && h >= 12) || dia === 6 || dia === 0) return 'Tenha um ótimo fim de semana!'
  if (h < 12) return 'Tenha um ótimo dia!'
  if (h < 18) return 'Tenha uma ótima tarde!'
  return 'Tenha uma ótima noite!'
}

/** Primeiro nome do contato, com só a inicial maiúscula ("MARIA SILVA" → "Maria"). */
export function primeiroNome(nome: string | null | undefined): string {
  const p = (nome ?? '').trim().split(/\s+/)[0] ?? ''
  if (!p) return ''
  return p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1).toLocaleLowerCase('pt-BR')
}

function abertura(canal: CanalCobranca, agora: Date, contatoNome?: string | null): string[] {
  const s = saudacao(agora)
  if (canal === 'wpp') {
    const nome = primeiroNome(contatoNome)
    return [nome ? `Oii, ${nome}, ${s}! Tudo bem?` : `Oii, ${s}! Tudo bem?`, '']
  }
  return [`Prezados, ${s}!`, '']
}

function fechamento(canal: CanalCobranca, agora: Date): string[] {
  if (canal === 'wpp') return ['', 'Fico no aguardo.']
  return ['', `Fico no aguardo. ${despedida(agora)}`, '', 'Atenciosamente,']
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
  canal: CanalCobranca = 'mail',
  contatoNome?: string | null,
): string {
  const hoje = getHoje()
  const wpp = canal === 'wpp'
  const dr = prazoEntrega ? diasEntre(hoje, prazoEntrega) : null
  const previsao = oc.previsaoForn ? parseDMY(oc.previsaoForn) : null
  const previsaoVencida = !!previsao && previsao < hoje
  const pedido = wpp ? `o pedido nº ${oc.id}` : `o Pedido de Compra nº ${oc.id}`

  const linhas = abertura(canal, agora, contatoNome)

  const dataPassada = previsaoVencida && oc.previsaoForn ? oc.previsaoForn.slice(0, 5) : dr !== null && dr < 0 && prazoEntrega ? dataCurta(prazoEntrega) : null
  if (dataPassada) {
    const informada = previsaoVencida ? ' informada' : ''
    linhas.push(
      `Poderiam verificar ${pedido}, por gentileza? A previsão de entrega${informada} (${dataPassada}) já passou e o material ainda não deu entrada em nosso sistema.`,
      '',
      wpp ? 'Consegue me passar uma nova previsão?' : 'Se possível, me passem uma nova previsão de entrega.',
    )
  } else {
    linhas.push(wpp ? `Consegue me passar a previsão de entrega d${pedido}, por favor?` : `Podem me passar a previsão de entrega d${pedido}, por favor?`)
  }

  const sol = oc.solicitacaoId ? sols.find((s) => s.id === oc.solicitacaoId) : undefined
  if (sol?.produto) linhas.push('', `Material: ${sol.produto}`)
  if (oc.sit === 'Parcialmente Atendida') linhas.push('', 'O pedido foi atendido em parte — preciso da previsão do que ficou pendente.')

  linhas.push(...fechamento(canal, agora))
  return linhas.join('\n')
}

/** Cobrança em lote — todas as OCs pendentes de um fornecedor numa mensagem só. */
export function gerarMensagemCobrancaLote(
  _fornecedorNome: string,
  itens: { oc: OC; prazoEntrega: Date | null }[],
  _hospitalNome: string,
  agora: Date = new Date(),
  canal: CanalCobranca = 'mail',
  contatoNome?: string | null,
): string {
  const hoje = getHoje()
  const wpp = canal === 'wpp'
  // Data que já passou: a previsão informada pelo fornecedor, senão a data prometida.
  const dataPassada = ({ oc, prazoEntrega }: { oc: OC; prazoEntrega: Date | null }): string | null => {
    const previsao = oc.previsaoForn ? parseDMY(oc.previsaoForn) : null
    if (previsao && previsao < hoje && oc.previsaoForn) return oc.previsaoForn.slice(0, 5)
    if (prazoEntrega && diasEntre(hoje, prazoEntrega) < 0) return dataCurta(prazoEntrega)
    return null
  }
  const algumVencido = itens.some((i) => dataPassada(i) !== null)
  const um = itens.length === 1
  const linhas = [
    ...abertura(canal, agora, contatoNome),
    wpp
      ? `Consegue me passar a previsão de entrega ${um ? 'do pedido abaixo' : 'dos pedidos abaixo'}, por favor?`
      : `Podem me passar a previsão de entrega ${um ? 'do pedido abaixo' : 'dos pedidos abaixo'}, por favor?`,
    '',
  ]

  for (const item of itens) {
    const { oc } = item
    const passou = dataPassada(item)
    const obs = passou ? ` — previsão era ${passou}` : oc.sit === 'Parcialmente Atendida' ? ' — saldo pendente' : ''
    linhas.push(`• ${wpp ? 'Pedido' : 'Pedido de Compra'} nº ${oc.id}${obs}`)
  }

  if (algumVencido) linhas.push('', 'Nos pedidos marcados, a previsão de entrega já passou e o material ainda não deu entrada em nosso sistema — poderiam verificar, por gentileza?')
  linhas.push(...fechamento(canal, agora))
  return linhas.join('\n')
}

/** Onde a cobrança pelo WhatsApp abre: o aplicativo instalado no computador ou o WhatsApp Web. */
export type DestinoWhatsApp = 'app' | 'web'
export const CHAVE_DESTINO_WHATSAPP = 'fusve:whatsappDestino'
/** Nome da aba do WhatsApp Web — o navegador reaproveita a mesma aba quando consegue. */
const ABA_WHATSAPP = 'fusve-whatsapp'

export function linkWhatsApp(numero: string, texto: string, destino: DestinoWhatsApp = 'web'): string {
  const q = `phone=${numero}&text=${encodeURIComponent(texto)}`
  return destino === 'app' ? `whatsapp://send?${q}` : `https://web.whatsapp.com/send?${q}`
}

export function lerDestinoWhatsApp(): DestinoWhatsApp {
  try {
    return localStorage.getItem(CHAVE_DESTINO_WHATSAPP) === 'app' ? 'app' : 'web'
  } catch {
    return 'web'
  }
}

/**
 * Abre a conversa com a mensagem pronta. No aplicativo do computador, troca de
 * conversa dentro do próprio app (nenhuma aba nova). No WhatsApp Web, tenta usar
 * sempre a mesma aba — o WhatsApp Web às vezes impede isso, e aí abre outra.
 */
export function abrirWhatsApp(numero: string, texto: string, destino: DestinoWhatsApp = lerDestinoWhatsApp()): void {
  const url = linkWhatsApp(numero, texto, destino)
  if (destino === 'app') window.location.href = url
  else window.open(url, ABA_WHATSAPP)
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
