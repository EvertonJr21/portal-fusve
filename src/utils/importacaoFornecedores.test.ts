import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NovaImportacao } from '@/types'
import type { OCImportada } from './csv'
import { fornecedoresDoRelatorio } from './importacaoPlano'

let erro: { code: string; message: string } | null = null
let ordens: string[] = []
let enviado: Record<string, unknown> = {}
vi.mock('@/lib/supabase', () => {
  const q: Record<string, unknown> = {}
  for (const m of ['select', 'eq', 'limit']) q[m] = () => q
  q.order = (c: string) => (ordens.push(c), q)
  q.range = () => Promise.resolve({ data: erro ? null : [], error: erro })
  q.insert = (l: Record<string, unknown>) => ((enviado = l), Promise.resolve({ error: erro }))
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: erro ? null : [], error: erro }).then(ok)
  return { supabase: { from: () => q, rpc: () => Promise.resolve({ data: erro ? null : 2, error: erro }) } }
})

const { lerTabelaInteira } = await import('@/repositories/backupRepository')
const { listarImportacoes, MAX_DETALHES, registrarImportacao } = await import('@/repositories/importacaoRepository')
const { gravarEntradasOC } = await import('@/repositories/ocRepository')

beforeEach(() => {
  erro = null
  ordens = []
})

const item = (id: number, fornecedorId: number, fornecedorNome: string, sit = 'Autorizada') => ({ id, fornecedorId, fornecedorNome, sit }) as OCImportada

describe('fornecedoresDoRelatorio', () => {
  it('traz cada código uma vez, sem cancelada, sem código e sem OC de outro hospital', () => {
    const itens = [item(1, 10, ' ALFA '), item(2, 10, 'ALFA 2'), item(3, 11, 'BETA', 'Cancelada'), item(4, 0, 'GAMA'), item(5, 12, 'DELTA'), item(6, 13, ' ')]
    expect(fornecedoresDoRelatorio(itens, new Map([[5, 'mkr']]))).toEqual([{ id: 10, nome: 'ALFA' }])
  })
})

describe('banco sem a migration 202612230002', () => {
  const entrada = [{ ocId: 1, entradas: [{ numero: '9', data: '01/10/2026' }] }]
  const importacao = { tipo: 'ocs', situacao: 'concluida', origem: 'tela', hospitalId: 'huv', arquivos: ['a.csv'], novas: 0, atualizadas: 0, semMudanca: 0, ignoradas: 0, falhas: 0, resumo: '' } satisfies Omit<NovaImportacao, 'detalhes'>

  it('segue sem histórico, sem entradas e com o backup das outras tabelas', async () => {
    erro = { code: 'PGRST205', message: '' }
    expect(await listarImportacoes('huv', 10)).toBeNull()
    await expect(registrarImportacao({ ...importacao, detalhes: [] })).resolves.toBeUndefined()
    expect(await lerTabelaInteira('oc_entradas')).toEqual([])
    erro = { code: 'PGRST202', message: '' }
    expect(await gravarEntradasOC(entrada)).toBe(0)
  })

  it('qualquer outro erro continua aparecendo', async () => {
    erro = { code: '42501', message: 'negado' }
    await expect(listarImportacoes('huv', 10)).rejects.toMatchObject({ code: '42501' })
    await expect(registrarImportacao({ ...importacao, detalhes: [] })).rejects.toMatchObject({ code: '42501' })
    await expect(lerTabelaInteira('ocs')).rejects.toMatchObject({ code: '42501' })
    await expect(gravarEntradasOC(entrada)).rejects.toMatchObject({ code: '42501' })
  })

  it('a cópia ordena pela chave inteira e o histórico não guarda log sem limite', async () => {
    await lerTabelaInteira('oc_entradas')
    expect(ordens).toEqual(['oc_id', 'numero'])
    await registrarImportacao({ ...importacao, detalhes: Array.from({ length: MAX_DETALHES + 5 }, (_, i) => String(i)) })
    expect(enviado.detalhes).toHaveLength(MAX_DETALHES + 1)
  })
})
