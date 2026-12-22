import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Variacao } from '@/utils/desempenhoAnalise'

/** "↑ 3 pontos" em verde quando melhorou, vermelho quando piorou. Nada quando não dá pra comparar. */
export function TextoVariacao({ v }: { v: Variacao | null }) {
  if (!v) return null
  const cor = v.melhorou === null ? 'text-slate-500' : v.melhorou ? 'text-status-green' : 'text-status-red'
  const Seta = v.diferenca > 0 ? ArrowUp : ArrowDown
  return (
    <span className={`flex items-center gap-0.5 text-[11px] font-semibold ${cor}`}>
      {v.diferenca !== 0 && <Seta className="h-3 w-3" aria-hidden="true" />}
      <span className="sr-only">{v.diferenca > 0 ? 'subiu ' : v.diferenca < 0 ? 'caiu ' : ''}</span>
      {v.texto}
    </span>
  )
}

interface CartaoMetricaProps {
  rotulo: string
  valor: string
  detalhe: string
  variacao: Variacao | null
  ativo: boolean
  onClick: () => void
}

/** Número principal que também escolhe o que o gráfico abaixo mostra. */
export function CartaoMetrica({ rotulo, valor, detalhe, variacao, ativo, onClick }: CartaoMetricaProps) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`flex min-w-0 flex-col items-start gap-0.5 border-b-2 px-4 py-3 text-left transition-colors ${
        ativo ? 'border-blue-700 bg-blue-50/60' : 'border-transparent hover:bg-slate-50'
      }`}
    >
      <span className={`text-xs font-medium ${ativo ? 'text-blue-700' : 'text-slate-500'}`}>{rotulo}</span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">{valor}</span>
        <TextoVariacao v={variacao} />
      </span>
      <span className="text-xs text-slate-500">{detalhe}</span>
    </button>
  )
}
