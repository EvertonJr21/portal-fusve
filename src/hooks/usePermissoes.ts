import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ModuloChave } from '@/constants'
import * as permissaoRepository from '@/repositories/permissaoRepository'
import { useAuth } from './useAuth'

/** Perfil (role) do usuário logado — null enquanto carrega ou sem sessão. */
export function useMeuPerfil() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['profiles', 'me', userId],
    queryFn: () => permissaoRepository.buscarMeuPerfil(userId!),
    enabled: !!userId,
    // Quem é suspenso com o portal aberto precisa ver o aviso (o banco já bloqueia na hora).
    refetchInterval: 120_000,
    refetchOnWindowFocus: true,
  })
}

/** Minhas permissões por módulo (vazio = admin, que não precisa de linha própria pra ver tudo). */
export function useMinhasPermissoes() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['permissoes_modulo', 'minhas', userId],
    queryFn: () => permissaoRepository.buscarMinhasPermissoes(userId!),
    enabled: !!userId,
  })
}

/**
 * `{ carregando, isAdmin, podeVer, podeEditar }` pro módulo pedido — admin
 * sempre true nos dois, sem precisar de linha em `permissoes_modulo`
 * (mesmo bypass que a RLS já faz no banco, ver `is_admin()` na migration).
 */
export function usePermissaoModulo(modulo: ModuloChave) {
  const { data: perfil, isLoading: carregandoPerfil } = useMeuPerfil()
  const { data: permissoes, isLoading: carregandoPermissoes } = useMinhasPermissoes()

  const isAdmin = perfil?.role === 'admin'
  const linha = permissoes?.find((p) => p.modulo === modulo)

  return {
    carregando: carregandoPerfil || carregandoPermissoes,
    isAdmin,
    podeVer: isAdmin || !!linha?.podeVer,
    podeEditar: isAdmin || !!linha?.podeEditar,
  }
}

// ---- Admin: gestão de usuários e permissões ----

export function useTodosPerfis() {
  const { data: perfil } = useMeuPerfil()
  return useQuery({
    queryKey: ['profiles', 'todos'],
    queryFn: permissaoRepository.listarPerfis,
    enabled: perfil?.role === 'admin',
  })
}

export function useTodasPermissoes() {
  const { data: perfil } = useMeuPerfil()
  return useQuery({
    queryKey: ['permissoes_modulo', 'todas'],
    queryFn: permissaoRepository.listarTodasPermissoes,
    enabled: perfil?.role === 'admin',
  })
}

export function useSalvarPermissao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, modulo, podeVer, podeEditar }: { userId: string; modulo: ModuloChave; podeVer: boolean; podeEditar: boolean }) =>
      permissaoRepository.salvarPermissao(userId, modulo, podeVer, podeEditar),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['permissoes_modulo'] })
      queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] })
    },
  })
}

export function useSalvarRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'admin' | 'user' }) => permissaoRepository.salvarRole(userId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
      queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] })
      queryClient.invalidateQueries({ queryKey: ['admin-contas'] })
    },
  })
}

export function useExcluirUsuario() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => permissaoRepository.excluirUsuario(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
      queryClient.invalidateQueries({ queryKey: ['permissoes_modulo'] })
      queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] })
    },
  })
}

/** Admin: transfere OCs/Sols/Pareceres/Contratos/OPMEs de uma conta pra outra. */
export function useReatribuirDados() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ deUserId, paraUserId }: { deUserId: string; paraUserId: string }) =>
      permissaoRepository.reatribuirDados(deUserId, paraUserId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registros-usuario'] })
      queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] })
    },
  })
}

/** Admin: quantos registros a conta é dona em cada módulo (página do usuário). */
export function useRegistrosDoUsuario(userId: string | null) {
  const { data: perfil } = useMeuPerfil()
  return useQuery({
    queryKey: ['registros-usuario', userId],
    queryFn: () => permissaoRepository.contarRegistrosDoUsuario(userId as string),
    enabled: !!userId && perfil?.role === 'admin',
  })
}

export function useAlternarSuspensao() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, suspender }: { userId: string; suspender: boolean }) =>
      permissaoRepository.alternarSuspensao(userId, suspender),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
      queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] })
      queryClient.invalidateQueries({ queryKey: ['admin-contas'] })
    },
  })
}

export function useResetarSenha() {
  const queryClient = useQueryClient()
  return useMutation({
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-auditoria'] }),
    mutationFn: ({ userId, novaSenha }: { userId: string; novaSenha: string }) =>
      permissaoRepository.resetarSenha(userId, novaSenha),
  })
}
