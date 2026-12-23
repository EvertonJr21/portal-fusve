import { X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'xl'
  /** Formulários longos passam `false`: um clique perdido fora do modal não pode descartar o que foi digitado. */
  closeOnBackdrop?: boolean
  /** Disparado ao digitar/escolher em qualquer campo do modal — usado por `useGuardaSaida`. */
  onInput?: () => void
}

const SIZE_CLASS: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export function Modal({ title, onClose, children, footer, size = 'md', closeOnBackdrop = true, onInput }: ModalProps) {
  // Só fecha se o clique COMEÇOU no fundo — apertar dentro de um campo e soltar fora
  // (ex.: arrastando pra selecionar texto) também dispara `click` no fundo.
  const pressionouNoFundo = useRef(false)
  return (
    <div
      data-modal-aberto
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] animate-fade-in"
      onMouseDown={(e) => {
        pressionouNoFundo.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (closeOnBackdrop && pressionouNoFundo.current && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onInput={onInput}
        className={`flex max-h-[90vh] w-full ${SIZE_CLASS[size]} flex-col rounded-xl bg-white shadow-soft-lg animate-scale-in`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  )
}
