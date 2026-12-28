import { Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { useCidsECbosSus, useHabilitacoesSus } from '@/hooks/useTabelaSus'
import type { NomeSus } from '@/repositories/tabelaSusRepository'
import { rotuloTipo, rotuloUso, type UsoSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus, formatarReais, nomeForma, rotuloCompetencia, rotuloIdade, variacaoHistorico, type HistoricoSus, type ItemSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

interface PainelItemProps {
  item: ItemSus
  usos: UsoSus[]
  historico?: HistoricoSus
  /** Materiais que o SUS não aceita cobrar junto com este. */
  excludentes: ItemSus[]
  comparando: boolean
  favorito: boolean
  onComparar: () => void
  onFavoritar: () => void
  onAbrirItem: (codigo: string) => void
  onAbrirCirurgia: (codigo: string) => void
}

/** Tudo o que o SIGTAP diz de um material. */
export function PainelItem({ item, usos, historico, excludentes, comparando, favorito, onComparar, onFavoritar, onAbrirItem, onAbrirCirurgia }: PainelItemProps) {
  const d = item.detalhe
  const { data: codigos, error } = useCidsECbosSus(item.codigo, !!d)
  const { data: habilitacoes } = useHabilitacoesSus(d?.habilitacoes ?? [])
  const grupos = new Map<string, UsoSus[]>()
  for (const u of usos) grupos.set(rotuloTipo(u.cirurgia), [...(grupos.get(rotuloTipo(u.cirurgia)) ?? []), u])

  return (
    <div className="flex flex-col gap-5 text-sm text-slate-700">
      <div>
        <h2 className="break-words text-lg xl:pr-8 font-semibold leading-snug text-slate-900">{item.nome}</h2>
        <p className="text-xs tabular-nums text-slate-500">{formatarCodigoSus(item.codigo)} · {nomeForma(item.codigo)}</p>
        {item.sh === null || item.sa === null ? (
          <div className="mt-3 rounded-lg bg-slate-50 px-4 py-3"><Preco rotulo="Internação + ambulatorial" valor={item.valor} /></div>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 divide-x divide-slate-200 rounded-lg bg-slate-50">
              <div className="px-4 py-3"><Preco rotulo="Internação" valor={item.sh} /></div>
              <div className="px-4 py-3"><Preco rotulo="Ambulatorial" valor={item.sa} /></div>
            </div>
            {item.sh > 0 && item.sa > 0 && <p className="mt-1.5 text-xs text-slate-500">São valores de atendimentos diferentes: não some os dois.</p>}
            {item.valor === 0 && <p className="mt-1.5 text-xs text-slate-500">O SIGTAP publica este item com valor zero.</p>}
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={onComparar}>{comparando ? 'Tirar da comparação' : 'Comparar'}</Button>
          <Button variant="outline" onClick={onFavoritar} aria-pressed={favorito}>
            <Star className={`h-4 w-4 ${favorito ? 'fill-amber-400 text-amber-500' : ''}`} aria-hidden="true" /> {favorito ? 'Favorito' : 'Favoritar'}
          </Button>
        </div>
      </div>

      {d ? (
        <>
          <Bloco titulo="Descrição"><p>{d.descricao || <span className="text-slate-500">O SIGTAP não traz descrição deste item.</span>}</p></Bloco>
          <Bloco titulo="Regras">
            <dl className="grid grid-cols-[minmax(7rem,34%)_minmax(0,1fr)] gap-x-3 gap-y-1.5">
              <Linha rotulo="Quantidade máxima">{d.qtdMaxima ?? 'Não se aplica'}</Linha>
              <Linha rotulo="Idade">{rotuloIdade(d.idadeMin, d.idadeMax)}</Linha>
              <Linha rotulo="Atendimento">{d.modalidades.join(', ')}</Linha>
              <Linha rotulo="Registro">{d.registros.join(', ')}</Linha>
              <Linha rotulo="Financiamento">{d.financiamento}</Linha>
              <Linha rotulo="Exigências">{d.exigencias.join(', ')}</Linha>
              <Linha rotulo="Habilitação">{habilitacoes?.length ? <Nomes lista={habilitacoes} /> : ''}</Linha>
            </dl>
            {error && <p className="mt-2 text-xs text-status-red">Erro ao carregar CIDs e profissionais: {error.message}</p>}
            {!!codigos?.cids.length && <Abre titulo={`CIDs aceitos (${codigos.cids.length})`}><Nomes lista={codigos.cids} /></Abre>}
            {!!codigos?.cbos.length && <Abre titulo={`Profissionais (${codigos.cbos.length})`}><Nomes lista={codigos.cbos} /></Abre>}
          </Bloco>
        </>
      ) : item.sh !== null && (
        <p className="text-slate-500">Item novo na tabela: descrição, regras e cirurgias ainda não foram carregadas.</p>
      )}

      {historico && <Bloco titulo="Histórico do valor"><Historico h={historico} /></Bloco>}

      {excludentes.length > 0 && (
        <Bloco titulo="Não podem ser cobrados juntos">
          <ul className="divide-y divide-slate-100">
            {excludentes.map((e) => <LinhaLigacao key={e.codigo} nome={e.nome} onClick={() => onAbrirItem(e.codigo)} />)}
          </ul>
        </Bloco>
      )}

      <Bloco titulo={`Onde o SUS aceita (${usos.length})`}>
        {usos.length === 0 && <p className="text-slate-500">O SIGTAP não liga este item a nenhuma cirurgia ou procedimento.</p>}
        {[...grupos].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([tipo, lista], n) => (
          <Abre key={`${item.codigo}${tipo}`} titulo={`${tipo} (${lista.length})`} aberto={grupos.size < 4 || n === 0}>
            <ul className="divide-y divide-slate-100">
              {lista.map((u) => <LinhaLigacao key={u.cirurgia.codigo} nome={u.cirurgia.nome} direita={rotuloUso(u)} onClick={() => onAbrirCirurgia(u.cirurgia.codigo)} />)}
            </ul>
          </Abre>
        ))}
      </Bloco>
    </div>
  )
}

function Preco({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <>
      <p className="text-xs text-slate-500">{rotulo}</p>
      <p className={valor ? 'whitespace-nowrap text-xl font-bold tabular-nums text-slate-900 sm:text-2xl' : 'text-base text-slate-500'}>{valor ? formatarReais(valor) : 'Sem valor'}</p>
    </>
  )
}

export function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-semibold text-slate-900">{titulo}</h3>
      {children}
    </section>
  )
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  if (children === '') return null
  return (
    <>
      <dt className="text-slate-500">{rotulo}</dt>
      <dd className="break-words text-slate-800">{children}</dd>
    </>
  )
}

export function Nomes({ lista }: { lista: NomeSus[] }) {
  return <ul className="flex flex-col gap-0.5">{lista.map((n) => <li key={n.codigo}><span className="tabular-nums text-slate-500">{n.codigo}</span> {n.nome}</li>)}</ul>
}

function Abre({ titulo, aberto = false, children }: { titulo: string; aberto?: boolean; children: ReactNode }) {
  return (
    <details open={aberto} className="mt-1">
      <summary className="cursor-pointer break-words py-1.5 font-medium text-blue-700">{titulo}</summary>
      <div className="pb-2 pl-4">{children}</div>
    </details>
  )
}

export function LinhaLigacao({ nome, direita, onClick }: { nome: string; direita?: ReactNode; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-4 py-2 text-left hover:underline">
        <span className="min-w-0 break-words text-blue-700">{nome}</span>
        {direita && <span className="max-w-[45%] shrink-0 text-right text-xs tabular-nums text-slate-600">{direita}</span>}
      </button>
    </li>
  )
}

function Historico({ h }: { h: HistoricoSus }) {
  const primeiro = rotuloCompetencia(h.meses[0].competencia)
  const ultimo = rotuloCompetencia(h.meses[h.meses.length - 1].competencia)
  if (!h.mudou) return <p className="text-slate-500">{h.novo ? `Entrou na tabela em ${primeiro} e não mudou de valor desde então.` : `Mesmo valor de ${primeiro} a ${ultimo}.`}</p>
  const { campo, de, para, pct } = variacaoHistorico(h)
  const maior = Math.max(...h.meses.map((m) => m[campo]), 1)
  const duvida = h.meses.filter((m) => m.conferir).map((m) => rotuloCompetencia(m.competencia))
  return (
    <>
      <p className="mb-2">
        De {formatarReais(de)} para <strong>{formatarReais(para)}</strong>
        {pct !== null && ` (${pct > 0 ? '+' : ''}${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)`} desde {primeiro}.
      </p>
      <ul className="flex flex-col gap-1 text-xs tabular-nums">
        {h.meses.map((m) => (
          <li key={m.competencia} className="grid grid-cols-[3.75rem_minmax(0,1fr)_6rem] items-center gap-2">
            <span className="text-slate-500">{rotuloCompetencia(m.competencia)}</span>
            <span
              aria-hidden="true"
              className={`h-2.5 rounded-sm ${m.conferir ? 'border border-dashed border-status-amber' : 'bg-grafico-azul'}`}
              style={{ width: `${(m[campo] / maior) * 100}%` }}
            />
            <span className="text-right font-medium">{formatarReais(m[campo])}</span>
          </li>
        ))}
      </ul>
      {duvida.length > 0 && (
        <p className="mt-2 rounded-lg bg-status-amber-bg px-3 py-2 text-xs text-status-amber">
          {contar(duvida.length, 'mês a conferir', 'meses a conferir')}: {duvida.join(', ')}. O arquivo usado é anterior à republicação do DATASUS e pode trazer o valor antigo.
        </p>
      )}
    </>
  )
}
