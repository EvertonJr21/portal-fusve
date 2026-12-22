import { AlertTriangle, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useContatoReceita } from '@/hooks/useContatoReceita'
import { ehCelular, formatarTelefone } from '@/utils/cnpj'

interface ContatoReceitaProps {
  cnpj: string
  onEmail: (email: string) => void
  onWhatsApp: (numero: string) => void
}

/** Sugere e-mail e telefone a partir do CNPJ. Nada é preenchido sem a pessoa escolher. */
export function ContatoReceita({ cnpj, onEmail, onWhatsApp }: ContatoReceitaProps) {
  const busca = useContatoReceita()
  const d = busca.data
  const vazio = d && !d.email && !d.telefones.length

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-600">CNPJ {cnpj}</span>
        <Button type="button" size="sm" variant="outline" loading={busca.isPending} onClick={() => busca.mutate(cnpj)}>
          <Search className="h-4 w-4" aria-hidden="true" /> Buscar contato na Receita
        </Button>
      </div>
      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {busca.error && <p className="text-xs text-status-red">{busca.error.message}</p>}
        {d?.situacao && d.situacao !== 'Ativa' && (
          <p className="flex items-start gap-1.5 text-xs font-medium text-status-red">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Situação na Receita: {d.situacao}. Confirme com o fornecedor antes de comprar.
          </p>
        )}
        {vazio && <p className="text-xs text-slate-500">A Receita não tem e-mail nem telefone deste CNPJ.</p>}
        {d?.email && <Sugestao texto={d.email} acao="Usar e-mail" onUsar={() => onEmail(d.email)} />}
        {d?.telefones.map((t) => (
          <Sugestao
            key={t}
            texto={`${formatarTelefone(t)}${ehCelular(t) ? '' : ' (fixo)'}`}
            acao="Usar no WhatsApp"
            onUsar={() => onWhatsApp(`55${t}`)}
          />
        ))}
        {d && !vazio && (
          <p className="text-xs text-slate-500">
            É o contato que a empresa declarou à Receita e pode ser do contador ou do fiscal. Confirme antes de cobrar por ele.
          </p>
        )}
      </div>
    </div>
  )
}

function Sugestao({ texto, acao, onUsar }: { texto: string; acao: string; onUsar: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="min-w-0 break-all text-slate-800">{texto}</span>
      <button type="button" onClick={onUsar} className="shrink-0 text-xs font-medium text-blue-700 hover:underline">
        {acao}
      </button>
    </div>
  )
}
