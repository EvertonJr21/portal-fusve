import { Mail, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { HOSPITAIS, type HospitalId } from '@/constants'
import { useAtualizarOC } from '@/hooks/useOCs'
import { useRegistrarCobranca } from '@/hooks/useHistOC'
import { useToast } from '@/hooks/useToast'
import type { Fornecedor, OC, Solicitacao } from '@/types'
import { fmt, getHoje, parseDMY } from '@/utils/date'
import { assuntoCobranca, gerarMensagemCobranca, type CanalCobranca, linkOutlookCompose, abrirWhatsApp } from '@/utils/cobranca'
import { useDestinoWhatsApp } from '@/hooks/useDestinoWhatsApp'
import { EscolhaWhatsApp } from '@/components/ocs/EscolhaWhatsApp'
import { useGuardaSaida } from '@/hooks/useGuardaSaida'
import { textoErro } from '@/utils/erro'

interface OCCobrarProps {
  oc: OC
  sols: Solicitacao[]
  forn: Fornecedor | undefined
  hospitalId: HospitalId
  canalInicial: 'mail' | 'wpp'
  /** Data prometida da OC (mesma da lista/Desempenho de Entrega). */
  prazoEntrega: Date | null
  onClose: () => void
}

export function OCCobrar({ oc, sols, forn, hospitalId, canalInicial, prazoEntrega, onClose }: OCCobrarProps) {
  const guarda = useGuardaSaida(onClose)
  const atualizar = useAtualizarOC(hospitalId)
  const registrar = useRegistrarCobranca()
  const toast = useToast()

  const hospitalNome = HOSPITAIS[hospitalId].nome
  // Uma mensagem por canal (o WhatsApp é mais conversado); cada uma editável.
  const [canalTexto, setCanalTexto] = useState<CanalCobranca>(canalInicial)
  const [textos, setTextos] = useState<Record<CanalCobranca, string>>(() => {
    const agora = new Date()
    return {
      mail: gerarMensagemCobranca(oc, sols, hospitalNome, prazoEntrega, agora, 'mail'),
      wpp: gerarMensagemCobranca(oc, sols, hospitalNome, prazoEntrega, agora, 'wpp', forn?.contatoNome),
    }
  })
  const [resposta, setResposta] = useState('')
  const [enviando, setEnviando] = useState(false)
  const whats = useDestinoWhatsApp()

  const registrarEFechar = async (canal: 'mail' | 'wpp') => {
    setEnviando(true)
    try {
      await registrar.mutateAsync({ ocId: oc.id, canal, resposta, tipo: 'individual' })

      let previsaoDescumprida = oc.previsaoDescumprida
      if (oc.previsaoForn && !oc.dataEntregaReal) {
        const d = parseDMY(oc.previsaoForn)
        previsaoDescumprida = !!d && d < getHoje()
      }

      await atualizar.mutateAsync({
        id: oc.id,
        patch: { cobrado: true, ultimaMovimentacao: fmt(getHoje()), previsaoDescumprida },
      })
      toast.show(`Cobrança registrada — OC ${oc.id}`)
      onClose()
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao registrar cobrança'), 'error')
    } finally {
      setEnviando(false)
    }
  }

  const enviarEmail = async () => {
    if (!forn?.email) {
      toast.show('Fornecedor sem e-mail cadastrado', 'warn')
      return
    }
    try {
      // reserva: se o Outlook não preencher o corpo, dá pra colar com Ctrl+V
      await navigator.clipboard.writeText(textos.mail)
      toast.show('Mensagem copiada — se o e-mail abrir vazio, clique no corpo e aperte Ctrl+V')
    } catch {
      // clipboard pode falhar sem permissão; segue mesmo assim
    }
    window.open(linkOutlookCompose(forn.email, assuntoCobranca(oc.id, oc.fornecedorNome), textos.mail), '_blank')
    await registrarEFechar('mail')
  }

  const enviarWhatsApp = async () => {
    if (!forn?.wpp) {
      toast.show('Fornecedor sem WhatsApp cadastrado', 'warn')
      return
    }
    abrirWhatsApp(forn.wpp, textos.wpp, whats.destino)
    await registrarEFechar('wpp')
  }

  return (
    <Modal
      title={`Cobrar fornecedor — OC ${oc.id}`}
      onClose={guarda.fechar}
      onInput={guarda.marcar}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={guarda.fechar}>
            Cancelar
          </Button>
          <Button
            variant={canalInicial === 'mail' ? 'primary' : 'outline'}
            onClick={enviarEmail}
            disabled={enviando || !forn?.email}
            title={forn?.email || 'Cadastre e-mail do fornecedor'}
          >
            <Mail className="h-4 w-4" aria-hidden="true" /> E-mail
          </Button>
          <Button
            variant={canalInicial === 'wpp' ? 'primary' : 'outline'}
            onClick={enviarWhatsApp}
            disabled={enviando || !forn?.wpp}
            title={forn?.wpp || 'Cadastre WhatsApp do fornecedor'}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-slate-500">
          {forn?.email && <>E-mail: {forn.email}. </>}
          {forn?.wpp && <>WhatsApp: {forn.wpp}.</>}
          {!forn?.email && !forn?.wpp && 'Nenhum contato cadastrado para este fornecedor.'}
        </p>
        {forn?.wpp && <EscolhaWhatsApp destino={whats.destino} onChange={whats.setDestino} />}
        <div className="flex flex-col gap-1 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-slate-700" id="rotulo-msg-cobranca">
              Mensagem
            </span>
            <div className="inline-flex rounded-md border border-slate-200 p-0.5 text-xs" role="group" aria-label="Ver a mensagem do canal">
              {(['mail', 'wpp'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={canalTexto === c}
                  onClick={() => setCanalTexto(c)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium ${canalTexto === c ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  {c === 'mail' ? <Mail className="h-3.5 w-3.5" aria-hidden="true" /> : <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                  {c === 'mail' ? 'E-mail' : 'WhatsApp'}
                </button>
              ))}
            </div>
          </div>
          <textarea
            aria-labelledby="rotulo-msg-cobranca"
            className="h-56 rounded-md border border-slate-300 px-2 py-1.5 font-mono text-xs"
            value={textos[canalTexto]}
            onChange={(e) => setTextos((t) => ({ ...t, [canalTexto]: e.target.value }))}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Observação (fica no histórico)</span>
          <input
            type="text"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={resposta}
            onChange={(e) => setResposta(e.target.value)}
            placeholder="Opcional"
          />
        </label>
      </div>
    </Modal>
  )
}
