import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ParecerCard } from '@/components/pareceres/ParecerCard'
import { ParecerForm } from '@/components/pareceres/ParecerForm'
import { SearchProduto } from '@/components/pareceres/SearchProduto'
import { Button } from '@/components/ui/Button'
import type { Produto } from '@/data/produtos'
import { useMarcasSugeridas } from '@/hooks/useMarcasSugeridas'
import { usePareceres } from '@/hooks/usePareceres'
import { useHistoricoConsultas } from '@/hooks/useHistoricoConsultas'

export default function Consultar() {
  const { data: pareceres = [] } = usePareceres()
  const { data: marcasSugeridas = {} } = useMarcasSugeridas()
  const { registrar } = useHistoricoConsultas()
  const [searchParams] = useSearchParams()

  const [produto, setProduto] = useState<Produto | null>(null)
  const [editando, setEditando] = useState(false)

  const parecer = produto ? pareceres.find((p) => p.cod === produto.cod) ?? null : null

  const handleSelect = (p: Produto) => {
    setProduto(p)
    setEditando(false)
    registrar({ cod: p.cod, nome: p.nome, tipo: 'consulta' })
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Consultar Parecer</h1>
        <p className="text-sm text-slate-500">Busque um produto pelo código ou nome</p>
      </div>

      <div className="max-w-xl">
        <SearchProduto onSelect={handleSelect} valorInicial={searchParams.get('produto') ?? ''} />
      </div>

      {produto && !editando && (
        <>
          <ParecerCard produto={produto} parecer={parecer} marcasSugeridas={marcasSugeridas[produto.cat] ?? []} />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => setEditando(true)}>
              {parecer ? 'Editar Parecer' : 'Cadastrar Parecer'}
            </Button>
            <Link to={`/pareceres/produto/${encodeURIComponent(produto.cod)}`} className="text-sm font-medium text-blue-700 hover:underline">
              Página do produto (contratos, preços e solicitações) →
            </Link>
          </div>
        </>
      )}

      {produto && editando && (
        <div className="max-w-2xl rounded-lg border border-slate-200 bg-white p-4 shadow-soft-sm">
          <ParecerForm produto={produto} parecerExistente={parecer} onSalvo={() => setEditando(false)} />
        </div>
      )}
    </div>
  )
}
