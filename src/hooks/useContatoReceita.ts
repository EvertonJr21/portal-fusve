import { useMutation } from '@tanstack/react-query'
import { consultarContatoCNPJ } from '@/utils/cnpj'

/** Busca o contato declarado à Receita. Só quando a pessoa pede: a fonte limita consultas por minuto. */
export function useContatoReceita() {
  return useMutation({ mutationFn: consultarContatoCNPJ })
}
