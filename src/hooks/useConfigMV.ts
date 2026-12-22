import { useState } from 'react'
import { CHAVE_CONFIG_MV, CONFIG_MV_PADRAO, lerConfigMV, type ConfigMV } from '@/utils/atualizacaoMV'

/** Configuração da atualização pelo MV — fica neste navegador, como o programa fica neste computador. */
export function useConfigMV() {
  const [config, setConfig] = useState<ConfigMV>(() => {
    try {
      return lerConfigMV(localStorage.getItem(CHAVE_CONFIG_MV))
    } catch {
      return CONFIG_MV_PADRAO
    }
  })
  /** Devolve false se o navegador não deixou guardar (vale só enquanto a tela estiver aberta). */
  const salvar = (nova: ConfigMV): boolean => {
    setConfig(nova)
    try {
      localStorage.setItem(CHAVE_CONFIG_MV, JSON.stringify(nova))
      return true
    } catch {
      return false
    }
  }
  return { config, salvar }
}
