import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Copy, FileSpreadsheet, FileText, Loader2, Lock, Plus, Trash2, Trophy, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/hooks/useToast'
import { gerarPlanilhaCotacao, lerSolicitacoesPdf } from '@/repositories/cotacaoRepository'
import {
  CAPACIDADE_COTACAO,
  MAX_CONDICOES,
  MAX_FORNECEDORES_COTACAO,
  SUGESTOES_CONDICAO,
  alternarFornecedor,
  copiarCondicoes,
  deSolicitacaoLida,
  itemVazio,
  itensIncluidos,
  juntarSolicitacoes,
  novaCondicao,
  nomeArquivoCotacao,
  paraEnvio,
  problemasSolicitacao,
  respostasDoItem,
  resumoFornecedores,
  type CondicaoCotacao,
  type ItemCotacao,
  type SolicitacaoCotacao,
} from '@/utils/cotacao'
import { textoErro } from '@/utils/erro'
import { contar, plural } from '@/utils/texto'

/**
 * Cotações → Gerar cotação (item 120). Lê os PDFs "Relatório de Solicitação de
 * Compras" do SoulMV (função Python da Vercel), deixa revisar cabeçalho e itens
 * e gera a planilha de cotação da FUSVE (uma por solicitação, ou todas num .zip).
 * Aceita também o "Relatório geral de PDC" do Bionexo (item 122): os preços dos
 * fornecedores escolhidos (até 8) entram na planilha, e marca, embalagem e
 * observação de todas as respostas vão para a aba "Respostas".
 * Nada é gravado no banco: a revisão vive só nesta tela.
 */

interface ArquivoLido {
  id: string
  nome: string
  estado: 'lendo' | 'ok' | 'erro'
  mensagem?: string
}

