import { SIT_RANK, type HospitalId } from '@/constants'
import type { OCImportadaInput } from '@/repositories/ocRepository'
import type { SalvarSolInput } from '@/repositories/solRepository'
import type { OC, Solicitacao } from '@/types'
import type { OCAcompanhamento } from './acompanhamento'
import type { OCImportada, SolImportada } from './csv'
import { siglaHospital } from './importacaoHospital'
import type { VinculoAcomp } from './pdf'

/**
 * Plano da importação: decide, sem gravar nada, o que cada linha do relatório
 * vai virar (nova, atualização, sem mudança, de outro hospital). É o que a prévia
 * mostra antes de confirmar, e o que a gravação em lote executa depois.
 */

function sitAvancou(atual: string, nova: string): boolean {
  return (SIT_RANK[nova] ?? 0) > (SIT_RANK[atual] ?? 0)
}

export interface Atualizacao<T> {
  id: number
  patch: Partial<T>
  log: string
}

export interface ForaDoHospital {
  id: number
  hospital: HospitalId
}

export interface PlanoOCs {
  novas: OCImportadaInput[]
  atualizacoes: Atualizacao<OC>[]
  semMudanca: number
  outroHospital: ForaDoHospital[]
  /** Estão no banco mas foram excluídas pelo portal: não voltam sozinhas. */
  excluidas: number[]
  /** Linhas repetidas no arquivo (vale a primeira de cada número). */
  repetidas: number
  /** Das atualizações, quantas mudam a situação (o resto só corrige fornecedor). */
  mudamSituacao: number
}

/** `hojeStr` = hoje em DD/MM/AAAA — data aproximada de entrega/parcial (item 34/60). */
export function planejarOCs(
  itens: OCImportada[],
  existentes: Map<number, OC>,
  deOutro: Map<number, HospitalId>,
  hospitalId: HospitalId,
  hojeStr: string,
  excluidas: ReadonlySet<number> = new Set(),
): PlanoOCs {
  const plano: PlanoOCs = { novas: [], atualizacoes: [], semMudanca: 0, outroHospital: [], excluidas: [], repetidas: 0, mudamSituacao: 0 }
  const vistos = new Set<number>()
  for (const item of itens) {
    // Linha repetida no relatório: vale a primeira (um lote com id repetido falharia inteiro).
    if (vistos.has(item.id)) {
      plano.repetidas++
      continue
    }
    vistos.add(item.id)

    const existente = existentes.get(item.id)
    if (existente) {
      const patch: Partial<OC> = {}
      if (sitAvancou(existente.sit, item.sit)) patch.sit = item.sit as OC['sit']
      if (item.fornecedorNome && existente.fornecedorNome !== item.fornecedorNome) {
        patch.fornecedorNome = item.fornecedorNome
        patch.fornecedorId = item.fornecedorId
      }
      // O relatório não traz a data real: a transição pra Atendida/Parcial registra
      // hoje como aproximação, sem sobrescrever o que já existe. Previsão do
      // relatório nunca é aplicada (item 72).
      if (patch.sit === 'Atendida' && !existente.dataEntregaReal) {
        patch.dataEntregaReal = hojeStr
        patch.dataEntregaOrigem = 'estimada'
      }
      if (patch.sit === 'Parcialmente Atendida' && !existente.dataParcial) patch.dataParcial = hojeStr
      if (!Object.keys(patch).length) {
        plano.semMudanca++
        continue
      }
      if (patch.sit) plano.mudamSituacao++
      const marcador = patch.dataEntregaReal ? ' (entrega registrada hoje)' : patch.dataParcial ? ' (parcial registrada hoje)' : ''
      plano.atualizacoes.push({ id: item.id, patch, log: `OC ${item.id} — ${item.sit}${marcador}` })
      continue
    }

    const outro = deOutro.get(item.id)
    if (outro) {
      plano.outroHospital.push({ id: item.id, hospital: outro })
      continue
    }

    if (excluidas.has(item.id)) {
      plano.excluidas.push(item.id)
      continue
    }

    const entrega = item.sit === 'Atendida' ? hojeStr : null
    plano.novas.push({
      id: item.id,
      dataSolic: item.dataSolic,
      fornecedorNome: item.fornecedorNome,
      fornecedorId: item.fornecedorId,
      sit: item.sit,
      estoque: item.estoque || 'SUP CAF',
      solicitacaoId: null,
      previsaoForn: null,
      diasAtraso: item.diasAtraso,
      hospitalId,
      ultimaMovimentacao: item.dataSolic,
      dataEntregaReal: entrega,
      dataParcial: item.sit === 'Parcialmente Atendida' ? hojeStr : null,
      dataEntregaOrigem: entrega ? 'estimada' : null,
    })
  }
  return plano
}

/**
 * Fornecedores citados no relatório, um por código (vale o
 * primeiro nome). OC cancelada e OC de outro hospital não contam.
 */
