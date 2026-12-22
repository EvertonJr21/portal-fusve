import { HOSPITAIS, type HospitalId } from '@/constants'
import { fromInput } from '@/utils/date'

/**
 * Atualização das OCs pelo MV (item 143). O portal não consegue operar o MV:
 * quem faz isso é o programa de `ferramentas/atualizar-ocs`, instalado no
 * computador. O botão só abre esse programa, com a configuração desta tela.
 */
export interface ConfigMV {
  hospital: HospitalId
  /** Código do comprador no MV. */
  comprador: string
  /** AAAA-MM-DD (formato do input de data). */
  inicio: string
  fim: string
}

/** Os mesmos valores do config.ini do programa. */
export const CONFIG_MV_PADRAO: ConfigMV = { hospital: 'huv', comprador: '31', inicio: '2025-01-01', fim: '2027-12-31' }

export const CHAVE_CONFIG_MV = 'fusve:atualizacaoMV'

/** Motivo pelo qual a configuração não pode ser usada, ou null. */
export function erroConfigMV(c: ConfigMV): string | null {
  if (!Object.hasOwn(HOSPITAIS, c.hospital)) return 'Escolha o hospital.'
  if (!/^\d{1,6}$/.test(c.comprador)) return 'O código do comprador deve ter só números.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(c.fim)) return 'Preencha as duas datas do período.'
  if (c.inicio > c.fim) return 'O início do período deve ser antes do fim.'
  return null
}

export function lerConfigMV(texto: string | null): ConfigMV {
  try {
    const salvo = JSON.parse(texto ?? '') as Partial<ConfigMV> | null
    const config = { ...CONFIG_MV_PADRAO, ...salvo }
    return erroConfigMV(config) ? CONFIG_MV_PADRAO : config
  } catch {
    return CONFIG_MV_PADRAO
  }
}

/** Lido por `ferramentas/atualizar-ocs/ligacao.py` — mudou aqui, conferir lá. */
export function linkAtualizarMV(c: ConfigMV): string {
  const campos = new URLSearchParams({ hospital: HOSPITAIS[c.hospital].sigla, comprador: c.comprador, inicio: c.inicio, fim: c.fim })
  return `fusve-ocs:atualizar?${campos}`
}

export function resumoConfigMV(c: ConfigMV): string {
  return `${HOSPITAIS[c.hospital].sigla} · comprador ${c.comprador} · ${fromInput(c.inicio)} a ${fromInput(c.fim)}`
}

/** Leva a configuração da tela para o config.ini do programa baixado. */
export function aplicarNoIni(ini: string, c: ConfigMV): string {
  const valores: Record<string, string> = {
    hospital: HOSPITAIS[c.hospital].sigla,
    comprador: c.comprador,
    periodo_inicio: fromInput(c.inicio),
    periodo_fim: fromInput(c.fim),
  }
  return ini.replace(/^(hospital|comprador|periodo_inicio|periodo_fim) = [^\r\n]*/gm, (_, chave: string) => `${chave} = ${valores[chave]}`)
}