const CAMPO =
  'h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100'

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export default function GerarCotacao() {
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const [arquivos, setArquivos] = useState<ArquivoLido[]>([])
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoCotacao[]>([])
  const [gerando, setGerando] = useState<string | null>(null)

  const lerArquivos = async (lista: File[]) => {
    const pdfs = lista.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))
    if (pdfs.length < lista.length) toast.show('Só arquivos PDF são aceitos — os outros foram ignorados.', 'error')
    for (const f of pdfs) {
      const id = crypto.randomUUID()
      setArquivos((a) => [...a, { id, nome: f.name, estado: 'lendo' }])
      try {
        const lidas = await lerSolicitacoesPdf(f)
        const novas = lidas.map((s) => deSolicitacaoLida(s, f.name))
        let trocadas: string[] = []
        setSolicitacoes((atuais) => {
          const r = juntarSolicitacoes(atuais, novas)
          trocadas = r.substituidas
          return r.lista
        })
        const itens = novas.reduce((t, s) => t + s.itens.length, 0)
        setArquivos((a) =>
          a.map((x) =>
            x.id === id
              ? {
                  ...x,
                  estado: 'ok',
                  mensagem: `${novas.map((s) => `Sol. ${s.numero || '?'}`).join(', ')} · ${contar(itens, 'item')}${
                    novas.some((s) => s.bionexo)
                      ? ` · Bionexo: ${contar(novas.reduce((t, s) => t + (s.bionexo?.respostas.length ?? 0), 0), 'resposta')}`
                      : ''
                  }${
                    trocadas.length ? ' · substituiu a leitura anterior' : ''
                  }`,
                }
              : x,
          ),
        )
      } catch (err) {
        setArquivos((a) => a.map((x) => (x.id === id ? { ...x, estado: 'erro', mensagem: textoErro(err, 'Não foi possível ler o PDF.') } : x)))
      }
    }
  }

  const atualizar = (id: string, mudar: (s: SolicitacaoCotacao) => SolicitacaoCotacao) =>
    setSolicitacoes((lista) => lista.map((s) => (s.id === id ? mudar(s) : s)))

  const gerarUma = async (s: SolicitacaoCotacao) => {
    if (problemasSolicitacao(s).length) return
    setGerando(s.id)
    try {
      const blob = await gerarPlanilhaCotacao(paraEnvio(s))
      baixar(blob, nomeArquivoCotacao(s.numero))
    } catch (err) {
      toast.show(textoErro(err, 'Não foi possível gerar a planilha.'), 'error')
    } finally {
      setGerando(null)
    }
  }

  const prontas = solicitacoes.filter((s) => !problemasSolicitacao(s).length)

  const gerarTodas = async () => {
    if (!prontas.length) return
    setGerando('todas')
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const falhas: string[] = []
      for (const s of prontas) {
        try {
          zip.file(nomeArquivoCotacao(s.numero), await gerarPlanilhaCotacao(paraEnvio(s)))
        } catch (err) {
          falhas.push(`Sol. ${s.numero}: ${textoErro(err)}`)
        }
      }
      const geradas = prontas.length - falhas.length
      if (geradas) baixar(await zip.generateAsync({ type: 'blob' }), `Cotacoes_${geradas}.zip`)
      if (falhas.length) toast.show(`Não geradas: ${falhas.join(' · ')}`, 'error')
      else toast.show(`${contar(geradas, 'planilha')} no .zip`)
    } finally {
      setGerando(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gerar cotação</h1>
        <p className="max-w-xl text-sm text-slate-500">
          Envie o PDF do <strong className="font-semibold text-slate-700">Relatório de Solicitação de Compras</strong> do SoulMV
          para montar a planilha em branco, ou o <strong className="font-semibold text-slate-700">Relatório geral de PDC</strong> do
          Bionexo para trazer os preços dos fornecedores (até {MAX_FORNECEDORES_COTACAO}) — as marcas vão numa aba à parte.
        </p>
      </header>

      {/* Envio */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setArrastando(true)
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault()
          setArrastando(false)
          void lerArquivos(Array.from(e.dataTransfer.files))
        }}
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          arrastando ? 'border-blue-400 bg-blue-50/60' : 'border-slate-300 bg-white'
        }`}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-status-blue-bg text-status-blue">
          <Upload className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-slate-800">Arraste os PDFs aqui</p>
          <p className="text-sm text-slate-500">Um ou vários arquivos · Solicitação de Compras (SoulMV) ou Relatório geral de PDC (Bionexo)</p>
        </div>
        <Button variant="outline" onClick={() => inputRef.current?.click()}>
          <FileText className="h-4 w-4" aria-hidden /> Escolher PDFs
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          aria-label="Escolher PDFs de solicitação de compras"
          onChange={(e) => {
            void lerArquivos(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {arquivos.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-live="polite">
          {arquivos.map((a) => (
            <li key={a.id} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              {a.estado === 'lendo' && <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-status-blue" aria-hidden />}
              {a.estado === 'ok' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-green" aria-hidden />}
              {a.estado === 'erro' && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-red" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-800">{a.nome}</p>
                <p className={`text-xs ${a.estado === 'erro' ? 'text-status-red' : 'text-slate-500'}`}>
                  {a.estado === 'lendo' ? 'Lendo…' : a.mensagem}
                </p>
              </div>
              {a.estado !== 'lendo' && (
                <button
                  type="button"
                  onClick={() => setArquivos((l) => l.filter((x) => x.id !== a.id))}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-600"
                  aria-label={`Tirar ${a.nome} da lista`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {solicitacoes.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-soft-sm backdrop-blur sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-slate-600">
            <strong className="text-slate-900">{solicitacoes.length}</strong> {plural(solicitacoes.length, 'solicitação')} ·{' '}
            <strong className="text-slate-900">{prontas.length}</strong> {plural(prontas.length, 'pronta')} para gerar
          </p>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setSolicitacoes([])
                setArquivos([])
              }}
            >
              Limpar tudo
            </Button>
            <Button onClick={() => void gerarTodas()} loading={gerando === 'todas'} disabled={!prontas.length || !!gerando}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden /> Gerar todas (.zip)
            </Button>
          </div>
        </div>
      )}

      {solicitacoes.map((s) => (
        <CartaoSolicitacao
          key={s.id}
          sol={s}
          gerando={gerando === s.id}
          bloqueado={!!gerando}
          onChange={(mudar) => atualizar(s.id, mudar)}
          onGerar={() => void gerarUma(s)}
          onRemover={() => setSolicitacoes((l) => l.filter((x) => x.id !== s.id))}
          onUsarRodapeEmTodas={
            solicitacoes.length > 1
              ? () => {
                  setSolicitacoes((l) => l.map((x) => (x.id === s.id ? x : { ...x, condicoes: copiarCondicoes(s.condicoes) })))
                  toast.show(`Rodapé da Sol. ${s.numero} copiado para as outras ${contar(solicitacoes.length - 1, 'solicitação')}.`)
                }
              : undefined
          }
        />
      ))}
    </div>
  )
}

interface CartaoProps {
  sol: SolicitacaoCotacao
  gerando: boolean
  bloqueado: boolean
  onChange: (mudar: (s: SolicitacaoCotacao) => SolicitacaoCotacao) => void
  onGerar: () => void
  onRemover: () => void
  onUsarRodapeEmTodas?: () => void
}

function CartaoSolicitacao({ sol, gerando, bloqueado, onChange, onGerar, onRemover, onUsarRodapeEmTodas }: CartaoProps) {
  const problemas = problemasSolicitacao(sol)
  const incluidos = itensIncluidos(sol).length
  const todosMarcados = incluidos === sol.itens.length && sol.itens.length > 0
  const idBase = `sol-${sol.id}`

  const mudarItem = (id: string, campo: Partial<ItemCotacao>) =>
    onChange((s) => ({ ...s, itens: s.itens.map((i) => (i.id === id ? { ...i, ...campo } : i)) }))

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-soft-sm" aria-labelledby={`${idBase}-titulo`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h2 id={`${idBase}-titulo`} className="text-base font-bold text-slate-900">
            Solicitação {sol.numero || '—'}
          </h2>
          <p className="truncate text-xs text-slate-500">Lida de {sol.arquivo}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onRemover} disabled={bloqueado}>
            <Trash2 className="h-4 w-4" aria-hidden /> Remover
          </Button>
          <Button onClick={onGerar} loading={gerando} disabled={bloqueado || problemas.length > 0}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden /> Gerar planilha
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr_1fr]">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Nº da solicitação
          <input className={CAMPO} inputMode="numeric" value={sol.numero} onChange={(e) => onChange((s) => ({ ...s, numero: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Solicitante
          <input className={CAMPO} value={sol.solicitante} onChange={(e) => onChange((s) => ({ ...s, solicitante: e.target.value }))} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
          Centro de custos
          <input
            className={CAMPO}
            value={sol.centroCustos}
            placeholder="FUSVE - HUV/CIS"
            onChange={(e) => onChange((s) => ({ ...s, centroCustos: e.target.value }))}
          />
        </label>
      </div>

      {problemas.length > 0 && (
        <div role="alert" className="flex gap-2 rounded-lg border border-status-amber/40 bg-status-amber-bg/60 px-3 py-2 text-sm text-status-amber">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <ul className="flex flex-col gap-0.5">
            {problemas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <input
            type="checkbox"
            className="h-4 w-4 accent-blue-600"
            checked={todosMarcados}
            onChange={(e) => onChange((s) => ({ ...s, itens: s.itens.map((i) => ({ ...i, incluir: e.target.checked })) }))}
            aria-label="Marcar ou desmarcar todos os itens"
          />
          <span className="flex-1">
            Itens · {incluidos} de {sol.itens.length} na planilha
            {incluidos > CAPACIDADE_COTACAO && <span className="ml-1 normal-case text-status-red">(máximo {CAPACIDADE_COTACAO})</span>}
          </span>
        </div>

        <ol className="flex flex-col gap-2">
          {sol.itens.map((it, idx) => (
            <li
              key={it.id}
              className={`grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-2 rounded-lg px-1 py-1 sm:grid-cols-[auto_2.5rem_1fr_6rem_6rem_auto] sm:items-center ${
                it.incluir ? '' : 'opacity-50'
              }`}
            >
              <input
                type="checkbox"
                className="mt-2.5 h-4 w-4 accent-blue-600 sm:mt-0"
                checked={it.incluir}
                onChange={(e) => mudarItem(it.id, { incluir: e.target.checked })}
                aria-label={`Incluir o item ${idx + 1} na planilha`}
              />
              <span className="hidden text-center text-xs tabular-nums text-slate-500 sm:block" title={`Seq. ${it.seq} no PDF`}>
                {it.seq}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <textarea
                  rows={1}
                  className={`${CAMPO} field-sizing-content h-auto min-h-9 resize-none py-1.5 leading-snug`}
                  value={it.descricao}
                  onChange={(e) => mudarItem(it.id, { descricao: e.target.value })}
                  aria-label={`Descrição do item ${idx + 1}`}
                  placeholder="Descrição do produto"
                />
                {sol.bionexo && <ResumoItemBionexo sol={sol} itemId={it.id} codigo={it.codigo} />}
              </div>
              <button
                type="button"
                onClick={() => onChange((s) => ({ ...s, itens: s.itens.filter((i) => i.id !== it.id) }))}
                className="mt-1.5 rounded p-1 text-slate-500 hover:bg-status-red-bg hover:text-status-red sm:order-last sm:mt-0"
                aria-label={`Remover o item ${idx + 1}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <div className="col-span-3 col-start-2 grid grid-cols-2 gap-2 sm:contents">
                <input
                  className={`${CAMPO} text-right tabular-nums`}
                  inputMode="decimal"
                  value={it.quantidade}
                  onChange={(e) => mudarItem(it.id, { quantidade: e.target.value })}
                  aria-label={`Quantidade do item ${idx + 1}`}
                />
                <input
                  className={`${CAMPO} uppercase`}
                  value={it.unidade}
                  maxLength={10}
                  onChange={(e) => mudarItem(it.id, { unidade: e.target.value })}
                  aria-label={`Unidade do item ${idx + 1}`}
                />
              </div>
            </li>
          ))}
        </ol>

        <div>
          <Button
            variant="outline"
            onClick={() => onChange((s) => ({ ...s, itens: [...s.itens, itemVazio(s.itens.length + 1)] }))}
          >
            <Plus className="h-4 w-4" aria-hidden /> Adicionar item
          </Button>
        </div>
      </div>

      {sol.bionexo && <FornecedoresBionexo idBase={idBase} sol={sol} onChange={onChange} />}

      <RodapeCotacao
        idBase={idBase}
        condicoes={sol.condicoes}
        onChange={(mudar) => onChange((s) => ({ ...s, condicoes: mudar(s.condicoes) }))}
        onUsarEmTodas={onUsarRodapeEmTodas}
      />
    </section>
  )
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 })

