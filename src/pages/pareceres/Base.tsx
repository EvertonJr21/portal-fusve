import { AlertTriangle, CheckCircle2, Eye, FileDown, FileText, Pencil, SearchX, Trash2, Wrench } from 'lucide-react'
import { FornecedorPadraoFaixa } from '@/components/pareceres/FornecedorPadrao'
import { abrirPdfGerado } from '@/utils/pdfDataUrl'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MarcasBadge } from '@/components/pareceres/MarcasBadge'
import { ModalEditarParecer } from '@/components/pareceres/ModalEditarParecer'
import { Button } from '@/components/ui/Button'
import { IconButton } from '@/components/ui/IconButton'
import { Pagination } from '@/components/ui/Pagination'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Table, TableHead } from '@/components/ui/Table'
import { useConfirm } from '@/hooks/useConfirm'
import { useAbrirAnexo, useTodosAnexos } from '@/hooks/useParecerAnexos'
import { useAbrirPdfParecer, useExcluirParecer, usePareceres } from '@/hooks/usePareceres'
import { useProdutos } from '@/hooks/useProdutos'
import { useToast } from '@/hooks/useToast'
import type { Parecer, ParecerAnexo } from '@/types'
import { rotuloValidade, validadeParecer } from '@/utils/marcas'
import { textoErro } from '@/utils/erro'
import { contar } from '@/utils/texto'
import { grupoDoItem, montarMapaGrupos, ordemGrupo } from '@/utils/grupoProduto'

const CLASSE_VALIDADE = { ok: 'text-status-green', atencao: 'text-status-amber', revisar: 'text-status-red' } as const

const PG = 15



