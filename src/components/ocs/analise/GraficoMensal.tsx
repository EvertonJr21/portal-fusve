import { useLayoutEffect, useRef, useState } from 'react'

export interface PontoMensal {
  chave: string
  rotulo: string
  valor: number | null
  /** Mês com OC ainda dentro do prazo: o número pode mudar. */
  emAndamento: boolean
  /** Linhas do quadro que aparece ao passar o mouse ou focar. */
  detalhes: { rotulo: string; valor: string }[]
}

interface GraficoMensalProps {
  pontos: PontoMensal[]
  nome: string
  formatar: (v: number) => string
  /** Linha tracejada de referência. */
  referencia?: { valor: number; rotulo: string }
  /** Percentual: escala termina em 100% e não precisa começar no zero. */
  percentual?: boolean
  selecionado?: string | null
  onSelecionar?: (chave: string) => void
}

const ALTURA = 230
const M = { topo: 24, dir: 16, baixo: 28, esq: 44 }

function escala(valores: number[], percentual: boolean): { min: number; max: number; marcas: number[] } {
  if (percentual) {
    const min = Math.max(0, Math.floor((Math.min(...valores) - 0.05) * 5) / 5)
    const passo = (1 - min) / 4 >= 0.15 ? 0.2 : (1 - min) / 2 >= 0.1 ? 0.1 : 0.05
    const marcas: number[] = []
    for (let v = min; v < 1.001; v += passo) marcas.push(Math.min(1, Math.round(v * 100) / 100))
    return { min, max: 1, marcas }
  }
  const topo = Math.max(...valores, 1)
  const passo = [1, 2, 5, 10, 20, 50, 100].find((p) => topo / p <= 5) ?? 200
  const max = Math.ceil((topo * 1.05) / passo) * passo
  return { min: 0, max, marcas: Array.from({ length: max / passo + 1 }, (_, i) => i * passo) }
}

