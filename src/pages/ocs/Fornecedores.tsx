import { Eye, Pencil, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { Table, TableHead } from '@/components/ui/Table'
import { FornecedorForm } from '@/components/ocs/FornecedorForm'
import { useDesfazer } from '@/hooks/useDesfazer'
import { useExcluirFornecedor, useFornecedores } from '@/hooks/useFornecedores'
import { useHospital } from '@/hooks/useHospital'
import { useOCs } from '@/hooks/useOCs'
import { useToast } from '@/hooks/useToast'
import type { Fornecedor } from '@/types'
import { textoErro } from '@/utils/erro'
import { fornecedoresSemContato } from '@/utils/fornecedores'
import { normalizarTexto } from '@/utils/produtos'
import { contar } from '@/utils/texto'

const PG = 20

export default function Fornecedores() {
  const { data: forns = [], isLoading, error } = useFornecedores()
  const { hospitalId } = useHospital()
  const { data: ocs = [] } = useOCs(hospitalId)
  const [params, setParams] = useSearchParams()
  const soSemContato = params.get('filtro') === 'sem_contato'
  const excluir = useExcluirFornecedor()
  const toast = useToast()
  const desfazer = useDesfazer()
  const navigate = useNavigate()

  const [busca, setBusca] = useState('')
  const [pagina, setPagina] = useState(0)
  const [modal, setModal] = useState<'novo' | Fornecedor | null>(null)

  const semContato = useMemo(() => fornecedoresSemContato(forns, ocs), [forns, ocs])
  const filtrados = useMemo(() => {
    const base = soSemContato ? semContato.map((s) => s.forn) : forns
    const palavras = normalizarTexto(busca).split(' ').filter(Boolean)
    if (!palavras.length) return base
    const digitos = busca.replace(/\D/g, '')
    return base.filter((f) => {
      const nome = normalizarTexto(f.nome)
      return (
        palavras.every((p) => nome.includes(p)) ||
        String(f.id).includes(busca.trim()) ||
        (digitos.length >= 3 && (f.cnpj ?? '').replace(/\D/g, '').includes(digitos))
      )
    })
  }, [forns, semContato, soSemContato, busca])
  const abertasDe = useMemo(() => new Map(semContato.map((s) => [s.forn.id, s.abertas])), [semContato])
  const inicio = pagina * PG
  const paginados = filtrados.slice(inicio, inicio + PG)

  const handleExcluir = async (f: Fornecedor) => {
    try {
      await excluir.mutateAsync(f.id)
      desfazer(`Fornecedor ${f.nome} excluído`, 'forns', f.id, ['forns'])
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao excluir fornecedor'), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Cadastro de Fornecedores</h1>
          <p className="text-sm text-slate-500">Contatos usados na cobrança de OCs e escolha de fornecedor em outros módulos (ex: OPME)</p>
        </div>
        <Button onClick={() => setModal('novo')}>+ Novo Fornecedor</Button>
      </div>

      <input
        type="text"
        placeholder="Buscar por nome, ID ou CNPJ…"
        className="w-full max-w-sm rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value)
          setPagina(0)
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { rotulo: 'Todos', n: forns.length, ativo: !soSemContato, filtro: null },
          { rotulo: 'Com OC aberta e sem contato', n: semContato.length, ativo: soSemContato, filtro: 'sem_contato' },
        ].map((v) => (
          <button
            key={v.rotulo}
            type="button"
            aria-pressed={v.ativo}
            onClick={() => {
              setParams(v.filtro ? { filtro: v.filtro } : {}, { replace: true })
              setPagina(0)
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium ${v.ativo ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
          >
            {v.rotulo} <span className="tabular-nums">({v.n})</span>
          </button>
        ))}
      </div>
      {soSemContato && (
        <p className="max-w-3xl text-sm text-slate-500">
          Sem e-mail nem WhatsApp não dá para cobrar pelo portal. Abra em Editar e use "Buscar contato na Receita" para achar pelo CNPJ.
        </p>
      )}

      {error && <p className="text-sm text-status-red">{textoErro(error, 'Erro ao carregar fornecedores')}</p>}
      {isLoading ? (
        <SkeletonRows colunas={6} />
      ) : (
        <>
          <Table>
            <TableHead>
              <tr>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">ID</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Nome</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">CNPJ</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">E-mail</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">WhatsApp</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Contato</th>
                <th className="px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Ações</th>
              </tr>
            </TableHead>
            <tbody>
              {paginados.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-500">
                    {soSemContato && !busca ? 'Todos os fornecedores com OC aberta têm contato.' : 'Nenhum fornecedor encontrado.'}
                  </td>
                </tr>
              )}
              {paginados.map((f) => (
                <tr
                  key={f.id}
                  onClick={(e) => {
                    // Clique na linha abre a página do fornecedor (desempenho, OCs e contratos).
                    if ((e.target as HTMLElement).closest('button, a')) return
                    navigate(`/ocs/fornecedores/${f.id}`)
                  }}
                  className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                >
                  <td className="px-3 py-2 font-mono text-xs">{f.id}</td>
                  <td className="px-3 py-2 text-xs font-medium text-slate-800">
                    <Link to={`/ocs/fornecedores/${f.id}`} className="hover:text-blue-700 hover:underline">
                      {f.nome}
                    </Link>
                    {soSemContato && (
                      <span className="ml-2 font-normal text-slate-500">{contar(abertasDe.get(f.id) ?? 0, 'OC aberta', 'OCs abertas')}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-slate-500">{f.cnpj || '—'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{f.email || '—'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{f.wpp || '—'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{f.contatoNome || '—'}</td>
                  <td className="px-3 py-2 text-xs">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        title="Abrir página do fornecedor"
                        onClick={() => navigate(`/ocs/fornecedores/${f.id}`)}
                        className="rounded border border-slate-200 px-1.5 py-1 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Editar"
                        onClick={() => setModal(f)}
                        className="rounded border border-slate-200 px-1.5 py-1 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Excluir"
                        onClick={() => handleExcluir(f)}
                        className="rounded border border-slate-200 px-1.5 py-1 text-status-red hover:bg-status-red-bg"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={pagina} pageSize={PG} totalItems={filtrados.length} onPageChange={setPagina} />
        </>
      )}

      {modal && <FornecedorForm forn={modal === 'novo' ? null : modal} onClose={() => setModal(null)} />}
    </div>
  )
}
