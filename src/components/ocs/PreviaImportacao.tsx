import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import type { FornecedorDoRelatorio } from '@/repositories/fornecedorRepository'
import { siglaHospital } from '@/utils/importacaoHospital'
import type { PlanoAcomp, PlanoOCs, PlanoSols } from '@/utils/importacaoPlano'
import { contar, plural } from '@/utils/texto'

/** Plano montado e ainda não gravado. `motivos`: por que cada linha inválida ficou de fora. */
export type PreviaTabela =
  | { tipo: 'ocs'; arquivo: string; plano: PlanoOCs; motivos: string[]; fornecedores: FornecedorDoRelatorio[] }
  | { tipo: 'sols'; arquivo: string; plano: PlanoSols; motivos: string[] }

export interface PreviaAcomp {
  tipo: 'acomp'
  arquivos: string[]
  plano: PlanoAcomp
  motivos: string[]
  /** Arquivos que não puderam ser lidos (inclui os de outro hospital). */
  comErro: string[]
  deOutroHospital: number
}

export type Previa = PreviaTabela | PreviaAcomp

interface PreviaImportacaoProps {
  previa: Previa
  onConfirmar: () => void
  onCancelar: () => void
}

/**
 * Prévia da importação: o que vai acontecer com cada linha do relatório, antes de
 * gravar. O programa do MV (`ferramentas/atualizar-ocs/portal.py`) lê os textos e
 * as cinco caixas da prévia de OCs: mudou aqui, rode `npm run e2e`.
 */
export function PreviaImportacao({ previa, onConfirmar, onCancelar }: PreviaImportacaoProps) {
  return (
    <div className="rounded-xl border border-status-blue/30 bg-status-blue-bg/40 p-4 shadow-soft-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-800">Prévia da importação — nada foi gravado ainda</h2>
          <p className="mt-0.5 break-words text-xs text-slate-500">
            {previa.tipo !== 'acomp' ? previa.arquivo : previa.arquivos.length === 1 ? previa.arquivos[0] : contar(previa.arquivos.length, 'arquivo')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancelar}>
            Cancelar
          </Button>
          <Button onClick={onConfirmar}>Confirmar importação</Button>
        </div>
      </div>
      {previa.tipo === 'acomp' ? <ConteudoAcomp previa={previa} /> : <ConteudoTabela previa={previa} />}
    </div>
  )
}

function ConteudoTabela({ previa }: { previa: PreviaTabela }) {
  const { plano, motivos } = previa
  const ehOC = previa.tipo === 'ocs'
  const nome = ehOC ? 'OC' : 'solicitação'
  const hospitais = [...new Set(plano.outroHospital.map((f) => siglaHospital(f.hospital)))].join('/')
  const detalheAtu = ehOC
    ? `${previa.plano.mudamSituacao} ${plural(previa.plano.mudamSituacao, 'muda', 'mudam')} de situação`
    : 'preenchem campo que estava vazio'

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Caixa valor={plano.novas.length} rotulo={plural(plano.novas.length, `${nome} nova`)} destaque />
        <Caixa valor={plano.atualizacoes.length} rotulo={plural(plano.atualizacoes.length, 'atualização')} destaque />
        <Caixa valor={plano.semMudanca} rotulo="sem mudança" />
        <Caixa valor={plano.outroHospital.length} rotulo={hospitais ? `do ${hospitais} — puladas` : 'de outro hospital'} alerta />
        <Caixa valor={motivos.length} rotulo="com formato inválido" alerta />
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-xs text-slate-600">
        <Item titulo="Novas" itens={plano.novas.map((n) => n.id)} />
        <Item titulo={`Atualizações (${detalheAtu})`} itens={plano.atualizacoes.map((a) => a.id)} />
        <Item titulo="Puladas (outro hospital)" itens={plano.outroHospital.map((f) => f.id)} />
        <Item titulo="Puladas (excluídas antes no portal)" itens={plano.excluidas} />
        {previa.tipo === 'ocs' && (
          <Item titulo={`Fornecedores que entram no cadastro (${previa.fornecedores.length})`} itens={previa.fornecedores.map((f) => `${f.id} ${f.nome}`)} limite={6} />
        )}
        {plano.repetidas > 0 && (
          <li>
            <span className="font-medium text-slate-700">Linhas repetidas no arquivo:</span> {plano.repetidas} (vale a primeira de cada número)
          </li>
        )}
      </ul>
      <Avisos titulo="Por que ficaram de fora" itens={motivos} />
    </>
  )
}

function ConteudoAcomp({ previa }: { previa: PreviaAcomp }) {
  const { plano, motivos, comErro } = previa
  const atualizacoes = [...plano.atualizacoes.values()]
  const entradas = atualizacoes.filter((a) => a.patch.dataEntregaReal)
  const vinculos = atualizacoes.filter((a) => a.patch.solicitacaoId)
  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Caixa valor={entradas.length} rotulo={plural(entradas.length, 'OC com entrada nova', 'OCs com entrada nova')} destaque />
        <Caixa valor={vinculos.length} rotulo={plural(vinculos.length, 'vínculo novo', 'vínculos novos')} destaque />
        <Caixa valor={plano.semMudanca} rotulo="sem mudança" />
        <Caixa valor={plano.divergencias.length} rotulo={plural(plano.divergencias.length, 'divergência')} alerta />
        <Caixa valor={plano.ausentes} rotulo="fora do sistema" alerta />
      </div>
      <ul className="mt-3 flex flex-col gap-1 text-xs text-slate-600">
        <Item titulo="Recebem data de entrada" itens={entradas.map((a) => a.id)} />
        <Item titulo="Recebem vínculo com a solicitação" itens={vinculos.map((a) => a.id)} />
        <Item titulo="OCs criadas a partir do PDF" itens={plano.novas.map((n) => n.id)} />
      </ul>
      <Avisos titulo="Relatório diferente do que já está gravado (o atual é mantido)" itens={plano.divergencias} />
      <Avisos titulo="Arquivos que não entram" itens={comErro} />
      <Avisos titulo="Linhas que ficaram de fora" itens={motivos} />
    </>
  )
}

function Item({ titulo, itens, limite = 12 }: { titulo: string; itens: (string | number)[]; limite?: number }) {
  if (!itens.length) return null
  return (
    <li>
      <span className="font-medium text-slate-700">{titulo}:</span> {itens.slice(0, limite).join(', ')}
      {itens.length > limite && ` e mais ${itens.length - limite}`}
    </li>
  )
}

function Avisos({ titulo, itens }: { titulo: string; itens: string[] }): ReactNode {
  if (!itens.length) return null
  return (
    <div className="mt-3 text-xs">
      <h3 className="font-medium text-slate-700">{titulo}</h3>
      <ul className="mt-1 flex max-h-40 list-disc flex-col gap-0.5 overflow-y-auto pl-4 text-slate-600">
        {itens.map((t, i) => (
          <li key={i} className="break-words">
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Caixa({ valor, rotulo, destaque, alerta }: { valor: number; rotulo: string; destaque?: boolean; alerta?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
      <div className={`text-xl font-bold tabular-nums ${alerta && valor > 0 ? 'text-status-amber' : destaque && valor > 0 ? 'text-status-blue' : 'text-slate-700'}`}>{valor}</div>
      <div className="text-[11px] leading-tight text-slate-500">{rotulo}</div>
    </div>
  )
}
