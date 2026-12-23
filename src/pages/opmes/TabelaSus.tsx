import { FileDown, SearchX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AtualizarTabelaSus } from '@/components/opmes/AtualizarTabelaSus'
import { BuscaCirurgia } from '@/components/opmes/BuscaCirurgia'
import { CirurgiasDoItem, Quantidade } from '@/components/opmes/CirurgiasDoItem'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Pagination } from '@/components/ui/Pagination'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { SortableTh, Table, TableHead, type SortDir } from '@/components/ui/Table'
import { useMeuPerfil } from '@/hooks/usePermissoes'
import { useLigacoesSus, useTabelaSus } from '@/hooks/useTabelaSus'
import { useToast } from '@/hooks/useToast'
import { usosNoFiltro } from '@/utils/cirurgiasSus'
import { parsePrecoBR } from '@/utils/contrato'
import { textoErro } from '@/utils/erro'
import { abrirPdfGerado } from '@/utils/pdfDataUrl'
import {
  FORMAS_SUS, SUBGRUPOS_SUS, descreverFiltrosSus, filtrarTabelaSus, formatarCodigoSus, formatarReais, nomeForma, nomeFormaCompleto, ordenarTabelaSus, rotuloCompetencia,
  type ItemSus, type OrdemSus,
} from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

const PG = 20
const CAMPO = 'rounded-md border border-slate-300 px-2 py-1.5 text-sm'
const VAZIO = { busca: '', subgrupo: '', forma: '', minimo: '', maximo: '', tipoCirurgia: '', cirurgia: '' }

const limite = (texto: string) => (/\d/.test(texto) ? parsePrecoBR(texto) : null)

