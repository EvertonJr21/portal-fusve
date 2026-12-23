import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { useAplicarAlteracoesSus, useBuscarAlteracoesSus, useCompetenciaDisponivel } from '@/hooks/useTabelaSus'
import { useToast } from '@/hooks/useToast'
import { textoErro } from '@/utils/erro'
import { formatarCodigoSus, formatarReais, montarPreviaSus, proximaCompetencia, rotuloCompetencia, type AlteracoesSus, type ItemSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

interface AtualizarTabelaSusProps {
  itens: ItemSus[]
  /** Competência que está no portal (AAAAMM). */
  atual: string
}

/** Só para admin: avisa quando sai um mês novo e mostra o que muda antes de gravar. */
export function AtualizarTabelaSus({ itens, atual }: AtualizarTabelaSusProps) {
  const { data: disponivel, isLoading, error } = useCompetenciaDisponivel(true)
  const buscar = useBuscarAlteracoesSus()
  const aplicar = useAplicarAlteracoesSus()
  const toast = useToast()
  const [alteracoes, setAlteracoes] = useState<AlteracoesSus | null>(null)

  if (isLoading) return <p className="text-xs text-slate-500">Verificando se há um mês mais novo…</p>
  if (error) return <p className="max-w-xl text-xs text-status-red">Não foi possível verificar se há um mês mais novo: {error.message}</p>
  if (!disponivel || disponivel <= atual) return <p className="text-xs text-slate-500">É a tabela mais recente publicada.</p>

  const proxima = proximaCompetencia(atual)
  const abrir = async () => {
    try {
      setAlteracoes(await buscar.mutateAsync(proxima))
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao buscar as alterações'), 'error')
    }
  }
  const confirmar = async () => {
    if (!alteracoes) return
    try {
      await aplicar.mutateAsync(alteracoes)
      toast.show(`Tabela SUS atualizada para ${rotuloCompetencia(alteracoes.competencia)}`)
      setAlteracoes(null)
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao atualizar a tabela'), 'error')
    }
  }
  const previa = alteracoes && montarPreviaSus(itens, alteracoes)
  const vazia = previa && !previa.alterados.length && !previa.novos.length && !previa.removidos.length

  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-xs text-slate-500">Já saiu a tabela de {rotuloCompetencia(disponivel)}.</p>
      <Button onClick={abrir} loading={buscar.isPending}>
        {!buscar.isPending && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
        Atualizar para {rotuloCompetencia(proxima)}
      </Button>
      {alteracoes && previa && (
        <Modal
          title={`O que muda em ${rotuloCompetencia(alteracoes.competencia)}`}
          size="lg"
          onClose={() => setAlteracoes(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setAlteracoes(null)}>Cancelar</Button>
              <Button onClick={confirmar} loading={aplicar.isPending} disabled={previa.problemas.length > 0}>Confirmar atualização</Button>
            </>
          }
        >
          <div className="flex flex-col gap-4 text-sm text-slate-700">
            <p className="text-slate-500">Nada foi gravado ainda.</p>
            {previa.problemas.length > 0 && (
              <div role="alert" className="rounded-lg bg-status-red-bg p-3 text-status-red">
                <p className="font-medium">A nossa tabela não bate com a da API. Por segurança, a atualização está bloqueada.</p>
                <ul className="mt-1 list-disc pl-5 text-xs">{previa.problemas.slice(0, 10).map((p) => <li key={p}>{p}</li>)}</ul>
              </div>
            )}
            {vazia && <p>Nenhum item de OPME mudou neste mês. Confirmar só avança a competência da tabela.</p>}
            <Lista
              titulo={contar(previa.alterados.length, 'valor alterado')}
              itens={previa.alterados.map((x) => ({ ...x, direita: `${formatarReais(x.anterior)} → ${formatarReais(x.valor)}` }))}
            />
            <Lista titulo={contar(previa.novos.length, 'item novo', 'itens novos')} itens={previa.novos.map((x) => ({ ...x, direita: formatarReais(x.valor) }))} />
            <Lista titulo={contar(previa.removidos.length, 'item removido pelo SUS', 'itens removidos pelo SUS')} itens={previa.removidos.map((x) => ({ ...x, direita: '' }))} />
            {alteracoes.uso.usadas !== null && alteracoes.uso.limite !== null && (
              <p className="text-xs text-slate-500">Consultas usadas na API neste mês: {alteracoes.uso.usadas} de {alteracoes.uso.limite}.</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

function Lista({ titulo, itens }: { titulo: string; itens: { codigo: string; nome: string; direita: string }[] }) {
  if (!itens.length) return null
  return (
    <section>
      <h3 className="text-sm font-semibold text-slate-800">{titulo}</h3>
      <ul className="mt-1 divide-y divide-slate-100">
        {itens.map((i) => (
          <li key={i.codigo} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1.5 text-xs">
            <span className="min-w-0 break-words"><span className="tabular-nums text-slate-500">{formatarCodigoSus(i.codigo)}</span> {i.nome}</span>
            <span className="font-medium tabular-nums">{i.direita}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