/** Linha por mês. Passar o mouse mostra os números; clicar num mês filtra a tela por ele. */
export function GraficoMensal({ pontos, nome, formatar, referencia, percentual = false, selecionado, onSelecionar }: GraficoMensalProps) {
  const caixa = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(0)
  const [ativo, setAtivo] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    setLargura(el.clientWidth)
    const obs = new ResizeObserver(() => setLargura(el.clientWidth))
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const valores = pontos.flatMap((p) => (p.valor === null ? [] : [p.valor]))
  if (!valores.length) {
    return <p className="flex items-center justify-center text-sm text-slate-500" style={{ height: ALTURA }}>Sem dados suficientes para o gráfico.</p>
  }
  const { min, max, marcas } = escala(referencia ? [...valores, referencia.valor] : valores, percentual)
  const util = Math.max(0, largura - M.esq - M.dir)
  const faixa = util / pontos.length
  const x = (i: number) => M.esq + faixa * (i + 0.5)
  const y = (v: number) => M.topo + (1 - (v - min) / (max - min)) * (ALTURA - M.topo - M.baixo)
  // Em tela estreita os nomes dos meses se atropelam: pula alguns, sempre mostrando o último.
  const cadaRotulo = Math.max(1, Math.ceil(46 / Math.max(faixa, 1)))
  const ultimo = pontos.findLastIndex((p) => p.valor !== null)
  const p = ativo !== null ? pontos[ativo] : null

  return (
    <div ref={caixa} className="relative" style={{ height: ALTURA }} onPointerLeave={() => setAtivo(null)}>
      {largura > 0 && (
        <svg width={largura} height={ALTURA} role="group" aria-label={`${nome} por mês`}>
          {marcas.map((v) => (
            <g key={v}>
              <line x1={M.esq} x2={largura - M.dir} y1={y(v)} y2={y(v)} className="stroke-slate-200" />
              <text x={M.esq - 8} y={y(v) + 4} textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
                {formatar(v)}
              </text>
            </g>
          ))}
          {pontos.map((q, i) =>
            q.chave === selecionado ? (
              <rect key={q.chave} x={x(i) - faixa / 2} y={M.topo - 8} width={faixa} height={ALTURA - M.topo - M.baixo + 8} rx={6} className="fill-grafico-azul/10" />
            ) : null,
          )}
          {ativo !== null && <line x1={x(ativo)} x2={x(ativo)} y1={M.topo} y2={ALTURA - M.baixo} className="stroke-slate-300" />}
          {referencia && (
            <g>
              <line x1={M.esq} x2={largura - M.dir} y1={y(referencia.valor)} y2={y(referencia.valor)} strokeWidth={1.5} strokeDasharray="6 4" className="stroke-slate-500" />
              <text x={M.esq + 4} y={y(referencia.valor) - 5} className="fill-slate-600 text-[11px] font-medium">
                {referencia.rotulo}
              </text>
            </g>
          )}
          {pontos.slice(1).map((q, k) => {
            const ant = pontos[k]
            if (q.valor === null || ant.valor === null) return null
            return (
              <line
                key={q.chave}
                x1={x(k)} y1={y(ant.valor)} x2={x(k + 1)} y2={y(q.valor)}
                strokeWidth={2} strokeLinecap="round" strokeDasharray={q.emAndamento ? '2 5' : undefined}
                className="stroke-grafico-azul"
              />
            )
          })}
          {pontos.map((q, i) => (
            <g
              key={q.chave}
              role={onSelecionar ? 'button' : 'img'}
              tabIndex={0}
              aria-pressed={onSelecionar ? q.chave === selecionado : undefined}
              aria-label={`${q.rotulo}: ${q.valor === null ? 'sem dados' : formatar(q.valor)}${q.emAndamento ? ', mês em andamento' : ''}`}
              className={`outline-none ${onSelecionar ? 'cursor-pointer' : ''}`}
              onPointerEnter={() => setAtivo(i)}
              onFocus={() => setAtivo(i)}
              onBlur={() => setAtivo(null)}
              onClick={() => onSelecionar?.(q.chave)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelecionar?.(q.chave)
                }
              }}
            >
              <rect x={x(i) - faixa / 2} y={0} width={faixa} height={ALTURA} fill="transparent" />
              {q.valor !== null && (
                <circle
                  cx={x(i)} cy={y(q.valor)} r={ativo === i || q.chave === selecionado ? 6 : 4.5} strokeWidth={2}
                  className={q.emAndamento ? 'fill-white stroke-grafico-azul' : 'fill-grafico-azul stroke-white'}
                />
              )}
              {((ultimo - i) % cadaRotulo === 0 || pontos.length <= 1) && (
                <text x={x(i)} y={ALTURA - 8} textAnchor="middle" className={`text-[11px] ${q.chave === selecionado ? 'fill-slate-900 font-bold' : 'fill-slate-500'}`}>
                  {q.rotulo}
                </text>
              )}
            </g>
          ))}
          {ativo === null && ultimo >= 0 && (
            <text x={x(ultimo)} y={y(pontos[ultimo].valor!) - 11} textAnchor="middle" className="pointer-events-none fill-slate-800 text-xs font-semibold tabular-nums">
              {formatar(pontos[ultimo].valor!)}
            </text>
          )}
        </svg>
      )}
      {p && ativo !== null && (
        <div
          className="pointer-events-none absolute z-10 w-44 rounded-lg border border-slate-200 bg-white p-2.5 text-xs shadow-soft-lg"
          style={{ top: 0, left: x(ativo) > largura / 2 ? x(ativo) - 176 - 12 : x(ativo) + 12 }}
        >
          <p className="font-semibold text-slate-800">
            {p.rotulo}
            {p.emAndamento && <span className="font-normal text-slate-500"> · em andamento</span>}
          </p>
          <p className="my-0.5 text-base font-bold tabular-nums text-slate-900">{p.valor === null ? 'Sem dados' : formatar(p.valor)}</p>
          <dl className="flex flex-col gap-0.5">
            {p.detalhes.map((d) => (
              <div key={d.rotulo} className="flex justify-between gap-2">
                <dt className="text-slate-500">{d.rotulo}</dt>
                <dd className="font-medium tabular-nums text-slate-700">{d.valor}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  )
}
