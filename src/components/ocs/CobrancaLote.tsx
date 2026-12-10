import { Check, Copy, Mail, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { HOSPITAIS, type HospitalId } from '@/constants'
import { useRegistrarCobrancas } from '@/hooks/useHistOC'
import { useAtualizarOCsEmLote } from '@/hooks/useOCs'
import { useToast } from '@/hooks/useToast'
import type { Fornecedor } from '@/types'
import { assuntoCobrancaLote, gerarMensagemCobrancaLote, linkOutlookCompose, abrirWhatsApp } from '@/utils/cobranca'
import { useDestinoWhatsApp } from '@/hooks/useDestinoWhatsApp'
import { EscolhaWhatsApp } from '@/components/ocs/EscolhaWhatsApp'
import { fmt, getHoje } from '@/utils/date'
import { agruparPorFornecedor, type LinhaOC } from '@/utils/ocLista'
import { textoErro } from '@/utils/erro'
import { contar, plural } from '@/utils/texto'

interface CobrancaLoteProps {
  linhas: LinhaOC[]
  forns: Fornecedor[]
  hospitalId: HospitalId
  onClose: () => void
}

/**
 * Cobrança em lote (substitui a tela "Por Fornecedor", item 82): as OCs abertas
 * selecionadas são agrupadas por fornecedor e cada fornecedor recebe UMA mensagem
 * com todas as OCs dele. Um botão por fornecedor — abrir várias janelas de uma vez
 * seria barrado pelo bloqueador de pop-up do navegador.
 *
 * WhatsApp: no aplicativo do computador cada fornecedor abre como conversa no
 * próprio app (sem aba nova); "Copiar" deixa colar na conversa já aberta.
 */
export function CobrancaLote({ linhas, forns, hospitalId, onClose }: CobrancaLoteProps) {
  const registrar = useRegistrarCobrancas()
  const atualizar = useAtualizarOCsEmLote(hospitalId)
  const toast = useToast()
  const hospitalNome = HOSPITAIS[hospitalId].nome

  const abertas = linhas.filter((l) => l.aberta)
  const fechadas = linhas.length - abertas.length
  const grupos = agruparPorFornecedor(abertas)
  const [enviados, setEnviados] = useState<Record<string, 'mail' | 'wpp'>>({})
  const [enviando, setEnviando] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const whats = useDestinoWhatsApp()

  const fornDe = (fornecedorId: number | null) => (fornecedorId ? forns.find((f) => f.id === fornecedorId) : undefined)
  const mensagem = (g: (typeof grupos)[number], canal: 'mail' | 'wpp' = 'mail') =>
    gerarMensagemCobrancaLote(
      g.fornecedorNome,
      g.linhas.map((l) => ({ oc: l.oc, prazoEntrega: l.avaliacao.dataPrometida })),
      hospitalNome,
      new Date(),
      canal,
      fornDe(g.fornecedorId)?.contatoNome,
    )

  const enviar = async (g: (typeof grupos)[number], canal: 'mail' | 'wpp', copiar = false) => {
    const forn = fornDe(g.fornecedorId)
    const contato = canal === 'mail' ? forn?.email : forn?.wpp
    if (!contato) return
    const msg = mensagem(g, canal)
    if (canal === 'mail') {
      await navigator.clipboard
        .writeText(msg)
        .then(() => toast.show('Mensagem copiada — se o e-mail abrir vazio, clique no corpo e aperte Ctrl+V'))
        .catch(() => {})
      window.open(linkOutlookCompose(contato, assuntoCobrancaLote(g.fornecedorNome, g.linhas.length), msg), '_blank')
    } else if (copiar) {
      try {
        await navigator.clipboard.writeText(msg)
      } catch {
        toast.show('Não foi possível copiar a mensagem', 'error')
        return
      }
    } else {
      abrirWhatsApp(contato, msg, whats.destino)
    }
    setEnviando(g.chave)
    try {
      const ids = g.linhas.map((l) => l.oc.id)
      await registrar.mutateAsync(ids.map((ocId) => ({ ocId, canal, resposta: 'Cobrança em lote', tipo: 'lote' as const })))
      await atualizar.mutateAsync({ ids, patch: { cobrado: true, ultimaMovimentacao: fmt(getHoje()) } })
      setEnviados((e) => ({ ...e, [g.chave]: canal }))
      toast.show(
        canal === 'mail'
          ? `Mensagem copiada — cole no e-mail. Cobrança registrada em ${contar(g.linhas.length, 'OC')}`
          : copiar
            ? `Mensagem copiada — cole na conversa do fornecedor. Cobrança registrada em ${contar(g.linhas.length, 'OC')}`
            : `Cobrança registrada em ${contar(g.linhas.length, 'OC')}`,
      )
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao registrar cobrança'), 'error')
    } finally {
      setEnviando(null)
    }
  }

  return (
    <Modal
      title={`Cobrar em lote — ${contar(abertas.length, 'OC')}, ${contar(grupos.length, 'fornecedor')}`}
      onClose={onClose}
      size="lg"
      footer={
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-slate-500">
          Uma mensagem por fornecedor, com todas as OCs dele. No e-mail, a mensagem vai pra área de transferência — é só
          colar. A cobrança fica registrada no histórico de cada OC.
          {fechadas > 0 && ` ${contar(fechadas, 'OC já encerrada', 'OCs já encerradas')} da seleção ${plural(fechadas, 'ficou', 'ficaram')} de fora.`}
        </p>
        {grupos.some((g) => fornDe(g.fornecedorId)?.wpp) && (
          <div className="flex flex-col gap-1 rounded-lg bg-slate-50 px-3 py-2">
            <EscolhaWhatsApp destino={whats.destino} onChange={whats.setDestino} />
            <p className="text-xs text-slate-500">
              {whats.destino === 'app'
                ? 'Cada fornecedor abre como conversa no aplicativo do WhatsApp, já com a mensagem — sem abrir abas. Vá descendo a lista.'
                : 'No WhatsApp Web cada fornecedor pode abrir numa aba nova. Pra não abrir abas, use o aplicativo do computador ou "Copiar" e cole na conversa.'}
            </p>
          </div>
        )}
        {grupos.length === 0 && <p className="text-sm text-slate-500">Nenhuma OC aberta na seleção.</p>}
        {grupos.map((g) => {
          const forn = fornDe(g.fornecedorId)
          const enviado = enviados[g.chave]
          return (
            <div key={g.chave} className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{g.fornecedorNome}</p>
                  <p className="text-xs text-slate-500">
                    {contar(g.linhas.length, 'OC')}{g.vencidas ? ` · ${contar(g.vencidas, 'vencida')}` : ''} ·{' '}
                    {g.linhas.map((l) => l.oc.id).join(', ')}
                  </p>
                  {!forn?.email && !forn?.wpp && (
                    <p className="text-xs text-status-amber">Sem e-mail/WhatsApp no cadastro de fornecedores.</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {enviado && <span className="text-xs font-medium text-status-green"><Check className="inline h-3.5 w-3.5" aria-hidden="true" /> cobrado</span>}
                  <button
                    type="button"
                    className="text-xs text-blue-700 hover:underline"
                    onClick={() => setAberto((a) => (a === g.chave ? null : g.chave))}
                  >
                    {aberto === g.chave ? 'ocultar mensagens' : 'ver mensagens'}
                  </button>
                  <Button
                    variant="outline"
                    disabled={!forn?.email || enviando !== null}
                    loading={enviando === g.chave}
                    title={forn?.email || 'Fornecedor sem e-mail cadastrado'}
                    onClick={() => enviar(g, 'mail')}
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" /> E-mail
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!forn?.wpp || enviando !== null}
                    title={forn?.wpp || 'Fornecedor sem WhatsApp cadastrado'}
                    onClick={() => enviar(g, 'wpp')}
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
                  </Button>
                  {forn?.wpp && (
                    <Button
                      variant="outline"
                      disabled={enviando !== null}
                      title="Copiar a mensagem do WhatsApp e registrar a cobrança"
                      aria-label={`Copiar mensagem de WhatsApp para ${g.fornecedorNome}`}
                      onClick={() => enviar(g, 'wpp', true)}
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>
              {aberto === g.chave && (
                <div className="grid gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2 sm:grid-cols-2">
                  {(['mail', 'wpp'] as const).map((c) => (
                    <div key={c} className="min-w-0">
                      <p className="mb-1 text-[11px] font-semibold text-slate-500">{c === 'mail' ? 'E-mail' : 'WhatsApp'}</p>
                      <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-600">{mensagem(g, c)}</pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
