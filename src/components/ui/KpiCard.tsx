type KpiTone = 'blue' | 'red' | 'amber' | 'green' | 'gray'

/**
 * Cartão de número (item 123): mesmo desenho limpo do Relatório gerencial — rótulo pequeno,
 * número grande em fonte normal com algarismos alinhados. A cor fica num ponto ao lado do rótulo
 * e só pinta o número quando é alerta (vermelho/âmbar) ou resultado bom (verde).
 */
const DOT_CLASS: Record<KpiTone, string> = {
  blue: 'bg-status-blue',
  red: 'bg-status-red',
  amber: 'bg-status-amber',
  green: 'bg-status-green',
  gray: 'bg-slate-300',
}

const VALUE_CLASS: Record<KpiTone, string> = {
  blue: 'text-slate-900',
  red: 'text-status-red',
  amber: 'text-status-amber',
  green: 'text-status-green',
  gray: 'text-slate-900',
}

interface KpiCardProps {
  label: string
  value: number | string
  sub?: string
  tone?: KpiTone
  active?: boolean
  onClick?: () => void
  /** Dentro de outro cartão: fundo cinza-claro sem borda, pra não virar cartão dentro de cartão. */
  embutido?: boolean
}

export function KpiCard({ label, value, sub, tone = 'gray', active, onClick, embutido }: KpiCardProps) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={onClick ? !!active : undefined}
      className={`flex flex-col gap-1 border p-4 text-left transition-[border-color,box-shadow] duration-150 ${
        embutido ? 'rounded-lg bg-slate-50' : 'rounded-xl bg-white'
      } ${active ? 'border-blue-300 ring-2 ring-blue-500/20' : embutido ? 'border-transparent' : 'border-slate-200'} ${onClick ? 'cursor-pointer hover:border-slate-300 hover:shadow-soft-md' : ''}`}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASS[tone]}`} aria-hidden="true" />
        {label}
      </span>
      <span className={`text-2xl font-bold tracking-tight tabular-nums ${VALUE_CLASS[tone]}`}>{value}</span>
      {sub && <span className="text-xs text-slate-500">{sub}</span>}
    </Tag>
  )
}
