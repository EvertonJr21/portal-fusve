import { AlertTriangle, CornerDownRight, Files, FileText, Info, XCircle } from 'lucide-react'

/** Linha do log: o símbolo no início do texto vira ícone (o texto em si continua igual, inclusive no estado). */
const PREFIXOS_LOG: { prefixo: string; icone: typeof Info; classe: string }[] = [
  { prefixo: '⚠ ', icone: AlertTriangle, classe: 'text-amber-300' },
  { prefixo: '❌ ', icone: XCircle, classe: 'text-red-300' },
  { prefixo: '📄 ', icone: FileText, classe: 'text-sky-300' },
  { prefixo: '📚 ', icone: Files, classe: 'text-sky-300' },
  { prefixo: '  ↳ ', icone: CornerDownRight, classe: 'text-slate-500' },
  { prefixo: 'ℹ ', icone: Info, classe: 'text-sky-300' },
]

export function LinhaLog({ linha }: { linha: string }) {
  if (linha.startsWith('─')) return <div className="mt-1 font-semibold text-status-green">{linha}</div>
  const tipo = PREFIXOS_LOG.find((t) => linha.startsWith(t.prefixo))
  if (!tipo) return <div>{linha}</div>
  const Icone = tipo.icone
  return (
    <div className={`flex gap-1.5 ${tipo.prefixo.startsWith(' ') ? 'pl-3' : ''}`}>
      <Icone className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${tipo.classe}`} aria-hidden="true" />
      <span>{linha.slice(tipo.prefixo.length)}</span>
    </div>
  )
}
