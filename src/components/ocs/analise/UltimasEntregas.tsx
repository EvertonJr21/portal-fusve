import { fmt } from '@/utils/date'
import { ultimasEntregas } from '@/utils/desempenhoAnalise'
import type { AvaliacaoOC } from '@/utils/kpis'
import { contar } from '@/utils/texto'

/** Sequência das últimas entregas: traço baixo azul = no prazo, traço alto vermelho = atraso (altura também diferencia, não só a cor). */
export function UltimasEntregas({ avaliacoes, n = 10 }: { avaliacoes: AvaliacaoOC[]; n?: number }) {
  const lista = ultimasEntregas(avaliacoes, n)
  if (!lista.length) return <span className="text-xs text-slate-500">nenhuma</span>
  const atrasos = lista.filter((a) => a.status === 'atrasada').length
  return (
    <span
      role="img"
      aria-label={`Últimas ${lista.length}: ${contar(atrasos, 'atraso')}`}
      className="inline-flex h-5 items-end gap-0.5 align-middle"
    >
      {lista.map((a) => (
        <span
          key={a.oc.id}
          title={`OC ${a.oc.id}, entrada ${fmt(a.dataEntrega)}: ${a.diasAtraso ? `${contar(a.diasAtraso, 'dia')} de atraso` : 'no prazo'}`}
          className={`w-1.5 rounded-sm ${a.status === 'atrasada' ? 'h-5 bg-grafico-vermelho' : 'h-2.5 bg-grafico-azul'}`}
        />
      ))}
    </span>
  )
}
