import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ReactNode, TableHTMLAttributes, ThHTMLAttributes } from 'react'

/** Sem `className`, a tabela cresce com o conteúdo (min-w-max) e rola na horizontal; com `className` (ex.: "table-fixed"), quem chama define o encaixe. */
export function Table({ className, ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-soft-sm">
      <table className={`w-full border-collapse text-sm ${className ?? 'min-w-max'}`} {...props} />
    </div>
  )
}

export function TableHead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm">{children}</thead>
}

export type SortDir = 1 | -1

interface SortableThProps<K extends string>
  extends Omit<ThHTMLAttributes<HTMLTableCellElement>, 'dir'> {
  sortKey?: K
  activeKey?: K | null
  sortDir?: SortDir
  onSort?: (key: K) => void
  children: ReactNode
}

export function SortableTh<K extends string>({
  sortKey,
  activeKey,
  sortDir,
  onSort,
  children,
  className = '',
  ...rest
}: SortableThProps<K>) {
  const sortable = sortKey && onSort
  const active = sortable && activeKey === sortKey
  const Seta = !sortable ? null : active ? (sortDir === 1 ? ArrowUp : ArrowDown) : ArrowUpDown

  return (
    <th
      className={`px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500 ${
        sortable ? 'cursor-pointer select-none hover:text-slate-700' : ''
      } ${active ? 'text-blue-700' : ''} ${className}`}
      onClick={sortable ? () => onSort(sortKey) : undefined}
      {...rest}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {Seta && <Seta className={`h-3 w-3 transition-opacity ${active ? 'opacity-100' : 'opacity-35'}`} aria-hidden="true" />}
      </span>
    </th>
  )
}
