import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { buscarCirurgias, type CirurgiaSus, type UsoSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus, type ItemSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

interface CirurgiasDoItemProps {
  item: ItemSus
  usos: UsoSus[]
  onEscolher: (c: CirurgiaSus) => void
  onClose: () => void
}

/** Em quais cirurgias o SUS aceita este material. */
export function CirurgiasDoItem({ item, usos, onEscolher, onClose }: CirurgiasDoItemProps) {
  const [texto, setTexto] = useState('')
  const achadas = new Set(buscarCirurgias(usos.map((u) => u.cirurgia), texto, '').map((c) => c.codigo))
  const grupos = new Map<string, UsoSus[]>()
  for (const u of usos) if (achadas.has(u.cirurgia.codigo)) grupos.set(u.cirurgia.tipo, [...(grupos.get(u.cirurgia.tipo) ?? []), u])

  return (
    <Modal title={item.nome} size="lg" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Fechar</Button>}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-500">
          O SUS aceita este material em {contar(usos.length, 'cirurgia')}. Clique em uma para ver tudo o que ela aceita.
        </p>
        {usos.length > 8 && (
          <input type="search" aria-label="Filtrar cirurgias" placeholder="Filtrar cirurgias" className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={texto} onChange={(e) => setTexto(e.target.value)} />
        )}
        {grupos.size === 0 && <p className="text-sm text-slate-500">Nenhuma cirurgia com esse nome.</p>}
        {[...grupos].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([tipo, lista]) => (
          <section key={tipo}>
            <h3 className="text-sm font-semibold text-slate-800">{tipo} <span className="font-normal text-slate-500">({lista.length})</span></h3>
            <ul className="mt-1 divide-y divide-slate-100">
              {lista.map((u) => (
                <li key={u.cirurgia.codigo} className="flex items-baseline justify-between gap-4 py-1.5">
                  <button type="button" onClick={() => onEscolher(u.cirurgia)} className="min-w-0 break-words text-left text-sm text-blue-700 hover:underline">
                    {u.cirurgia.nome} <span className="text-xs tabular-nums text-slate-500">{formatarCodigoSus(u.cirurgia.codigo)}</span>
                  </button>
                  <Quantidade uso={u} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  )
}

export function Quantidade({ uso }: { uso: Pick<UsoSus, 'quantidade' | 'obrigatorio'> }) {
  // Zero no SIGTAP é "sem quantidade informada" na prática (ex.: cateter duplo J): não vira "até 0".
  const quantidade = uso.quantidade || null
  if (quantidade === null && !uso.obrigatorio) return null
  return (
    <span className="shrink-0 text-xs tabular-nums text-slate-600">
      {quantidade !== null && `até ${quantidade}`}
      {uso.obrigatorio && <strong className="text-status-amber">{quantidade !== null && ' · '}obrigatório</strong>}
    </span>
  )
}
