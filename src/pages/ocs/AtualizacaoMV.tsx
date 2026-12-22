import { CalendarClock, Download } from 'lucide-react'
import { useState } from 'react'
import { BotaoAtualizarMV } from '@/components/ocs/BotaoAtualizarMV'
import { Button } from '@/components/ui/Button'
import { HOSPITAIS, type HospitalId } from '@/constants'
import { useConfigMV } from '@/hooks/useConfigMV'
import { useToast } from '@/hooks/useToast'
import { erroConfigMV, LINK_DESLIGAR_MV, linkAgendarMV, type ConfigMV } from '@/utils/atualizacaoMV'
import { textoErro } from '@/utils/erro'

const CAMPO = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800'
const ROTULO = 'flex flex-col gap-1 text-sm font-medium text-slate-700'

export default function AtualizacaoMV() {
  const { config, salvar } = useConfigMV()
  const [form, setForm] = useState<ConfigMV>(config)
  const [abriuAgenda, setAbriuAgenda] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const toast = useToast()
  const erro = erroConfigMV(form)
  const alterado = (Object.keys(form) as (keyof ConfigMV)[]).some((k) => form[k] !== config[k])
  const mudar = (parte: Partial<ConfigMV>) => setForm((atual) => ({ ...atual, ...parte }))

  function abrirAgenda(link: string) {
    setAbriuAgenda(true)
    window.location.assign(link)
  }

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
          Um programa neste computador entra no MV, escolhe o hospital configurado, preenche os filtros, gera o relatório de OCs e envia ao portal. A importação só é gravada depois que você
          confere a prévia e confirma, a não ser no automático.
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
          <label className={ROTULO}>
            1º horário do automático
            <input type="time" className={CAMPO} value={form.horario1} onChange={(e) => mudar({ horario1: e.target.value })} />
          </label>
          <label className={ROTULO}>
            2º horário do automático
            <input type="time" className={CAMPO} value={form.horario2} onChange={(e) => mudar({ horario2: e.target.value })} />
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
        <h2 className="text-base font-semibold text-slate-900">Atualização automática</h2>
        <p className="text-sm text-slate-700">
          De segunda a sexta, às {config.horario1} e às {config.horario2}, o programa entra no MV e atualiza as OCs sozinho. Se a prévia vier sem alertas, ele
          confirma a importação. Com OC de outro hospital, linha inválida ou erro, não grava e mostra um aviso.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={alterado} onClick={() => abrirAgenda(linkAgendarMV(config))}>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            Ligar automático
          </Button>
          <Button variant="outline" onClick={() => abrirAgenda(LINK_DESLIGAR_MV)}>
            Desligar
          </Button>
        </div>
        {abriuAgenda && (
          <p role="status" className="text-sm text-slate-600">
            Continue na janela preta que abriu. Se nada abriu, instale a versão atual do programa.
          </p>
        )}
        <p className="text-sm text-slate-500">
          Ao ligar, a janela do programa pede e testa seu login do MV. No horário, o computador precisa estar ligado e com você logado no Windows. Mudou alguma configuração acima ou a senha do MV? Ligue de novo.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-slate-900">Instalar neste computador</h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-slate-700">
          <li>Baixe o programa e extraia o .zip numa pasta fixa, como Documentos.</li>
          <li>Abra “1 - Instalar” e espere terminar. Precisa ser Windows, com Chrome ou Edge.</li>
          <li>Volte aqui e clique em “Atualizar pelo MV”. Quando o navegador perguntar, permita abrir o programa.</li>
          <li>Na primeira vez, digite seu login do MV na janela preta e entre no portal na janela do Chrome.</li>
        </ol>
        <p className="text-sm text-slate-500">
          O login do MV fica no Gerenciador de Credenciais do Windows, só neste computador. O portal não recebe a senha. Para apagar, use “Desligar”.
        </p>
        <div>
          <Button variant="outline" loading={baixando} disabled={alterado} onClick={baixar}>
            {!baixando && <Download className="h-4 w-4" aria-hidden="true" />}
            Baixar programa
          </Button>
        </div>
        <p className="text-sm text-slate-500">
          Já tem o programa? Para receber uma versão nova, baixe, substitua os arquivos na mesma pasta e abra “1 - Instalar” de novo.
        </p>
      </section>
    </div>
  )
}
