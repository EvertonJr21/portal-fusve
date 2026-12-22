import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useConfigMV } from '@/hooks/useConfigMV'
import { linkAtualizarMV, resumoConfigMV, type ConfigMV } from '@/utils/atualizacaoMV'

interface BotaoAtualizarMVProps {
  /** Sem isso, usa a configuração salva neste navegador. */
  config?: ConfigMV
  disabled?: boolean
}

/** Abre o programa instalado no computador, que gera o relatório no MV e envia ao portal. */
export function BotaoAtualizarMV({ config, disabled }: BotaoAtualizarMVProps) {
  const { config: salva } = useConfigMV()
  const [clicou, setClicou] = useState(false)
  const usada = config ?? salva
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <Button
        disabled={disabled}
        onClick={() => {
          setClicou(true)
          window.location.assign(linkAtualizarMV(usada))
        }}
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Atualizar pelo MV
      </Button>
      <span className="text-sm text-slate-500">{resumoConfigMV(usada)}</span>
      {clicou && (
        <p role="status" className="w-full max-w-3xl text-sm text-slate-600">
          Se o navegador perguntar, permita abrir o programa. Se nada abriu, falta instalar o programa neste computador.
        </p>
      )}
    </div>
  )
}
