import { AlertTriangle, CheckCircle2, FileText, Search, Stethoscope, Truck, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useConsultaPublica } from '@/hooks/useConsultaPublica'
import { useProdutos } from '@/hooks/useProdutos'
import { grupoDoItem, montarMapaGrupos, ordemGrupo } from '@/utils/grupoProduto'
import { urlPdfPublico, type ParecerPublico } from '@/repositories/consultaPublicaRepository'
import { MarcasBadge } from '@/components/pareceres/MarcasBadge'
import { Pagination } from '@/components/ui/Pagination'
import { Table, TableHead } from '@/components/ui/Table'
import type { ParecerAnexo } from '@/types'
import { anexosPublicosPorCod, filtrarPareceresPublicos, parecerPublicoParaParecer } from '@/utils/consultaPublica'
import { abrirPdfGerado } from '@/utils/pdfDataUrl'
import { fromInput } from '@/utils/date'
import { textoErro } from '@/utils/erro'
import { CATEGORIAS_MARCA, rotuloValidade, validadeParecer } from '@/utils/marcas'

/**
 * Consulta pública de pareceres técnicos (item 116): o link que o Compras
 * manda pros médicos. Sem login e só leitura — mostra todos os pareceres, as
 * marcas por categoria e os PDFs de cada marca. Fica fora do portal (sem
 * barra de módulos), em /consulta/pareceres/<token>.
 */

const POR_PAGINA = 20

