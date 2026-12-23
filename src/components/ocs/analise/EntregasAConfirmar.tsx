import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { GrupoAConfirmar } from '@/utils/kpis'
import { contar } from '@/utils/texto'

export function EntregasAConfirmar({ grupos }: { grupos: GrupoAConfirmar[] }) {
  const [aberto, setAberto] = useState(false)
  const total = grupos.reduce((n, g) => n + g.avaliacoes.length, 0)
  const comSol = grupos.filter((g) => g.solicitacaoId !== null)
  return (
    <div className="rounded-xl border border-status-amber/40 bg-status-amber-bg/40 p-4">
      <button type="button" onClick={() => setAberto((v) => !v)} className="w-full text-left">
        <h2 className="text-sm font-semibold text-status-amber">
          <AlertTriangle className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden="true" />
          Entregas a confirmar: {contar(total, 'OC')} em {contar(comSol.length, 'solicitação')}{' '}
          {aberto ? <ChevronUp className="inline h-4 w-4 align-[-3px]" aria-hidden="true" /> : <ChevronDown className="inline h-4 w-4 align-[-3px]" aria-hidden="true" />}
        </h2>
        <p className="max-w-3xl text-xs text-slate-600">
          OCs atendidas com data estimada (dia em que o relatório de OCs foi importado) ou sem data. Exporte do MV o
          Acompanhamento de Compras dessas solicitações e importe em{' '}
          <Link to="/ocs/importar" className="font-medium text-blue-700 hover:underline" onClick={(e) => e.stopPropagation()}>
            Importar
          </Link>{' '}
          — dá pra subir vários arquivos de uma vez. As que cobrem mais OCs estão no topo. OC sem data fica fora dos
          números acima; com data estimada, só entra se "Só datas reais do MV" estiver desmarcado.
        </p>
      </button>
      {aberto && (
        <div className="mt-3 max-h-96 overflow-y-auto rounded-md bg-white">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-3 py-1.5 text-left">Solicitação</th>
                <th className="px-3 py-1.5 text-left">OCs</th>
                <th className="px-3 py-1.5 text-left">OC · fornecedor · data registrada</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <tr key={g.solicitacaoId ?? 'sem'} className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap px-3 py-1.5 font-mono font-semibold">
                    {g.solicitacaoId ?? <span className="font-sans font-normal text-slate-500">Sem vínculo</span>}
                  </td>
                  <td className="px-3 py-1.5">{g.avaliacoes.length}</td>
                  <td className="px-3 py-1.5">
                    <ul className="flex flex-col gap-0.5">
                      {g.avaliacoes.map((a) => (
                        <li key={a.oc.id}>
                          <Link to={`/ocs/ordens/${a.oc.id}`} className="font-mono hover:text-blue-700 hover:underline">
                            {a.oc.id}
                          </Link>
                          <span className="text-slate-500"> · {a.oc.fornecedorNome} · </span>
                          {a.oc.dataEntregaReal ? (
                            <span className="text-status-amber">{a.oc.dataEntregaReal} (estimada)</span>
                          ) : (
                            <span className="text-status-red">sem data</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {grupos.some((g) => g.solicitacaoId === null) && (
            <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500">
              "Sem vínculo": a OC ainda não está ligada a uma solicitação. Ao importar o Acompanhamento da solicitação dela, o
              vínculo e a data entram juntos — confira o nº da solicitação na própria OC no MV.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
