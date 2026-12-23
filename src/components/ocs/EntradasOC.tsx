import { Secao } from '@/components/ui/Detalhe'
import { useEntradasOC } from '@/hooks/useEntradasOC'
import type { AvaliacaoOC } from '@/utils/kpis'
import { diasEntre, parseDMY } from '@/utils/date'
import { textoErro } from '@/utils/erro'
import { contar } from '@/utils/texto'

/** Cada recebimento da OC no MV, com o prazo dele. Sem entrada registrada, não aparece. */
export function EntradasOC({ avaliacao }: { avaliacao: AvaliacaoOC }) {
  const { data: entradas = [], error } = useEntradasOC(avaliacao.oc.id)
  if (error) return <p className="text-sm text-status-red">Não foi possível carregar as entradas. ({textoErro(error)})</p>
  if (!entradas.length) return null
  const semData = entradas.some((e) => !e.data)

  return (
    <Secao titulo={`Entradas no MV (${entradas.length})`}>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th scope="col" className="pb-2 pr-3 font-medium">Entrada</th>
            <th scope="col" className="pb-2 pr-3 font-medium">Data</th>
            <th scope="col" className="pb-2 pr-3 font-medium">Depois da OC</th>
            <th scope="col" className="pb-2 text-right font-medium">Prazo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {entradas.map((e) => {
            const data = parseDMY(e.data)
            const dias = data && avaliacao.dataOC ? diasEntre(avaliacao.dataOC, data) : null
            const atraso = data && avaliacao.dataPrometida ? diasEntre(avaliacao.dataPrometida, data) : null
            return (
              <tr key={e.numero}>
                <td className="py-2 pr-3 font-medium text-slate-800">{e.numero}</td>
                <td className="py-2 pr-3 text-slate-700">{e.data ?? 'não guardada'}</td>
                <td className="py-2 pr-3 text-slate-700">{dias === null ? '—' : contar(dias, 'dia')}</td>
                <td className={`py-2 text-right ${atraso === null ? 'text-slate-500' : atraso > 0 ? 'text-status-red' : 'text-status-green'}`}>
                  {atraso === null ? '—' : atraso > 0 ? `${contar(atraso, 'dia')} depois` : 'no prazo'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {semData && (
        <p className="mt-3 max-w-xl text-xs text-slate-500">
          Antes o portal guardava só a data da última entrada. Importe de novo o Acompanhamento de Compras
          {avaliacao.oc.solicitacaoId ? ` da solicitação ${avaliacao.oc.solicitacaoId}` : ' desta OC'} para completar as outras.
        </p>
      )}
    </Secao>
  )
}
