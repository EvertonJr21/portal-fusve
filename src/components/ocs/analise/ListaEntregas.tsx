import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Pagination } from '@/components/ui/Pagination'
import { Table, TableHead } from '@/components/ui/Table'
import { fmt } from '@/utils/date'
import { filtrarLista, ordenarLista, type OrdemLista, type SituacaoLista } from '@/utils/desempenhoAnalise'
import { formatarDias, type AvaliacaoOC } from '@/utils/kpis'
import { contar } from '@/utils/texto'

const POR_PAGINA = 10
const TH = 'px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500'

const SITUACOES: { valor: SituacaoLista; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'atrasada', rotulo: 'Com atraso' },
  { valor: 'aberta_vencida', rotulo: 'Abertas vencidas' },
  { valor: 'fracionada', rotulo: 'Fracionadas' },
  { valor: 'no_prazo', rotulo: 'No prazo' },
]

function Resultado({ a }: { a: AvaliacaoOC }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {a.status === 'no_prazo' ? (
        <Badge tone="blue">No prazo</Badge>
      ) : (
        <Badge tone="red">
          {a.status === 'aberta_vencida' ? 'Aberta, ' : ''}
          {contar(a.diasAtraso, 'dia')} de atraso
        </Badge>
      )}
      {a.dataEntrega && a.inFull === false && <Badge tone="amber">Fracionada</Badge>}
    </span>
  )
}

/** As OCs por trás dos números do recorte. Quem usa troca a `key` quando o recorte muda, pra voltar à página 1. */
export function ListaEntregas({ avaliacoes }: { avaliacoes: AvaliacaoOC[] }) {
  const navigate = useNavigate()
  const [situacao, setSituacao] = useState<SituacaoLista>('todas')
  const [ordem, setOrdem] = useState<OrdemLista>('atraso')
  const [pagina, setPagina] = useState(0)
  const lista = useMemo(() => ordenarLista(filtrarLista(avaliacoes, situacao), ordem), [avaliacoes, situacao, ordem])
  const visiveis = lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Situação da entrega">
          {SITUACOES.map((s) => {
            const n = filtrarLista(avaliacoes, s.valor).length
            return (
              <button
                key={s.valor}
                type="button"
                aria-pressed={situacao === s.valor}
                onClick={() => {
                  setSituacao(s.valor)
                  setPagina(0)
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  situacao === s.valor ? 'border-blue-700 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {s.rotulo} <span className="tabular-nums">{n}</span>
              </button>
            )
          })}
        </div>
        <select
          aria-label="Ordenar por"
          className="rounded-md border border-slate-300 px-2 py-1.5 text-xs"
          value={ordem}
          onChange={(e) => {
            setOrdem(e.target.value as OrdemLista)
            setPagina(0)
          }}
        >
          <option value="atraso">Maior atraso primeiro</option>
          <option value="tempo">Mais demoradas primeiro</option>
          <option value="recente">Mais recentes primeiro</option>
        </select>
      </div>

      {lista.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Nenhuma OC nessa situação.</p>
      ) : (
        <>
          <div className="hidden lg:block">
            <Table className="table-fixed">
              <TableHead>
                <tr>
                  <th className={`${TH} w-20`}>OC</th>
                  <th className={TH}>Fornecedor</th>
                  <th className={`${TH} w-28`}>Data da OC</th>
                  <th className={`${TH} w-28`}>Prometida</th>
                  <th className={`${TH} w-32`}>Entrada</th>
                  <th className={`${TH} w-20`}>Tempo</th>
                  <th className={`${TH} w-60`}>Resultado</th>
                </tr>
              </TableHead>
              <tbody>
                {visiveis.map((a) => (
                  <tr key={a.oc.id} onClick={() => navigate(`/ocs/ordens/${a.oc.id}`)} className="cursor-pointer border-t border-slate-100 text-xs hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <Link to={`/ocs/ordens/${a.oc.id}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-blue-700 hover:underline">
                        {a.oc.id}
                      </Link>
                    </td>
                    <td className="truncate px-3 py-2 text-slate-700" title={a.oc.fornecedorNome}>{a.oc.fornecedorNome}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{fmt(a.dataOC)}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{fmt(a.dataPrometida)}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">
                      {a.dataEntrega ? fmt(a.dataEntrega) : 'não chegou'}
                      {a.dataEntrega && !a.confirmada && <span className="block text-[11px] text-slate-500">estimada</span>}
                    </td>
                    <td className="px-3 py-2 font-semibold tabular-nums text-slate-800">{formatarDias(a.leadTimeDias)}</td>
                    <td className="px-3 py-2"><Resultado a={a} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className="flex flex-col divide-y divide-slate-100 lg:hidden">
            {visiveis.map((a) => (
              <li key={a.oc.id}>
                <Link to={`/ocs/ordens/${a.oc.id}`} className="flex flex-col gap-1 py-2.5">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="font-mono text-sm font-semibold text-blue-700">{a.oc.id}</span>
                    <span className="min-w-0 truncate text-xs text-slate-600">{a.oc.fornecedorNome}</span>
                  </span>
                  <span className="text-xs tabular-nums text-slate-500">
                    {fmt(a.dataOC)} até {a.dataEntrega ? `${fmt(a.dataEntrega)} (${contar(a.leadTimeDias ?? 0, 'dia')}${a.confirmada ? '' : ', data estimada'})` : 'hoje, não chegou'}
                  </span>
                  <Resultado a={a} />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination page={pagina} pageSize={POR_PAGINA} totalItems={lista.length} onPageChange={setPagina} />
        </>
      )}
    </div>
  )
}
