import { describe, expect, it } from 'vitest'
import type { Fornecedor, OC } from '@/types'
import { parseSolsCSV } from './csv'
import { fmt, addDias, getHoje } from './date'
import { textoErro } from './erro'
import { fornecedoresComMesmoCnpj } from './fornecedores'
import { descreverAlteracao } from './historico'
import { planejarAcompMv, planejarAcompPdf, planejarOCs, planoAcompVazio } from './importacaoPlano'
import { alteracoesOC, problemaDatasEntrega } from './ocFormulario'
import { ocImportadaSchema } from './validators'

const oc = (id: number, extra: Partial<OC> = {}): OC =>
  ({
    id, dataSolic: '01/10/2026', fornecedorNome: 'ALFA', fornecedorId: 1, sit: 'Autorizada', estoque: 'E', solicitacaoId: null, cobrado: false,
    previsaoForn: null, previsaoForn2: null, dataEntregaReal: null, dataParcial: null, dataEntregaOrigem: null, entradaMv: '', qtdEntradas: 0,
    diasAtraso: 0, hospitalId: 'huv', proximaAcao: null, motivoAtraso: null, ultimaMovimentacao: null, previsaoDescumprida: false, ...extra,
  }) as OC
const mv = (ocId: number, entradas: [string, string][], solicitacaoId: number | null = null) => ({
  ocId, dataOC: '01/10/2026', fornecedorNome: 'ALFA', solicitacaoId, dataSolicitacao: null, diasSolOrd: null,
  entradas: entradas.map(([numero, data]) => ({ numero, data })),
})
const linha = (id: number) => ({ id, dataSolic: '01/10/2026', sit: 'Autorizada', fornecedorId: 1, fornecedorNome: 'ALFA', previsaoForn: null, diasAtraso: 0, estoque: 'E' })

describe('plano de importação', () => {
  it('OC excluída no portal não volta e linha repetida é contada', () => {
    const p = planejarOCs([linha(1), linha(1), linha(2)], new Map(), new Map(), 'huv', '01/11/2026', new Set([2]))
    expect(p.novas.map((n) => n.id)).toEqual([1])
    expect(p).toMatchObject({ excluidas: [2], repetidas: 1 })
  })

  it('a mesma OC em dois arquivos vira uma gravação só', () => {
    const plano = planoAcompVazio()
    const base = new Map([[1, oc(1)]])
    planejarAcompMv(plano, [mv(1, [['10', '05/10/2026']], 7)], base, new Map())
    planejarAcompMv(plano, [mv(1, [['10', '05/10/2026'], ['11', '09/10/2026']], 7)], base, new Map())
    expect(plano.atualizacoes.size).toBe(1)
    expect(plano.atualizacoes.get(1)?.patch).toEqual({
      solicitacaoId: 7, dataEntregaReal: '09/10/2026', dataEntregaOrigem: 'mv', entradaMv: '10, 11', qtdEntradas: 2, dataParcial: '05/10/2026',
    })
  })

  it('não troca data digitada à mão nem vínculo existente, na planilha e no PDF', () => {
    const plano = planoAcompVazio()
    const base = new Map([[1, oc(1, { solicitacaoId: 5, dataEntregaReal: '04/10/2026', dataEntregaOrigem: 'manual' })]])
    planejarAcompMv(plano, [mv(1, [['10', '05/10/2026']], 7)], base, new Map())
    planejarAcompPdf(plano, [{ ocId: 1, solicitacaoId: 8, dataOC: '01/10/2026', fornecedorNome: 'ALFA' }], base, new Map(), 'huv')
    expect(plano.atualizacoes.size).toBe(0)
    expect(plano.divergencias).toHaveLength(3)
  })

  it('OC fora do sistema: a planilha avisa, o PDF cria uma vez só', () => {
    const plano = planoAcompVazio()
    expect(planejarAcompMv(plano, [mv(9, [])], new Map(), new Map())[0]).toContain('não está no sistema')
    const v = { ocId: 9, solicitacaoId: 8, dataOC: '01/10/2026', fornecedorNome: 'Alfa' }
    planejarAcompPdf(plano, [v, v], new Map(), new Map(), 'huv')
    expect(plano.novas).toHaveLength(1)
  })
})

describe('validação', () => {
  it('data que não existe é recusada', () => {
    expect(ocImportadaSchema.safeParse({ ...linha(1), dataSolic: '31/02/2026' }).success).toBe(false)
    expect(ocImportadaSchema.safeParse({ ...linha(1), dataSolic: '29/02/2028' }).success).toBe(true)
  })
  it('"Atendida Parcialmente" do MV vira o nome usado no portal', () => {
    const csv = ',Solicitação,,12345\nData:,01/10/2026\nSituação:,,Atendida Parcialmente'
    expect(parseSolsCSV(csv, 'huv')[0]).toMatchObject({ id: 12345, sit: 'Parcialmente Atendida' })
  })
  it('número repetido no banco vira aviso legível', () => {
    expect(textoErro({ code: '23505', message: 'duplicate key value' })).toContain('Já existe')
  })
})

describe('formulários', () => {
  it('só o que mudou vai para o banco', () => {
    expect(alteracoesOC(oc(1, { estoque: 'A' }), { estoque: 'B', sit: 'Autorizada', previsaoForn: null })).toEqual({ estoque: 'B' })
  })
  it('entrega no futuro ou antes da OC é barrada, mas a que já estava gravada não', () => {
    const futuro = fmt(addDias(getHoje(), 2))
    expect(problemaDatasEntrega(oc(1), { total: futuro, parcial: null })).toContain('futuro')
    expect(problemaDatasEntrega(oc(1), { total: null, parcial: '01/09/2026' })).toContain('anterior')
    expect(problemaDatasEntrega(oc(1, { dataEntregaReal: '01/09/2026' }), { total: '01/09/2026', parcial: null })).toBeNull()
  })
  it('acha outros códigos do mesmo CNPJ', () => {
    const f = (id: number, cnpj: string | null) => ({ id, nome: String(id), cnpj }) as Fornecedor
    const lista = [f(1, '11.111.111/0001-11'), f(2, '11111111000111'), f(3, null), f(4, null)]
    expect(fornecedoresComMesmoCnpj(lista, lista[0]).map((x) => x.id)).toEqual([2])
    expect(fornecedoresComMesmoCnpj(lista, lista[2])).toEqual([])
  })
})

describe('histórico', () => {
  const a = (campo: string, de: string | null, para: string | null) => descreverAlteracao({ id: 1, campo, de, para, userEmail: '', em: '' })
  it('descreve marcas, PDF e paciente', () => {
    expect(a('padrao', '["A","B"]', '["B","C"]')).toBe('Marcas padrão: entrou C; saiu A')
    expect(a('pdf_removido', null, 'X — a.pdf')).toBe('PDF removido: X — a.pdf')
    expect(a('paciente', null, null)).toBe('Nome do paciente alterado')
    expect(a('observacao', '', '[rever')).toBe('Observação: vazio → [rever')
  })
})
