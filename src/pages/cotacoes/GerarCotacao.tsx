import { useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, FileText, Loader2, Plus, Trash2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/hooks/useToast'
import { gerarPlanilhaCotacao, lerSolicitacoesPdf } from '@/repositories/cotacaoRepository'
import {
  CAPACIDADE_COTACAO,
  deSolicitacaoLida,
  itemVazio,
  itensIncluidos,
  juntarSolicitacoes,
  nomeArquivoCotacao,
  paraEnvio,
  problemasSolicitacao,
  type ItemCotacao,
  type SolicitacaoCotacao,
} from '@/utils/cotacao'
import { textoErro } from '@/utils/erro'

/**
 * Cotações → Gerar cotação (item 120). Lê os PDFs "Relatório de Solicitação de
 * Compras" do SoulMV (função Python da Vercel), deixa revisar cabeçalho e itens
 * e gera a planilha de cotação da FUSVE (uma por solicitação, ou todas num .zip).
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
                  mensagem: `${novas.map((s) => `Sol. ${s.numero}`).join(', ')} · ${itens} item(ns)${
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
      else toast.show(`${geradas} planilha(s) no .zip`)
    } finally {
      setGerando(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold text-slate-900">Gerar cotação</h1>
        <p className="text-sm text-slate-500">
          Envie o PDF do <strong className="font-semibold text-slate-700">Relatório de Solicitação de Compras</strong> do SoulMV,
          confira os itens e baixe a planilha de cotação da FUSVE pronta para enviar aos fornecedores.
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
          <p className="text-sm text-slate-500">Um ou vários arquivos · cada PDF pode ter uma ou mais solicitações</p>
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
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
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
            <strong className="text-slate-900">{solicitacoes.length}</strong> solicitação(ões) ·{' '}
            <strong className="text-slate-900">{prontas.length}</strong> pronta(s) para gerar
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
}

function CartaoSolicitacao({ sol, gerando, bloqueado, onChange, onGerar, onRemover }: CartaoProps) {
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
              <span className="hidden text-center text-xs tabular-nums text-slate-400 sm:block" title={`Seq. ${it.seq} no PDF`}>
                {it.seq}
              </span>
              <textarea
                rows={1}
                className={`${CAMPO} field-sizing-content h-auto min-h-9 resize-none py-1.5 leading-snug`}
                value={it.descricao}
                onChange={(e) => mudarItem(it.id, { descricao: e.target.value })}
                aria-label={`Descrição do item ${idx + 1}`}
                placeholder="Descrição do produto"
              />
              <button
                type="button"
                onClick={() => onChange((s) => ({ ...s, itens: s.itens.filter((i) => i.id !== it.id) }))}
                className="mt-1.5 rounded p-1 text-slate-400 hover:bg-status-red-bg hover:text-status-red sm:order-last sm:mt-0"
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
    </section>
  )
}