/** Valores do SUS para os itens de OPME (item 152). A pesquisa é toda na nossa base: não gasta a API. */
export default function TabelaSus() {
  const { data, isLoading, error } = useTabelaSus()
  const { data: ligacoes, error: erroLigacoes } = useLigacoesSus()
  const { data: perfil } = useMeuPerfil()
  const [params] = useSearchParams()
  const [filtros, setFiltros] = useState({ ...VAZIO, busca: params.get('q') ?? '' })
  const [ordem, setOrdem] = useState<OrdemSus>('codigo')
  const [direcao, setDirecao] = useState<SortDir>(1)
  const [pagina, setPagina] = useState(0)
  const [verCirurgias, setVerCirurgias] = useState<ItemSus | null>(null)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const toast = useToast()

  const mudar = (parte: Partial<typeof VAZIO>) => {
    setFiltros((f) => ({ ...f, ...parte }))
    setPagina(0)
  }
  const ordenar = (k: OrdemSus) => {
    setDirecao(k === ordem ? (direcao === 1 ? -1 : 1) : 1)
    setOrdem(k)
    setPagina(0)
  }

  const itens = data?.itens
  const criterios = useMemo(() => ({ ...filtros, minimo: limite(filtros.minimo), maximo: limite(filtros.maximo) }), [filtros])
  const filtroCirurgia = filtros.cirurgia || filtros.tipoCirurgia
  const cirurgia = ligacoes?.cirurgias.find((c) => c.codigo === filtros.cirurgia)
  const tipoCirurgia = ligacoes?.tipos.find((t) => t.codigo === filtros.tipoCirurgia)
  const filtrados = useMemo(() => {
    const lista = filtrarTabelaSus(itens ?? [], criterios)
    const aceitos = ligacoes && filtroCirurgia ? lista.filter((i) => usosNoFiltro(ligacoes, i.codigo, filtroCirurgia).length > 0) : lista
    return ordenarTabelaSus(aceitos, ordem, direcao)
  }, [itens, criterios, ligacoes, filtroCirurgia, ordem, direcao])
  /** Com uma cirurgia escolhida, quanto do item ela aceita. */
  const usoNaCirurgia = (codigo: string) => (ligacoes && cirurgia ? usosNoFiltro(ligacoes, codigo, cirurgia.codigo)[0] : undefined)
  const formas = Object.entries(FORMAS_SUS).filter(([c]) => !filtros.subgrupo || c.startsWith(filtros.subgrupo))
  const paginados = filtrados.slice(pagina * PG, (pagina + 1) * PG)
  const competencia = data?.carga?.competencia
  const temFiltro = Object.values(filtros).some(Boolean)

  const exportarPdf = async () => {
    if (!competencia || !itens) return
    setGerandoPdf(true)
    try {
      await abrirPdfGerado(async () => {
        const { gerarTabelaSusPDF } = await import('@/relatorios/tabelaSus')
        const nomeCirurgia = cirurgia ? `cirurgia: ${cirurgia.nome}` : tipoCirurgia && `cirurgias do tipo: ${tipoCirurgia.nome}`
        return gerarTabelaSusPDF({
          itens: filtrados,
          competencia,
          total: itens.length,
          filtro: [nomeCirurgia, descreverFiltrosSus(criterios)].filter(Boolean).join(' · '),
          usos: cirurgia && new Map(filtrados.map((i) => [i.codigo, usoNaCirurgia(i.codigo)])),
        })
      }, `Tabela SUS de OPME ${rotuloCompetencia(competencia).replace('/', '-')}`)
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao gerar PDF'), 'error')
    } finally {
      setGerandoPdf(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tabela SUS</h1>
          <p className="max-w-3xl text-sm text-slate-500">
            Quanto o SUS paga ao hospital por cada órtese, prótese ou material especial. Não é o preço de compra.
          </p>
        </div>
        <Button variant="outline" onClick={exportarPdf} loading={gerandoPdf} disabled={!filtrados.length}>
          {!gerandoPdf && <FileDown className="h-4 w-4" aria-hidden="true" />}
          {gerandoPdf ? 'Gerando…' : temFiltro ? `Exportar PDF (${contar(filtrados.length, 'item', 'itens')})` : 'Exportar PDF'}
        </Button>
      </div>

      {error && <p className="text-sm text-status-red">Erro ao carregar a tabela SUS: {error.message}</p>}
      {data === null && <p className="text-sm text-status-red">A tabela SUS ainda não foi criada no banco. Falta rodar a migration no Supabase.</p>}

      {(isLoading || (competencia && itens)) && (
        <div className="flex min-h-22 flex-wrap content-center items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 md:min-h-14">
          {competencia && itens ? (
            <>
              <p className="text-sm text-slate-700">
                Competência <strong className="tabular-nums">{rotuloCompetencia(competencia)}</strong> · {contar(itens.length, 'item', 'itens')}
              </p>
              {perfil?.role === 'admin' && <AtualizarTabelaSus itens={itens} atual={competencia} />}
            </>
          ) : (
            <p className="text-sm text-slate-500">Carregando a tabela…</p>
          )}
        </div>
      )}

      {erroLigacoes && <p className="text-sm text-status-red">Erro ao carregar as cirurgias: {erroLigacoes.message}</p>}
      {ligacoes && ligacoes.cirurgias.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Tipo de cirurgia"
            className={`w-full sm:w-72 ${CAMPO}`}
            value={filtros.tipoCirurgia}
            onChange={(e) => mudar({ tipoCirurgia: e.target.value, cirurgia: '' })}
          >
            <option value="">Todos os tipos de cirurgia</option>
            {ligacoes.tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome} ({t.cirurgias})</option>)}
          </select>
          <BuscaCirurgia
            cirurgias={ligacoes.cirurgias}
            tipo={filtros.tipoCirurgia}
            escolhida={cirurgia}
            onEscolher={(c) => mudar({ cirurgia: c?.codigo ?? '' })}
          />
          {(cirurgia || tipoCirurgia) && (
            <p className="max-w-3xl text-sm text-slate-600">
              {cirurgia ? `O SUS aceita estes materiais em: ${cirurgia.nome}` : 'Materiais aceitos em alguma cirurgia deste tipo.'}
            </p>
          )}
        </div>
      )}

      {data !== null && !error && (
        <div className="flex flex-wrap items-end gap-2">
          <input
            type="search"
            aria-label="Buscar por código SUS ou nome"
            placeholder="Código SUS ou nome do item"
            className={`w-full sm:w-80 ${CAMPO}`}
            value={filtros.busca}
            onChange={(e) => mudar({ busca: e.target.value })}
          />
          <select aria-label="Subgrupo" className={`w-full sm:w-auto ${CAMPO}`} value={filtros.subgrupo} onChange={(e) => mudar({ subgrupo: e.target.value, forma: '' })}>
            <option value="">Todos os subgrupos</option>
            {Object.entries(SUBGRUPOS_SUS).map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
          <select aria-label="Forma de organização" className={`w-full sm:w-64 ${CAMPO}`} value={filtros.forma} onChange={(e) => mudar({ forma: e.target.value })}>
            <option value="">Todas as especialidades</option>
            {formas.map(([c, n]) => (
              <option key={c} value={c}>{filtros.subgrupo ? n : nomeFormaCompleto(c)}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              De R$
              <input inputMode="decimal" placeholder="0,00" className={`w-24 ${CAMPO}`} value={filtros.minimo} onChange={(e) => mudar({ minimo: e.target.value })} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              até R$
              <input inputMode="decimal" placeholder="0,00" className={`w-24 ${CAMPO}`} value={filtros.maximo} onChange={(e) => mudar({ maximo: e.target.value })} />
            </label>
          </div>
          {temFiltro && <Button variant="outline" onClick={() => mudar(VAZIO)}>Limpar filtros</Button>}
        </div>
      )}

      {isLoading && <SkeletonRows colunas={4} />}
      {itens && filtrados.length === 0 && (
        <EmptyState icon={<SearchX className="h-8 w-8" strokeWidth={1.5} />} title="Nenhum item encontrado" description="Tente outra palavra ou só o começo do código. A tabela tem apenas itens de OPME (grupo 07)." />
      )}
      {itens && competencia && filtrados.length > 0 && (
        <>
          <div className="hidden md:block">
            <Table className="table-fixed">
              <TableHead>
                <tr>
                  <SortableTh sortKey="codigo" activeKey={ordem} sortDir={direcao} onSort={ordenar} className="w-36">Código SUS</SortableTh>
                  <SortableTh sortKey="nome" activeKey={ordem} sortDir={direcao} onSort={ordenar}>Nome</SortableTh>
                  <SortableTh className="w-32">Competência</SortableTh>
                  <SortableTh sortKey="valor" activeKey={ordem} sortDir={direcao} onSort={ordenar} className="w-44">Valor SUS</SortableTh>
                </tr>
              </TableHead>
              <tbody>
                {paginados.map((i) => (
                  <tr key={i.codigo} className="border-t border-slate-100 align-top hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">{formatarCodigoSus(i.codigo)}</td>
                    <td className="px-3 py-2.5">
                      <p className="break-words text-sm font-medium text-slate-800">{i.nome}</p>
                      <p className="text-xs text-slate-500">{nomeForma(i.codigo)}</p>
                      <UsadoEm n={ligacoes?.porOpme.get(i.codigo)?.length} onClick={() => setVerCirurgias(i)} />
                    </td>
                    <td className="px-3 py-2.5 text-xs tabular-nums text-slate-600">{rotuloCompetencia(competencia)}</td>
                    <td className="px-3 py-2.5"><Valor item={i} />{cirurgia && <Quantidade uso={usoNaCirurgia(i.codigo) ?? SEM_USO} />}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {paginados.map((i) => (
              <li key={i.codigo} className="rounded-xl border border-slate-200/80 bg-white p-3">
                <p className="break-words text-sm font-medium text-slate-800">{i.nome}</p>
                <p className="text-xs text-slate-500">{nomeForma(i.codigo)}</p>
                <UsadoEm n={ligacoes?.porOpme.get(i.codigo)?.length} onClick={() => setVerCirurgias(i)} />
                <div className="mt-2 flex items-end justify-between gap-3">
                  <p className="text-xs tabular-nums text-slate-500">{formatarCodigoSus(i.codigo)}<br />Competência {rotuloCompetencia(competencia)}</p>
                  <div className="text-right"><Valor item={i} />{cirurgia && <Quantidade uso={usoNaCirurgia(i.codigo) ?? SEM_USO} />}</div>
                </div>
              </li>
            ))}
          </ul>
          <Pagination page={pagina} pageSize={PG} totalItems={filtrados.length} onPageChange={setPagina} />
        </>
      )}
      <p className="text-xs text-slate-500">Fonte: SIGTAP/DATASUS, pela API UniSUS Dados.{ligacoes && ' Cirurgias e quantidades: SIGTAP, competência 11/2026. Em material medido (enxerto, tela, patch), a quantidade pode ser em cm ou cm².'}</p>
      {verCirurgias && (
        <CirurgiasDoItem
          item={verCirurgias}
          usos={ligacoes?.porOpme.get(verCirurgias.codigo) ?? []}
          onEscolher={(c) => {
            mudar({ ...VAZIO, tipoCirurgia: c.codigo.slice(0, 6), cirurgia: c.codigo })
            setVerCirurgias(null)
          }}
          onClose={() => setVerCirurgias(null)}
        />
      )}
    </div>
  )
}

const SEM_USO = { quantidade: null, obrigatorio: false }

function UsadoEm({ n, onClick }: { n: number | undefined; onClick: () => void }) {
  if (!n) return null
  return (
    <button type="button" onClick={onClick} className="text-xs font-medium text-blue-700 hover:underline">
      Usado em {contar(n, 'cirurgia')}
    </button>
  )
}

function Valor({ item }: { item: ItemSus }) {
  return (
    <>
      <p className="text-sm font-semibold tabular-nums text-slate-900">{formatarReais(item.valor)}</p>
      {item.valorAnterior !== null && item.alteradoEm && (
        <p className="text-xs tabular-nums text-slate-500">era {formatarReais(item.valorAnterior)}, mudou em {rotuloCompetencia(item.alteradoEm)}</p>
      )}
    </>
  )
}
