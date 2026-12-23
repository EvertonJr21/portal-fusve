import { AlertTriangle, CheckCircle2, ChevronDown, XCircle } from 'lucide-react'
import { useState } from 'react'
import { LinhaLog } from '@/components/ocs/LinhaLog'
import { Button } from '@/components/ui/Button'
import { Secao } from '@/components/ui/Detalhe'
import { SkeletonRows } from '@/components/ui/Skeleton'
import type { HospitalId } from '@/constants'
import { useDetalhesImportacao, useImportacoes } from '@/hooks/useImportacoes'
import type { Importacao } from '@/types'
import { tempoRelativo } from '@/utils/admin'
import { textoErro } from '@/utils/erro'

const PASSO = 10

const TIPO: Record<Importacao['tipo'], string> = {
  ocs: 'OCs',
  sols: 'Solicitações',
  acompanhamento: 'Acompanhamento de Compras',
}

const SITUACAO: Record<Importacao['situacao'], { rotulo: string; icone: typeof CheckCircle2; cor: string }> = {
  concluida: { rotulo: 'Concluída', icone: CheckCircle2, cor: 'text-status-green' },
  com_erros: { rotulo: 'Concluída com erros', icone: AlertTriangle, cor: 'text-status-amber' },
  outro_hospital: { rotulo: 'Hospital diferente, nada gravado', icone: AlertTriangle, cor: 'text-status-amber' },
  erro: { rotulo: 'Falhou', icone: XCircle, cor: 'text-status-red' },
}

function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/** Relatórios já importados neste hospital, do mais recente para o mais antigo (item 150). */
export function HistoricoImportacoes({ hospitalId }: { hospitalId: HospitalId }) {
  const [limite, setLimite] = useState(PASSO)
  const { data: lista, isPending, error, isPlaceholderData } = useImportacoes(hospitalId, limite)

  // Banco ainda sem a tabela: a seção não aparece.
  if (lista === null) return null
  // Só interessa quem importou quando mais de uma pessoa aparece na lista.
  const variasPessoas = new Set(lista?.map((i) => i.userEmail)).size > 1

  return (
    <Secao titulo="Histórico de importações">
      {isPending ? (
        <SkeletonRows />
      ) : error ? (
        <p role="alert" className="text-sm text-status-red">
          Não foi possível carregar o histórico. ({textoErro(error)})
        </p>
      ) : lista.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhum relatório importado desde que o histórico começou.</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {lista.map((i) => (
              <Linha key={i.id} importacao={i} mostrarPessoa={variasPessoas} />
            ))}
          </ul>
          {lista.length >= limite && (
            <div className="mt-3">
              <Button variant="outline" size="sm" loading={isPlaceholderData} onClick={() => setLimite((n) => n + PASSO * 2)}>
                Ver mais
              </Button>
            </div>
          )}
        </>
      )}
    </Secao>
  )
}

function Linha({ importacao: i, mostrarPessoa }: { importacao: Importacao; mostrarPessoa: boolean }) {
  const [aberto, setAberto] = useState(false)
  const s = SITUACAO[i.situacao]
  const Icone = s.icone
  const arquivos = i.arquivos.length > 1 ? `${i.arquivos[0]} e mais ${i.arquivos.length - 1}` : i.arquivos[0]

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="flex w-full items-start gap-3 rounded-md text-left hover:bg-slate-50"
      >
        <Icone className={`mt-0.5 h-4 w-4 shrink-0 ${s.cor}`} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-semibold text-slate-800">{TIPO[i.tipo]}</span>
            <span className="text-slate-600">{dataHora(i.em)}</span>
            <span className="text-xs text-slate-500">{tempoRelativo(i.em)}</span>
          </span>
          <span className="break-words text-xs text-slate-600">
            {i.situacao === 'concluida' ? '' : `${s.rotulo}: `}
            {i.resumo.replaceAll(' | ', ', ')}
          </span>
          <span className="break-words text-xs text-slate-500">
            {[i.origem === 'programa' ? 'pelo programa do MV' : 'pela tela', mostrarPessoa ? i.userEmail : '', arquivos].filter(Boolean).join(' · ')}
          </span>
        </span>
        <ChevronDown className={`mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform ${aberto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {aberto && <Detalhes id={i.id} />}
    </li>
  )
}

function Detalhes({ id }: { id: number }) {
  const { data: linhas, isPending, error } = useDetalhesImportacao(id, true)
  if (isPending) return <p className="mt-2 pl-7 text-xs text-slate-500">Carregando…</p>
  if (error) return <p className="mt-2 pl-7 text-xs text-status-red">Não foi possível carregar os detalhes. ({textoErro(error)})</p>
  return (
    <ol className="mt-2 max-h-72 overflow-y-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-200">
      {linhas.map((l, n) => (
        <li key={n} className="break-words">
          <LinhaLog linha={l} />
        </li>
      ))}
    </ol>
  )
}
