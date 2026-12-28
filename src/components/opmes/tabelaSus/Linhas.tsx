import { Star } from 'lucide-react'
import { rotuloTipo, rotuloUso, type CirurgiaSus, type UsoSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus, formatarReais, nomeForma, trechosDaBusca, type HistoricoSus, type ItemSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

function Grifado({ texto, busca }: { texto: string; busca: string }) {
  return trechosDaBusca(texto, busca).map((t, n) => (t.marcado ? <mark key={n} className="rounded-sm bg-status-amber-bg text-status-amber">{t.texto}</mark> : t.texto))
}

const LINHA = 'flex items-start gap-3 border-t border-slate-100 px-3 py-2.5 first:border-t-0'

interface LinhaMaterialProps {
  item: ItemSus
  busca: string
  aberto: boolean
  /** Quanto a cirurgia escolhida aceita deste item. */
  uso?: UsoSus
  historico?: HistoricoSus
  comparando: boolean
  favorito: boolean
  onAbrir: () => void
  onComparar: () => void
  onFavoritar: () => void
}

export function LinhaMaterial({ item, busca, aberto, uso, historico, comparando, favorito, onAbrir, onComparar, onFavoritar }: LinhaMaterialProps) {
  const quantidade = uso && rotuloUso(uso)
  return (
    <li className={`${LINHA} ${aberto ? 'bg-status-blue-bg' : 'hover:bg-slate-50'}`}>
      <input type="checkbox" checked={comparando} onChange={onComparar} aria-label={`Comparar ${item.nome}`} title="Marcar para comparar" className="mt-1 h-4 w-4 shrink-0" />
      <button type="button" onClick={onAbrir} aria-current={aberto || undefined} className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 text-left sm:flex-row sm:justify-between">
        <span className="min-w-0">
          <span className="block break-words text-sm font-medium text-slate-800"><Grifado texto={item.nome} busca={busca} /></span>
          <span className="block text-xs tabular-nums text-slate-500">{formatarCodigoSus(item.codigo)} · {nomeForma(item.codigo)}</span>
          {historico && (historico.novo || historico.mudou) && <span className="block text-xs text-status-blue">{historico.novo ? 'Item novo na tabela' : 'Valor mudou'}</span>}
        </span>
        <span className="flex shrink-0 flex-wrap gap-x-4 sm:w-44 sm:flex-col sm:items-end">
          <Valores item={item} />
          {quantidade && <span className="text-xs tabular-nums text-slate-600">{quantidade}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={onFavoritar}
        aria-pressed={favorito}
        aria-label={`Favoritar ${item.nome}`}
        title={favorito ? 'Tirar dos favoritos' : 'Marcar como favorito'}
        className="-m-1.5 shrink-0 rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
      >
        <Star className={`h-4 w-4 ${favorito ? 'fill-amber-400 text-amber-500' : ''}`} aria-hidden="true" />
      </button>
    </li>
  )
}

function Valores({ item }: { item: ItemSus }) {
  if (item.sh === null || item.sa === null || !item.valor) return <Valor valor={item.valor} rotulo="" />
  return (
    <>
      {item.sh > 0 && <Valor valor={item.sh} rotulo="internação" />}
      {item.sa > 0 && <Valor valor={item.sa} rotulo="ambulatorial" />}
    </>
  )
}

function Valor({ valor, rotulo }: { valor: number; rotulo: string }) {
  return (
    <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">
      {formatarReais(valor)}{rotulo && <span className="text-xs font-normal text-slate-500"> {rotulo}</span>}
    </span>
  )
}

export function LinhaCirurgia({ cirurgia, materiais, busca, aberto, onAbrir }: { cirurgia: CirurgiaSus; materiais: number; busca: string; aberto: boolean; onAbrir: () => void }) {
  return (
    <li className={`${LINHA} ${aberto ? 'bg-status-blue-bg' : 'hover:bg-slate-50'}`}>
      <button type="button" onClick={onAbrir} aria-current={aberto || undefined} className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 text-left sm:flex-row sm:justify-between">
        <span className="min-w-0">
          <span className="block break-words text-sm font-medium text-slate-800"><Grifado texto={cirurgia.nome} busca={busca} /></span>
          <span className="block text-xs tabular-nums text-slate-500">{formatarCodigoSus(cirurgia.codigo)} · {rotuloTipo(cirurgia)}</span>
        </span>
        <span className="shrink-0 text-xs tabular-nums text-slate-600">{contar(materiais, 'material', 'materiais')}</span>
      </button>
    </li>
  )
}
