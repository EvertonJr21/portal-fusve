import { beforeEach, describe, expect, it, vi } from 'vitest'

const chamadas: string[] = []
let erroRpc: { code: string; message: string } | null = null
let errosPareceres: ({ code: string; message: string } | null)[] = []
let assumiu = false

vi.mock('@/lib/supabase', () => {
  // Consulta falsa: qualquer encadeamento devolve ela mesma, e `await` dá o resultado.
  const consulta = (tabela: string) => {
    let resultado: unknown = { data: [], error: null }
    const q: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'in', 'order']) q[m] = () => q
    for (const m of ['upsert', 'update', 'delete']) {
      q[m] = (dado?: Record<string, unknown>) => {
        chamadas.push(`${tabela}.${m}${dado && 'deleted_at' in dado ? '+deleted_at' : ''}`)
        if (tabela === 'pareceres' && m === 'upsert') resultado = { data: null, error: errosPareceres.shift() ?? null }
        return q
      }
    }
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(resultado).then(ok)
    return q
  }
  return {
    supabase: {
      from: consulta,
      rpc: (nome: string, args: Record<string, unknown>) => {
        chamadas.push(`rpc.${nome}`)
        if (nome === 'assumir_parecer_excluido') return Promise.resolve({ data: assumiu, error: null })
        ultimosArgs = args
        return Promise.resolve({ data: null, error: erroRpc })
      },
    },
  }
})
let ultimosArgs: Record<string, unknown> = {}

const { salvarContratoCompleto } = await import('./contratoRepository')
const { excluirParecer, salvarParecer } = await import('./parecerRepository')

const contrato = { id: 'c1', titulo: 'T', condicaoPagamento: '' } as never
const produto = (id: string) => ({ id, contratoId: 'c1', descricao: id }) as never
const parecer = { cod: '1', nome: 'Produto', requisitoTecnico: '', dataParecer: '' } as never

beforeEach(() => {
  chamadas.length = 0
  erroRpc = null
  errosPareceres = []
  assumiu = false
})

describe('salvarContratoCompleto', () => {
  it('grava tudo numa chamada e informa só os produtos removidos', async () => {
    await salvarContratoCompleto({ contrato, produtos: [produto('a')], produtosOriginais: [produto('a'), produto('b')] })
    expect(chamadas).toEqual(['rpc.salvar_contrato_completo'])
    expect(ultimosArgs.p_produtos_removidos).toEqual(['b'])
  })
  it('sem a migration, grava em etapas', async () => {
    erroRpc = { code: 'PGRST202', message: '' }
    await salvarContratoCompleto({ contrato, produtos: [produto('a')] })
    expect(chamadas).toEqual(['rpc.salvar_contrato_completo', 'contratos.upsert', 'contrato_produtos.upsert'])
  })
  it('erro do banco não cai na gravação em etapas', async () => {
    erroRpc = { code: '23514', message: 'preço' }
    await expect(salvarContratoCompleto({ contrato, produtos: [] })).rejects.toMatchObject({ code: '23514' })
    expect(chamadas).toHaveLength(1)
  })
})

describe('parecer excluído', () => {
  it('exclui marcando a data, nunca apagando, e avisa se nada foi alterado', async () => {
    await expect(excluirParecer('1')).rejects.toThrow('Nada foi gravado')
    expect(chamadas).toEqual(['pareceres.update+deleted_at'])
  })
  it('sem a coluna, salva sem ela', async () => {
    errosPareceres = [{ code: 'PGRST204', message: "Could not find the 'deleted_at' column" }]
    await salvarParecer(parecer)
    expect(chamadas).toEqual(['pareceres.upsert+deleted_at', 'pareceres.upsert'])
  })
  it('código excluído por outra conta é assumido e salvo', async () => {
    errosPareceres = [{ code: '42501', message: 'rls' }]
    assumiu = true
    await salvarParecer(parecer)
    expect(chamadas).toEqual(['pareceres.upsert+deleted_at', 'rpc.assumir_parecer_excluido', 'pareceres.upsert+deleted_at'])
  })
  it('sem permissão de verdade continua dando erro', async () => {
    errosPareceres = [{ code: '42501', message: 'rls' }]
    await expect(salvarParecer(parecer)).rejects.toMatchObject({ code: '42501' })
  })
})
