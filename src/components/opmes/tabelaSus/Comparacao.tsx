import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import type { LigacoesSus } from '@/utils/cirurgiasSus'
import { formatarCodigoSus, formatarReais, nomeForma, rotuloCompetencia, rotuloIdade, type HistoricoSus, type ItemSus } from '@/utils/tabelaSus'
import { contar } from '@/utils/texto'

interface ComparacaoProps {
  itens: ItemSus[]
  ligacoes: LigacoesSus | null | undefined
  historico: Map<string, HistoricoSus>
  excludentes: Map<string, string[]>
  onClose: () => void
}

/** De 2 a 4 materiais lado a lado, com as diferenças destacadas. */
export function Comparacao({ itens, ligacoes, historico, excludentes, onClose }: ComparacaoProps) {
  const [soDiferencas, setSoDiferencas] = useState(false)
  const usos = itens.map((i) => new Set((ligacoes?.porOpme.get(i.codigo) ?? []).map((u) => u.cirurgia.codigo)))
  const emComum = [...usos[0]].filter((c) => usos.every((u) => u.has(c))).length
  const reais = (v: number | null) => (v ? formatarReais(v) : '—')
  const mudanca = (i: ItemSus) => {
    const h = historico.get(i.codigo)
    if (!h) return '—'
    if (h.novo) return `Novo em ${rotuloCompetencia(h.meses[0].competencia)}`
    return h.mudou ? `Era ${formatarReais(h.meses[0].sh || h.meses[0].sa)} em ${rotuloCompetencia(h.meses[0].competencia)}` : 'Nenhuma'
  }
  const linhas: { rotulo: string; texto: (i: ItemSus) => string; valor?: boolean }[] = [
    { rotulo: 'Internação', texto: (i) => reais(i.sh), valor: true },
    { rotulo: 'Ambulatorial', texto: (i) => reais(i.sa), valor: true },
    { rotulo: 'Quantidade máxima', texto: (i) => (i.detalhe ? String(i.detalhe.qtdMaxima ?? 'Não se aplica') : '—') },
    { rotulo: 'Idade', texto: (i) => (i.detalhe ? rotuloIdade(i.detalhe.idadeMin, i.detalhe.idadeMax) || 'Sem limite' : '—') },
    { rotulo: 'Especialidade', texto: (i) => nomeForma(i.codigo) },
    { rotulo: 'Atendimento', texto: (i) => i.detalhe?.modalidades.join(', ') || '—' },
    { rotulo: 'Registro', texto: (i) => i.detalhe?.registros.join(', ') || '—' },
    { rotulo: 'Financiamento', texto: (i) => i.detalhe?.financiamento || '—' },
    { rotulo: 'Procedimentos que aceitam', texto: (i) => String(ligacoes?.porOpme.get(i.codigo)?.length ?? 0) },
    { rotulo: 'Mudança de valor', texto: mudanca },
    { rotulo: 'Descrição', texto: (i) => i.detalhe?.descricao || 'Sem descrição no SIGTAP' },
  ]
  const juntos = itens.flatMap((a, n) => itens.slice(n + 1).filter((b) => excludentes.get(a.codigo)?.includes(b.codigo)).map((b) => `${a.nome} e ${b.nome}`))

  return (
    <Modal title="Comparação de materiais" size="xl" onClose={onClose} footer={<Button variant="outline" onClick={onClose}>Fechar</Button>}>
      <div className="flex flex-col gap-3 text-sm">
        {juntos.map((j) => <p key={j} className="rounded-lg bg-status-amber-bg px-3 py-2 text-status-amber">O SUS não aceita cobrar juntos: {j}.</p>)}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={soDiferencas} onChange={(e) => setSoDiferencas(e.target.checked)} /> Só o que é diferente
        </label>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de comparação">
          <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: `${5 + itens.length * 6.5}rem` }}>
            <thead>
              <tr>
                <td className="w-20 sm:w-28" />
                {itens.map((i) => (
                  <th key={i.codigo} scope="col" className="break-words px-2 py-2 align-top text-xs font-semibold sm:px-3 sm:text-sm text-slate-900">
                    {i.nome}<span className="block text-xs font-normal tabular-nums text-slate-500">{formatarCodigoSus(i.codigo)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ rotulo, texto, valor }) => {
                const textos = itens.map(texto)
                const difere = new Set(textos).size > 1
                if (soDiferencas && !difere) return null
                return (
                  <tr key={rotulo} className="border-t border-slate-200 align-top">
                    <th scope="row" className="py-2 pr-2 text-xs font-normal text-slate-500">{rotulo}</th>
                    {textos.map((t, n) => (
                      <td key={itens[n].codigo} className={`break-words px-2 py-2 sm:px-3 ${difere ? 'bg-status-blue-bg' : ''} ${valor ? 'whitespace-nowrap text-sm font-bold tabular-nums sm:text-base text-slate-900' : 'text-slate-700'}`}>{t}</td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          Linhas em azul têm diferença. {emComum ? `${contar(emComum, 'procedimento aceita', 'procedimentos aceitam')} todos estes materiais.` : 'Nenhum procedimento aceita todos estes materiais.'}
        </p>
      </div>
    </Modal>
  )
}
