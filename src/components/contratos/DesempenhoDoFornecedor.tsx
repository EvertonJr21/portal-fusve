import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ClasseBadge } from '@/components/ocs/desempenho'
import { useAvaliacoesEntrega } from '@/hooks/useDesempenhoEntrega'
import type { ContratoHeader } from '@/types'
import { desempenhoPorFornecedor, formatarDias, formatarPct, ligarContratosFornecedores } from '@/utils/kpis'
import { contar } from '@/utils/texto'

/**
 * Como o fornecedor do contrato vem entregando as OCs do hospital ativo (item 92)
 * — mesma nota A–D e OTIF do Desempenho de Entrega. O contrato não guarda o código
 * do fornecedor no SoulMV; o casamento é por CNPJ ou nome idêntico.
 */
export function DesempenhoDoFornecedor({ contrato }: { contrato: ContratoHeader }) {
  const { avaliacoes, forns, isLoading } = useAvaliacoesEntrega()

  const dados = useMemo(() => {
    const fornId = ligarContratosFornecedores([contrato], forns).fornecedorDoContrato.get(contrato.id)
    if (fornId === undefined) return null
    const d = desempenhoPorFornecedor(avaliacoes.filter((a) => a.oc.fornecedorId === fornId), forns)[0] ?? null
    return { fornId, d }
  }, [contrato, avaliacoes, forns])

  return (
    <div>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Entregas deste fornecedor</h3>
      {isLoading ? (
        <p className="text-xs text-slate-500">Carregando…</p>
      ) : !dados ? (
        <p className="text-xs text-slate-500">
          Fornecedor não encontrado no cadastro do SoulMV pelo CNPJ nem pelo nome — sem OCs para comparar.
        </p>
      ) : !dados.d ? (
        <p className="text-xs text-slate-500">Nenhuma OC deste fornecedor no hospital ativo.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs text-slate-600">
          <ClasseBadge classe={dados.d.classe} avaliadas={dados.d.resumo.avaliadas} />
          <span>
            OTIF <strong className="text-slate-800">{formatarPct(dados.d.resumo.otif)}</strong>
          </span>
          <span>
            Lead time <strong className="text-slate-800">{formatarDias(dados.d.resumo.leadTimeMediana)}</strong>
          </span>
          <span>{contar(dados.d.resumo.avaliadas, 'OC avaliada')}</span>
          {dados.d.resumo.abertasVencidas > 0 && <span className="text-status-red">{contar(dados.d.resumo.abertasVencidas, 'aberta vencida')}</span>}
          <Link to={`/ocs/fornecedores/${dados.fornId}`} className="font-medium text-blue-700 hover:underline">
            Ver fornecedor →
          </Link>
        </div>
      )}
    </div>
  )
}