export function fornecedoresDoRelatorio(itens: OCImportada[], deOutro: Map<number, HospitalId>): { id: number; nome: string }[] {
  const porId = new Map<number, string>()
  for (const i of itens) {
    if (i.fornecedorId > 0 && i.fornecedorNome.trim() && i.sit !== 'Cancelada' && !deOutro.has(i.id) && !porId.has(i.fornecedorId)) {
      porId.set(i.fornecedorId, i.fornecedorNome.trim())
    }
  }
  return [...porId].map(([id, nome]) => ({ id, nome }))
}

/** Texto do log de uma OC nova — mesmo formato de antes da importação em lote. */
export function logOCNova(n: OCImportadaInput): string {
  const marcador = n.dataEntregaReal ? ' (entrega registrada hoje)' : n.dataParcial ? ' (parcial registrada hoje)' : ''
  return `OC ${n.id} — ${n.sit} (nova)${marcador}`
}

export interface PlanoSols {
  novas: SalvarSolInput[]
  atualizacoes: Atualizacao<Solicitacao>[]
  semMudanca: number
  outroHospital: ForaDoHospital[]
  excluidas: number[]
  repetidas: number
}

export function planejarSols(
  itens: SolImportada[],
  existentes: Map<number, Solicitacao>,
  deOutro: Map<number, HospitalId>,
  hospitalId: HospitalId,
  excluidas: ReadonlySet<number> = new Set(),
): PlanoSols {
  const plano: PlanoSols = { novas: [], atualizacoes: [], semMudanca: 0, outroHospital: [], excluidas: [], repetidas: 0 }
  const vistos = new Set<number>()
  for (const item of itens) {
    if (vistos.has(item.id)) {
      plano.repetidas++
      continue
    }
    vistos.add(item.id)

    const existente = existentes.get(item.id)
    if (existente) {
      // Só preenche campo vazio de solicitação já existente.
      const patch: Partial<Solicitacao> = {}
      if (!existente.motivo && item.motivo) patch.motivo = item.motivo
      if (!existente.solicitante && item.solicitante) patch.solicitante = item.solicitante
      if ((!existente.produto || existente.produto.includes('verificar')) && item.produto) patch.produto = item.produto
      if (!Object.keys(patch).length) plano.semMudanca++
      else plano.atualizacoes.push({ id: item.id, patch, log: `Solicitação ${item.id} — ${item.sit}` })
      continue
    }

    const outro = deOutro.get(item.id)
    if (outro) {
      plano.outroHospital.push({ id: item.id, hospital: outro })
      continue
    }

    if (excluidas.has(item.id)) {
      plano.excluidas.push(item.id)
      continue
    }

    plano.novas.push({
      id: item.id,
      data: item.data,
      produto: item.produto,
      motivo: item.motivo,
      solicitante: item.solicitante,
      qtd: item.qtd,
      sit: item.sit,
      hospitalId,
    })
  }
  return plano
}

/** O que os arquivos de Acompanhamento vão mudar, somando todos os do mesmo envio. */
export interface PlanoAcomp {
  /** Só o PDF cria OC (comportamento antigo). */
  novas: OCImportadaInput[]
  /** Uma por OC, mesmo quando ela aparece em mais de um arquivo. */
  atualizacoes: Map<number, Atualizacao<OC>>
  semMudanca: number
  /** Não estão no sistema, ou estão em outro hospital. */
  ausentes: number
  /** O relatório discorda do que já está gravado: o valor atual é mantido. */
  divergencias: string[]
  entradas: { ocId: number; entradas: { numero: string; data: string }[] }[]
}

export const planoAcompVazio = (): PlanoAcomp => ({ novas: [], atualizacoes: new Map(), semMudanca: 0, ausentes: 0, divergencias: [], entradas: [] })

const juntar = (plano: PlanoAcomp, id: number, patch: Partial<OC>, log: string) => {
  const antes = plano.atualizacoes.get(id)
  plano.atualizacoes.set(id, { id, patch: { ...antes?.patch, ...patch }, log: antes ? `${antes.log}; ${log}` : `OC ${id} — ${log}` })
}

/** OC já ligada a outra solicitação: mantém a atual e avisa, venha do PDF ou da planilha. */
const divergenciaVinculo = (id: number, atual: number, mv: number) => `OC ${id}: vínculo atual Sol. ${atual} ≠ MV ${mv} — mantido o atual.`

/**
 * Planilha/XML do Acompanhamento (item 79): data de entrada confirmada pelo MV e
 * vínculo com a solicitação. Não cria OC, não muda situação, não troca data
 * digitada à mão nem vínculo existente. `base` é atualizada com o que foi
 * planejado, para o arquivo seguinte do mesmo envio partir daí. Devolve avisos.
 */
