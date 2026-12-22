import { AlertTriangle, BarChart3, Info, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CartaoMetrica } from '@/components/ocs/analise/CartaoMetrica'
import { DistribuicaoTempo, Legenda } from '@/components/ocs/analise/DistribuicaoTempo'
import { EntregasAConfirmar } from '@/components/ocs/analise/EntregasAConfirmar'
import { GraficoMensal, type PontoMensal } from '@/components/ocs/analise/GraficoMensal'
import { ListaEntregas } from '@/components/ocs/analise/ListaEntregas'
import { PesoFornecedores } from '@/components/ocs/analise/PesoFornecedores'
import { TabelaFornecedores } from '@/components/ocs/analise/TabelaFornecedores'
import { EmptyState } from '@/components/ui/EmptyState'
import { KpiCard } from '@/components/ui/KpiCard'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { OTIF_AMOSTRA_MIN, OTIF_META } from '@/constants'
import { useAvaliacoesEntrega } from '@/hooks/useDesempenhoEntrega'
import { useHospital } from '@/hooks/useHospital'
import { useTodosPerfis } from '@/hooks/usePermissoes'
import { useSols } from '@/hooks/useSols'
import { getHoje } from '@/utils/date'
import {
  chaveMes,
  distribuicaoTempo,
  FAIXAS_TEMPO,
  fraseResumo,
  intervalos,
  naFaixa,
  noIntervalo,
  pesoNasFalhas,
  rotuloIntervalo,
  rotuloMes,
  serieMensal,
  soDatasReais,
  valorMetrica,
  variacao,
  type MetricaEntrega,
} from '@/utils/desempenhoAnalise'
import type { PeriodoEntrega } from '@/utils/desempenhoUi'
import {
  cicloInterno,
  confiabilidadePrevisao,
  desempenhoPorFornecedor,
  entregasAConfirmar,
  formatarDias,
  formatarPct,
  resumir,
} from '@/utils/kpis'
import { isPrevisaoDescumprida } from '@/utils/oc'
import { contar } from '@/utils/texto'

const PERIODOS: { valor: PeriodoEntrega; rotulo: string }[] = [
  { valor: '30', rotulo: '30 dias' },
  { valor: '90', rotulo: '90 dias' },
  { valor: '180', rotulo: '6 meses' },
  { valor: '365', rotulo: '12 meses' },
  { valor: 'tudo', rotulo: 'Tudo' },
]

const ABAS = [
  { valor: 'geral', rotulo: 'Visão geral' },
  { valor: 'fornecedores', rotulo: 'Fornecedores' },
  { valor: 'interno', rotulo: 'Ciclo interno' },
] as const

const METRICAS: { valor: MetricaEntrega; rotulo: string }[] = [
  { valor: 'otif', rotulo: 'No prazo e completas (OTIF)' },
  { valor: 'prazo', rotulo: 'No prazo' },
  { valor: 'completas', rotulo: 'Completas, em uma entrega só' },
  { valor: 'tempo', rotulo: 'Tempo de entrega' },
]

const CARTAO = 'rounded-xl border border-slate-200 bg-white p-4 shadow-soft-sm md:p-5'
const SELECT = 'max-w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm'

function escolher<T extends string>(v: string | null, opcoes: readonly { valor: T }[], padrao: T): T {
  return opcoes.find((o) => o.valor === v)?.valor ?? padrao
}

/**
 * Desempenho de Entrega (item 147): um filtro no topo vale pra tela inteira, os
 * números comparam com o período anterior e clicar num mês, faixa ou fornecedor
 * filtra o resto até chegar na lista de OCs. O recorte fica no endereço.
 */
