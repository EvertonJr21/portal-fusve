import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { HospitalId } from '@/constants'
import * as importacaoRepository from '@/repositories/importacaoRepository'

export function useImportacoes(hospitalId: HospitalId, limite: number) {
  return useQuery({
    queryKey: ['importacoes', hospitalId, limite],
    queryFn: () => importacaoRepository.listarImportacoes(hospitalId, limite),
    // "Ver mais" mantém a lista na tela; trocar de hospital não pode mostrar a do outro.
    placeholderData: (anterior, consulta) => (consulta?.queryKey[1] === hospitalId ? keepPreviousData(anterior) : undefined),
  })
}

export function useDetalhesImportacao(id: number, aberto: boolean) {
  return useQuery({
    queryKey: ['importacao-detalhes', id],
    enabled: aberto,
    staleTime: Infinity,
    queryFn: () => importacaoRepository.detalhesDaImportacao(id),
  })
}

export function useRegistrarImportacao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: importacaoRepository.registrarImportacao,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['importacoes'] }),
    // A importação em si já terminou: a tela avisa que só o registro falhou.
    onError: (err) => console.error('Erro ao registrar importação:', err),
  })
}
