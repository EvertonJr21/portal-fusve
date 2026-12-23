import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import type { HospitalId } from '@/constants'
import * as ocRepository from '@/repositories/ocRepository'
import { restaurar } from '@/repositories/restauracaoRepository'
import type { OC, SituacaoOC } from '@/types'

export type { NovaOCInput } from '@/repositories/ocRepository'

/**
 * Adaptador React pro `ocRepository` — sem SQL, sem mapeamento de linha, sem
 * regra de negócio aqui (ver CLAUDE_ENGINEERING.md, seção 17). Todo acesso a
 * `ocs` no Supabase vive em `src/repositories/ocRepository.ts`.
 */
export function useOCs(hospitalId: HospitalId) {
  return useQuery({
    queryKey: ['ocs', hospitalId],
    queryFn: () => ocRepository.listarOCs(hospitalId),
  })
}

/**
 * Mostra a alteração na tela na hora e desfaz se o banco recusar. Sem isto,
 * trocar a situação de uma OC só aparecia depois de baixar a lista inteira de
 * novo (quase 3.000 OCs). A lista é reconferida no fim, com ou sem erro.
 */
async function aplicarNaTela(queryClient: QueryClient, hospitalId: HospitalId, ids: number[], mudar: (oc: OC) => OC) {
  const queryKey = ['ocs', hospitalId]
  await queryClient.cancelQueries({ queryKey })
  const antes = queryClient.getQueryData<OC[]>(queryKey)
  const alvo = new Set(ids)
  queryClient.setQueryData<OC[]>(queryKey, (lista) =>
    lista?.map((oc) => (alvo.has(oc.id) ? mudar(oc) : oc)),
  )
  return { desfazer: () => queryClient.setQueryData(queryKey, antes) }
}

/**
 * Hospital de uma OC que não está na lista do hospital ativo (formulário de
 * OC nova, item 110) — o nº do SoulMV é único no banco inteiro, então salvar
 * por cima de uma OC do outro hospital a sobrescreveria.
 */
export function useHospitalDaOC(id: number | null) {
  return useQuery({
    queryKey: ['oc-hospital', id],
    enabled: id !== null && id >= 1000,
    staleTime: 60_000,
    queryFn: async () => (await ocRepository.hospitaisDasOCs([id as number])).get(id as number) ?? null,
  })
}

export function useCriarOC(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ocRepository.criarOC,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
    },
  })
}

export function useAtualizarSituacaoOC(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, sit }: { id: number; sit: SituacaoOC }) => ocRepository.atualizarSituacaoOC(id, sit),
    onMutate: ({ id, sit }) => aplicarNaTela(queryClient, hospitalId, [id], (oc) => ({ ...oc, sit })),
    onError: (_erro, _vars, contexto) => contexto?.desfazer(),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
    },
  })
}

/** Atualização parcial de campos operacionais (histórico, vínculo, cobrança) — não é o form de criar/editar. */
export function useAtualizarOC(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Parameters<typeof ocRepository.atualizarCamposOC>[1] }) =>
      ocRepository.atualizarCamposOC(id, patch),
    onMutate: ({ id, patch }) => aplicarNaTela(queryClient, hospitalId, [id], (oc) => ({ ...oc, ...patch })),
    onError: (_erro, _vars, contexto) => contexto?.desfazer(),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
    },
  })
}

/**
 * Mesmo patch em várias OCs (ações em lote da tela de OCs, item 82) — uma
 * invalidação no fim, em vez de recarregar a lista inteira a cada OC.
 */
export function useAtualizarOCsEmLote(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, patch }: { ids: number[]; patch: Parameters<typeof ocRepository.atualizarCamposOC>[1] }) =>
      ocRepository.atualizarCamposOCs(ids, patch),
    onMutate: ({ ids, patch }) => aplicarNaTela(queryClient, hospitalId, ids, (oc) => ({ ...oc, ...patch })),
    onError: (_erro, _vars, contexto) => contexto?.desfazer(),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
    },
  })
}

export function useRestaurarOC(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => restaurar('ocs', id),
    onSuccess: (_d, id) => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
      queryClient.invalidateQueries({ queryKey: ['oc-hospital', id] })
    },
  })
}

export function useExcluirOC(hospitalId: HospitalId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ocRepository.excluirOC,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
    },
  })
}
