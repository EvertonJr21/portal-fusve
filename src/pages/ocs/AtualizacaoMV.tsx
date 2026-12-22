import { Download } from 'lucide-react'
import { useState } from 'react'
import { BotaoAtualizarMV } from '@/components/ocs/BotaoAtualizarMV'
import { Button } from '@/components/ui/Button'
import { HOSPITAIS, type HospitalId } from '@/constants'
import { useConfigMV } from '@/hooks/useConfigMV'
import { useToast } from '@/hooks/useToast'
import { erroConfigMV, type ConfigMV } from '@/utils/atualizacaoMV'
import { textoErro } from '@/utils/erro'

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800'
const ROTULO = 'flex flex-col gap-1 text-sm font-medium text-slate-700'

export default function AtualizacaoMV() {
  const { config, salvar } = useConfigMV()
  const [form, setForm] = useState<ConfigMV>(config)
  const [baixando, setBaixando] = useState(false)
  const toast = useToast()
  const erro = erroConfigMV(form)
  const alterado = (Object.keys(form) as (keyof ConfigMV)[]).some((k) => form[k] !== config[k])
  const mudar = (parte: Partial<ConfigMV>) => setForm((atual) => ({ ...atual, ...parte }))

  async function baixar() {
    setBaixando(true)
    try {
      const { montarZipPrograma } = await import('@/utils/programaMV')
      const url = URL.createObjectURL(await montarZipPrograma(config))
      const a = document.createElement('a')
      a.href = url
      a.download = 'Atualizar-OCs.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      toast.show(textoErro(err, 'Não foi possível baixar o programa'), 'error')
    } finally {
      setBaixando(false)
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Atualização pelo MV</h1>
        <p className="mt-1 text-sm text-slate-500">
          Um programa neste computador abre o MV, preenche os filtros, gera o relatório de OCs e envia ao portal. A importação só é gravada depois que você
          confere a prévia e confirma.
        </p>
      </div>

      <BotaoAtualizarMV config={config} disabled={alterado} />

      <form
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (erro) return
          if (salvar(form)) toast.show('Configuração salva', 'info')
          else toast.show('O navegador não deixou guardar: vale só enquanto esta página estiver aberta', 'error')
        }}
      >
        <h2 className="text-base font-semibold text-slate-900">Configuração</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className={ROTULO}>
            Hospital
            <select className={CAMPO} value={form.hospital} onChange={(e) => mudar({ hospital: e.target.value as HospitalId })}>
              {Object.values(HOSPITAIS).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.sigla}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            Seu código de comprador no MV
            <input className={CAMPO} inputMode="numeric" value={form.comprador} onChange={(e) => mudar({ comprador: e.target.value.trim() })} />
          </label>
          <label className={ROTULO}>
            Período de
            <input type="date" className={CAMPO} value={form.inicio} onChange={(e) => mudar({ inicio: e.target.value })} />
          </label>
          <label className={ROTULO}>
            Período até
            <input type="date" className={CAMPO} value={form.fim} onChange={(e) => mudar({ fim: e.target.value })} />
          </label>
        </div>
        {erro && (
          <p role="alert" className="text-sm text-status-red">
            {erro}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!alterado || erro !== null}>
            Salvar configuração
          </Button>
          <span className="text-sm text-slate-500">{alterado ? 'Salve para poder atualizar.' : 'Fica guardada neste navegador.'}</span>
        </div>
      </form>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-slate-900">Instalar neste computador</h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-slate-700">
          <li>Baixe o programa e extraia o .zip numa pasta fixa, como Documentos.</li>
          <li>Abra “1 - Instalar” e espere terminar. Precisa ser Windows, com Chrome ou Edge.</li>
          <li>Volte aqui e clique em “Atualizar pelo MV”. Quando o navegador perguntar, permita abrir o programa.</li>
          <li>Na primeira vez, entre no MV e no portal na janela que o programa abrir.</li>
        </ol>
        <div>
          <Button variant="outline" loading={baixando} disabled={alterado} onClick={baixar}>
            {!baixando && <Download className="h-4 w-4" aria-hidden="true" />}
            Baixar programa
          </Button>
        </div>
        <p className="text-sm text-slate-500">
          Os logins ficam na janela do programa, neste computador. Se o MV pedir login de novo, você entra e ele continua sozinho.
        </p>
      </section>
    </div>
  )
}
