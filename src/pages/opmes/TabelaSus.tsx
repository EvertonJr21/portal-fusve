import { FileDown, FileSpreadsheet, ListFilter, Search, SearchX, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AtualizarTabelaSus } from '@/components/opmes/AtualizarTabelaSus'
import { Comparacao } from '@/components/opmes/tabelaSus/Comparacao'
import { FiltrosSus } from '@/components/opmes/tabelaSus/FiltrosSus'
import { LinhaCirurgia, LinhaMaterial } from '@/components/opmes/tabelaSus/Linhas'
import { PainelCirurgia } from '@/components/opmes/tabelaSus/PainelCirurgia'
import { PainelItem } from '@/components/opmes/tabelaSus/PainelItem'
import { PainelLateral } from '@/components/opmes/tabelaSus/PainelLateral'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { useFavoritosSus } from '@/hooks/useFavoritosSus'
import { useMeuPerfil } from '@/hooks/usePermissoes'
import { useLigacoesSus, useTabelaSus } from '@/hooks/useTabelaSus'
import { useTelaLarga } from '@/hooks/useTelaLarga'
import { useToast } from '@/hooks/useToast'
import { areaCurta, rotuloTipo } from '@/utils/cirurgiasSus'
import { textoErro } from '@/utils/erro'
import { exportarExcel } from '@/utils/exportar'
import { planilhaTabelaSus } from '@/utils/planilhaTabelaSus'
import { abrirPdfGerado } from '@/utils/pdfDataUrl'
import {
  FILTROS_VAZIOS, ROTULO_ONDE, SUBGRUPOS_SUS, casaComBusca, descreverFiltrosSus, filtrarTabelaSus, lerLimite, maisRelevantes, nomeFormaCompleto, ordenarTabelaSus, rotuloCompetencia,
  type FiltrosTela, type OrdemSus,
} from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

const POR_VEZ = 30
const MAX_COMPARAR = 4

