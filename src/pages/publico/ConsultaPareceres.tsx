import { AlertTriangle, FileText, Search, Stethoscope } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useConsultaPublica } from '@/hooks/useConsultaPublica'
import { urlPdfPublico, type AnexoPublico, type ParecerPublico } from '@/repositories/consultaPublicaRepository'
import type { MarcaCategoria } from '@/types'
import { agruparAnexosPublicos, filtrarPareceresPublicos } from '@/utils/consultaPublica'
import { fromInput } from '@/utils/date'
import { textoErro } from '@/utils/erro'
import { CATEGORIAS_MARCA } from '@/utils/marcas'

/**
 * Consulta pública de pareceres técnicos (item 116): o link que o Compras
 * manda pros médicos. Sem login e só leitura — mostra todos os pareceres, as
 * marcas por categoria e os PDFs de cada marca. Fica fora do portal (sem
 * barra de módulos), em /consulta/pareceres/<token>.
 */

const TOM: Record<MarcaCategoria, string> = {
  padrao: 'bg-status-blue-bg text-status-blue',
  permitidas: 'bg-status-green-bg text-status-green',
  restritas: 'bg-status-amber-bg text-status-amber',
  proibidas: 'bg-status-red-bg text-status-red',
}

const POR_PAGINA = 40

export default function ConsultaPareceres({ token }: { token: string }) {
  const { data, isLoading, error } = useConsultaPublica(token)
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [limite, setLimite] = useState(POR_PAGINA)
  const [aviso, setAviso] = useState('')

  const pareceres = data?.pareceres
  const categorias = useMemo(() => [...new Set((pareceres ?? []).map((p) => p.cat).filter(Boolean))].sort(), [pareceres])
  const lista = useMemo(() => filtrarPareceresPublicos(pareceres ?? [], busca, categoria), [pareceres, busca, categoria])
  const anexos = useMemo(() => agruparAnexosPublicos(data?.anexos ?? []), [data?.anexos])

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

  return (
    <div className="min-h-svh bg-slate-50">
      <header className="bg-marinho text-claro">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <Stethoscope className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest opacity-70">FUSVE · Setor de Compras</p>
            <h1 className="text-lg font-bold leading-tight sm:text-xl">Pareceres técnicos de materiais</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
        {isLoading ? (
          <p className="py-16 text-center text-sm text-slate-500">Carregando os pareceres…</p>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-soft-sm">
            <AlertTriangle className="mx-auto h-6 w-6 text-status-amber" />
            <p className="mt-3 text-sm text-slate-700">{textoErro(error, 'Não foi possível carregar os pareceres.')}</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Marcas avaliadas por produto. <strong>Padrão</strong>: comprar sempre · <strong>Permitidas</strong>: se a padrão faltar ·{' '}
              <strong>Restritas</strong>: consultar antes · <strong>Proibidas</strong>: não comprar. Marcas com{' '}
              <FileText className="inline h-3.5 w-3.5" /> têm o parecer em PDF — clique para abrir.
            </p>

            <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 bg-slate-50/95 px-4 py-2 backdrop-blur sm:flex-row">
              <label className="relative flex-1">
                <span className="sr-only">Buscar</span>
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => {
                    setBusca(e.target.value)
                    setLimite(POR_PAGINA)
                  }}
                  placeholder="Buscar por produto, código, marca ou categoria"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
                />
              </label>
              <select
                aria-label="Categoria"
                value={categoria}
                onChange={(e) => {
                  setCategoria(e.target.value)
                  setLimite(POR_PAGINA)
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm sm:w-64"
              >
                <option value="">Todas as categorias</option>
                {categorias.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {aviso && <p className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red">{aviso}</p>}

            <p className="text-xs text-slate-500">
              {lista.length} {lista.length === 1 ? 'produto' : 'produtos'}
              {busca || categoria ? ` de ${pareceres?.length ?? 0}` : ''}
            </p>

            {!lista.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Nenhum parecer encontrado.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {lista.slice(0, limite).map((p) => (
                  <CartaoParecer key={p.cod} p={p} anexos={anexos.get(p.cod)} onAbrir={abrir} />
                ))}
              </ul>
            )}
            {lista.length > limite && (
              <button
                type="button"
                onClick={() => setLimite((l) => l + POR_PAGINA)}
                className="mx-auto rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Mostrar mais ({lista.length - limite} restantes)
              </button>
            )}
            <p className="pt-4 text-center text-xs text-slate-400">Consulta somente leitura · Dúvidas: Setor de Compras da FUSVE</p>
          </>
        )}
      </main>
    </div>
  )
}

function CartaoParecer({
  p,
  anexos,
  onAbrir,
}: {
  p: ParecerPublico
  anexos?: Map<string, AnexoPublico[]>
  onAbrir: (alvo: { anexoId: string } | { cod: string }) => void
}) {
  const semMarca = CATEGORIAS_MARCA.every((c) => !p[c.key].length)
  return (
    <li className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-soft-sm">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">{p.nome}</h2>
          <p className="text-xs text-slate-500">
            Cód. {p.cod}
            {p.cat ? ` · ${p.cat}` : ''}
          </p>
        </div>
        {(p.data || p.responsavel) && (
          <p className="shrink-0 text-xs text-slate-500">
            {p.data ? `Parecer de ${fromInput(p.data)}` : ''}
            {p.data && p.responsavel ? ' · ' : ''}
            {p.responsavel}
          </p>
        )}
      </div>

      {p.requisito.trim() && (
        <p className="mt-3 rounded-lg bg-status-amber-bg px-3 py-2 text-sm text-status-amber">
          <strong>Requisito de compra:</strong> {p.requisito}
        </p>
      )}

      {semMarca ? (
        <p className="mt-3 text-xs text-slate-500">Sem marca definida — qualquer marca serve, desde que atenda ao requisito.</p>
      ) : (
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {CATEGORIAS_MARCA.filter((c) => p[c.key].length).map((c) => (
            <div key={c.key}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {c.label} <span className="font-normal normal-case tracking-normal">— {c.descricao}</span>
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {p[c.key].map((m) => {
                  const pdfs = anexos?.get(`${c.key}|${m}`) ?? []
                  if (!pdfs.length) {
                    return (
                      <span key={m} className={`rounded px-2 py-0.5 text-xs font-medium ${TOM[c.key]}`}>
                        {m}
                      </span>
                    )
                  }
                  return pdfs.map((a, i) => (
                    <button
                      key={a.id}
                      type="button"
                      title={`Abrir ${a.nome}`}
                      onClick={() => onAbrir({ anexoId: a.id })}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium underline decoration-dotted underline-offset-2 hover:brightness-95 ${TOM[c.key]}`}
                    >
                      <FileText className="h-3 w-3" />
                      {m}
                      {pdfs.length > 1 ? ` (${i + 1})` : ''}
                    </button>
                  ))
                })}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {p.observacao.trim() && <p className="mt-3 text-xs text-slate-600">{p.observacao}</p>}
      {p.pdfGeral && (
        <button type="button" onClick={() => onAbrir({ cod: p.cod })} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
          <FileText className="h-3.5 w-3.5" /> PDF do parecer
        </button>
      )}
    </li>
  )
}