export default function Metricas() {
  const { avaliacoes, forns, prazoPadrao, setPrazoPadrao, prazos, isLoading, error } = useAvaliacoesEntrega()
  const { hospitalId } = useHospital()
  const { data: sols = [], isLoading: carregandoSols } = useSols(hospitalId)
  const { data: perfis } = useTodosPerfis()
  const [params, setParams] = useSearchParams()
  const [definicoes, setDefinicoes] = useState(false)

  const periodo = escolher(params.get('periodo'), PERIODOS, '90')
  const aba = escolher(params.get('aba'), ABAS, 'geral')
  const metrica = escolher(params.get('ver'), METRICAS, 'otif')
  const mesParam = params.get('mes')
  const mes = mesParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : null
  const estoque = params.get('estoque')
  const comprador = params.get('comprador')
  const forn = Number(params.get('forn')) || null
  const faixa = FAIXAS_TEMPO.find((f) => f.id === params.get('faixa')) ?? null
  const todasDatas = params.get('datas') === 'todas'

  /** Muda o recorte no endereço; `null` tira o filtro. */
  function mudar(novo: Record<string, string | null>) {
    setParams(
      (atual) => {
        const p = new URLSearchParams(atual)
        for (const [k, v] of Object.entries(novo)) {
          if (v === null) p.delete(k)
          else p.set(k, v)
        }
        return p
      },
      { replace: true },
    )
  }
  const alternar = (chave: string, valor: string, atual: string | null) => mudar({ [chave]: atual === valor ? null : valor })

  const compradores = useMemo(
    () => [...new Set(avaliacoes.flatMap((a) => (a.oc.ownerId ? [a.oc.ownerId] : [])))],
    [avaliacoes],
  )
  const estoques = useMemo(
    () => [...new Set(avaliacoes.flatMap((a) => (a.oc.estoque ? [a.oc.estoque] : [])))].sort(),
    [avaliacoes],
  )

  const dados = useMemo(() => {
    const hoje = getHoje()
    // Do mais amplo pro mais específico: comprador e estoque → datas → fornecedor → tempo → faixa.
    const escopo = avaliacoes.filter((a) => (!comprador || a.oc.ownerId === comprador) && (!estoque || a.oc.estoque === estoque))
    const reais = soDatasReais(escopo)
    const base = todasDatas ? escopo : reais.lista
    const doForn = forn ? base.filter((a) => a.oc.fornecedorId === forn) : base
    const { atual, anterior } = intervalos(periodo, mes, hoje)
    const recorte = noIntervalo(doForn, atual)
    const antes = anterior ? noIntervalo(doForn, anterior) : null
    // Os fornecedores ignoram o fornecedor escolhido, pra dar pra trocar de um pro outro.
    const porForn = desempenhoPorFornecedor(noIntervalo(base, atual), forns)
    const resumo = resumir(recorte)
    const escopoPeriodo = noIntervalo(forn ? escopo.filter((a) => a.oc.fornecedorId === forn) : escopo, atual)
    const abertas = escopo.filter((a) => a.status === 'aberta_vencida' || a.status === 'aberta_no_prazo')
    return {
      temReais: reais.temReais,
      fora: escopoPeriodo.length - recorte.length,
      atual,
      anterior,
      recorte,
      resumo,
      resumoAntes: antes ? resumir(antes) : null,
      serie: serieMensal(doForn, hoje),
      faixas: distribuicaoTempo(recorte),
      porForn,
      porFornAntes: anterior ? desempenhoPorFornecedor(noIntervalo(base, anterior), forns) : null,
      pesos: pesoNasFalhas(porForn),
      pesosRecorte: pesoNasFalhas(desempenhoPorFornecedor(recorte, forns)),
      previsao: confiabilidadePrevisao(recorte),
      aConfirmar: entregasAConfirmar(escopoPeriodo),
      escopoPeriodo,
      escopo,
      agora: {
        abertas: abertas.length,
        vencidas: abertas.filter((a) => a.status === 'aberta_vencida').length,
        semPrevisao: abertas.filter((a) => !a.oc.previsaoForn).length,
        descumpridas: abertas.filter((a) => isPrevisaoDescumprida(a.oc)).length,
      },
    }
  }, [avaliacoes, forns, comprador, estoque, todasDatas, forn, periodo, mes])

  const lista = useMemo(() => (faixa ? dados.recorte.filter((a) => naFaixa(a, faixa.id)) : dados.recorte), [dados.recorte, faixa])

  const interno = useMemo(() => {
    if (aba !== 'interno') return null
    const porMes = new Map<string, typeof dados.escopo>()
    for (const a of dados.escopo) {
      if (a.dataOC) porMes.set(chaveMes(a.dataOC), [...(porMes.get(chaveMes(a.dataOC)) ?? []), a])
    }
    return {
      ciclo: cicloInterno(dados.escopoPeriodo.map((a) => a.oc), sols),
      pontos: serieMensal(dados.escopo, getHoje()).map((m): PontoMensal => {
        const c = cicloInterno((porMes.get(m.chave) ?? []).map((a) => a.oc), sols)
        return {
          chave: m.chave,
          rotulo: m.rotulo,
          valor: c.mediana,
          emAndamento: m.chave === chaveMes(getHoje()),
          detalhes: [
            { rotulo: 'OCs com solicitação', valor: String(c.total) },
            { rotulo: `Até ${contar(c.meta, 'dia')}`, valor: formatarPct(c.pct) },
          ],
        }
      }),
    }
  }, [aba, dados, sols])

  if (isLoading || carregandoSols) return <SkeletonRows colunas={6} />
  if (error) return <p className="text-sm text-status-red">Erro ao carregar: {error.message}</p>

  const { resumo, resumoAntes, serie } = dados
  const nomeForn = forn ? (forns.find((f) => f.id === forn)?.nome ?? `Fornecedor ${forn}`) : null
  const tempo = metrica === 'tempo'
  const pontos: PontoMensal[] = serie.map((m) => ({
    chave: m.chave,
    rotulo: m.rotulo,
    valor: valorMetrica(m.resumo, metrica),
    emAndamento: m.emAndamento,
    detalhes: [
      { rotulo: 'OCs avaliadas', valor: String(m.resumo.avaliadas) },
      { rotulo: 'Com atraso', valor: String(m.resumo.atrasadas + m.resumo.abertasVencidas) },
      { rotulo: 'Fracionadas', valor: String(m.resumo.entregues - m.resumo.completas) },
      ...(tempo ? [{ rotulo: '9 em 10 até', valor: formatarDias(m.resumo.leadTimeP90) }] : [{ rotulo: 'Tempo (mediana)', valor: formatarDias(m.resumo.leadTimeMediana) }]),
    ],
  }))
  const chips = [
    ...(mes ? [{ chave: 'mes', rotulo: rotuloMes(mes) }] : []),
    ...(nomeForn ? [{ chave: 'forn', rotulo: nomeForn }] : []),
    ...(faixa ? [{ chave: 'faixa', rotulo: `Entrega em ${faixa.rotulo} dias` }] : []),
  ]
  const poucasReais = resumo.entregues > 0 && resumo.confirmadas / resumo.entregues < 0.5

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Desempenho de entrega</h1>
          <p className="max-w-3xl text-sm text-slate-500">Clique num número, mês, faixa ou fornecedor para ver as OCs por trás dele.</p>
        </div>
        <button
          type="button"
          aria-expanded={definicoes}
          onClick={() => setDefinicoes((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
          {definicoes ? 'Ocultar explicação' : 'Como é calculado'}
        </button>
      </div>

      {/* Filtros: uma linha só, valem pra tela toda */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex max-w-full rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="Período">
          {PERIODOS.map((p) => {
            const ativo = !mes && periodo === p.valor
            return (
              <button
                key={p.valor}
                type="button"
                aria-pressed={ativo}
                onClick={() => mudar({ periodo: p.valor === '90' ? null : p.valor, mes: null })}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium sm:px-3 ${ativo ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {p.rotulo}
              </button>
            )
          })}
        </div>
        <select aria-label="Estoque" className={SELECT} value={estoque ?? ''} onChange={(e) => mudar({ estoque: e.target.value || null })}>
          <option value="">Todos os estoques</option>
          {estoques.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
        {compradores.length > 1 && (
          <select aria-label="Comprador" className={SELECT} value={comprador ?? ''} onChange={(e) => mudar({ comprador: e.target.value || null })}>
            <option value="">Todos os compradores</option>
            {compradores.map((id) => (
              <option key={id} value={id}>{perfis?.find((p) => p.id === id)?.email ?? 'Conta sem identificação'}</option>
            ))}
          </select>
        )}
        {dados.temReais && (
          <label className="flex items-center gap-1.5 text-xs text-slate-600" title="Data estimada é o dia da importação, em geral depois da entrega de verdade">
            <input type="checkbox" checked={!todasDatas} onChange={(e) => mudar({ datas: e.target.checked ? null : 'todas' })} />
            Só datas reais do MV
          </label>
        )}
        <label className="flex items-center gap-1.5 text-xs text-slate-600" title="Usado quando o fornecedor não tem contrato ativo com prazo médio">
          Prazo sem contrato
          <input
            type="number"
            min={1}
            className="w-16 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
            value={prazoPadrao}
            onChange={(e) => setPrazoPadrao(Number(e.target.value))}
          />
          dias
        </label>
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Mostrando só:</span>
          {chips.map((c) => (
            <button
              key={c.chave}
              type="button"
              onClick={() => mudar({ [c.chave]: null })}
              aria-label={`Tirar o filtro ${c.rotulo}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-blue-50 py-1 pl-3 pr-2 font-medium text-blue-700 hover:bg-blue-100"
            >
              <span className="min-w-0 truncate">{c.rotulo}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={() => mudar({ mes: null, forn: null, faixa: null })} className="font-medium text-slate-600 underline">
            Limpar
          </button>
        </div>
      )}

      {definicoes && (
        <div className={`${CARTAO} text-xs leading-relaxed text-slate-600`}>
          <ul className="max-w-3xl list-disc space-y-1 pl-4">
            <li>
              <b>Data prometida</b>: data da OC mais o prazo médio do contrato ativo do fornecedor ({contar(prazos.size, 'fornecedor')} com
              contrato). Sem contrato, mais {contar(prazoPadrao, 'dia')}. Renegociar a previsão não muda a meta.
            </li>
            <li>
              <b>No prazo</b>: chegou até a data prometida. <b>Completa</b>: chegou em uma entrega só. Os relatórios do MV não trazem a
              quantidade recebida por item, então é uma aproximação por OC.
            </li>
            <li>
              <b>OTIF</b>: OCs no prazo e completas, divididas pelas entregues mais as abertas que já passaram da data prometida.
              Canceladas ficam fora. Meta: {formatarPct(OTIF_META)}.
            </li>
            <li>
              <b>Tempo de entrega</b>: dias corridos da OC até a entrada. A mediana é o caso típico; "9 em 10" mostra os mais demorados.
            </li>
            <li>
              <b>Comparação</b>: com o período anterior de mesmo tamanho, pela data da OC, e só com {OTIF_AMOSTRA_MIN} OCs ou mais em cada
              um. OCs recentes ainda dentro do prazo não contam, então o período atual ainda pode mudar.
            </li>
            <li>
              <b>Nota</b>: A a partir de 90%, B de 75%, C de 60%, D abaixo disso, só com {OTIF_AMOSTRA_MIN} OCs avaliadas ou mais.
            </li>
          </ul>
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200" role="group" aria-label="Partes da análise">
        {ABAS.map((a) => (
          <button
            key={a.valor}
            type="button"
            aria-pressed={aba === a.valor}
            onClick={() => mudar({ aba: a.valor === 'geral' ? null : a.valor })}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              aba === a.valor ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {aba !== 'interno' && poucasReais && (
        <p className="flex max-w-3xl items-start gap-2 rounded-lg bg-status-amber-bg p-3 text-sm text-status-amber">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <b>Números aproximados.</b> {resumo.confirmadas === 0 ? 'Nenhuma' : `Só ${resumo.confirmadas}`} de{' '}
            {contar(resumo.entregues, 'entrega')} deste recorte {resumo.confirmadas > 1 ? 'têm' : 'tem'} a data real do MV. O resto usa o dia da
            importação, em geral depois da entrega, então o resultado de verdade pode ser melhor.{' '}
            <Link to="/ocs/importar" className="font-medium underline">Importar o Acompanhamento de Compras</Link>
          </span>
        </p>
      )}

      {aba === 'geral' && (
        <>
          {resumo.avaliadas > 0 && <p className="max-w-3xl text-sm text-slate-700">{fraseResumo(resumo, forn ? [] : dados.pesosRecorte)}</p>}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-soft-sm" aria-label="Indicadores e evolução">
            <div className="grid grid-cols-2 border-b border-slate-200 lg:grid-cols-4">
              {METRICAS.map((m) => {
                const detalhe = {
                  otif: `${resumo.perfeitas} de ${contar(resumo.avaliadas, 'OC')}`,
                  prazo: `${resumo.noPrazo} de ${contar(resumo.avaliadas, 'OC')}`,
                  completas: `${resumo.completas} de ${contar(resumo.entregues, 'entregue')}`,
                  tempo: resumo.leadTimeP90 === null ? 'sem entregas' : `9 em 10 chegam em até ${formatarDias(resumo.leadTimeP90)}`,
                }[m.valor]
                const v = valorMetrica(resumo, m.valor)
                return (
                  <CartaoMetrica
                    key={m.valor}
                    rotulo={m.rotulo}
                    valor={m.valor === 'tempo' ? formatarDias(v) : formatarPct(v)}
                    detalhe={detalhe}
                    variacao={variacao(resumo, resumoAntes, m.valor)}
                    ativo={metrica === m.valor}
                    onClick={() => mudar({ ver: m.valor === 'otif' ? null : m.valor })}
                  />
                )
              })}
            </div>
            <div className="p-4 md:p-5">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-sm font-semibold text-slate-800">
                  {METRICAS.find((m) => m.valor === metrica)!.rotulo}, mês a mês
                </h2>
                <p className="text-xs text-slate-500">
                  {dados.anterior && resumoAntes && resumoAntes.avaliadas >= OTIF_AMOSTRA_MIN
                    ? `Variação contra ${rotuloIntervalo(dados.anterior)}`
                    : 'Sem período anterior para comparar'}
                </p>
              </div>
              <GraficoMensal
                pontos={pontos}
                nome={METRICAS.find((m) => m.valor === metrica)!.rotulo}
                percentual={!tempo}
                formatar={(v) => (tempo ? formatarDias(v) : formatarPct(v))}
                referencia={metrica === 'otif' ? { valor: OTIF_META, rotulo: `Meta ${formatarPct(OTIF_META)}` } : undefined}
                selecionado={mes}
                onSelecionar={(k) => alternar('mes', k, mes)}
              />
              {pontos.some((p) => p.emAndamento) && (
                <p className="mt-1 text-[11px] text-slate-500">Ponto vazado: mês com OCs ainda dentro do prazo, o número pode mudar.</p>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className={`${CARTAO} min-w-0`}>
              <h2 className="text-sm font-semibold text-slate-800">Em quantos dias as OCs chegam</h2>
              <div className="mb-3 mt-1">
                <Legenda itens={[{ cor: 'bg-grafico-azul', rotulo: 'No prazo' }, { cor: 'bg-grafico-vermelho', rotulo: 'Com atraso' }]} />
              </div>
              <DistribuicaoTempo faixas={dados.faixas} selecionada={faixa?.id ?? null} onSelecionar={(id) => alternar('faixa', id, faixa?.id ?? null)} />
            </section>
            <section className={`${CARTAO} min-w-0`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800">Quem mais pesa nas falhas</h2>
                <button type="button" onClick={() => mudar({ aba: 'fornecedores' })} className="shrink-0 text-xs font-medium text-blue-700 hover:underline">
                  Ver todos
                </button>
              </div>
              <div className="mb-3 mt-1">
                <Legenda itens={[{ cor: 'bg-grafico-vermelho', rotulo: 'Atraso' }, { cor: 'bg-grafico-dourado', rotulo: 'No prazo, mas fracionada' }]} />
              </div>
              <PesoFornecedores pesos={dados.pesos} selecionado={forn} onSelecionar={(id) => alternar('forn', String(id), forn ? String(forn) : null)} />
            </section>
          </div>

          <section className={`${CARTAO} min-w-0`}>
            <h2 className="mb-3 text-sm font-semibold text-slate-800">OCs deste recorte</h2>
            {resumo.avaliadas === 0 ? (
              <EmptyState icon={<BarChart3 className="h-8 w-8" strokeWidth={1.5} />} title="Nenhuma OC avaliada neste recorte." />
            ) : (
              <ListaEntregas key={`${periodo}|${mes}|${forn}|${faixa?.id}|${estoque}|${comprador}|${todasDatas}`} avaliacoes={lista} />
            )}
          </section>

          <section className={CARTAO}>
            <h2 className="mb-3 text-sm font-semibold text-slate-800">OCs abertas hoje</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Aberta to="abertas" rotulo="Abertas" valor={dados.agora.abertas} />
              <Aberta to="vencidas" rotulo="Além da data prometida" valor={dados.agora.vencidas} alerta="red" />
              <Aberta to="sem_previsao" rotulo="Sem previsão" valor={dados.agora.semPrevisao} alerta="amber" />
              <Aberta to="acao" rotulo="Previsão descumprida" valor={dados.agora.descumpridas} alerta="red" />
            </div>
            <p className="mt-3 max-w-3xl text-xs text-slate-500">
              {dados.previsao.total > 0
                ? `Previsões informadas pelos fornecedores e cumpridas no recorte: ${dados.previsao.cumpridas} de ${dados.previsao.total} (${formatarPct(dados.previsao.pct)}). `
                : ''}
              Datas de entrega reais no recorte: {resumo.confirmadas} de {resumo.entregues}.
              {dados.fora > 0 && !todasDatas ? ` ${contar(dados.fora, 'OC')} com data estimada ${dados.fora === 1 ? 'ficou' : 'ficaram'} fora da conta.` : ''}
            </p>
          </section>

          {dados.aConfirmar.length > 0 && <EntregasAConfirmar grupos={dados.aConfirmar} />}
        </>
      )}

      {aba === 'fornecedores' && (
        <TabelaFornecedores atual={dados.porForn} anterior={dados.porFornAntes} onAnalisar={(id) => mudar({ forn: String(id), aba: null, faixa: null })} />
      )}

      {aba === 'interno' && interno && (
        <section className={CARTAO}>
          <h2 className="text-sm font-semibold text-slate-800">Da solicitação até a OC</h2>
          <p className="mb-4 max-w-3xl text-xs text-slate-500">
            Mede o setor de compras, não o fornecedor, por isso fica fora do OTIF. Conta só OCs ligadas a uma solicitação. Meta: {contar(interno.ciclo.meta, 'dia')}.
          </p>
          {interno.ciclo.total === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma OC deste período ligada a uma solicitação.</p>
          ) : (
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard embutido label="Dentro da meta" value={formatarPct(interno.ciclo.pct)} sub={`${interno.ciclo.dentroMeta} de ${contar(interno.ciclo.total, 'OC')}`} />
              <KpiCard embutido label="Mediana" value={formatarDias(interno.ciclo.mediana)} sub="caso típico" />
              <KpiCard embutido label="9 em 10 saem em até" value={formatarDias(interno.ciclo.p90)} />
              <KpiCard embutido label="Fora da meta" value={interno.ciclo.total - interno.ciclo.dentroMeta} />
            </div>
          )}
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Mediana mês a mês</h3>
          <GraficoMensal
            pontos={interno.pontos}
            nome="Dias da solicitação até a OC"
            formatar={formatarDias}
            referencia={{ valor: interno.ciclo.meta, rotulo: `Meta ${formatarDias(interno.ciclo.meta)}` }}
            selecionado={mes}
            onSelecionar={(k) => alternar('mes', k, mes)}
          />
        </section>
      )}
    </div>
  )
}

function Aberta({ to, rotulo, valor, alerta }: { to: string; rotulo: string; valor: number; alerta?: 'red' | 'amber' }) {
  return (
    <Link to={`/ocs/ordens?visao=${to}`} className="block rounded-lg hover:ring-2 hover:ring-slate-200">
      <KpiCard embutido label={rotulo} value={valor} tone={alerta && valor ? alerta : 'gray'} />
    </Link>
  )
}