/** Valores e regras do SUS para os itens de OPME (itens 152 a 155). A pesquisa é toda na nossa base: não gasta a API. */
export default function TabelaSus() {
  const { data, isLoading, error } = useTabelaSus()
  const { data: ligacoes, error: erroLigacoes } = useLigacoesSus()
  const { data: perfil } = useMeuPerfil()
  const { favoritos, alternar: favoritar } = useFavoritosSus()
  const larga = useTelaLarga()
  const toast = useToast()
  // O que está aberto fica no endereço: o "voltar" do celular fecha os detalhes, e o link pode ser enviado.
  const [params, setParams] = useSearchParams()
  const [aba, setAba] = useState<'materiais' | 'cirurgias'>('materiais')
  const [filtros, setFiltros] = useState<FiltrosTela>({ ...FILTROS_VAZIOS, busca: params.get('q') ?? '' })
  const [ordem, setOrdem] = useState<OrdemSus>('codigo')
  const [quantos, setQuantos] = useState(POR_VEZ)
  const [verFiltros, setVerFiltros] = useState(larga)
  const [marcados, setMarcados] = useState<string[]>([])
  const [comparando, setComparando] = useState(false)
  const [gerando, setGerando] = useState<'pdf' | 'excel' | null>(null)
  const origem = useRef<Element | null>(null)

  const itens = data?.itens
  const competencia = data?.carga?.competencia
  const separado = !!itens?.length && itens[0].sh !== null
  const porCodigo = useMemo(() => new Map(itens?.map((i) => [i.codigo, i])), [itens])
  const cirurgias = ligacoes?.cirurgias
  const acharCirurgia = (codigo: string | null) => (codigo ? cirurgias?.find((c) => c.codigo === codigo) : undefined)
  const cirurgiaDoFiltro = acharCirurgia(filtros.cirurgia)

  const criterios = useMemo(() => ({ ...filtros, minimo: lerLimite(filtros.minimo), maximo: lerLimite(filtros.maximo) }), [filtros])
  const historico = data?.historico
  const materiais = useMemo(() => {
    const aceitos = filtros.cirurgia ? new Set(ligacoes?.porCirurgia.get(filtros.cirurgia)?.map((u) => u.opme)) : null
    const lista = filtrarTabelaSus(itens ?? [], criterios).filter((i) => {
      const h = historico?.get(i.codigo)
      return (!aceitos || aceitos.has(i.codigo)) && (!filtros.favoritos || favoritos.has(i.codigo)) && (!filtros.mudou || h?.novo || h?.mudou)
    })
    const ordenada = ordenarTabelaSus(lista, ordem, criterios.onde)
    return ordem === 'codigo' ? maisRelevantes(ordenada, criterios.busca) : ordenada
  }, [itens, criterios, filtros, ligacoes, historico, favoritos, ordem])
  const procedimentos = useMemo(
    () => maisRelevantes((cirurgias ?? []).filter((c) => c.codigo.startsWith(filtros.tipo) && casaComBusca(c, filtros.busca)), filtros.busca),
    [cirurgias, filtros.tipo, filtros.busca],
  )

  const mudar = (parte: Partial<FiltrosTela>) => {
    setFiltros((f) => ({ ...f, ...parte }))
    setQuantos(POR_VEZ)
  }
  const trocarAba = (nova: typeof aba) => {
    setAba(nova)
    setQuantos(POR_VEZ)
  }
  const comparar = (codigo: string) => {
    if (marcados.includes(codigo)) setMarcados(marcados.filter((c) => c !== codigo))
    else if (marcados.length < MAX_COMPARAR) setMarcados([...marcados, codigo])
    else toast.show(`Dá para comparar até ${MAX_COMPARAR} itens. Tire um para incluir outro.`, 'error')
  }

  const itemAberto = porCodigo.get(params.get('item') ?? '')
  const cirurgiaAberta = itemAberto ? undefined : acharCirurgia(params.get('cirurgia'))
  const abrir = (tipo: 'item' | 'cirurgia', codigo: string) => {
    if (!itemAberto && !cirurgiaAberta) origem.current = document.activeElement
    setParams({ [tipo]: codigo })
  }
  const fechar = () => {
    setParams({}, { replace: true })
    const alvo = origem.current
    if (alvo instanceof HTMLElement) requestAnimationFrame(() => alvo.focus())
  }

  const tipoDoFiltro = ligacoes?.areas.flatMap((a) => [{ codigo: a.codigo, nome: areaCurta({ codigo: a.codigo, area: a.nome }) }, ...a.tipos.map((t) => ({ codigo: t.codigo, nome: rotuloTipo({ codigo: t.codigo, area: a.nome, tipo: t.nome }) }))]).find((t) => t.codigo === filtros.tipo)
  const etiquetas: [string, Partial<FiltrosTela>][] =
    aba === 'cirurgias'
      ? tipoDoFiltro ? [[tipoDoFiltro.nome, { tipo: '' }]] : []
      : ([
          [cirurgiaDoFiltro && `Aceitos em: ${cirurgiaDoFiltro.nome}`, { cirurgia: '' }],
          [filtros.forma && (SUBGRUPOS_SUS[filtros.forma] ?? nomeFormaCompleto(filtros.forma)), { forma: '' }],
          [filtros.onde && ROTULO_ONDE[filtros.onde], { onde: '' }],
          [criterios.minimo !== null && `A partir de R$ ${filtros.minimo}`, { minimo: '' }],
          [criterios.maximo !== null && `Até R$ ${filtros.maximo}`, { maximo: '' }],
          [filtros.favoritos && 'Favoritos', { favoritos: false }],
          [filtros.mudou && 'Valor mudou ou item novo', { mudou: false }],
        ] as [string | false | undefined, Partial<FiltrosTela>][]).filter((e): e is [string, Partial<FiltrosTela>] => !!e[0])

  const exportar = async (tipo: 'pdf' | 'excel') => {
    if (!competencia || !itens) return
    setGerando(tipo)
    const filtro = [
      cirurgiaDoFiltro && `cirurgia: ${cirurgiaDoFiltro.nome}`, descreverFiltrosSus(criterios), filtros.favoritos && 'favoritos', filtros.mudou && 'valor mudou ou item novo',
    ].filter(Boolean).join(' · ')
    const usos = cirurgiaDoFiltro && new Map(ligacoes?.porCirurgia.get(cirurgiaDoFiltro.codigo)?.map((u) => [u.opme, u]))
    const nome = `Tabela SUS de OPME ${rotuloCompetencia(competencia).replace('/', '-')}`
    try {
      if (tipo === 'excel') await exportarExcel(nome, planilhaTabelaSus({ itens: materiais, competencia, filtro, usos, ligacoes, favoritos }))
      else
        await abrirPdfGerado(async () => {
          const { gerarTabelaSusPDF } = await import('@/relatorios/tabelaSus')
          return gerarTabelaSusPDF({ itens: materiais, competencia, total: itens.length, filtro, usos })
        }, nome)
    } catch (err) {
      toast.show(textoErro(err, tipo === 'pdf' ? 'Erro ao gerar PDF' : 'Erro ao gerar a planilha'), 'error')
    } finally {
      setGerando(null)
    }
  }

  const total = aba === 'materiais' ? materiais.length : procedimentos.length
  const detalhe = itemAberto ? (
    <PainelItem
      key={itemAberto.codigo}
      item={itemAberto}
      usos={ligacoes?.porOpme.get(itemAberto.codigo) ?? []}
      historico={historico?.get(itemAberto.codigo)}
      excludentes={(data?.excludentes.get(itemAberto.codigo) ?? []).flatMap((c) => porCodigo.get(c) ?? [])}
      comparando={marcados.includes(itemAberto.codigo)}
      favorito={favoritos.has(itemAberto.codigo)}
      onComparar={() => comparar(itemAberto.codigo)}
      onFavoritar={() => favoritar(itemAberto.codigo)}
      onAbrirItem={(c) => abrir('item', c)}
      onAbrirCirurgia={(c) => abrir('cirurgia', c)}
    />
  ) : cirurgiaAberta && (
    <PainelCirurgia
      key={cirurgiaAberta.codigo}
      cirurgia={cirurgiaAberta}
      usos={ligacoes?.porCirurgia.get(cirurgiaAberta.codigo) ?? []}
      itens={porCodigo}
      onAbrirItem={(c) => abrir('item', c)}
      onFiltrar={() => {
        trocarAba('materiais')
        mudar({ ...FILTROS_VAZIOS, cirurgia: cirurgiaAberta.codigo })
        if (!larga) fechar()
      }}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tabela SUS</h1>
          <p className="max-w-3xl text-sm text-slate-500">Quanto o SUS paga ao hospital por cada material de OPME. Não é o preço de compra.</p>
        </div>
        {competencia && itens && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-sm text-slate-700">Competência <strong className="tabular-nums">{rotuloCompetencia(competencia)}</strong></p>
            {perfil?.role === 'admin' && separado && <AtualizarTabelaSus itens={itens} atual={competencia} />}
          </div>
        )}
      </div>

      {error && <p className="text-sm text-status-red">Erro ao carregar a tabela SUS: {error.message}</p>}
      {data === null && <p className="text-sm text-status-red">A tabela SUS ainda não foi criada no banco. Falta rodar a migration no Supabase.</p>}
      {erroLigacoes && <p className="text-sm text-status-red">Erro ao carregar as cirurgias: {erroLigacoes.message}</p>}
      {itens && !separado && itens.length > 0 && (
        <p className="max-w-3xl rounded-lg bg-status-amber-bg px-3 py-2 text-sm text-status-amber">
          Os valores mostrados somam internação e ambulatorial. Para separar os dois e ver regras e histórico, falta rodar a migration 202612280001 no Supabase.
        </p>
      )}

      {isLoading && <SkeletonRows colunas={4} />}
      {itens && competencia && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,42%)]">
          <section aria-label="Consulta" className="min-w-0 rounded-xl border border-slate-200/80 bg-white shadow-soft-sm">
            <div className="flex flex-col gap-3 border-b border-slate-200/80 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Buscar material, cirurgia ou código SUS"
                  placeholder="Material, cirurgia ou código SUS"
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm"
                  value={filtros.busca}
                  onChange={(e) => mudar({ busca: e.target.value })}
                />
              </div>
              <div className="flex gap-1" role="group" aria-label="O que mostrar">
                <Aba ativa={aba === 'materiais'} onClick={() => trocarAba('materiais')} n={materiais.length}>Materiais</Aba>
                {!!cirurgias?.length && <Aba ativa={aba === 'cirurgias'} onClick={() => trocarAba('cirurgias')} n={procedimentos.length}>Cirurgias</Aba>}
                <Button variant="outline" className="ml-auto" aria-expanded={verFiltros} onClick={() => setVerFiltros(!verFiltros)}>
                  <ListFilter className="h-4 w-4" aria-hidden="true" /> Filtros{etiquetas.length > 0 && ` (${etiquetas.length})`}
                </Button>
              </div>
              {verFiltros && <FiltrosSus aba={aba} filtros={filtros} itens={itens} ligacoes={ligacoes} separado={separado} onMudar={mudar} />}
              {etiquetas.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {etiquetas.map(([texto, limpar]) => (
                    <button key={texto} type="button" onClick={() => mudar(limpar)} aria-label={`Tirar o filtro: ${texto}`} className="inline-flex max-w-full items-center gap-1 rounded-full bg-status-blue-bg px-2.5 py-1 text-left text-xs text-status-blue hover:underline">
                      <span className="min-w-0 break-words">{texto}</span> <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                  {etiquetas.length > 1 && <button type="button" onClick={() => mudar({ ...FILTROS_VAZIOS, busca: filtros.busca })} className="px-1 text-xs font-medium text-blue-700 hover:underline">Limpar filtros</button>}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <p role="status" className="mr-auto text-sm tabular-nums text-slate-600">{aba === 'materiais' ? contar(total, 'material', 'materiais') : contar(total, 'procedimento')}</p>
                {aba === 'materiais' && (
                  <>
                    <select aria-label="Ordenar" className="rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemSus)}>
                      <option value="codigo">Ordem do código</option>
                      <option value="nome">Nome</option>
                      <option value="maior">Maior valor</option>
                      <option value="menor">Menor valor</option>
                    </select>
                    <Button variant="outline" onClick={() => exportar('excel')} disabled={!total || !!gerando} loading={gerando === 'excel'}>
                      {gerando !== 'excel' && <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />} Excel
                    </Button>
                    <Button variant="outline" onClick={() => exportar('pdf')} disabled={!total || !!gerando} loading={gerando === 'pdf'}>
                      {gerando !== 'pdf' && <FileDown className="h-4 w-4" aria-hidden="true" />} PDF
                    </Button>
                  </>
                )}
              </div>
            </div>

            {total === 0 ? (
              <EmptyState
                icon={<SearchX className="h-8 w-8" strokeWidth={1.5} />}
                title={aba === 'materiais' ? 'Nenhum material encontrado' : 'Nenhum procedimento encontrado'}
                description={
                  aba === 'materiais' && procedimentos.length > 0 && filtros.busca.trim() ? `Mas há ${contar(procedimentos.length, 'cirurgia ou procedimento', 'cirurgias ou procedimentos')} com essa busca, na outra aba.`
                  : aba === 'cirurgias' && materiais.length > 0 && filtros.busca.trim() ? `Mas há ${contar(materiais.length, 'material', 'materiais')} com essa busca, na outra aba.`
                  : 'Tente outra palavra, só o começo do código ou menos filtros.'
                }
              />
            ) : (
              <ul className="overflow-hidden rounded-b-xl">
                {aba === 'materiais'
                  ? materiais.slice(0, quantos).map((i) => (
                      <LinhaMaterial
                        key={i.codigo}
                        item={i}
                        busca={filtros.busca}
                        aberto={itemAberto === i}
                        uso={filtros.cirurgia ? ligacoes?.porCirurgia.get(filtros.cirurgia)?.find((u) => u.opme === i.codigo) : undefined}
                        historico={historico?.get(i.codigo)}
                        comparando={marcados.includes(i.codigo)}
                        favorito={favoritos.has(i.codigo)}
                        onAbrir={() => abrir('item', i.codigo)}
                        onComparar={() => comparar(i.codigo)}
                        onFavoritar={() => favoritar(i.codigo)}
                      />
                    ))
                  : procedimentos.slice(0, quantos).map((c) => (
                      <LinhaCirurgia key={c.codigo} cirurgia={c} materiais={ligacoes?.porCirurgia.get(c.codigo)?.length ?? 0} busca={filtros.busca} aberto={cirurgiaAberta === c} onAbrir={() => abrir('cirurgia', c.codigo)} />
                    ))}
              </ul>
            )}
            {total > quantos && (
              <div className="border-t border-slate-100 p-3 text-center">
                <Button variant="outline" onClick={() => setQuantos(quantos + POR_VEZ)}>Mostrar mais ({total - quantos})</Button>
              </div>
            )}
          </section>

          {detalhe ? (
            <div className="xl:sticky xl:top-20">
              <PainelLateral chave={itemAberto?.codigo ?? cirurgiaAberta?.codigo ?? ''} larga={larga} rotulo="Detalhes" onFechar={fechar}>{detalhe}</PainelLateral>
            </div>
          ) : (
            larga && <p className="rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center text-sm text-slate-500">Escolha um material ou uma cirurgia para ver valores, regras e ligações.</p>
          )}
        </div>
      )}

      {marcados.length > 0 && (
        <div className="sticky bottom-20 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-soft-lg md:bottom-4">
          <p role="status" className="mr-auto min-w-0 text-sm text-slate-700">{contar(marcados.length, 'marcado')}{marcados.length === 1 && <span className="text-slate-500"> · marque mais um</span>}</p>
          <Button variant="outline" onClick={() => setMarcados([])}>Limpar</Button>
          <Button disabled={marcados.length < 2} onClick={() => setComparando(true)}>Comparar</Button>
        </div>
      )}
      {comparando && data && (
        <Comparacao itens={marcados.flatMap((c) => porCodigo.get(c) ?? [])} ligacoes={ligacoes} historico={data.historico} excludentes={data.excludentes} onClose={() => setComparando(false)} />
      )}

      {competencia && (
        <p className="max-w-4xl text-xs text-slate-500">
          Fonte: SIGTAP/DATASUS.{separado && ' Regras, cirurgias e histórico vêm do arquivo de 11/2026, em cópia do sigtap.app.br, e não mudam com a atualização mensal de valores.'} Em material medido (enxerto, tela, patch), a quantidade pode ser em cm ou cm².
        </p>
      )}
    </div>
  )
}

function Aba({ ativa, onClick, n, children }: { ativa: boolean; onClick: () => void; n: number; children: string }) {
  return (
    <button type="button" aria-pressed={ativa} onClick={onClick} className={`rounded-md px-3 py-1.5 text-sm font-medium ${ativa ? 'bg-status-blue-bg text-status-blue' : 'text-slate-600 hover:bg-slate-100'}`}>
      {children} <span className="text-xs font-normal tabular-nums">{n.toLocaleString('pt-BR')}</span>
    </button>
  )
}
