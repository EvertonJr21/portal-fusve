import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as tabelaSusRepository from '@/repositories/tabelaSusRepository'

const UM_DIA = 86_400_000

export function useTabelaSus() {
  return useQuery({ queryKey: ['tabela-sus'], queryFn: tabelaSusRepository.lerTabelaSus, staleTime: UM_DIA })
}

export function useLigacoesSus() {
  return useQuery({ queryKey: ['tabela-sus-cirurgias'], queryFn: tabelaSusRepository.lerLigacoesSus, staleTime: UM_DIA })
}

/** CIDs, profissionais e habilitações do item aberto no painel. */
export function useCidsECbosSus(codigo: string, ativo: boolean) {
  return useQuery({ queryKey: ['tabela-sus-cids', codigo], queryFn: () => tabelaSusRepository.lerCidsECbosSus(codigo), enabled: ativo, staleTime: UM_DIA })
}

export function useHabilitacoesSus(codigos: string[]) {
  return useQuery({ queryKey: ['tabela-sus-hab', codigos], queryFn: () => tabelaSusRepository.lerHabilitacoesSus(codigos), enabled: codigos.length > 0, staleTime: UM_DIA })
}

/** Só admin atualiza, então só admin pergunta. */
export function useCompetenciaDisponivel(ativo: boolean) {
  return useQuery({
    queryKey: ['tabela-sus-disponivel'],
    queryFn: tabelaSusRepository.competenciaDisponivel,
    enabled: ativo,
    staleTime: UM_DIA,
    refetchOnWindowFocus: false,
  })
}

/** O resultado fica guardado: abrir a prévia de novo não gasta outra requisição. */
export function useBuscarAlteracoesSus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (competencia: string) =>
      queryClient.fetchQuery({
        queryKey: ['tabela-sus-alteracoes', competencia],
        queryFn: () => tabelaSusRepository.buscarAlteracoes(competencia),
        staleTime: UM_DIA,
        gcTime: UM_DIA,
      }),
    onError: (err) => console.error('Erro ao buscar alterações da tabela SUS:', err),
  })
}

export function useAplicarAlteracoesSus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: tabelaSusRepository.aplicarAlteracoes,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tabela-sus'] }),
    onError: (err) => console.error('Erro ao atualizar a tabela SUS:', err),
  })
}
