import { Button } from '@/components/ui/Button'
import { useHabilitacoesSus } from '@/hooks/useTabelaSus'
import { rotuloUso, type CirurgiaSus, type UsoSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus, formatarReais, type ItemSus } from '@/utils/tabelaSus'
import { Bloco, LinhaLigacao, Nomes } from './PainelItem'

interface PainelCirurgiaProps {
  cirurgia: CirurgiaSus
  usos: UsoSus[]
  itens: Map<string, ItemSus>
  onAbrirItem: (codigo: string) => void
  onFiltrar: () => void
}

/** Os materiais que o SUS aceita numa cirurgia ou procedimento. */
export function PainelCirurgia({ cirurgia, usos, itens, onAbrirItem, onFiltrar }: PainelCirurgiaProps) {
  const { data: habilitacoes, error } = useHabilitacoesSus(cirurgia.habilitacoes)
  const materiais = usos
    .flatMap((uso) => {
      const item = itens.get(uso.opme)
      return item ? [{ uso, item }] : []
    })
    .sort((a, b) => Number(b.uso.obrigatorio) - Number(a.uso.obrigatorio) || a.item.nome.localeCompare(b.item.nome, 'pt-BR'))
  const valor = ({ uso, item }: (typeof materiais)[number]) =>
    item.sh === null || item.sa === null ? item.valor : uso.atendimento === 'ambulatorial' ? item.sa : item.sh || item.sa

  return (
    <div className="flex flex-col gap-5 text-sm text-slate-700">
      <div>
        <h2 className="break-words text-lg xl:pr-8 font-semibold leading-snug text-slate-900">{cirurgia.nome}</h2>
        <p className="text-xs tabular-nums text-slate-500">{formatarCodigoSus(cirurgia.codigo)}</p>
        <p className="text-xs text-slate-500">{[cirurgia.area, cirurgia.tipo].filter(Boolean).join(' › ')}</p>
        <Button className="mt-3" onClick={onFiltrar}>Ver estes materiais na lista</Button>
      </div>
      <Bloco titulo={`Materiais que o SUS aceita (${materiais.length})`}>
        <ul className="divide-y divide-slate-100">
          {materiais.map((m) => (
            <LinhaLigacao
              key={m.item.codigo}
              nome={m.item.nome}
              onClick={() => onAbrirItem(m.item.codigo)}
              direita={<><strong className="text-sm text-slate-800">{formatarReais(valor(m))}</strong><br />{rotuloUso(m.uso)}</>}
            />
          ))}
        </ul>
      </Bloco>
      {cirurgia.habilitacoes.length > 0 && (
        <Bloco titulo={`Habilitações listadas no SIGTAP (${cirurgia.habilitacoes.length})`}>
          {error ? <p className="text-status-red">Erro ao carregar as habilitações: {error.message}</p> : <Nomes lista={habilitacoes ?? []} />}
        </Bloco>
      )}
    </div>
  )
}
