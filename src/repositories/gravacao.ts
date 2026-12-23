import { contar } from '@/utils/texto'

/**
 * Confere que a alteração pegou. Quando a regra de acesso do banco não deixa
 * alterar uma linha, ele não devolve erro: responde "nenhuma linha alterada".
 * Sem esta conferência a tela dizia "atualizada" sem ter gravado nada.
 *
 * Use com `.update(...).select(<chave>)`.
 */
export function exigirGravacao(linhas: readonly unknown[] | null, esperadas = 1): void {
  const gravadas = linhas?.length ?? 0
  if (gravadas >= esperadas) return
  throw new Error(
    gravadas === 0
      ? 'Nada foi gravado: o registro não existe mais ou sua conta não pode alterá-lo.'
      : `Só ${contar(gravadas, 'registro foi alterado', 'registros foram alterados')} de ${esperadas}: os outros não existem mais ou sua conta não pode alterá-los.`,
  )
}
