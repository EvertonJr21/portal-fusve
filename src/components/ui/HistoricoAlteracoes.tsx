import { useHistoricoAlteracoes } from '@/hooks/useHistorico'
import type { TabelaComHistorico } from '@/repositories/historicoRepository'
import { dataHora, descreverAlteracao } from '@/utils/historico'

interface Props {
  tabela: TabelaComHistorico
  registroId: string | number
  /** Quantas mostrar antes do "ver todas". */
  limite?: number
  /** Dentro de uma seção que já tem título. */
  semTitulo?: boolean
}

/**
 * Quem mudou o quê e quando (item 93). Some sozinho se a tabela de histórico
 * ainda não existe no banco (migration 202611110001 não rodada).
 */
export function HistoricoAlteracoes({ tabela, registroId, limite = 30, semTitulo }: Props) {
  const { data, error, isLoading } = useHistoricoAlteracoes(tabela, registroId)
  if (error || isLoading) return semTitulo ? <p className="text-xs text-slate-500">{isLoading ? 'Carregando…' : 'Histórico indisponível.'}</p> : null
  const itens = data ?? []
  return (
    <div>
      {!semTitulo && <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Histórico de alterações</h3>}
      {itens.length === 0 ? (
        <p className="text-xs text-slate-500">Nenhuma alteração registrada ainda.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {itens.slice(0, limite).map((a) => (
            <li key={a.id} className="rounded-md border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 text-xs">
              <div className="text-slate-700">{descreverAlteracao(a)}</div>
              <div className="text-[11px] text-slate-500">
                {dataHora(a.em)}
                {a.userEmail && ` · ${a.userEmail}`}
              </div>
            </li>
          ))}
          {itens.length > limite && <li className="text-[11px] text-slate-500">+ {itens.length - limite} alterações mais antigas</li>}
        </ul>
      )}
    </div>
  )
}
