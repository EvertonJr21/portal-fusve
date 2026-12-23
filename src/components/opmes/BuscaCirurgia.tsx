import { X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { buscarCirurgias, type CirurgiaSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

const LIMITE = 30

interface BuscaCirurgiaProps {
  cirurgias: CirurgiaSus[]
  /** Tipo escolhido no filtro ao lado (6 dígitos); vazio = todos. */
  tipo: string
  escolhida: CirurgiaSus | undefined
  onEscolher: (c: CirurgiaSus | undefined) => void
}

/** Escolhe uma cirurgia pelo nome ou código, com setas, Enter e Esc. */
export function BuscaCirurgia({ cirurgias, tipo, escolhida, onEscolher }: BuscaCirurgiaProps) {
  const [texto, setTexto] = useState('')
  const [aberta, setAberta] = useState(false)
  const [indice, setIndice] = useState(0)
  const id = useId()
  const lista = useRef<HTMLUListElement>(null)
  const achadas = aberta ? buscarCirurgias(cirurgias, texto, tipo) : []
  const visiveis = achadas.slice(0, LIMITE)

  const escolher = (c: CirurgiaSus | undefined) => {
    onEscolher(c)
    setTexto('')
    setAberta(false)
    setIndice(0)
  }
  const mover = (n: number) => {
    const novo = Math.max(0, Math.min(visiveis.length - 1, n))
    setIndice(novo)
    lista.current?.children[novo]?.scrollIntoView({ block: 'nearest' })
  }

  if (escolhida) {
    return (
      <div className="flex w-full min-w-0 items-center gap-2 rounded-md border border-blue-300 bg-status-blue-bg px-2 py-1.5 text-sm text-slate-800 sm:w-96">
        <span className="min-w-0 flex-1 truncate" title={escolhida.nome}>{escolhida.nome}</span>
        <button type="button" aria-label="Tirar a cirurgia do filtro" onClick={() => escolher(undefined)} className="shrink-0 rounded p-0.5 text-slate-600 hover:bg-white">
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    )
  }
  return (
    <div className="relative w-full sm:w-96">
      <input
        type="text"
        role="combobox"
        aria-label="Cirurgia"
        aria-expanded={aberta}
        aria-controls={id}
        aria-activedescendant={aberta && visiveis[indice] ? `${id}-${visiveis[indice].codigo}` : undefined}
        autoComplete="off"
        placeholder="Cirurgia, ex.: angioplastia"
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        value={texto}
        onFocus={() => setAberta(true)}
        onBlur={() => setAberta(false)}
        onChange={(e) => {
          setTexto(e.target.value)
          setAberta(true)
          setIndice(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAberta(true); mover(indice + 1) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); mover(indice - 1) }
          else if (e.key === 'Enter' && visiveis[indice]) { e.preventDefault(); escolher(visiveis[indice]) }
          else if (e.key === 'Escape') setAberta(false)
        }}
      />
      {aberta && (
        <div className="absolute inset-x-0 z-30 mt-1 rounded-lg border border-slate-200 bg-white shadow-soft-lg">
          <ul ref={lista} id={id} role="listbox" aria-label="Cirurgias" className="max-h-72 overflow-y-auto py-1">
            {visiveis.map((c, i) => (
              <li
                key={c.codigo}
                id={`${id}-${c.codigo}`}
                role="option"
                aria-selected={i === indice}
                // mousedown: o clique chegaria depois do blur, com a lista já fechada.
                onMouseDown={(e) => { e.preventDefault(); escolher(c) }}
                onMouseEnter={() => setIndice(i)}
                className={`cursor-pointer px-3 py-1.5 ${i === indice ? 'bg-slate-100' : ''}`}
              >
                <p className="break-words text-sm text-slate-800">{c.nome}</p>
                <p className="text-xs tabular-nums text-slate-500">{formatarCodigoSus(c.codigo)} · {c.tipo}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500">
            {achadas.length === 0
              ? 'Nenhuma cirurgia com OPME encontrada.'
              : achadas.length > LIMITE
                ? `Mostrando ${LIMITE} de ${achadas.length}. Digite mais para achar a sua.`
                : contar(achadas.length, 'cirurgia')}
          </p>
        </div>
      )}
    </div>
  )
}
