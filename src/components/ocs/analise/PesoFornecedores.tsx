import type { PesoFornecedor } from '@/utils/desempenhoAnalise'
import { contar } from '@/utils/texto'

interface PesoFornecedoresProps {
  pesos: PesoFornecedor[]
  selecionado: number | null
  onSelecionar: (id: number) => void
}

const LIMITE = 8

/** Fornecedores que mais somam atrasos e entregas fracionadas. Clicar filtra a tela por ele. */
export function PesoFornecedores({ pesos, selecionado, onSelecionar }: PesoFornecedoresProps) {
  if (!pesos.length) return <p className="py-8 text-center text-sm text-slate-500">Nenhum atraso nem entrega fracionada neste recorte.</p>
  const max = pesos[0].falhas
  return (
    <ul className="flex flex-col">
      {pesos.slice(0, LIMITE).map((p) => (
        <li key={p.fornecedorId}>
          <button
            type="button"
            aria-pressed={selecionado === p.fornecedorId}
            onClick={() => onSelecionar(p.fornecedorId)}
            title={`${p.fornecedorNome}: ${contar(p.atrasos, 'atraso')} e ${contar(p.fracionadas, 'entrega fracionada')} em ${contar(p.avaliadas, 'OC')}`}
            className={`grid w-full grid-cols-[minmax(0,1fr)_3.75rem] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_3.75rem] rounded-md px-2 py-1.5 text-left ${
              selecionado === p.fornecedorId ? 'bg-grafico-azul/10' : 'hover:bg-slate-50'
            }`}
          >
            <span className="col-span-2 truncate text-xs sm:col-span-1 font-medium text-slate-700">{p.fornecedorNome}</span>
            <span className="flex h-3.5 gap-0.5" aria-hidden="true">
              {p.atrasos > 0 && (
                <span className={`bg-grafico-vermelho ${p.fracionadas ? '' : 'rounded-r'}`} style={{ width: `${(p.atrasos / max) * 100}%` }} />
              )}
              {p.fracionadas > 0 && <span className="rounded-r bg-grafico-dourado" style={{ width: `${(p.fracionadas / max) * 100}%` }} />}
            </span>
            <span className="text-right text-xs tabular-nums text-slate-500">
              <b className="text-slate-800">{p.falhas}</b> de {p.avaliadas}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
