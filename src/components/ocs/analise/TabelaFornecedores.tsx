import { BarChart3, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ClasseBadge } from '@/components/ocs/desempenho'
import { EmptyState } from '@/components/ui/EmptyState'
import { KpiCard } from '@/components/ui/KpiCard'
import { Pagination } from '@/components/ui/Pagination'
import { SortableTh, Table, TableHead, type SortDir } from '@/components/ui/Table'
import { OTIF_AMOSTRA_MIN, OTIF_CLASSES } from '@/constants'
import { variacao } from '@/utils/desempenhoAnalise'
import { formatarDias, formatarPct, type DesempenhoFornecedor } from '@/utils/kpis'
import { normalizarTexto } from '@/utils/produtos'
import { TextoVariacao } from './CartaoMetrica'
import { UltimasEntregas } from './UltimasEntregas'

type Coluna = 'nome' | 'otif' | 'prazo' | 'completas' | 'ocs' | 'atrasos' | 'tempo'
const POR_PAGINA = 20

interface TabelaFornecedoresProps {
  atual: DesempenhoFornecedor[]
  anterior: DesempenhoFornecedor[] | null
  onAnalisar: (id: number) => void
}

function valor(f: DesempenhoFornecedor, c: Coluna): number | string | null {
  const r = f.resumo
  switch (c) {
    case 'nome': return f.fornecedorNome
    case 'otif': return r.otif
    case 'prazo': return r.onTime
    case 'completas': return r.inFull
    case 'ocs': return r.avaliadas
    case 'atrasos': return r.atrasadas + r.abertasVencidas
    case 'tempo': return r.leadTimeMediana
  }
}

function Nome({ f }: { f: DesempenhoFornecedor }) {
  if (!f.fornecedorId) return <span className="block truncate">{f.fornecedorNome || 'Sem fornecedor'}</span>
  return (
    <Link to={`/ocs/fornecedores/${f.fornecedorId}`} title={f.fornecedorNome} className="block truncate font-medium text-blue-700 hover:underline">
      {f.fornecedorNome}
    </Link>
  )
}

