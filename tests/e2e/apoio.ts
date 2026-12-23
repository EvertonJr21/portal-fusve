import { test as base, type Page, type Request } from '@playwright/test'

/**
 * Supabase de mentira, em memória. Entende só o que o portal usa: filtros
 * eq/is/in, inserir, inserir-ou-atualizar, alterar e as funções listadas em
 * `funcoes`. Todos os dados são fictícios.
 */
export type Linha = Record<string, unknown>
type Tabelas = Record<string, Linha[]>

const CHAVES: Record<string, string> = { pareceres: 'cod', hist_oc: 'hid' }
const MODULOS = ['ocs', 'pareceres', 'contratos', 'opmes', 'cotacoes']

export const dia = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}
export const br = (iso: string) => iso.split('-').reverse().join('/')

export const oc = (id: number, extra: Linha = {}): Linha => ({
  id, data_solic_date: dia(-10), fornecedor_nome: 'ALFA TESTE', fornecedor_id: 501, sit: 'Autorizada', estoque: 'SUP TESTE',
  solicitacao_id: null, cobrado: false, previsao_forn_date: null, previsao_forn2_date: null, data_entrega_real_date: null,
  data_parcial_date: null, data_entrega_origem: null, entrada_mv: '', qtd_entradas: 0, dias_atraso: 0, hospital_id: 'huv',
  proxima_acao: null, motivo_atraso: null, ultima_movimentacao_date: null, previsao_descumprida: false, owner_id: 'u1', deleted_at: null,
  ...extra,
})

function dadosIniciais(): Tabelas {
  return {
    profiles: [{ id: 'u1', email: 'teste@exemplo.com', nome: 'Teste', role: 'user', suspensa: false, created_at: dia(-100) }],
    permissoes_modulo: MODULOS.map((m) => ({ id: m, user_id: 'u1', modulo: m, pode_ver: true, pode_editar: true })),
    ocs: [oc(80001), oc(80002, { sit: 'Atendida', data_entrega_real_date: dia(-2), data_entrega_origem: 'mv', entrada_mv: '7001, 7002', qtd_entradas: 2, data_parcial_date: dia(-6) }), oc(80003, { hospital_id: 'mkr' })],
    oc_entradas: [{ oc_id: 80002, numero: '7001', data: dia(-6) }, { oc_id: 80002, numero: '7002', data: dia(-2) }],
    sols: [],
    forns: [{ id: 501, nome: 'ALFA TESTE', email: 'alfa@exemplo.com', wpp: '', cnpj: null, contato_nome: null, deleted_at: null }],
    contratos: [{
      id: 'c1', titulo: 'Acordo de teste', tipo: 'Contrato', status: 'Ativo', fornecedor_nome: 'ALFA TESTE', fornecedor_cnpj: '', contato_nome: '',
      contato_email: '', contato_whatsapp: '', frete_tipo: 'CIF', prazo_medio_dias: 15, origem_embarque: '', tolerancia_atraso_dias: 0, horario_cutoff: '',
      gatilho_desconto: '', reajuste_regra: '', condicao_pagamento: '30 dias', vigencia_inicio: dia(-100), vigencia_fim: dia(200), aviso_renovacao_dias: 60,
      renovacao_automatica: false, hospital_id: 'huv', classificacao: 'CME', observacoes: '', pdf_path: null, pdf_nome: null, deleted_at: null,
    }],
    contrato_produtos: [{
      id: 'p1', contrato_id: 'c1', sku: '', descricao: 'LUVA DE TESTE', cod_soulmv: '', preco_unitario: 1.5, unidade: 'UNIDADE', moq: null,
      capacidade_fornecimento: null, capacidade_periodo: null, meio_pagamento: '', deleted_at: null,
    }],
    pareceres: [{
      cod: '99001', nome: 'SERINGA DE TESTE', cat: 'SERINGAS', padrao: ['MARCA A'], permitidas: [], restritas: [], proibidas: ['MARCA X'],
      requisito_tecnico: '', observacao: '', responsavel: 'Teste', data_parecer_date: dia(-30), parecer: '', pdf_data_url: null, pdf_path: null,
      fornecedor_padrao_id: null, owner_id: 'u1', deleted_at: null,
    }],
  }
}

export class Banco {
  tabelas = dadosIniciais()
  /** Gravações pedidas pela tela, na ordem: "POST ocs", "PATCH pareceres", "RPC salvar_contrato_completo". */
  gravacoes: string[] = []
  /** Todo pedido de dados, inclusive leitura. */
  pedidos: string[] = []
  argumentos: Record<string, Linha> = {}
  /** Chaves que o banco não deixa alterar: como o de verdade, responde sem erro e sem nenhuma linha. */
  bloqueadas = new Set<string>()
  funcoes: Record<string, (args: Linha) => unknown> = {
    salvar_contrato_completo: () => null,
    gravar_entradas_oc: (a) => (a.p_entradas as Linha[]).length,
    consulta_pareceres: () => ({
      nome: 'Médicos (teste)',
      pareceres: this.tabelas.pareceres.map((p) => ({
        cod: p.cod, nome: p.nome, cat: p.cat, padrao: p.padrao, permitidas: [], restritas: [], proibidas: p.proibidas,
        requisitoTecnico: '', observacao: '', dataParecer: p.data_parecer_date, temPdf: false, fornecedorPadrao: null, anexos: [],
      })),
    }),
  }

  tabela(nome: string): Linha[] {
    return (this.tabelas[nome] ??= [])
  }

