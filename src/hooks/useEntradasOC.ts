import { useQuery } from '@tanstack/react-query'
import * as ocRepository from '@/repositories/ocRepository'

/** Entradas da OC no MV, cada uma com a sua data (item 150). */
export function useEntradasOC(ocId: number) {
  return useQuery({
    queryKey: ['oc_entradas', ocId],
    queryFn: () => ocRepository.listarEntradasOC(ocId),
  })
}
