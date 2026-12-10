import type { ReactNode } from 'react'
import { AlertTriangle, Ban, FileText, Paperclip } from 'lucide-react'
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown'
import type { MarcaCategoria, ParecerAnexo } from '@/types'

const TONE_CLASS: Record<MarcaCategoria, string> = {
  padrao: 'bg-status-blue-bg text-status-blue',
  permitidas: 'bg-status-green-bg text-status-green',
  restritas: 'bg-status-amber-bg text-status-amber',
  proibidas: 'bg-status-red-bg text-status-red',
}

const ICONE: Partial<Record<MarcaCategoria, ReactNode>> = {
  restritas: <AlertTriangle className="h-3 w-3" aria-label="Restrita" />,
  proibidas: <Ban className="h-3 w-3" aria-label="Proibida" />,
}

interface MarcasBadgeProps {
  marcas: string[]
  categoria: MarcaCategoria
  /** Anexos deste parecer (todas as categorias) — usado só pra achar os desta marca/categoria e mostrar o 📎N. */
  anexos?: ParecerAnexo[]
  onAbrirAnexo?: (anexo: ParecerAnexo) => void
}

export function MarcasBadge({ marcas, categoria, anexos = [], onAbrirAnexo }: MarcasBadgeProps) {
  if (!marcas.length) return <span className="text-xs text-slate-300">—</span>
  return (
    <div className="flex flex-wrap gap-1">
      {marcas.map((m) => {
        const anexosDaMarca = anexos.filter((a) => a.categoria === categoria && a.marca === m)

        if (anexosDaMarca.length === 1) {
          const anexo = anexosDaMarca[0]
          return (
            <button
              key={m}
              type="button"
              title={`Abrir ${anexo.nomeArquivo}`}
              onClick={() => onAbrirAnexo?.(anexo)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium underline decoration-dotted underline-offset-2 transition-colors hover:brightness-95 ${TONE_CLASS[categoria]}`}
            >
              {ICONE[categoria] ?? ''}
              {m}
              <Paperclip className="h-3 w-3" aria-label="Tem PDF" />
            </button>
          )
        }

        if (anexosDaMarca.length > 1) {
          return (
            <Dropdown
              key={m}
              trigger={
                <button
                  type="button"
                  title={`${anexosDaMarca.length} PDFs de ${m}`}
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium underline decoration-dotted underline-offset-2 transition-colors hover:brightness-95 ${TONE_CLASS[categoria]}`}
                >
                  {ICONE[categoria] ?? ''}
                  {m}
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold"><Paperclip className="h-3 w-3" aria-hidden="true" />{anexosDaMarca.length}</span>
                </button>
              }
            >
              {anexosDaMarca.map((a) => (
                <DropdownItem key={a.id} onClick={() => onAbrirAnexo?.(a)}>
                  <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" /> {a.nomeArquivo}
                </DropdownItem>
              ))}
            </Dropdown>
          )
        }

        return (
          <span key={m} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${TONE_CLASS[categoria]}`}>
            {ICONE[categoria] ?? ''}
            {m}
          </span>
        )
      })}
    </div>
  )
}
