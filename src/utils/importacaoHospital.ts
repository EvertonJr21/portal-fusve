import { textoErro } from '@/utils/erro'
import { HOSPITAIS, type HospitalId } from '@/constants'
import { contar, plural } from '@/utils/texto'

/**
 * Proteção contra importar relatório de um hospital no outro (HUV ↔ HMK).
 * `ocs.id`/`sols.id` são o número do SoulMV e são chave primária única no banco
 * inteiro — uma OC do HUV não pode ser gravada de novo como HMK. Antes, o insert
 * falhava com o erro cru do Supabase ("[object Object]").
 */

export interface AvaliacaoHospital {
  /** Ids do arquivo que já estão cadastrados em outro hospital → hospital deles. */
  deOutro: Map<number, HospitalId>
  /** Hospital mais frequente entre `deOutro` (null se nenhum). */
  outroHospital: HospitalId | null
  /** Maioria dos ids já conhecidos é de outro hospital — o arquivo é de lá. */
  arquivoEhDeOutro: boolean
}

export function avaliarHospitalDoArquivo(
  idsNoAtivo: number,
  encontradosForaDoAtivo: Map<number, HospitalId>,
  ativo: HospitalId,
): AvaliacaoHospital {
  const deOutro = new Map([...encontradosForaDoAtivo].filter(([, h]) => h !== ativo))
  const contagem = new Map<HospitalId, number>()
  for (const h of deOutro.values()) contagem.set(h, (contagem.get(h) ?? 0) + 1)
  const outroHospital = [...contagem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return { deOutro, outroHospital, arquivoEhDeOutro: deOutro.size > 0 && deOutro.size > idsNoAtivo }
}

export function siglaHospital(id: HospitalId | string): string {
  return HOSPITAIS[id as HospitalId]?.sigla ?? String(id).toUpperCase()
}

export function avisoArquivoDeOutroHospital(outro: HospitalId, ativo: HospitalId, qtd: number, tipo: string): string {
  return (
    `Este relatório parece ser do ${siglaHospital(outro)} (${contar(qtd, tipo)} já ${plural(qtd, 'cadastrada')} lá), ` +
    `mas o hospital ativo é ${siglaHospital(ativo)}. Nada foi gravado — troque o hospital no topo da tela e importe de novo.`
  )
}

/** Texto legível do erro na importação — chave duplicada vira a explicação do outro hospital. */
export function mensagemErro(err: unknown): string {
  const e = err as { code?: unknown } | null
  if (e && typeof e === 'object' && e.code === '23505') {
    return 'Registro já existe no sistema (possivelmente cadastrado no outro hospital). Confira se o hospital ativo é o mesmo do relatório.'
  }
  return textoErro(err)
}