  private filtrar(nome: string, busca: URLSearchParams): Linha[] {
    return this.tabela(nome).filter((l) =>
      [...busca].every(([coluna, valor]) => {
        const [, op, alvo] = /^(eq|is|in)\.(.*)$/.exec(valor) ?? []
        if (op === 'eq') return String(l[coluna]) === alvo
        if (op === 'is') return (l[coluna] ?? null) === null
        if (op === 'in') return alvo.slice(1, -1).split(',').map((v) => v.replace(/"/g, '')).includes(String(l[coluna]))
        return true
      }),
    )
  }

  responder(req: Request): { status: number; corpo: unknown } {
    const url = new URL(req.url())
    const metodo = req.method()
    const [, rpc, nome] = /\/rest\/v1\/(rpc\/)?([^/]+)/.exec(url.pathname) ?? []
    if (!nome) return { status: 200, corpo: {} }
    this.pedidos.push(`${metodo} ${nome}`)
    if (rpc) {
      const args = (req.postDataJSON() ?? {}) as Linha
      this.gravacoes.push(`RPC ${nome}`)
      this.argumentos[nome] = args
      const f = this.funcoes[nome]
      return f ? { status: 200, corpo: f(args) } : { status: 404, corpo: { code: 'PGRST202', message: `função ${nome} não existe` } }
    }
    if (metodo === 'GET' || metodo === 'HEAD') {
      const linhas = this.filtrar(nome, url.searchParams)
      if (!req.headers().accept?.includes('pgrst.object')) return { status: 200, corpo: linhas }
      return linhas.length === 1 ? { status: 200, corpo: linhas[0] } : { status: 406, corpo: { code: 'PGRST116', message: `${linhas.length} linhas` } }
    }
    this.gravacoes.push(`${metodo} ${nome}`)
    if (metodo === 'PATCH') {
      const alvo = this.filtrar(nome, url.searchParams).filter((l) => !this.bloqueadas.has(String(l[CHAVES[nome] ?? 'id'])))
      for (const l of alvo) Object.assign(l, req.postDataJSON())
      return { status: 200, corpo: alvo }
    }
    if (metodo === 'DELETE') {
      const alvo = this.filtrar(nome, url.searchParams)
      this.tabelas[nome] = this.tabela(nome).filter((l) => !alvo.includes(l))
      return { status: 200, corpo: alvo }
    }
    const chave = CHAVES[nome] ?? 'id'
    const preferencia = req.headers().prefer ?? ''
    for (const nova of [req.postDataJSON()].flat() as Linha[]) {
      const atual = nova[chave] === undefined ? undefined : this.tabela(nome).find((l) => l[chave] === nova[chave])
      if (atual && !preferencia.includes('resolution=')) return { status: 409, corpo: { code: '23505', message: 'duplicate key' } }
      if (atual && preferencia.includes('merge')) Object.assign(atual, nova)
      if (!atual) this.tabela(nome).push({ [chave]: this.tabela(nome).length + 1, created_at: new Date().toISOString(), deleted_at: null, ...nova })
    }
    return { status: 201, corpo: null }
  }
}

const usuario = { id: 'u1', email: 'teste@exemplo.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }

async function ligar(page: Page, banco: Banco, logado: boolean) {
  const sessao = {
    access_token: 'x.eyJzdWIiOiJ1MSJ9.x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: usuario,
  }
  if (logado) await page.addInitScript((s) => localStorage.setItem('sb-test-auth-token', JSON.stringify(s)), sessao)
  // Nada sai para a internet, nem por engano.
  await page.route((url) => url.hostname !== 'localhost', (rota) => rota.abort())
  await page.route('https://test.supabase.co/**', (rota) => {
    const url = new URL(rota.request().url())
    if (url.pathname.endsWith('/token')) return rota.fulfill({ status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } })
    if (url.pathname.startsWith('/auth/')) return rota.fulfill({ json: url.pathname.endsWith('/user') ? usuario : sessao })
    const { status, corpo } = banco.responder(rota.request())
    return rota.fulfill({ status, contentType: 'application/json', headers: { 'content-range': '0-0/*' }, body: status === 201 ? '' : JSON.stringify(corpo) })
  })
}

/** `banco` já ligado à página. `test.use({ logado: false })` abre sem sessão. */
export const test = base.extend<{ logado: boolean; banco: Banco }>({
  logado: [true, { option: true }],
  banco: [
    async ({ page, logado }, usar) => {
      const banco = new Banco()
      const erros: string[] = []
      page.on('pageerror', (e) => erros.push(e.message))
      await ligar(page, banco, logado)
      await usar(banco)
      if (erros.length) throw new Error(`Erro de JavaScript na tela: ${erros.join(' | ')}`)
    },
    { auto: true },
  ],
})
export { expect } from '@playwright/test'

/** Relatório de OCs no formato do MV (R_ORD_COM_FOR.csv). */
export function relatorioOCs(linhas: { id: number; sit?: string; fornId?: number; forn?: string }[]) {
  const corpo = linhas.map((l) => `,${l.id},,${br(dia(-3))},,${l.sit ?? 'Autorizada'},${l.fornId ?? 501},${l.forn ?? 'ALFA TESTE'},${br(dia(5))},"748,80",0`)
  return { name: 'R_ORD_COM_FOR.csv', mimeType: 'text/csv', buffer: Buffer.from(['Estoque:,,,,SUP TESTE', ...corpo].join('\n')) }
}
