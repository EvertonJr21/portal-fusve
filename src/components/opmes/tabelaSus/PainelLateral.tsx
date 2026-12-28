import { ArrowLeft, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface PainelLateralProps {
  /** Muda a cada item aberto: volta a rolagem para o começo. */
  chave: string
  larga: boolean
  rotulo: string
  onFechar: () => void
  children: ReactNode
}

/** Detalhes ao lado da lista; em tela estreita, por cima de tudo, com botão de voltar. */
export function PainelLateral({ chave, larga, rotulo, onFechar, children }: PainelLateralProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.scrollTo(0, 0)
    if (!larga) ref.current?.focus()
  }, [chave, larga])

  useEffect(() => {
    if (larga) return
    const rolagem = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = rolagem
    }
  }, [larga])

  if (larga)
    return (
      <aside ref={ref} aria-label={rotulo} className="relative max-h-[calc(100svh-6rem)] overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-5 shadow-soft-sm">
        <button type="button" onClick={onFechar} aria-label="Fechar detalhes" className="absolute right-3 top-3 rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        {children}
      </aside>
    )
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={rotulo}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') return onFechar()
        if (e.key !== 'Tab') return
        // O foco não pode sair para a lista escondida atrás.
        const focaveis = [...e.currentTarget.querySelectorAll<HTMLElement>('button, summary, a[href]')].filter((x) => x.offsetParent !== null)
        const ponta = e.shiftKey ? focaveis[0] : focaveis[focaveis.length - 1]
        if (document.activeElement === ponta) {
          e.preventDefault()
          focaveis[e.shiftKey ? focaveis.length - 1 : 0].focus()
        }
      }}
      className="fixed inset-0 z-40 overflow-y-auto bg-white px-4 pb-8 outline-none"
    >
      <div className="sticky top-0 z-10 -mx-4 border-b border-slate-200 bg-white px-2 py-1.5">
        <button type="button" onClick={onFechar} className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Voltar à lista
        </button>
      </div>
      <div className="mx-auto max-w-2xl pt-4">{children}</div>
    </div>,
    document.body,
  )
}
