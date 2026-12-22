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
  /** Horários da atualização automática, de segunda a sexta (HH:MM). */
  horario1: string
  horario2: string
}

/** Os mesmos valores do config.ini do programa. */
export const CONFIG_MV_PADRAO: ConfigMV = { hospital: 'huv', comprador: '31', inicio: '2025-01-01', fim: '2027-12-31', horario1: '09:00', horario2: '17:00' }

export const CHAVE_CONFIG_MV = 'fusve:atualizacaoMV'

/** Motivo pelo qual a configuração não pode ser usada, ou null. */
export function erroConfigMV(c: ConfigMV): string | null {
  if (!Object.hasOwn(HOSPITAIS, c.hospital)) return 'Escolha o hospital.'
  if (!/^\d{1,6}$/.test(c.comprador)) return 'O código do comprador deve ter só números.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(c.fim)) return 'Preencha as duas datas do período.'
  if (c.inicio > c.fim) return 'O início do período deve ser antes do fim.'
  if (![c.horario1, c.horario2].every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h))) return 'Preencha os dois horários.'
  if (c.horario1 === c.horario2) return 'Os dois horários estão iguais.'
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
  return `fusve-ocs:atualizar?${camposLink(c)}`
}

/** Abre a janela que pede o login do MV e agenda no Windows. */
export function linkAgendarMV(c: ConfigMV): string {
  const campos = camposLink(c)
  campos.set('horarios', `${c.horario1},${c.horario2}`)
  return `fusve-ocs:agendar?${campos}`
}

export const LINK_DESLIGAR_MV = 'fusve-ocs:desligar'

function camposLink(c: ConfigMV): URLSearchParams {
  return new URLSearchParams({ hospital: HOSPITAIS[c.hospital].sigla, comprador: c.comprador, inicio: c.inicio, fim: c.fim })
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
