import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as repo from '@/repositories/consultaPublicaRepository'

/** Consulta pública de pareceres (item 116). */
export function useConsultaPublica(token: string) {
  return useQuery({ queryKey: ['consulta-publica', token], queryFn: () => repo.carregarConsulta(token), staleTime: 5 * 60_000 })
}

export function useLinksConsulta() {
  return useQuery({ queryKey: ['links-consulta'], queryFn: repo.listarLinksConsulta })
}

export function useCriarLinkConsulta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (nome: string) => repo.criarLinkConsulta(nome),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links-consulta'] }),
  })
}

export function useRevogarLinkConsulta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => repo.revogarLinkConsulta(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['links-consulta'] }),
  })
}
