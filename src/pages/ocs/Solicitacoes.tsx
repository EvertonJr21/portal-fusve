import { Eye, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { KpiCard } from '@/components/ui/KpiCard'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Table, TableHead } from '@/components/ui/Table'
import { SolForm } from '@/components/ocs/SolForm'
import { useDesfazer } from '@/hooks/useDesfazer'
import { useHospital } from '@/hooks/useHospital'
import { useOCs } from '@/hooks/useOCs'
import { useAtualizarSituacaoSol, useExcluirSol, useSols } from '@/hooks/useSols'
import { useToast } from '@/hooks/useToast'
import type { Solicitacao } from '@/types'
import { fmt, parseDMY } from '@/utils/date'
import { statusPrazo, textoSemaforo } from '@/utils/oc'
import { textoErro } from '@/utils/erro'

const SEMAFORO_CLASS: Record<string, string> = {
  vencida: 'bg-status-red-bg text-status-red',
  urgente: 'bg-status-amber-bg text-status-amber',
  ok: 'bg-status-gray-bg text-status-gray',
  atendida: 'bg-status-green-bg text-status-green',
}

export default function Solicitacoes() {
  const { hospitalId } = useHospital()
  const { data: sols = [], isLoading } = useSols(hospitalId)
  const { data: ocs = [] } = useOCs(hospitalId)
  const atualizarSituacao = useAtualizarSituacaoSol(hospitalId)
  const excluir = useExcluirSol(hospitalId)
  const toast = useToast()
  const desfazer = useDesfazer()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [busca, setBusca] = useState(() => searchParams.get('q') ?? '')

  useEffect(() => {
    const q = searchParams.get('q')
    if (q) setBusca(q)
  }, [searchParams])
  const [situacao, setSituacao] = useState('')
  const [vinculo, setVinculo] = useState<'' | 'linked' | 'unlinked'>('')
  const [modal, setModal] = useState<'novo' | Solicitacao | null>(null)

  const ocsPorSolicitacao = (solId: number) => ocs.filter((o) => o.solicitacaoId === solId)

  const filtradas = sols.filter((s) => {
    if (situacao && s.sit !== situacao) return false
    const vinculadas = ocsPorSolicitacao(s.id).length > 0
    if (vinculo === 'linked' && !vinculadas) return false
    if (vinculo === 'unlinked' && vinculadas) return false
    if (busca) {
      const q = busca.toLowerCase()
      if (
        !s.produto.toLowerCase().includes(q) &&
        !s.motivo.toLowerCase().includes(q) &&
        !s.solicitante.toLowerCase().includes(q) &&
        !String(s.id).includes(q)
      )
        return false
    }
    return true
  })

  const abertas = sols.filter((s) => s.sit === 'Aberta').length
  const vencidas = sols.filter((s) => statusPrazo(parseDMY(s.data), s.sit) === 'vencida').length
  const comOC = sols.filter((s) => ocsPorSolicitacao(s.id).length > 0).length

  const handleSituacao = async (id: number, sit: string) => {
    try {
      await atualizarSituacao.mutateAsync({ id, sit })
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao atualizar situação'), 'error')
    }
  }

  const handleExcluir = async (s: Solicitacao) => {
    try {
      await excluir.mutateAsync(s.id)
      desfazer(`Solicitação ${s.id} excluída`, 'sols', s.id, ['sols', hospitalId])
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao excluir solicitação'), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Solicitações</h1>
          <p className="text-sm text-slate-500">Solicitações internas pendentes</p>
        </div>
        <Button onClick={() => setModal('novo')}>+ Nova Solicitação</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Total" value={sols.length} tone="blue" />
        <KpiCard label="Abertas" value={abertas} tone="amber" />
        <KpiCard label="Vencidas" value={vencidas} tone="red" />
        <KpiCard label="Com OC" value={comOC} sub="vinculadas" tone="green" />
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          aria-label="Situação"
          value={situacao}
          onChange={(e) => setSituacao(e.target.value)}
        >
          <option value="">Todas as situações</option>
          <option value="Aberta">Aberta</option>
          <option value="Parcialmente Atendida">Parcialmente Atendida</option>
          <option value="Fechada">Fechada</option>
          <option value="Cancelada">Cancelada</option>
        </select>
        <select
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          aria-label="Vínculo com OC"
          value={vinculo}
          onChange={(e) => setVinculo(e.target.value as typeof vinculo)}
        >
          <option value="">Todos os vínculos</option>
          <option value="linked">Com OC</option>
          <option value="unlinked">Sem OC</option>
        </select>
        <input
          type="text"
          placeholder="Buscar produto, motivo, solicitante ou nº..."
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {isLoading ? (
        <SkeletonRows colunas={8} />
      ) : (
        <Table>
          <TableHead>
            <tr>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Nº</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Data</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Motivo / Produto</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Solicitante</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Qtd</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Situação</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Prazo</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">OCs</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Ações</th>
            </tr>
          </TableHead>
          <tbody>
            {filtradas.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sm text-slate-500">
                  Nenhuma solicitação encontrada.
                </td>
              </tr>
            )}
            {filtradas.map((s) => {
              const dp = parseDMY(s.data)
              const st = statusPrazo(dp, s.sit)
              const vinculadas = ocsPorSolicitacao(s.id)
              return (
                <tr
                  key={s.id}
                  onClick={(e) => {
                    // Clique na linha abre a página da solicitação; campos, botões e links seguem com a própria ação.
                    if ((e.target as HTMLElement).closest('button, a, select, input')) return
                    navigate(`/ocs/solicitacoes/${s.id}`)
                  }}
                  className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="px-3 py-2 font-mono text-xs">
                    <Link to={`/ocs/solicitacoes/${s.id}`} className="font-semibold text-blue-700 hover:underline">
                      {s.id}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-xs">{fmt(dp)}</td>
                  <td className="px-3 py-2 text-xs">
                    <div className="font-medium text-slate-800">{s.motivo || '—'}</div>
                    <div className="max-w-xs truncate text-[11px] text-slate-500" title={s.produto}>
                      {s.produto}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs">{s.solicitante || '—'}</td>
                  <td className="px-3 py-2 text-xs">{s.qtd}</td>
                  <td className="px-3 py-2 text-xs">
                    <select
                      className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs"
                      aria-label={`Situação da solicitação ${s.id}`}
                      value={s.sit}
                      onChange={(e) => handleSituacao(s.id, e.target.value)}
                    >
                      <option value="Aberta">Aberta</option>
                      <option value="Parcialmente Atendida">Parcialmente Atendida</option>
                      <option value="Fechada">Fechada</option>
                      <option value="Cancelada">Cancelada</option>
                    </select>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SEMAFORO_CLASS[st]}`}>
                      {textoSemaforo(dp, s.sit)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {vinculadas.length ? (
                      <div className="flex flex-wrap gap-1">
                        {vinculadas.map((o) => (
                          <Link
                            key={o.id}
                            to={`/ocs/ordens/${o.id}`}
                            title={`${o.fornecedorNome} · ${o.sit}`}
                            className="rounded-full bg-status-blue-bg px-1.5 py-0.5 text-[11px] font-semibold text-status-blue hover:underline"
                          >
                            {o.id}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        title="Abrir solicitação"
                        onClick={() => navigate(`/ocs/solicitacoes/${s.id}`)}
                        className="rounded border border-slate-200 px-1.5 py-1 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Editar"
                        onClick={() => setModal(s)}
                        className="rounded border border-slate-200 px-1.5 py-1 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Excluir"
                        onClick={() => handleExcluir(s)}
                        className="rounded border border-slate-200 px-1.5 py-1 text-status-red hover:bg-status-red-bg"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}

      {modal && <SolForm sol={modal === 'novo' ? null : modal} hospitalId={hospitalId} onClose={() => setModal(null)} />}
    </div>
  )
}