export default function Base() {
  const { data: pareceres = [], isLoading } = usePareceres()
  const { data: todosAnexos = [] } = useTodosAnexos()
  const excluir = useExcluirParecer()
  const abrirPdf = useAbrirPdfParecer()
  const abrirAnexo = useAbrirAnexo()
  const toast = useToast()
  const confirmar = useConfirm()
  const navigate = useNavigate()

  const anexosPorCod = todosAnexos.reduce<Record<string, ParecerAnexo[]>>((acc, a) => {
    ;(acc[a.parecerCod] ??= []).push(a)
    return acc
  }, {})

  const { data: produtos } = useProdutos()
  const mapaGrupos = useMemo(() => montarMapaGrupos(produtos ?? []), [produtos])
  const grupoDe = (p: Parecer) => grupoDoItem(p, mapaGrupos)

  const [grupo, setGrupo] = useState('')
  const [categoria, setCategoria] = useState('')
  const [busca, setBusca] = useState('')
  const [soRevisar, setSoRevisar] = useState(false)
  const [soRequisito, setSoRequisito] = useState(false)
  const [pagina, setPagina] = useState(0)
  const [editando, setEditando] = useState<Parecer | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)

  const contagemGrupos = pareceres.reduce<Record<string, number>>((acc, p) => {
    const g = grupoDe(p)
    acc[g] = (acc[g] ?? 0) + 1
    return acc
  }, {})
  const grupos = Object.keys(contagemGrupos).sort(ordemGrupo)
  const categorias = [...new Set(pareceres.filter((p) => !grupo || grupoDe(p) === grupo).map((p) => p.cat).filter(Boolean))].sort()

  const filtrados = pareceres.filter((p) => {
    if (grupo && grupoDe(p) !== grupo) return false
    if (categoria && p.cat !== categoria) return false
    if (busca) {
      const q = busca.toUpperCase()
      if (!p.cod.includes(q) && !p.nome.toUpperCase().includes(q) && !p.requisitoTecnico.toUpperCase().includes(q)) return false
    }
    if (soRevisar && validadeParecer(p.dataParecer)?.nivel !== 'revisar') return false
    if (soRequisito && !p.requisitoTecnico) return false
    return true
  })

  const aRevisar = pareceres.filter((p) => validadeParecer(p.dataParecer)?.nivel === 'revisar').length
  const comRequisito = pareceres.filter((p) => p.requisitoTecnico).length

  useEffect(() => {
    setPagina(0)
  }, [grupo, categoria, busca, soRevisar, soRequisito])

  const inicio = pagina * PG
  const paginados = filtrados.slice(inicio, inicio + PG)

  const handleExcluir = async (p: Parecer) => {
    if (!(await confirmar({ message: `Apagar o parecer de ${p.cod} — ${p.nome}? Essa ação não pode ser desfeita.`, tone: 'danger', confirmLabel: 'Apagar' })))
      return
    try {
      await excluir.mutateAsync(p.cod)
      toast.show('Parecer removido')
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao apagar parecer'), 'error')
    }
  }

  const exportarPdf = async () => {
    setGerandoPdf(true)
    try {
      await abrirPdfGerado(async () => {
        const { gerarBasePareceresPDF } = await import('@/relatorios/pareceres')
        const filtro = [
          categoria,
          busca && `busca “${busca}”`,
          soRevisar && 'a revisar',
          soRequisito && 'com requisito técnico',
        ].filter(Boolean).join(' · ')
        return gerarBasePareceresPDF(filtrados, {
          totalGeral: filtrados.length !== pareceres.length ? pareceres.length : undefined,
          grupoDe,
          grupo: grupo || undefined,
          filtro: filtro || undefined,
        })
      }, 'Base de pareceres técnicos')
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao gerar PDF'), 'error')
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Base de Pareceres</h1>
          <p className="text-sm text-slate-500">{contar(filtrados.length, 'registro')}</p>
        </div>
        <Button variant="outline" onClick={exportarPdf} disabled={gerandoPdf || !filtrados.length}>
          {gerandoPdf ? 'Gerando…' : <><FileDown className="h-4 w-4" aria-hidden="true" /> Exportar PDF</>}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Categoria"
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={grupo}
          onChange={(e) => {
            setGrupo(e.target.value)
            setCategoria('')
          }}
        >
          <option value="">Todas as categorias</option>
          {grupos.map((g) => (
            <option key={g} value={g}>
              {g} ({contagemGrupos[g]})
            </option>
          ))}
        </select>
        <select
          aria-label="Subcategoria"
          className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
        >
          <option value="">Todas as subcategorias</option>
          {categorias.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Buscar por código, nome ou requisito…"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setSoRevisar((v) => !v)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
            soRevisar
              ? 'border-status-red bg-status-red text-white'
              : 'border-slate-300 text-slate-600 hover:border-status-red/50 hover:text-status-red'
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> A revisar {aRevisar > 0 && `(${aRevisar})`}
        </button>
        <button
          type="button"
          onClick={() => setSoRequisito((v) => !v)}
          className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
            soRequisito
              ? 'border-status-amber bg-status-amber text-white'
              : 'border-slate-300 text-slate-600 hover:border-status-amber/50 hover:text-status-amber'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> Com requisito técnico {comRequisito > 0 && `(${comRequisito})`}
        </button>
      </div>

      {isLoading ? (
        <SkeletonRows colunas={8} />
      ) : (
        <Table>
          <TableHead>
            <tr>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Cód.</th>
              <th className="max-w-[220px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Produto</th>
              <th className="max-w-[140px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Padrão</th>
              <th className="max-w-[140px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Permitidas</th>
              <th className="max-w-[140px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Restritas</th>
              <th className="max-w-[140px] px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Proibidas</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Validade</th>
              <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Ações</th>
            </tr>
          </TableHead>
          <tbody>
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-12 text-center animate-fade-in">
                  <SearchX className="mx-auto mb-2 h-8 w-8 text-slate-300" aria-hidden="true" />
                  <span className="text-sm font-medium text-slate-500">Nenhum resultado.</span>
                </td>
              </tr>
            )}
            {paginados.map((p) => {
              const validade = validadeParecer(p.dataParecer)
              return (
                <tr
                  key={p.cod}
                  onClick={(e) => {
                    // Clique na linha abre a página do parecer; botões, links e anexos continuam com a própria ação.
                    if ((e.target as HTMLElement).closest('button, a, [role="menu"]')) return
                    navigate(`/pareceres/base/${encodeURIComponent(p.cod)}`)
                  }}
                  className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="px-3 py-2 font-mono text-xs">{p.cod}</td>
                  <td className="max-w-[220px] px-3 py-2 text-xs">
                    <Link to={`/pareceres/base/${encodeURIComponent(p.cod)}`} className="font-medium text-slate-800 hover:text-blue-700 hover:underline">
                      {p.nome}
                    </Link>
                    <div className="text-[11px] text-slate-500">
                      {grupoDe(p)}
                      {p.cat && ` › ${p.cat}`}
                    </div>
                    <FornecedorPadraoFaixa fornecedorId={p.fornecedorPadraoId} compacto />
                    {p.requisitoTecnico && (
                      <div
                        className="mt-1 rounded border border-status-amber/40 bg-status-amber-bg px-1.5 py-0.5 text-[11px] text-status-amber"
                        title="Requisito técnico de compra — vale pra qualquer marca"
                      >
                        <span className="font-bold"><Wrench className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden="true" />Requisito:</span> {p.requisitoTecnico}
                      </div>
                    )}
                  </td>
                  <td className="max-w-[140px] px-3 py-2">
                    <MarcasBadge marcas={p.padrao} categoria="padrao" anexos={anexosPorCod[p.cod]} onAbrirAnexo={(a) => abrirAnexo.abrir(a.pdfPath)} />
                  </td>
                  <td className="max-w-[140px] px-3 py-2">
                    <MarcasBadge marcas={p.permitidas} categoria="permitidas" anexos={anexosPorCod[p.cod]} onAbrirAnexo={(a) => abrirAnexo.abrir(a.pdfPath)} />
                  </td>
                  <td className="max-w-[140px] px-3 py-2">
                    <MarcasBadge marcas={p.restritas} categoria="restritas" anexos={anexosPorCod[p.cod]} onAbrirAnexo={(a) => abrirAnexo.abrir(a.pdfPath)} />
                  </td>
                  <td className="max-w-[140px] px-3 py-2">
                    <MarcasBadge marcas={p.proibidas} categoria="proibidas" anexos={anexosPorCod[p.cod]} onAbrirAnexo={(a) => abrirAnexo.abrir(a.pdfPath)} />
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {validade ? (
                      <span className={`font-semibold ${CLASSE_VALIDADE[validade.nivel]}`} title={`Parecer de ${p.dataParecer}`}>
                        {validade.nivel === 'ok' ? <CheckCircle2 className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" /> : <AlertTriangle className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" />} {rotuloValidade(validade)}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <div className="flex gap-1">
                      <IconButton title="Abrir parecer" onClick={() => navigate(`/pareceres/base/${encodeURIComponent(p.cod)}`)}>
                        <Eye className="h-3.5 w-3.5" />
                      </IconButton>
                      <IconButton title="Editar" onClick={() => setEditando(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </IconButton>
                      {(p.pdfPath || p.pdfDataUrl) && (
                        <IconButton title="Ver PDF" onClick={() => abrirPdf.abrir(p)}>
                          <FileText className="h-3.5 w-3.5" />
                        </IconButton>
                      )}
                      <IconButton title="Apagar" tone="danger" onClick={() => handleExcluir(p)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </IconButton>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}

      {!isLoading && filtrados.length > 0 && (
        <Pagination page={pagina} pageSize={PG} totalItems={filtrados.length} onPageChange={setPagina} />
      )}

      {editando && (
        <ModalEditarParecer parecer={editando} onClose={() => setEditando(null)} />
      )}
    </div>
  )
}