function ResumoItemBionexo({ sol, itemId, codigo }: { sol: SolicitacaoCotacao; itemId: string; codigo?: string }) {
  const { respostas, menor } = respostasDoItem(sol, itemId)
  return (
    <p className="px-1 text-xs text-slate-500">
      {codigo && <span className="mr-2 tabular-nums">Cód. {codigo}</span>}
      {respostas ? (
        <>
          {contar(respostas, 'resposta')}
          {menor != null && (
            <>
              {' '}· menor <strong className="font-semibold text-slate-700">{BRL.format(menor)}</strong>
            </>
          )}
        </>
      ) : (
        <span className="text-status-amber">Nenhum fornecedor respondeu</span>
      )}
    </p>
  )
}

interface FornecedoresProps {
  idBase: string
  sol: SolicitacaoCotacao
  onChange: (mudar: (s: SolicitacaoCotacao) => SolicitacaoCotacao) => void
}

/** Escolha dos fornecedores do Bionexo que vão para a planilha (item 122). */
function FornecedoresBionexo({ idBase, sol, onChange }: FornecedoresProps) {
  const resumo = resumoFornecedores(sol)
  const escolhidos = new Set(sol.bionexo?.fornecedores ?? [])
  const cheio = escolhidos.size >= MAX_FORNECEDORES_COTACAO
  const total = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

  return (
    <div className="flex flex-col gap-2 border-t border-slate-100 pt-4" role="group" aria-labelledby={`${idBase}-forn`}>
      <div>
        <h2 id={`${idBase}-forn`} className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Fornecedores (Bionexo) · {escolhidos.size} de {MAX_FORNECEDORES_COTACAO} na planilha
        </h2>
        <p className="text-xs text-slate-500">
          Vêm marcados primeiro os que têm o menor preço em mais itens. Os desmarcados continuam na aba “Respostas”, com
          marca e observação.
        </p>
      </div>
      {resumo.length === 0 ? (
        <p className="text-sm text-status-amber">Nenhuma resposta com preço no relatório.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
          {resumo.map((f) => {
            const marcado = escolhidos.has(f.nome)
            return (
              <li key={f.nome}>
                <label
                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    marcado ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200'
                  } ${!marcado && cheio ? 'opacity-60' : 'cursor-pointer hover:border-blue-300'}`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-blue-600"
                    checked={marcado}
                    disabled={!marcado && cheio}
                    onChange={() => onChange((s) => alternarFornecedor(s, f.nome))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-800">{f.nome}</span>
                    <span className="flex flex-wrap gap-x-3 text-xs text-slate-500">
                      <span>{contar(f.itens, 'item cotado')}</span>
                      {f.vitorias > 0 && (
                        <span className="inline-flex items-center gap-1 text-status-green">
                          <Trophy className="h-3 w-3" aria-hidden /> menor preço em {f.vitorias}
                        </span>
                      )}
                      <span className="tabular-nums">{total.format(f.total)}</span>
                    </span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      {cheio && resumo.length > MAX_FORNECEDORES_COTACAO && (
        <p className="text-xs text-slate-500">Para trocar, desmarque um fornecedor antes de marcar outro.</p>
      )}
    </div>
  )
}

interface RodapeProps {
  idBase: string
  condicoes: CondicaoCotacao[]
  onChange: (mudar: (c: CondicaoCotacao[]) => CondicaoCotacao[]) => void
  onUsarEmTodas?: () => void
}

/** Rodapé da planilha (item 121): Data Entrega, Frete, Forma Pagto, Disponibilidade e campos extras. */
function RodapeCotacao({ idBase, condicoes, onChange, onUsarEmTodas }: RodapeProps) {
  const mudar = (id: string, campo: Partial<CondicaoCotacao>) =>
    onChange((l) => l.map((c) => (c.id === id ? { ...c, ...campo } : c)))
  const usados = new Set(condicoes.map((c) => c.rotulo.trim().toLowerCase()))
  const sugestoes = SUGESTOES_CONDICAO.filter((r) => !usados.has(r.toLowerCase()))
  const cheio = condicoes.length >= MAX_CONDICOES

  return (
    <div className="flex flex-col gap-2 border-t border-slate-100 pt-4" role="group" aria-labelledby={`${idBase}-rodape`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h2 id={`${idBase}-rodape`} className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rodapé da planilha · {condicoes.length} de {MAX_CONDICOES} campos
          </h2>
          <p className="text-xs text-slate-500">
            O valor preenchido vai para a coluna de todos os fornecedores. Deixe em branco para o fornecedor preencher.
          </p>
        </div>
        {onUsarEmTodas && (
          <Button variant="ghost" onClick={onUsarEmTodas}>
            <Copy className="h-4 w-4" aria-hidden /> Usar em todas as solicitações
          </Button>
        )}
      </div>

      <ul className="flex flex-col gap-2">
        {condicoes.map((c, idx) => (
          <li key={c.id} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[13rem_1fr_auto] sm:items-center">
            {c.fixo ? (
              <span
                className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 text-sm font-medium text-slate-700"
                title="O frete entra no total de cada fornecedor, por isso não pode sair nem mudar de nome."
              >
                <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden /> {c.rotulo}
              </span>
            ) : (
              <input
                className={`${CAMPO} font-medium`}
                value={c.rotulo}
                maxLength={40}
                placeholder="Nome do campo (ex.: Marca)"
                onChange={(e) => mudar(c.id, { rotulo: e.target.value })}
                aria-label={`Nome do campo ${idx + 1} do rodapé`}
              />
            )}
            {c.fixo ? (
              <span className="sm:hidden" />
            ) : (
              <button
                type="button"
                onClick={() => onChange((l) => l.filter((x) => x.id !== c.id))}
                className="rounded p-1 text-slate-500 hover:bg-status-red-bg hover:text-status-red sm:order-last"
                aria-label={`Remover o campo ${c.rotulo || idx + 1} do rodapé`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <input
              className={`${CAMPO} col-span-2 sm:col-span-1`}
              value={c.valor}
              maxLength={200}
              placeholder={
                c.fixo
                  ? 'Valor em R$ ou CIF/FOB — em branco: cada fornecedor informa'
                  : /data/i.test(c.rotulo)
                    ? 'DD/MM/AAAA ou texto — em branco: cada fornecedor informa'
                    : 'Em branco: cada fornecedor informa'
              }
              inputMode={c.fixo ? 'decimal' : undefined}
              onChange={(e) => mudar(c.id, { valor: e.target.value })}
              aria-label={`Valor de ${c.rotulo || `campo ${idx + 1}`} para todos os fornecedores`}
            />
            {c.fixo && <span className="hidden w-6 sm:order-last sm:block" />}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={cheio} onClick={() => onChange((l) => [...l, novaCondicao()])}>
          <Plus className="h-4 w-4" aria-hidden /> Adicionar campo
        </Button>
        {!cheio &&
          sugestoes.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChange((l) => [...l, novaCondicao(r)])}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              + {r}
            </button>
          ))}
      </div>
    </div>
  )
}