export function planejarAcompMv(plano: PlanoAcomp, itens: OCAcompanhamento[], base: Map<number, OC>, deOutro: Map<number, HospitalId>): string[] {
  const avisos: string[] = []
  for (const item of itens) {
    const existente = base.get(item.ocId)
    if (!existente) {
      plano.ausentes++
      const outro = deOutro.get(item.ocId)
      avisos.push(
        outro
          ? `⚠ OC ${item.ocId} está cadastrada no ${siglaHospital(outro)} — ignorada.`
          : `⚠ OC ${item.ocId} não está no sistema — importe o relatório de OCs antes.`,
      )
      continue
    }
    const patch: Partial<OC> = {}
    const notas: string[] = []
    let divergiu = false
    const divergir = (texto: string) => {
      divergiu = true
      plano.divergencias.push(texto)
      avisos.push(`⚠ ${texto}`)
    }

    if (item.solicitacaoId) {
      if (!existente.solicitacaoId) {
        patch.solicitacaoId = item.solicitacaoId
        notas.push(`vinculada à Solicitação ${item.solicitacaoId}`)
      } else if (existente.solicitacaoId !== item.solicitacaoId) {
        divergir(divergenciaVinculo(item.ocId, existente.solicitacaoId, item.solicitacaoId))
      }
    }

    if (item.entradas.length) {
      const ultima = item.entradas[item.entradas.length - 1]
      const numeros = item.entradas.map((e) => e.numero).join(', ')
      if (existente.dataEntregaOrigem === 'manual' && existente.dataEntregaReal && existente.dataEntregaReal !== ultima.data) {
        divergir(`OC ${item.ocId}: entrega manual ${existente.dataEntregaReal} ≠ entrada MV ${ultima.data} — mantida a manual.`)
      } else if (
        existente.dataEntregaReal !== ultima.data ||
        existente.dataEntregaOrigem !== 'mv' ||
        existente.entradaMv !== numeros ||
        existente.qtdEntradas !== item.entradas.length
      ) {
        patch.dataEntregaReal = ultima.data
        patch.dataEntregaOrigem = 'mv'
        patch.entradaMv = numeros
        patch.qtdEntradas = item.entradas.length
        const antes =
          existente.dataEntregaReal && existente.dataEntregaReal !== ultima.data && existente.dataEntregaOrigem !== 'mv'
            ? ` (era ${existente.dataEntregaReal} estimada)`
            : ''
        notas.push(`entrada ${numeros} em ${ultima.data}${antes}`)
      }
      if (item.entradas.length > 1 && !existente.dataParcial) {
        patch.dataParcial = item.entradas[0].data
        if (!patch.dataEntregaReal) notas.push(`1ª entrada parcial em ${item.entradas[0].data}`)
      }
      plano.entradas.push({ ocId: item.ocId, entradas: item.entradas })
    }

    if (Object.keys(patch).length) {
      base.set(item.ocId, { ...existente, ...patch })
      juntar(plano, item.ocId, patch, notas.join('; '))
    } else if (!divergiu) {
      plano.semMudanca++
    }
  }
  return avisos
}

/** PDF do Acompanhamento: só o vínculo OC ↔ solicitação. Cria a OC que não existe (comportamento antigo). */
export function planejarAcompPdf(
  plano: PlanoAcomp,
  vinculos: VinculoAcomp[],
  base: Map<number, OC>,
  deOutro: Map<number, HospitalId>,
  hospitalId: HospitalId,
): string[] {
  const avisos: string[] = []
  const criadas = new Set(plano.novas.map((n) => n.id))
  for (const v of vinculos) {
    const existente = base.get(v.ocId)
    const outro = deOutro.get(v.ocId)
    if (criadas.has(v.ocId)) continue
    if (!existente && outro) {
      plano.ausentes++
      avisos.push(`⚠ OC ${v.ocId} está cadastrada no ${siglaHospital(outro)} — ignorada.`)
    } else if (!existente) {
      criadas.add(v.ocId)
      plano.novas.push({
        id: v.ocId,
        dataSolic: v.dataOC,
        fornecedorNome: v.fornecedorNome.toUpperCase(),
        fornecedorId: 0,
        sit: 'Autorizada',
        estoque: 'SUP CAF',
        solicitacaoId: v.solicitacaoId,
        previsaoForn: null,
        diasAtraso: 0,
        hospitalId,
        ultimaMovimentacao: v.dataOC,
      })
    } else if (!existente.solicitacaoId) {
      base.set(v.ocId, { ...existente, solicitacaoId: v.solicitacaoId })
      juntar(plano, v.ocId, { solicitacaoId: v.solicitacaoId }, `vinculada à Solicitação ${v.solicitacaoId}`)
    } else if (existente.solicitacaoId !== v.solicitacaoId) {
      const texto = divergenciaVinculo(v.ocId, existente.solicitacaoId, v.solicitacaoId)
      plano.divergencias.push(texto)
      avisos.push(`⚠ ${texto}`)
    } else {
      plano.semMudanca++
    }
  }
  return avisos
}

export function emLotes<T>(itens: T[], tamanho: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho))
  return lotes
}

/**
 * Roda `fn` em todos os itens com no máximo `limite` chamadas ao mesmo tempo.
 * Devolve, na ordem dos itens, o erro de cada um (null = deu certo) — um item
 * com erro não interrompe os outros.
 */
export async function emParalelo<T>(itens: T[], limite: number, fn: (item: T) => Promise<void>): Promise<unknown[]> {
  const erros: unknown[] = new Array(itens.length).fill(null)
  let proximo = 0
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const i = proximo++
      try {
        await fn(itens[i])
      } catch (err) {
        erros[i] = err ?? new Error('erro desconhecido')
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador))
  return erros
}
