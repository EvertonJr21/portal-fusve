import type { ReactNode } from 'react'
import { areaCurta, type LigacoesSus } from '@/utils/cirurgiasSus'
import { FORMAS_SUS, SUBGRUPOS_SUS, type FiltrosTela, type ItemSus, type OndePaga } from '@/utils/tabelaSus'

const CAMPO = 'mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-800'

interface FiltrosSusProps {
  aba: 'materiais' | 'cirurgias'
  filtros: FiltrosTela
  itens: ItemSus[]
  ligacoes: LigacoesSus | null | undefined
  /** O banco já separa internação e ambulatorial? */
  separado: boolean
  onMudar: (parte: Partial<FiltrosTela>) => void
}

export function FiltrosSus({ aba, filtros, itens, ligacoes, separado, onMudar }: FiltrosSusProps) {
  if (aba === 'cirurgias')
    return (
      <Campo rotulo="Área e tipo de cirurgia" className="w-full">
        <select className={CAMPO} value={filtros.tipo} onChange={(e) => onMudar({ tipo: e.target.value })}>
          <option value="">Todas as áreas</option>
          {ligacoes?.areas.map((a) => (
            <optgroup key={a.codigo} label={a.nome}>
              {a.tipos.length > 1 && <option value={a.codigo}>Tudo de {areaCurta({ codigo: a.codigo, area: a.nome })} ({a.cirurgias})</option>}
              {a.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome} ({t.cirurgias})</option>)}
            </optgroup>
          ))}
        </select>
      </Campo>
    )
  const quantos = (prefixo: string) => itens.filter((i) => i.codigo.startsWith(prefixo)).length
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
      <Campo rotulo="Especialidade" className="w-full sm:w-64">
        <select className={CAMPO} value={filtros.forma} onChange={(e) => onMudar({ forma: e.target.value })}>
          <option value="">Todas as especialidades</option>
          {Object.entries(SUBGRUPOS_SUS).map(([sub, nome]) => (
            <optgroup key={sub} label={nome}>
              <option value={sub}>Todos: {nome.toLowerCase()} ({quantos(sub)})</option>
              {Object.entries(FORMAS_SUS).filter(([c]) => c.startsWith(sub) && quantos(c) > 0).map(([c, n]) => <option key={c} value={c}>{n} ({quantos(c)})</option>)}
            </optgroup>
          ))}
        </select>
      </Campo>
      {separado && (
        <Campo rotulo="Valor pago em" className="w-full sm:w-52">
          <select className={CAMPO} value={filtros.onde} onChange={(e) => onMudar({ onde: e.target.value as OndePaga })}>
            <option value="">Internação ou ambulatorial</option>
            <option value="sh">Internação</option>
            <option value="sa">Ambulatorial</option>
          </select>
        </Campo>
      )}
      <Campo rotulo="De R$" className="w-24"><input inputMode="decimal" placeholder="0,00" className={CAMPO} value={filtros.minimo} onChange={(e) => onMudar({ minimo: e.target.value })} /></Campo>
      <Campo rotulo="Até R$" className="w-24"><input inputMode="decimal" placeholder="0,00" className={CAMPO} value={filtros.maximo} onChange={(e) => onMudar({ maximo: e.target.value })} /></Campo>
      <label className="flex min-h-9 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={filtros.favoritos} onChange={(e) => onMudar({ favoritos: e.target.checked })} /> Só favoritos</label>
      {separado && <label className="flex min-h-9 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={filtros.mudou} onChange={(e) => onMudar({ mudou: e.target.checked })} /> Valor mudou ou item novo</label>}
    </div>
  )
}

function Campo({ rotulo, className, children }: { rotulo: string; className: string; children: ReactNode }) {
  return <label className={`text-xs text-slate-500 ${className}`}>{rotulo}{children}</label>
}