export default function ConsultaPareceres({ token }: { token: string }) {
  const { data, isLoading, error } = useConsultaPublica(token)
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState('')
  const [categoria, setCategoria] = useState('')
  const [pagina, setPagina] = useState(0)
  const [aviso, setAviso] = useState('')
  const [gerando, setGerando] = useState(false)

  const pareceres = data?.pareceres
  // Categoria principal (Material Médico, Medicamentos…) vem da base de produtos do SoulMV, pelo código (item 137).
  const { data: produtos } = useProdutos()
  const grupoPorCod = useMemo(() => {
    const mapa = montarMapaGrupos(produtos ?? [])
    return new Map((pareceres ?? []).map((p) => [p.cod, grupoDoItem(p, mapa)]))
  }, [produtos, pareceres])
  const grupoDe = (cod: string) => grupoPorCod.get(cod) ?? ''
  const contagemGrupos = useMemo(() => {
    const c = new Map<string, number>()
    for (const g of grupoPorCod.values()) c.set(g, (c.get(g) ?? 0) + 1)
    return c
  }, [grupoPorCod])
  const grupos = [...contagemGrupos.keys()].sort(ordemGrupo)
  const categorias = useMemo(
    () => [...new Set((pareceres ?? []).filter((p) => !grupo || grupoPorCod.get(p.cod) === grupo).map((p) => p.cat).filter(Boolean))].sort(),
    [pareceres, grupo, grupoPorCod],
  )
  const lista = useMemo(
    () => filtrarPareceresPublicos(pareceres ?? [], busca, categoria).filter((p) => !grupo || grupoPorCod.get(p.cod) === grupo),
    [pareceres, busca, categoria, grupo, grupoPorCod],
  )
  const filtrado = !!(busca || categoria || grupo)
  const anexos = useMemo(() => anexosPublicosPorCod(data?.anexos ?? []), [data?.anexos])

  async function abrir(alvo: { anexoId: string } | { cod: string }) {
    setAviso('')
    // Abre a aba já no clique; depois de um await o navegador bloquearia como pop-up.
    const janela = window.open('', '_blank')
    janela?.document.write('<p style="font-family:sans-serif;color:#555;padding:24px">Abrindo o PDF…</p>')
    try {
      const url = await urlPdfPublico(token, alvo)
      if (janela) janela.location.href = url
      else window.location.href = url
    } catch (err) {
      janela?.close()
      setAviso(textoErro(err, 'Não foi possível abrir o PDF.'))
    }
  }

  async function gerarRelatorio() {
    setAviso('')
    setGerando(true)
    try {
      await abrirPdfGerado(async () => {
        const { gerarBasePareceresPDF } = await import('@/relatorios/pareceres')
        const total = pareceres?.length ?? 0
        return gerarBasePareceresPDF(lista.map(parecerPublicoParaParecer), {
          totalGeral: lista.length !== total ? total : undefined,
          grupoDe: (p) => grupoPorCod.get(p.cod) ?? '',
          grupo: grupo || undefined,
          filtro: [categoria, busca && `busca “${busca}”`].filter(Boolean).join(' · ') || undefined,
        })
      }, 'Base de pareceres técnicos')
    } catch (err) {
      setAviso(textoErro(err, 'Não foi possível gerar o relatório.'))
    } finally {
      setGerando(false)
    }
  }

  return (
    <div className="min-h-svh bg-slate-50">
      <header className="bg-marinho text-claro">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <Stethoscope className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest opacity-70">FUSVE · Setor de Compras</p>
            <h1 className="text-lg font-bold leading-tight sm:text-xl">Pareceres técnicos de materiais</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:py-6">
        {isLoading ? (
          <p className="py-16 text-center text-sm text-slate-500">Carregando os pareceres…</p>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-soft-sm">
            <AlertTriangle className="mx-auto h-6 w-6 text-status-amber" />
            <p className="mt-3 text-sm text-slate-700">{textoErro(error, 'Não foi possível carregar os pareceres.')}</p>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 text-xs text-slate-600 sm:text-sm">
              <p>Marcas avaliadas por produto. Marcas com o clipe têm o parecer em PDF — toque na marca para abrir.</p>
              <ul className="flex flex-wrap gap-1.5">
                {CATEGORIAS_MARCA.map((c) => (
                  <li key={c.key} className={`rounded px-2 py-0.5 text-[11px] font-medium ${TOM_LEGENDA[c.key]}`}>
                    <strong>{c.label}</strong>: {c.descricao}
                  </li>
                ))}
              </ul>
            </div>

            <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 bg-slate-50/95 px-4 py-2 backdrop-blur sm:flex-row">
              <label className="relative flex-1">
                <span className="sr-only">Buscar</span>
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => {
                    setBusca(e.target.value)
                    setPagina(0)
                  }}
                  placeholder="Buscar por produto, código, marca ou categoria"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
                />
              </label>
              <select
                aria-label="Categoria"
                value={grupo}
                onChange={(e) => {
                  setGrupo(e.target.value)
                  setCategoria('')
                  setPagina(0)
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-56"
              >
                <option value="">Todas as categorias</option>
                {grupos.map((g) => (
                  <option key={g} value={g}>{g} ({contagemGrupos.get(g)})</option>
                ))}
              </select>
              <select
                aria-label="Subcategoria"
                value={categoria}
                onChange={(e) => {
                  setCategoria(e.target.value)
                  setPagina(0)
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-56"
              >
                <option value="">Todas as subcategorias</option>
                {categorias.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {aviso && <p className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red">{aviso}</p>}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                {lista.length} {lista.length === 1 ? 'produto' : 'produtos'}
                {filtrado ? ` de ${pareceres?.length ?? 0}` : ''}
              </p>
              <button
                type="button"
                onClick={gerarRelatorio}
                disabled={gerando || !lista.length}
                title={filtrado ? 'Gera o PDF só com os pareceres filtrados' : 'Gera o PDF com todos os pareceres'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-soft-sm hover:bg-slate-100 disabled:opacity-50 sm:text-sm"
              >
                <FileText className="h-4 w-4" />
                {gerando ? 'Gerando…' : filtrado ? 'Gerar relatório (filtrados)' : 'Gerar relatório em PDF'}
              </button>
            </div>

            {!lista.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Nenhum parecer encontrado.</p>
            ) : (
              <>
                <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
                  {lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((p) => (
                    <CartaoParecer key={p.cod} p={p} grupo={grupoDe(p.cod)} anexos={anexos.get(p.cod) ?? []} onAbrir={abrir} />
                  ))}
                </ul>
                <div className="hidden lg:block">
                <Table>
                  <TableHead>
                    <tr>
                      {['Cód.', 'Produto', 'Padrão', 'Permitidas', 'Restritas', 'Proibidas', 'Validade'].map((t) => (
                        <th key={t} className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </TableHead>
                  <tbody>
                    {lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((p) => (
                      <LinhaParecer key={p.cod} p={p} grupo={grupoDe(p.cod)} anexos={anexos.get(p.cod) ?? []} onAbrir={abrir} />
                    ))}
                  </tbody>
                </Table>
                </div>
                <Pagination
                  page={pagina}
                  pageSize={POR_PAGINA}
                  totalItems={lista.length}
                  onPageChange={(n) => {
                    setPagina(n)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                />
              </>
            )}
            <p className="pt-4 text-center text-xs text-slate-500">Consulta somente leitura · Dúvidas: Setor de Compras da FUSVE</p>
          </>
        )}
      </main>
    </div>
  )
}

const TOM_LEGENDA = {
  padrao: 'bg-status-blue-bg text-status-blue',
  permitidas: 'bg-status-green-bg text-status-green',
  restritas: 'bg-status-amber-bg text-status-amber',
  proibidas: 'bg-status-red-bg text-status-red',
} as const

const CLASSE_VALIDADE = { ok: 'text-status-green', atencao: 'text-status-amber', revisar: 'text-status-red' } as const

/** Uma linha no mesmo formato da Base de Pareceres do portal (sem as ações de edição). */
function LinhaParecer({
  p,
  grupo,
  anexos,
  onAbrir,
}: {
  p: ParecerPublico
  grupo: string
  anexos: ParecerAnexo[]
  onAbrir: (alvo: { anexoId: string } | { cod: string }) => void
}) {
  const data = p.data ? fromInput(p.data) : ''
  const validade = data ? validadeParecer(data) : null
  const abrirAnexo = (a: ParecerAnexo) => onAbrir({ anexoId: a.id })
  return (
    <tr className="border-t border-slate-100 align-top hover:bg-slate-50">
      <td className="px-3 py-2 font-mono text-xs">{p.cod}</td>
      <td className="max-w-[260px] px-3 py-2 text-xs">
        <span className="font-medium text-slate-800">{p.nome}</span>
        <div className="text-[11px] text-slate-500">{[grupo, p.cat].filter(Boolean).join(' › ')}</div>
        <FornecedorPadrao nome={p.fornecedorPadrao} />
        {p.requisito.trim() && (
          <div className="mt-1 rounded border border-status-amber/40 bg-status-amber-bg px-1.5 py-0.5 text-[11px] text-status-amber">
            <span className="font-bold"><Wrench className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden="true" />Requisito:</span> {p.requisito}
          </div>
        )}
        {p.observacao.trim() && <div className="mt-1 text-[11px] text-slate-500">{p.observacao}</div>}
        {p.pdfGeral && (
          <button type="button" onClick={() => onAbrir({ cod: p.cod })} className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline">
            <FileText className="h-3 w-3" /> PDF do parecer
          </button>
        )}
      </td>
      {CATEGORIAS_MARCA.map((c) => (
        <td key={c.key} className="max-w-[160px] px-3 py-2">
          <MarcasBadge marcas={p[c.key]} categoria={c.key} anexos={anexos} onAbrirAnexo={abrirAnexo} />
        </td>
      ))}
      <td className="px-3 py-2 text-xs">
        {validade ? (
          <span className={`font-semibold ${CLASSE_VALIDADE[validade.nivel]}`} title={`Parecer de ${data}`}>
            {validade.nivel === 'ok' ? <CheckCircle2 className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" /> : <AlertTriangle className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" />} {rotuloValidade(validade)}
          </span>
        ) : (
          <span className="text-slate-300">—</span>
        )}
      </td>
    </tr>
  )
}

/** No celular: o mesmo conteúdo da linha da tabela, em cartão (marcas empilhadas por categoria). */
function CartaoParecer({
  p,
  grupo,
  anexos,
  onAbrir,
}: {
  p: ParecerPublico
  grupo: string
  anexos: ParecerAnexo[]
  onAbrir: (alvo: { anexoId: string } | { cod: string }) => void
}) {
  const data = p.data ? fromInput(p.data) : ''
  const validade = data ? validadeParecer(data) : null
  const categorias = CATEGORIAS_MARCA.filter((c) => p[c.key].length)
  return (
    <li className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-soft-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-semibold text-slate-900">{p.nome}</h2>
          <p className="text-xs text-slate-500">
            <span className="font-mono">{p.cod}</span>
            {grupo || p.cat ? ` · ${[grupo, p.cat].filter(Boolean).join(' › ')}` : ''}
          </p>
          <FornecedorPadrao nome={p.fornecedorPadrao} />
        </div>
        {validade && (
          <span className={`shrink-0 text-xs font-semibold ${CLASSE_VALIDADE[validade.nivel]}`}>
            {validade.nivel === 'ok' ? <CheckCircle2 className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" /> : <AlertTriangle className="inline h-3.5 w-3.5 align-[-3px]" aria-hidden="true" />} {rotuloValidade(validade)}
          </span>
        )}
      </div>
      {p.requisito.trim() && (
        <p className="mt-3 rounded border border-status-amber/40 bg-status-amber-bg px-2 py-1 text-xs text-status-amber">
          <span className="font-bold"><Wrench className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden="true" />Requisito:</span> {p.requisito}
        </p>
      )}
      {categorias.length ? (
        <dl className="mt-3 flex flex-col gap-2">
          {categorias.map((c) => (
            <div key={c.key}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {c.label} <span className="font-normal normal-case tracking-normal">— {c.descricao}</span>
              </dt>
              <dd className="mt-1">
                <MarcasBadge marcas={p[c.key]} categoria={c.key} anexos={anexos} onAbrirAnexo={(a) => onAbrir({ anexoId: a.id })} />
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-xs text-slate-500">Sem marca definida — qualquer marca serve, desde que atenda ao requisito.</p>
      )}
      {p.observacao.trim() && <p className="mt-3 text-xs text-slate-600">{p.observacao}</p>}
      {p.pdfGeral && (
        <button type="button" onClick={() => onAbrir({ cod: p.cod })} className="mt-3 inline-flex items-center gap-1 py-1 text-xs font-medium text-blue-700 hover:underline">
          <FileText className="h-3.5 w-3.5" /> PDF do parecer
        </button>
      )}
    </li>
  )
}

/** Fornecedor padrão de compra do produto (item 138) — só aparece quando definido. */
function FornecedorPadrao({ nome }: { nome: string }) {
  if (!nome) return null
  return (
    <p className="mt-1 break-words text-[11px] text-slate-600" title="Fornecedor padrão de compra deste produto">
      <Truck className="mr-1 inline h-3 w-3 align-[-2px] text-blue-700" aria-hidden="true" />
      <span className="font-bold">Fornecedor padrão:</span> {nome}
    </p>
  )
}
