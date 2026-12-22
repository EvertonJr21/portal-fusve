import { AlertTriangle, Download } from 'lucide-react'
import { useState } from 'react'
import { CabecalhoAdmin } from '@/components/admin/AdminUi'
import { Button } from '@/components/ui/Button'
import { useBackup } from '@/hooks/useBackup'
import { tempoRelativo } from '@/utils/admin'
import { textoErro } from '@/utils/erro'
import { contar } from '@/utils/texto'

/** Cópia de segurança completa em .zip (item 141). */
export default function Backup() {
  const { gerar, etapa, ultimo } = useBackup()
  const [comPdfs, setComPdfs] = useState(true)
  const r = gerar.data

  return (
    <>
      <CabecalhoAdmin
        titulo="Backup"
        descricao="Baixa uma cópia completa do portal. O plano gratuito do Supabase não faz backup, então esta é a única cópia fora do banco. Uma vez por semana é um bom ritmo."
      />
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-soft-sm">
        <p className="text-sm text-slate-600">
          Último backup neste navegador: <b className="text-slate-900">{ultimo ? tempoRelativo(ultimo) : 'nenhum'}</b>
        </p>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={comPdfs} disabled={gerar.isPending} onChange={(e) => setComPdfs(e.target.checked)} />
          Incluir os PDFs dos pareceres e contratos
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button loading={gerar.isPending} onClick={() => gerar.mutate(comPdfs)}>
            <Download className="h-4 w-4" aria-hidden="true" /> Baixar backup
          </Button>
          <span aria-live="polite" className="text-sm text-slate-500">{etapa}</span>
        </div>
        {gerar.error && (
          <p className="text-sm text-status-red">Backup não gerado: {textoErro(gerar.error, 'erro ao ler o banco')}. Tente de novo.</p>
        )}
        {r && (
          <p className="text-sm text-status-green">
            Backup baixado: {contar(r.linhas, 'registro')}
            {r.pdfs > 0 && ` e ${contar(r.pdfs, 'PDF')}`}.
          </p>
        )}
        {!!r?.falhas.length && (
          <p className="text-sm text-status-amber">
            {contar(r.falhas.length, 'PDF')} não {r.falhas.length === 1 ? 'pôde' : 'puderam'} ser baixado{r.falhas.length === 1 ? '' : 's'}; a lista está no LEIA-ME do arquivo.
          </p>
        )}
      </section>
      <p className="flex max-w-3xl items-start gap-2 text-sm text-slate-600">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-amber" aria-hidden="true" />
        O arquivo tem nome de paciente (OPME) e contatos de fornecedores. Guarde em pasta protegida e não envie por e-mail. As senhas das
        contas e os links dos médicos não vão na cópia.
      </p>
    </>
  )
}
