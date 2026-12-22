import type { distribuicaoTempo } from '@/utils/desempenhoAnalise'
import { contar } from '@/utils/texto'

interface DistribuicaoTempoProps {
  faixas: ReturnType<typeof distribuicaoTempo>
  selecionada: string | null
  onSelecionar: (id: string) => void
}

const ALTURA = 150

export function Legenda({ itens }: { itens: { cor: string; rotulo: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {itens.map((i) => (
        <li key={i.rotulo} className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-sm ${i.cor}`} aria-hidden="true" />
          {i.rotulo}
        </li>
      ))}
    </ul>
  )
}

/** Em quantos dias as OCs chegam. Clicar numa coluna lista as OCs daquela faixa. */
export function DistribuicaoTempo({ faixas, selecionada, onSelecionar }: DistribuicaoTempoProps) {
  const max = Math.max(...faixas.map((f) => f.total), 1)
  const total = faixas.reduce((n, f) => n + f.total, 0)
  return (
    <div>
      <div className="flex items-end border-b border-slate-200" style={{ height: ALTURA + 24 }}>
        {faixas.map((f) => {
          const h = (n: number) => (n ? Math.max(3, (n / max) * ALTURA) : 0)
          const descricao = `${f.rotulo} dias: ${contar(f.total, 'OC')} (${total ? Math.round((f.total / total) * 100) : 0}%), ${f.noPrazo} no prazo e ${f.atrasadas} com atraso`
          return (
            <button
              key={f.id}
              type="button"
              disabled={!f.total}
              aria-pressed={selecionada === f.id}
              aria-label={descricao}
              title={descricao}
              onClick={() => onSelecionar(f.id)}
              className={`group flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-t-md ${
                selecionada === f.id ? 'bg-grafico-azul/10' : f.total ? 'hover:bg-slate-50' : ''
              } ${selecionada && selecionada !== f.id ? 'opacity-45' : ''}`}
            >
              <span className="mb-1 text-xs font-semibold tabular-nums text-slate-700">{f.total || ''}</span>
              {f.atrasadas > 0 && <span className="w-6 rounded-t bg-grafico-vermelho" style={{ height: h(f.atrasadas) }} />}
              {f.noPrazo > 0 && (
                <span className={`w-6 bg-grafico-azul ${f.atrasadas ? 'mt-0.5' : 'rounded-t'}`} style={{ height: h(f.noPrazo) }} />
              )}
            </button>
          )
        })}
      </div>
      <div className="flex" aria-hidden="true">
        {faixas.map((f) => (
          <span key={f.id} className="min-w-0 flex-1 pt-1.5 text-center text-[11px] tabular-nums text-slate-500">
            {f.rotulo}
          </span>
        ))}
      </div>
      <p className="mt-1 text-center text-[11px] text-slate-500">dias entre a OC e a entrada</p>
    </div>
  )
}
