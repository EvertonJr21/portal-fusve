import { Truck } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { SearchFornecedor } from '@/components/ocs/SearchFornecedor'
import { useContratos } from '@/hooks/useContratos'
import { useFornecedores } from '@/hooks/useFornecedores'
import type { ContratoHeader } from '@/types'
import { statusVigencia } from '@/utils/contrato'
import { ligarContratosFornecedores } from '@/utils/kpis'

/** Contratos/acordos ativos (dos dois hospitais) agrupados pelo fornecedor do cadastro. */
function useContratosAtivosPorFornecedor(): Map<number, ContratoHeader[]> {
  const { data: huv = [] } = useContratos('huv')
  const { data: mkr = [] } = useContratos('mkr')
  const { data: fornecedores = [] } = useFornecedores()
  return useMemo(() => {
    const vistos = new Set<string>()
    const ativos = [...huv, ...mkr].filter((c) => {
      if (vistos.has(c.id)) return false
      vistos.add(c.id)
      return c.status === 'Ativo' && statusVigencia(c) !== 'vencido'
    })
    return ligarContratosFornecedores(ativos, fornecedores).porFornecedor
  }, [huv, mkr, fornecedores])
}

interface CampoProps {
  value: number | null
  onChange: (id: number | null) => void
}

/** Campo opcional do formulário do parecer. */
export function FornecedorPadraoCampo({ value, onChange }: CampoProps) {
  const contratos = useContratosAtivosPorFornecedor()
  const comContrato = useMemo(() => new Set(contratos.keys()), [contratos])
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-slate-700">Fornecedor padrão</span>
      <span className="max-w-xl text-xs text-slate-500">
        Opcional — só para produtos comprados sempre de um fornecedor específico (ex.: distribuidor da marca
        com acordo comercial). Fica vazio na maioria dos pareceres.
      </span>
      <SearchFornecedor value={value} onChange={onChange} comContrato={comContrato} placeholder="Buscar fornecedor por nome, código ou CNPJ…" />
    </div>
  )
}

interface FaixaProps {
  fornecedorId: number | null | undefined
  /** `compacto`: uma linha, para listas e tabelas. */
  compacto?: boolean
}

/** Mostra o fornecedor padrão do parecer; não renderiza nada quando não há. */
export function FornecedorPadraoFaixa({ fornecedorId, compacto }: FaixaProps) {
  if (!fornecedorId) return null
  return compacto ? <FaixaCompacta fornecedorId={fornecedorId} /> : <FaixaCompleta fornecedorId={fornecedorId} />
}

function useNomeFornecedor(id: number): string {
  const { data: fornecedores = [] } = useFornecedores()
  return fornecedores.find((x) => x.id === id)?.nome ?? `Fornecedor ${id}`
}

/** Uma linha, para listas e tabelas (sem buscar contratos a cada linha). */
function FaixaCompacta({ fornecedorId }: { fornecedorId: number }) {
  const nome = useNomeFornecedor(fornecedorId)
  return (
    <div className="mt-1 flex min-w-0 items-center gap-1 text-[11px] text-slate-600" title="Fornecedor padrão de compra deste produto">
      <Truck className="h-3 w-3 shrink-0 text-blue-700" aria-hidden="true" />
      <span className="shrink-0 font-bold">Fornecedor padrão:</span>
      <span className="min-w-0 truncate">{nome}</span>
    </div>
  )
}

function FaixaCompleta({ fornecedorId }: { fornecedorId: number }) {
  const nome = useNomeFornecedor(fornecedorId)
  const contratos = useContratosAtivosPorFornecedor()
  const acordos = contratos.get(fornecedorId) ?? []
  const acordo = acordos[0]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-blue-200 bg-blue-50 px-3 py-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <Truck className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
        <span className="shrink-0 text-xs font-semibold text-slate-600">Fornecedor padrão</span>
        <Link to={`/ocs/fornecedores/${fornecedorId}`} className="min-w-0 truncate text-sm font-semibold text-blue-800 hover:underline">
          {nome}
        </Link>
      </div>
      {acordo ? (
        <Link to={`/contratos/${acordo.id}`} className="text-xs font-medium text-status-green hover:underline">
          {acordo.tipo} ativo{acordo.titulo ? ` — ${acordo.titulo}` : ''}
          {acordos.length > 1 ? ` (+${acordos.length - 1})` : ''} →
        </Link>
      ) : (
        <span className="text-xs text-slate-500">sem contrato ativo cadastrado</span>
      )}
    </div>
  )
}
