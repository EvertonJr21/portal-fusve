import { useState } from 'react'
import { ContatoReceita } from '@/components/ocs/ContatoReceita'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useSalvarFornecedor } from '@/hooks/useFornecedores'
import { useToast } from '@/hooks/useToast'
import type { Fornecedor } from '@/types'
import { useGuardaSaida } from '@/hooks/useGuardaSaida'
import { textoErro } from '@/utils/erro'
import { primeiroNome } from '@/utils/cobranca'

interface FornecedorFormProps {
  forn: Fornecedor | null
  onClose: () => void
}

export function FornecedorForm({ forn, onClose }: FornecedorFormProps) {
  const guarda = useGuardaSaida(onClose)
  const salvar = useSalvarFornecedor()
  const toast = useToast()

  const [id, setId] = useState(forn ? String(forn.id) : '')
  const [nome, setNome] = useState(forn?.nome ?? '')
  const [email, setEmail] = useState(forn?.email ?? '')
  const [wpp, setWpp] = useState(forn?.wpp ?? '')
  const [contatoNome, setContatoNome] = useState(forn?.contatoNome ?? '')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const idNum = Number(id)
    if (!idNum || !nome.trim()) {
      toast.show('ID e Nome são obrigatórios', 'warn')
      return
    }
    try {
      // Só manda o nome do contato se ele mudou — assim salvar funciona mesmo antes da coluna existir no banco.
      const contatoMudou = contatoNome.trim() !== (forn?.contatoNome ?? '').trim()
      await salvar.mutateAsync({ id: idNum, nome, email, wpp, ...(contatoMudou ? { contatoNome } : {}) })
      toast.show(forn ? `Fornecedor ${idNum} atualizado` : `Fornecedor ${idNum} criado`)
      onClose()
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao salvar fornecedor'), 'error')
    }
  }

  return (
    <Modal
      title={forn ? `Editar Fornecedor ${forn.id}` : 'Novo Fornecedor'}
      onClose={guarda.fechar}
      onInput={guarda.marcar}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={guarda.fechar}>
            Cancelar
          </Button>
          <Button form="forn-form" type="submit" loading={salvar.isPending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="forn-form" onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">ID (código no SoulMV) *</span>
          <input
            type="number"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={id}
            disabled={!!forn}
            onChange={(e) => setId(e.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Nome *</span>
          <input
            type="text"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
          />
        </label>
        {forn?.cnpj && (
          <ContatoReceita
            cnpj={forn.cnpj}
            onEmail={(v) => {
              setEmail(v)
              guarda.marcar()
            }}
            onWhatsApp={(v) => {
              setWpp(v)
              guarda.marcar()
            }}
          />
        )}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">E-mail</span>
          <input
            type="email"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">WhatsApp</span>
          <input
            type="text"
            placeholder="Ex.: 5524999999999 (com DDI e DDD)"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={wpp}
            onChange={(e) => setWpp(e.target.value)}
          />
          {!wpp.trim() && <span className="text-xs text-slate-500">Sem número, o botão de cobrar pelo WhatsApp fica desligado.</span>}
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Nome do contato</span>
          <input
            type="text"
            placeholder="Ex.: Ana"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={contatoNome}
            onChange={(e) => setContatoNome(e.target.value)}
          />
          <span className="text-xs text-slate-500">Usado na saudação do WhatsApp: "Oii, {primeiroNome(contatoNome) || 'Ana'}, bom dia!"</span>
        </label>
      </form>
    </Modal>
  )
}
