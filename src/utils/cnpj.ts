export interface DadosCNPJ {
  razaoSocial: string
  nomeFantasia: string
  municipio: string
  uf: string
}

export function formatarCNPJ(cnpj: string): string {
  const d = cnpj.replace(/\D/g, '').padEnd(14, ' ').slice(0, 14)
  if (d.trim().length < 14) return cnpj
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`
}

/**
 * Consulta a razão social de um CNPJ na BrasilAPI (serviço público, sem chave,
 * só leitura — dados públicos da Receita Federal).
 */
export async function consultarCNPJ(cnpjBruto: string): Promise<DadosCNPJ> {
  const cnpj = cnpjBruto.replace(/\D/g, '')
  if (cnpj.length !== 14) throw new Error('CNPJ precisa ter 14 dígitos')

  const resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`)
  if (!resp.ok) {
    if (resp.status === 404) throw new Error('CNPJ não encontrado')
    throw new Error(`Erro ao consultar CNPJ (${resp.status})`)
  }
  const data = await resp.json()
  return {
    razaoSocial: data.razao_social ?? '',
    nomeFantasia: data.nome_fantasia ?? '',
    municipio: data.municipio ?? '',
    uf: data.uf ?? '',
  }
}

export interface ContatoReceita {
  email: string
  /** Só dígitos, com DDD, sem repetição. */
  telefones: string[]
  /** Situação na Receita ("Ativa", "Baixada", "Inapta"…). */
  situacao: string
}

/** Celular brasileiro com DDD: 11 dígitos, o terceiro é 9. */
export function ehCelular(telefone: string): boolean {
  return /^\d{2}9\d{8}$/.test(telefone)
}

export function formatarTelefone(t: string): string {
  return t.length === 11 ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}` : `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`
}

const soTelefones = (lista: unknown[]) => [
  ...new Set(lista.map((t) => String(t ?? '').replace(/\D/g, '').replace(/^0+/, '')).filter((t) => t.length === 10 || t.length === 11)),
]
const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Resposta da publica.cnpj.ws → contato. */
export function contatoCnpjWs(dados: { estabelecimento?: Record<string, unknown> }): ContatoReceita {
  const e = dados.estabelecimento ?? {}
  return {
    email: texto(e.email).toLowerCase(),
    telefones: soTelefones([`${e.ddd1 ?? ''}${e.telefone1 ?? ''}`, `${e.ddd2 ?? ''}${e.telefone2 ?? ''}`]),
    situacao: texto(e.situacao_cadastral),
  }
}

/** Resposta da BrasilAPI → contato (ela não informa o e-mail). */
export function contatoBrasilApi(dados: Record<string, unknown>): ContatoReceita {
  const s = texto(dados.descricao_situacao_cadastral).toLowerCase()
  return {
    email: texto(dados.email).toLowerCase(),
    telefones: soTelefones([dados.ddd_telefone_1, dados.ddd_telefone_2]),
    situacao: s.charAt(0).toUpperCase() + s.slice(1),
  }
}

/**
 * E-mail e telefone que a empresa declarou à Receita (dado público). Tenta a
 * publica.cnpj.ws, que traz e-mail mas aceita poucas consultas por minuto; se
 * ela recusar, usa a BrasilAPI. Só o CNPJ sai do portal.
 */
export async function consultarContatoCNPJ(cnpjBruto: string): Promise<ContatoReceita> {
  const cnpj = cnpjBruto.replace(/\D/g, '')
  if (cnpj.length !== 14) throw new Error('CNPJ precisa ter 14 dígitos')
  const buscar = (url: string) => fetch(url, { signal: AbortSignal.timeout(12_000) })
  try {
    const r = await buscar(`https://publica.cnpj.ws/cnpj/${cnpj}`)
    if (r.ok) return contatoCnpjWs(await r.json())
  } catch {
    /* fora do ar ou demorou: tenta a outra fonte */
  }
  let r: Response
  try {
    r = await buscar(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`)
  } catch {
    throw new Error('A consulta à Receita está fora do ar. Tente de novo em alguns minutos.')
  }
  if (r.status === 404) throw new Error('CNPJ não encontrado na Receita')
  if (!r.ok) throw new Error(`Erro ao consultar a Receita (${r.status}). Tente de novo em um minuto.`)
  return contatoBrasilApi(await r.json())
}