/** Notas A–D e comparação dos fornecedores (era a tela Ranking de Fornecedores, item 147). */
export function TabelaFornecedores({ atual, anterior, onAnalisar }: TabelaFornecedoresProps) {
  const [classe, setClasse] = useState('')
  const [semNota, setSemNota] = useState(false)
  const [busca, setBusca] = useState('')
  const [coluna, setColuna] = useState<Coluna>('otif')
  const [dir, setDir] = useState<SortDir>(1)
  const [pagina, setPagina] = useState(0)

  const antes = useMemo(() => new Map((anterior ?? []).map((f) => [f.fornecedorId, f.resumo])), [anterior])
  const comNota = atual.filter((f) => f.classe)
  const lista = useMemo(() => {
    const termos = normalizarTexto(busca).split(' ').filter(Boolean)
    return atual
      .filter((f) => {
        if (classe ? f.classe?.classe !== classe : !semNota && !termos.length && !f.classe) return false
        const nome = normalizarTexto(f.fornecedorNome)
        return termos.every((t) => nome.includes(t))
      })
      .sort((a, b) => {
        // Sem nota sempre depois: com 1 ou 2 OCs, 0% ou 100% não diz nada.
        if (coluna !== 'nome' && !a.classe !== !b.classe) return a.classe ? -1 : 1
        const x = valor(a, coluna)
        const y = valor(b, coluna)
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
        const c = typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)
        return c ? c * dir : b.resumo.avaliadas - a.resumo.avaliadas
      })
  }, [atual, busca, classe, semNota, coluna, dir])

  function ordenar(c: Coluna) {
    if (c === coluna) setDir((d) => (d === 1 ? -1 : 1))
    else {
      setColuna(c)
      setDir(c === 'ocs' || c === 'atrasos' || c === 'tempo' ? -1 : 1)
    }
    setPagina(0)
  }
  const th = { activeKey: coluna, sortDir: dir, onSort: ordenar }
  const visiveis = lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {OTIF_CLASSES.map((c, i) => (
          <KpiCard
            key={c.classe}
            label={`Nota ${c.classe}: ${c.acao}`}
            value={comNota.filter((f) => f.classe?.classe === c.classe).length}
            sub={i === OTIF_CLASSES.length - 1 ? `OTIF abaixo de ${OTIF_CLASSES[i - 1].min}%` : `OTIF a partir de ${c.min}%`}
            tone={(['green', 'blue', 'amber', 'red'] as const)[i]}
            active={classe === c.classe}
            onClick={() => {
              setClasse((v) => (v === c.classe ? '' : c.classe))
              setPagina(0)
            }}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar fornecedor"
            placeholder="Buscar fornecedor…"
            className="w-full rounded-md border border-slate-300 py-1.5 pl-8 pr-2 text-sm"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setPagina(0)
            }}
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-slate-600" title={`A nota exige pelo menos ${OTIF_AMOSTRA_MIN} OCs avaliadas`}>
          <input
            type="checkbox"
            checked={semNota}
            onChange={(e) => {
              setSemNota(e.target.checked)
              setPagina(0)
            }}
          />
          Mostrar também os sem nota ({atual.length - comNota.length})
        </label>
      </div>

      {lista.length === 0 ? (
        <EmptyState icon={<BarChart3 className="h-8 w-8" strokeWidth={1.5} />} title="Nenhum fornecedor nesse filtro." />
      ) : (
        <>
          <div className="hidden lg:block">
            <Table className="table-fixed">
              <TableHead>
                <tr>
                  <SortableTh sortKey="nome" {...th}>Fornecedor</SortableTh>
                  <th className="w-16 px-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Nota</th>
                  <SortableTh sortKey="otif" {...th} className="w-24">OTIF</SortableTh>
                  <SortableTh sortKey="prazo" {...th} className="w-28 whitespace-nowrap">No prazo</SortableTh>
                  <SortableTh sortKey="completas" {...th} className="w-28">Completas</SortableTh>
                  <SortableTh sortKey="ocs" {...th} className="w-16">OCs</SortableTh>
                  <SortableTh sortKey="atrasos" {...th} className="w-24">Atrasos</SortableTh>
                  <SortableTh sortKey="tempo" {...th} className="w-20">Tempo</SortableTh>
                  <th className="w-28 px-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Últimas</th>
                  <th className="w-20"><span className="sr-only">Analisar</span></th>
                </tr>
              </TableHead>
              <tbody>
                {visiveis.map((f) => (
                  <tr key={f.fornecedorId} className="border-t border-slate-100 text-xs tabular-nums hover:bg-slate-50">
                    <td className="px-3 py-2"><Nome f={f} /></td>
                    <td className="px-3 py-2"><ClasseBadge classe={f.classe} avaliadas={f.resumo.avaliadas} /></td>
                    <td className="px-3 py-2">
                      <span className="text-sm font-bold text-slate-900">{formatarPct(f.resumo.otif)}</span>
                      <TextoVariacao v={variacao(f.resumo, antes.get(f.fornecedorId) ?? null, 'otif')} />
                    </td>
                    <td className="px-3 py-2">{formatarPct(f.resumo.onTime)}</td>
                    <td className="px-3 py-2">{formatarPct(f.resumo.inFull)}</td>
                    <td className="px-3 py-2">{f.resumo.avaliadas}</td>
                    <td className="px-3 py-2">{f.resumo.atrasadas + f.resumo.abertasVencidas}</td>
                    <td className="px-3 py-2">{formatarDias(f.resumo.leadTimeMediana)}</td>
                    <td className="px-3 py-2"><UltimasEntregas avaliacoes={f.avaliacoes} /></td>
                    <td className="px-3 py-2 text-right">
                      {f.fornecedorId > 0 && (
                        <button type="button" onClick={() => onAnalisar(f.fornecedorId)} className="font-medium text-blue-700 hover:underline">
                          Analisar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className="flex flex-col gap-2 lg:hidden">
            {visiveis.map((f) => (
              <li key={f.fornecedorId} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 text-sm"><Nome f={f} /></span>
                  <ClasseBadge classe={f.classe} avaliadas={f.resumo.avaliadas} />
                </div>
                <dl className="grid grid-cols-4 gap-2 tabular-nums">
                  {[
                    ['OTIF', formatarPct(f.resumo.otif)],
                    ['No prazo', formatarPct(f.resumo.onTime)],
                    ['OCs', f.resumo.avaliadas],
                    ['Tempo', formatarDias(f.resumo.leadTimeMediana)],
                  ].map(([r, v]) => (
                    <div key={r}>
                      <dt className="text-[11px] text-slate-500">{r}</dt>
                      <dd className="font-semibold text-slate-800">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="flex items-center justify-between">
                  <UltimasEntregas avaliacoes={f.avaliacoes} />
                  {f.fornecedorId > 0 && (
                    <button type="button" onClick={() => onAnalisar(f.fornecedorId)} className="font-medium text-blue-700">
                      Analisar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={pagina} pageSize={POR_PAGINA} totalItems={lista.length} onPageChange={setPagina} />
        </>
      )}
      <p className="max-w-3xl text-xs text-slate-500">
        "Últimas" mostra as 10 entregas mais recentes, da mais antiga para a mais nova: traço baixo azul chegou no prazo, traço alto
        vermelho chegou com atraso.
      </p>
    </div>
  )
}
