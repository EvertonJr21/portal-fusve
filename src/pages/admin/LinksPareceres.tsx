import { Copy, ExternalLink, Link2, XCircle } from 'lucide-react'
import { useState } from 'react'
import { CabecalhoAdmin } from '@/components/admin/AdminUi'
import { Button } from '@/components/ui/Button'
import { SkeletonRows } from '@/components/ui/Skeleton'
import { useConfirm } from '@/hooks/useConfirm'
import { useCriarLinkConsulta, useLinksConsulta, useRevogarLinkConsulta } from '@/hooks/useConsultaPublica'
import { useToast } from '@/hooks/useToast'
import { urlDoLink, type LinkConsulta } from '@/repositories/consultaPublicaRepository'
import { tempoRelativo } from '@/utils/admin'
import { textoErro } from '@/utils/erro'
import { dataHora } from '@/utils/historico'

const MIGRATION = '202612020001_consulta_publica_pareceres.sql'

/** Links de consulta pública dos pareceres (item 116) — pra mandar aos médicos. */
export default function LinksPareceres() {
  const { data: links = [], isLoading, error } = useLinksConsulta()
  const criar = useCriarLinkConsulta()
  const revogar = useRevogarLinkConsulta()
  const toast = useToast()
  const confirmar = useConfirm()
  const [nome, setNome] = useState('')

  async function copiar(l: LinkConsulta) {
    try {
      await navigator.clipboard.writeText(urlDoLink(l.token))
      toast.show('Link copiado')
    } catch {
      toast.show('Não foi possível copiar — selecione o link e copie à mão', 'error')
    }
  }

  async function novo(e: React.FormEvent) {
    e.preventDefault()
    try {
      await criar.mutateAsync(nome || 'Corpo clínico')
      setNome('')
      toast.show('Link criado — copie e envie aos médicos')
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao criar o link'), 'error')
    }
  }

  async function desativar(l: LinkConsulta) {
    const ok = await confirmar({
      title: 'Desativar este link?',
      message: `Quem tiver o link "${l.nome}" deixa de conseguir abrir os pareceres. Não dá para reativar — se precisar, crie um link novo.`,
      confirmLabel: 'Desativar link',
      tone: 'danger',
    })
    if (!ok) return
    try {
      await revogar.mutateAsync(l.id)
      toast.show('Link desativado')
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao desativar o link'), 'error')
    }
  }

  const ativos = links.filter((l) => !l.revogadoEm)
  const inativos = links.filter((l) => l.revogadoEm)

  return (
    <>
      <CabecalhoAdmin
        titulo="Link dos pareceres"
        descricao="Um endereço aberto, sem login e só de leitura, com todos os pareceres técnicos e os PDFs de cada marca — para enviar aos médicos. Quem tiver o link consegue ver; desative quando não precisar mais."
      />

      {error ? (
        <p className="rounded-xl border border-status-amber/30 bg-status-amber-bg p-3 text-sm text-status-amber">
          Disponível depois de rodar a migration <code className="rounded bg-white/60 px-1 text-xs">{MIGRATION}</code> no SQL Editor do Supabase.
          ({textoErro(error)})
        </p>
      ) : (
        <form onSubmit={novo} className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-white p-4 shadow-soft-sm sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">Para quem é o link</span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Corpo clínico HUV, Comissão de padronização"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <Button type="submit" loading={criar.isPending}>
            <Link2 className="h-4 w-4" /> Criar link
          </Button>
        </form>
      )}

      {isLoading ? (
        <SkeletonRows />
      ) : !error && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-slate-800">Links ativos ({ativos.length})</h2>
            {!ativos.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">Nenhum link ativo.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {ativos.map((l) => (
                  <li key={l.id} className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-soft-sm">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-medium text-slate-900">{l.nome || 'Sem nome'}</p>
                      <p className="text-xs text-slate-500">
                        Criado {tempoRelativo(l.criadoEm)} · {l.acessos} {l.acessos === 1 ? 'acesso' : 'acessos'}
                        {l.ultimoAcesso ? ` · último ${tempoRelativo(l.ultimoAcesso)}` : ''}
                      </p>
                    </div>
                    <code className="block break-all rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">{urlDoLink(l.token)}</code>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => void copiar(l)}>
                        <Copy className="h-4 w-4" /> Copiar link
                      </Button>
                      <a
                        href={urlDoLink(l.token)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-4 w-4" /> Abrir
                      </a>
                      <Button type="button" size="sm" variant="ghost" onClick={() => void desativar(l)}>
                        <XCircle className="h-4 w-4" /> Desativar
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {inativos.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-slate-500">Desativados</h2>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
                {inativos.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3 px-4 py-2 text-sm text-slate-500">
                    <span className="truncate">{l.nome || 'Sem nome'}</span>
                    <span className="shrink-0 text-xs" title={l.revogadoEm ? dataHora(l.revogadoEm) : ''}>
                      desativado {tempoRelativo(l.revogadoEm)} · {l.acessos} acessos
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-xs text-slate-400">
            Os PDFs das marcas abrem pela Edge Function <code>consulta-pareceres-pdf</code> — sem ela publicada, a lista aparece mas o PDF não abre.
          </p>
        </>
      )}
    </>
  )
}
