import { AlertTriangle, FileText, StickyNote, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Produto } from '@/data/produtos'
import { useAbrirPdfParecer } from '@/hooks/usePareceres'
import { useAbrirAnexo, useAnexosParecer } from '@/hooks/useParecerAnexos'
import type { Parecer } from '@/types'
import { CATEGORIAS_MARCA, temAlgumaMarca, temConteudoParecer } from '@/utils/marcas'
import { FornecedorPadraoFaixa } from './FornecedorPadrao'
import { MarcasBadge } from './MarcasBadge'

interface ParecerCardProps {
  produto: Produto
  parecer: Parecer | null
  marcasSugeridas: string[]
}

export function ParecerCard({ produto, parecer, marcasSugeridas }: ParecerCardProps) {
  const semParecer = !parecer || !temConteudoParecer(parecer)
  const abrirPdf = useAbrirPdfParecer()
  const { data: anexos = [] } = useAnexosParecer(produto.cod)
  const abrirAnexo = useAbrirAnexo()

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-soft-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span className="rounded bg-status-blue-bg px-2 py-1 font-mono text-xs font-bold text-status-blue">
          {produto.cod}
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-800">{produto.nome}</div>
          <div className="text-xs text-slate-500">{produto.cat}</div>
        </div>
        {parecer && (
          <Link
            to={`/pareceres/base/${encodeURIComponent(parecer.cod)}`}
            className="ml-auto shrink-0 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-slate-50"
          >
            Abrir parecer →
          </Link>
        )}
        {parecer && (parecer.pdfPath || parecer.pdfDataUrl) && (
          <button
            type="button"
            onClick={() => abrirPdf.abrir(parecer)}
            title="PDF geral do parecer — não vinculado a uma marca específica; veja o clipe ao lado de cada marca abaixo"
            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Parecer geral
          </button>
        )}
      </div>

      <div className="p-4">
        {semParecer ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-1.5 text-sm text-slate-500"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Produto sem parecer técnico cadastrado.</p>
            {marcasSugeridas.length > 0 && (
              <div className="rounded-md border border-status-purple-bg bg-status-purple-bg/40 p-3">
                <p className="mb-2 text-xs font-semibold text-status-purple">
                  Marcas reconhecidas para {produto.cat} — sem parecer cadastrado
                </p>
                <div className="flex flex-wrap gap-1">
                  {marcasSugeridas.map((m) => (
                    <span key={m} className="rounded bg-white px-1.5 py-0.5 text-[11px] text-status-purple">
                      {m}
                    </span>
                  ))}
                </div>
                <p className="mt-2 flex items-center gap-1 text-[11px] text-status-purple">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Sugestão de mercado — não substitui avaliação técnica formal.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {parecer!.requisitoTecnico && (
              <div className="rounded-md border border-status-amber/40 bg-status-amber-bg px-3 py-2">
                <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-status-amber"><Wrench className="h-3 w-3" aria-hidden="true" /> Requisito técnico de compra</div>
                <p className="mt-0.5 whitespace-pre-line text-sm font-medium text-slate-800">{parecer!.requisitoTecnico}</p>
              </div>
            )}
            {temAlgumaMarca(parecer!) ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {CATEGORIAS_MARCA.map(({ key, label, descricao }) => (
                  <div key={key}>
                    <div className="mb-1 text-xs font-semibold text-slate-600">
                      {label} <span className="font-normal text-slate-500">— {descricao}</span>
                    </div>
                    <MarcasBadge marcas={parecer![key]} categoria={key} anexos={anexos} onAbrirAnexo={(a) => abrirAnexo.abrir(a.pdfPath)} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Sem marca definida — qualquer marca serve, desde que atenda ao requisito acima.
              </p>
            )}
            <FornecedorPadraoFaixa fornecedorId={parecer!.fornecedorPadraoId} />
            {parecer!.observacao && (
              <div className="flex gap-1.5 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <StickyNote className="mt-px h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" /> {parecer!.observacao}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
