import { Loader2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { textoErro } from '@/utils/erro'
import { BotaoAtualizarMV } from '@/components/ocs/BotaoAtualizarMV'
import { HistoricoImportacoes } from '@/components/ocs/HistoricoImportacoes'
import { LinhaLog } from '@/components/ocs/LinhaLog'
import { PreviaImportacao, type Previa, type PreviaAcomp, type PreviaTabela } from '@/components/ocs/PreviaImportacao'
import { UploadCard, type UploadStatus } from '@/components/ocs/UploadCard'
import { useHospital } from '@/hooks/useHospital'
import { useRegistrarImportacao } from '@/hooks/useImportacoes'
import { useOCs } from '@/hooks/useOCs'
import { useSols } from '@/hooks/useSols'
import * as fornecedorRepository from '@/repositories/fornecedorRepository'
import type { FornecedorDoRelatorio } from '@/repositories/fornecedorRepository'
import * as ocRepository from '@/repositories/ocRepository'
import * as solRepository from '@/repositories/solRepository'
import type { NovaImportacao, OC, Solicitacao } from '@/types'
import { decodeFile, parseOCsCSV, parseSolsCSV } from '@/utils/csv'
import { fmt, getHoje } from '@/utils/date'
import {
  emLotes,
  emParalelo,
  fornecedoresDoRelatorio,
  logOCNova,
  planejarAcompMv,
  planejarAcompPdf,
  planejarOCs,
  planejarSols,
  planoAcompVazio,
  type PlanoAcomp,
} from '@/utils/importacaoPlano'
import { avaliarHospitalDoArquivo, avisoArquivoDeOutroHospital, mensagemErro, siglaHospital } from '@/utils/importacaoHospital'
import { ocAcompanhamentoSchema, ocImportadaSchema, solImportadaSchema, validarLote, vinculoAcompSchema } from '@/utils/validators'
import type { HospitalId } from '@/constants'
import { contar } from '@/utils/texto'

type Relatorio = 'ocs' | 'sols' | 'acomp'

/** Arquivo de Acompanhamento de outro hospital — vira aviso, não erro. */
class ArquivoDeOutroHospital extends Error {}

/** OCs/solicitações novas por chamada ao banco. */
const TAMANHO_LOTE = 200
/** Atualizações (e a repescagem linha a linha de um lote que falhou) simultâneas. */
const PARALELAS = 6
/** Quanto esperar o registro no histórico antes de encerrar assim mesmo (ms). */
const ESPERA_HISTORICO = 10_000

const ICON_OCS = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m-8 4h10a2 2 0 002-2V6a2 2 0 00-2-2H9.5L5 8.5V18a2 2 0 002 2z" />
  </svg>
)

const ICON_SOLS = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-5 9l2 2 4-4" />
  </svg>
)

const ICON_PDF = (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M14 2v6h6M9 15l3 3 3-3M12 12v6" />
  </svg>
)

/** Resumo do Acompanhamento depois de gravado. */
function resumoAcomp(plano: PlanoAcomp, gravou: { entradas: number; vinculos: number; criadas: number }, ignoradas: number, falhas: number): string {
  return [
    gravou.entradas ? contar(gravou.entradas, 'entrada gravada') : '',
    gravou.vinculos ? contar(gravou.vinculos, 'vínculo') : '',
    gravou.criadas ? contar(gravou.criadas, 'OC criada') : '',
    plano.semMudanca ? `${plano.semMudanca} sem mudança` : '',
    plano.ausentes ? `${plano.ausentes} fora do sistema` : '',
    plano.divergencias.length ? `${contar(plano.divergencias.length, 'divergência')} no log` : '',
    ignoradas ? contar(ignoradas, 'ignorada') : '',
    falhas ? `${falhas} com erro` : '',
  ]
    .filter(Boolean)
    .join(' | ')
}

export default function Importar() {
  const { hospitalId } = useHospital()
  const { isPending: carregandoOCs, error: erroOCs } = useOCs(hospitalId)
  const { isPending: carregandoSols, error: erroSols } = useSols(hospitalId)
  // Sem a lista do banco não dá pra saber o que já existe: tudo pareceria "novo".
  const semOCs = carregandoOCs || erroOCs !== null
  const semSols = carregandoSols || erroSols !== null
  const erroLista = erroOCs ?? erroSols
  const queryClient = useQueryClient()

  const [log, setLog] = useState<string[]>([])
  const [ativo, setAtivo] = useState<Relatorio | null>(null)
  const [status, setStatus] = useState<Record<Relatorio, UploadStatus>>({
    ocs: { state: 'idle' },
    sols: { state: 'idle' },
    acomp: { state: 'idle' },
  })
  const logRef = useRef<HTMLDivElement>(null)

  const [previa, setPrevia] = useState<Previa | null>(null)

  // Cópia do log fora do estado: é o que vai para o histórico no fim, sem esperar a tela redesenhar.
  const linhas = useRef<string[]>([])
  const registro = useRegistrarImportacao()

  const iniciarLog = (l: string[]) => {
    linhas.current = l
    setLog(l)
  }
  const addLog = (linha: string) => addLogs([linha])
  const addLogs = (novas: string[]) => {
    if (!novas.length) return
    linhas.current = [...linhas.current, ...novas]
    setLog(linhas.current)
  }
  /**
   * Guarda a importação no histórico. Vem antes do aviso de fim na tela porque o
   * programa do MV fecha a janela assim que vê esse aviso. Nunca impede de terminar.
   */
  const registrar = async (r: Pick<NovaImportacao, 'tipo' | 'situacao' | 'arquivos' | 'resumo'> & Partial<NovaImportacao>) => {
    const envio = registro.mutateAsync({
      novas: 0,
      atualizadas: 0,
      semMudanca: 0,
      ignoradas: 0,
      falhas: 0,
      ...r,
      // O programa controla o navegador, e o navegador informa isso à página.
      origem: navigator.webdriver ? 'programa' : 'tela',
      hospitalId,
      detalhes: linhas.current,
    })
    try {
      await Promise.race([envio, new Promise((_, recusar) => setTimeout(() => recusar(new Error('demorou demais')), ESPERA_HISTORICO))])
    } catch (err) {
      addLog(`⚠ Esta importação não ficou no histórico: ${mensagemErro(err)}`)
    }
  }
  /**
   * O que já está no banco, lido na hora: a lista da tela pode ser de horas atrás, e
   * planejar com ela faria a importação desfazer o que foi gravado de lá para cá.
   */
  const lerOCs = async () => {
    const lista = await queryClient.fetchQuery({ queryKey: ['ocs', hospitalId], queryFn: () => ocRepository.listarOCs(hospitalId), staleTime: 0 })
    return new Map(lista.map((o) => [o.id, o]))
  }
  const lerSols = async () => {
    const lista = await queryClient.fetchQuery({ queryKey: ['sols', hospitalId], queryFn: () => solRepository.listarSols(hospitalId), staleTime: 0 })
    return new Map(lista.map((x) => [x.id, x]))
  }
  /** Fora da lista do hospital, mas cadastradas nele: foram excluídas pelo portal. */
  const soExcluidas = (achadas: Map<number, HospitalId>) => new Set([...achadas].filter(([, h]) => h === hospitalId).map(([id]) => id))
  const setCardStatus = (key: Relatorio, s: UploadStatus) => setStatus((prev) => ({ ...prev, [key]: s }))

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [log])

  /** Hospital errado → aviso âmbar no card, nada gravado. Devolve true se interrompeu. */
  const barrarOutroHospital = async (rel: 'ocs' | 'sols', arquivo: string, aval: ReturnType<typeof avaliarHospitalDoArquivo>, tipo: string): Promise<boolean> => {
    if (!aval.arquivoEhDeOutro || !aval.outroHospital) return false
    const aviso = avisoArquivoDeOutroHospital(aval.outroHospital, hospitalId, aval.deOutro.size, tipo)
    addLog(`⚠ ${aviso}`)
    await registrar({ tipo: rel, situacao: 'outro_hospital', arquivos: [arquivo], resumo: aviso })
    setCardStatus(rel, { state: 'warn', message: aviso })
    setAtivo(null)
    return true
  }

  /**
   * 1ª etapa (OCs e Solicitações): lê o arquivo e monta o plano, sem gravar. Se
   * houver o que gravar, mostra a prévia e espera a confirmação; se não houver,
   * encerra na hora.
   */
  const prepararOCs = async (file: File) => {
    setAtivo('ocs')
    setCardStatus('ocs', { state: 'processing' })
    iniciarLog([`📄 ${file.name}`])
    try {
      const texto = await decodeFile(file)
      const { validos: itens, invalidos } = validarLote(parseOCsCSV(texto), ocImportadaSchema)
      const motivos = invalidos.map(({ item, erros }) => `OC ${item.id || '?'} — ${erros.join('; ')}`)
      addLogs(motivos.map((m) => `⚠ Ignorada: ${m}`))
      const existentes = await lerOCs()
      const fora = [...new Set(itens.filter((i) => !existentes.has(i.id)).map((i) => i.id))]
      const achadas = fora.length ? await ocRepository.hospitaisDasOCs(fora) : new Map<number, HospitalId>()
      const aval = avaliarHospitalDoArquivo(new Set(itens.map((i) => i.id)).size - fora.length, achadas, hospitalId)
      if (await barrarOutroHospital('ocs', file.name, aval, 'OC')) return
      const plano = planejarOCs(itens, existentes, aval.deOutro, hospitalId, fmt(getHoje()), soExcluidas(achadas))
      const fornecedores = await fornecedorRepository.fornecedoresFaltando(fornecedoresDoRelatorio(itens, aval.deOutro))
      const previa: Previa = { tipo: 'ocs', arquivo: file.name, plano, motivos, fornecedores }
      if (plano.novas.length + plano.atualizacoes.length + fornecedores.length === 0) await gravarOCs(previa)
      else {
        setPrevia(previa)
        setCardStatus('ocs', { state: 'processing', message: 'Aguardando sua confirmação logo abaixo.' })
      }
    } catch (err) {
      await falhar('ocs', file.name, err)
    }
  }

  const prepararSols = async (file: File) => {
    setAtivo('sols')
    setCardStatus('sols', { state: 'processing' })
    iniciarLog([`📄 ${file.name}`])
    try {
      const texto = await decodeFile(file)
      const { validos: itens, invalidos } = validarLote(parseSolsCSV(texto, hospitalId), solImportadaSchema)
      const motivos = invalidos.map(({ item, erros }) => `Solicitação ${item.id || '?'} — ${erros.join('; ')}`)
      addLogs(motivos.map((m) => `⚠ Ignorada: ${m}`))
      const existentes = await lerSols()
      const fora = [...new Set(itens.filter((i) => !existentes.has(i.id)).map((i) => i.id))]
      const achadas = fora.length ? await solRepository.hospitaisDasSols(fora) : new Map<number, HospitalId>()
      const aval = avaliarHospitalDoArquivo(new Set(itens.map((i) => i.id)).size - fora.length, achadas, hospitalId)
      if (await barrarOutroHospital('sols', file.name, aval, 'solicitação')) return
      const plano = planejarSols(itens, existentes, aval.deOutro, hospitalId, soExcluidas(achadas))
      const previa: Previa = { tipo: 'sols', arquivo: file.name, plano, motivos }
      if (plano.novas.length + plano.atualizacoes.length === 0) await gravarSols(previa)
      else {
        setPrevia(previa)
        setCardStatus('sols', { state: 'processing', message: 'Aguardando sua confirmação logo abaixo.' })
      }
    } catch (err) {
      await falhar('sols', file.name, err)
    }
  }

  const falhar = async (rel: Relatorio, arquivo: string, err: unknown) => {
    const msg = mensagemErro(err)
    addLog(`❌ Erro: ${msg}`)
    await registrar({ tipo: rel === 'acomp' ? 'acompanhamento' : rel, situacao: 'erro', arquivos: [arquivo], resumo: msg })
    setCardStatus(rel, { state: 'error', message: msg })
    setPrevia(null)
    setAtivo(null)
  }

  /**
   * Grava as novas em lotes (uma chamada por lote, não uma por linha). Se um lote
   * falhar, tenta aquele lote linha a linha pra isolar a que tem problema — as
   * outras entram normalmente. Devolve quantas falharam.
   */
  const gravarNovas = async <T extends { id: number }>(
    novas: T[],
    emLote: (lote: T[]) => Promise<void>,
    umaAUma: (item: T) => Promise<void>,
    texto: (item: T) => string,
    nome: string,
  ): Promise<number> => {
    let falhas = 0
    for (const lote of emLotes(novas, TAMANHO_LOTE)) {
      try {
        await emLote(lote)
        addLogs(lote.map(texto))
      } catch {
        const erros = await emParalelo(lote, PARALELAS, umaAUma)
        addLogs(lote.map((item, i) => (erros[i] ? `❌ ${nome} ${item.id} — ${mensagemErro(erros[i])}` : texto(item))))
        falhas += erros.filter(Boolean).length
      }
    }
    return falhas
  }

  /** Atualizações são poucas e diferentes entre si: vão uma a uma, várias ao mesmo tempo. */
  const gravarAtualizacoes = async <T,>(
    atualizacoes: { id: number; patch: Partial<T>; log: string }[],
    gravar: (id: number, patch: Partial<T>) => Promise<void>,
    nome: string,
  ): Promise<number> => {
    let falhas = 0
    for (const lote of emLotes(atualizacoes, TAMANHO_LOTE)) {
      const erros = await emParalelo(lote, PARALELAS, (a) => gravar(a.id, a.patch))
      addLogs(lote.map((a, i) => (erros[i] ? `❌ ${nome} ${a.id} — ${mensagemErro(erros[i])}` : a.log)))
      falhas += erros.filter(Boolean).length
    }
    return falhas
  }

  const resumoFinal = (novas: number, atualizadas: number, p: PreviaTabela, falhas: number) =>
    [
      `${novas} novas`,
      `${atualizadas} atualizadas`,
      `${p.plano.semMudanca} sem mudança`,
      p.plano.outroHospital.length ? `${p.plano.outroHospital.length} de outro hospital` : '',
      p.plano.excluidas.length ? `${p.plano.excluidas.length} excluídas antes no portal` : '',
      p.motivos.length ? `${p.motivos.length} ignoradas (formato inválido)` : '',
      falhas ? `${falhas} com erro` : '',
    ]
      .filter(Boolean)
      .join(' | ')

  const registrarPlano = (p: PreviaTabela, novas: number, atualizadas: number, falhas: number, resumo: string) =>
    registrar({
      tipo: p.tipo,
      situacao: falhas ? 'com_erros' : 'concluida',
      arquivos: [p.arquivo],
      novas,
      atualizadas,
      semMudanca: p.plano.semMudanca,
      ignoradas: p.motivos.length + p.plano.outroHospital.length + p.plano.excluidas.length,
      falhas,
      resumo,
    })

  /** Fornecedor que só existe no MV entra no cadastro com código e nome. Um erro aqui não impede as OCs. */
  const gravarFornecedores = async (lista: FornecedorDoRelatorio[]) => {
    if (!lista.length) return
    try {
      await fornecedorRepository.cadastrarFornecedores(lista)
      addLogs(lista.map((f) => `Fornecedor ${f.id} — ${f.nome} (novo no cadastro)`))
      await queryClient.invalidateQueries({ queryKey: ['forns'] })
    } catch (err) {
      addLog(`⚠ Não foi possível cadastrar ${contar(lista.length, 'fornecedor novo', 'fornecedores novos')}: ${mensagemErro(err)}`)
    }
  }

  const gravarOCs = async (p: Previa & { tipo: 'ocs' }) => {
    setPrevia(null)
    try {
      addLogs(p.plano.excluidas.map((id) => `⚠ OC ${id} foi excluída no portal — não volta sozinha. Para trazer de volta, digite o número em Nova OC.`))
      addLogs(p.plano.outroHospital.map((f) => `⚠ OC ${f.id} já está cadastrada no ${siglaHospital(f.hospital)} — ignorada.`))
      await gravarFornecedores(p.fornecedores)
      const falhasNovas = await gravarNovas(p.plano.novas, ocRepository.criarOCsImportadas, ocRepository.criarOCImportada, logOCNova, 'OC')
      const falhasAtu = await gravarAtualizacoes<OC>(p.plano.atualizacoes, ocRepository.atualizarCamposOC, 'OC')
      const novas = p.plano.novas.length - falhasNovas
      const atualizadas = p.plano.atualizacoes.length - falhasAtu
      if (novas === 0 && atualizadas === 0 && p.plano.semMudanca > 0) {
        addLog('ℹ Nenhuma OC nova ou alterada — esse arquivo já parece ter sido importado antes.')
      }
      const falhas = falhasNovas + falhasAtu
      const resumo = resumoFinal(novas, atualizadas, p, falhas)
      await registrarPlano(p, novas, atualizadas, falhas, resumo)
      addLog(`─ OCs CSV: ${resumo}`)
      setCardStatus('ocs', { state: 'done', message: resumo })
      await queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
      setAtivo(null)
    } catch (err) {
      await falhar('ocs', p.arquivo, err)
    }
  }

  const gravarSols = async (p: Previa & { tipo: 'sols' }) => {
    setPrevia(null)
    try {
      addLogs(p.plano.excluidas.map((id) => `⚠ Solicitação ${id} foi excluída no portal — ignorada.`))
      addLogs(p.plano.outroHospital.map((f) => `⚠ Solicitação ${f.id} já está cadastrada no ${siglaHospital(f.hospital)} — ignorada.`))
      const falhasNovas = await gravarNovas(
        p.plano.novas,
        solRepository.criarSols,
        solRepository.criarSol,
        (n) => `Solicitação ${n.id} — ${n.sit} (nova)`,
        'Solicitação',
      )
      const falhasAtu = await gravarAtualizacoes<Solicitacao>(p.plano.atualizacoes, solRepository.atualizarCamposSol, 'Solicitação')
      const novas = p.plano.novas.length - falhasNovas
      const atualizadas = p.plano.atualizacoes.length - falhasAtu
      if (novas === 0 && atualizadas === 0 && p.plano.semMudanca > 0) {
        addLog('ℹ Nenhuma solicitação nova ou alterada — esse arquivo já parece ter sido importado antes.')
      }
      const falhas = falhasNovas + falhasAtu
      const resumo = resumoFinal(novas, atualizadas, p, falhas)
      await registrarPlano(p, novas, atualizadas, falhas, resumo)
      addLog(`─ Solicitações CSV: ${resumo}`)
      setCardStatus('sols', { state: 'done', message: resumo })
      await queryClient.invalidateQueries({ queryKey: ['sols', hospitalId] })
      setAtivo(null)
    } catch (err) {
      await falhar('sols', p.arquivo, err)
    }
  }

  const confirmarPrevia = () => {
    if (!previa) return
    if (previa.tipo === 'ocs') void gravarOCs(previa)
    else if (previa.tipo === 'sols') void gravarSols(previa)
    else void gravarAcomp(previa)
  }

  const cancelarPrevia = () => {
    if (!previa) return
    addLog('─ Importação cancelada — nada foi gravado.')
    setCardStatus(previa.tipo, { state: 'idle' })
    setPrevia(null)
    setAtivo(null)
  }

  /**
   * OCs do Acompanhamento que não estão no hospital ativo: se a maioria está no
   * outro hospital, o arquivo é de lá — interrompe com aviso (nada é gravado).
   * Devolve as que estão no outro hospital, pra serem puladas uma a uma.
   */
  const verificarHospitalAcomp = async (ids: number[], base: Map<number, OC>) => {
    const fora = [...new Set(ids)].filter((id) => !base.has(id))
    const aval = avaliarHospitalDoArquivo(
      new Set(ids).size - fora.length,
      fora.length ? await ocRepository.hospitaisDasOCs(fora) : new Map(),
      hospitalId,
    )
    if (aval.arquivoEhDeOutro && aval.outroHospital) {
      throw new ArquivoDeOutroHospital(avisoArquivoDeOutroHospital(aval.outroHospital, hospitalId, aval.deOutro.size, 'OC'))
    }
    return aval.deOutro
  }

  /** Lê um arquivo e soma ao plano o que ele muda. Nada é gravado aqui. Devolve as linhas ignoradas. */
  const lerArquivoAcomp = async (file: File, plano: PlanoAcomp, base: Map<number, OC>): Promise<string[]> => {
    if (/\.pdf$/i.test(file.name)) {
      const { extractPdfLines, parseAcompPDF } = await import('@/utils/pdf')
      const { validos, invalidos } = validarLote(parseAcompPDF(await extractPdfLines(file)), vinculoAcompSchema)
      if (!validos.length) throw new Error('Nenhum vínculo encontrado. Verifique se é um relatório de Acompanhamento de Compras válido.')
      const deOutro = await verificarHospitalAcomp(validos.map((v) => v.ocId), base)
      addLogs(planejarAcompPdf(plano, validos, base, deOutro, hospitalId))
      return invalidos.map(({ item, erros }) => `OC ${item.ocId || '?'} — ${erros.join('; ')}`)
    }
    const { lerAcompanhamento } = await import('@/utils/acompanhamento')
    const lido = await lerAcompanhamento(file)
    const sol = lido.ocs.find((o) => o.solicitacaoId)?.solicitacaoId
    addLog(`Formato: ${lido.formato.toUpperCase()}${sol ? ` — Solicitação ${sol}` : ''} — ${contar(lido.ocs.length, 'OC')} no arquivo`)
    if (lido.formato === 'xml') addLog('ℹ O XML não traz a solicitação — só as datas de entrada são gravadas, sem vínculo.')
    const { validos, invalidos } = validarLote(lido.ocs, ocAcompanhamentoSchema)
    if (!validos.length) throw new Error('Nenhuma OC encontrada. Verifique se é um relatório de Acompanhamento de Compras.')
    const deOutro = await verificarHospitalAcomp(validos.map((v) => v.ocId), base)
    addLogs(planejarAcompMv(plano, validos, base, deOutro))
    return invalidos.map(({ item, erros }) => `OC ${item.ocId || '?'} — ${erros.join('; ')}`)
  }

  /**
   * Um ou vários arquivos de Acompanhamento: lê todos, mostra a prévia do conjunto e
   * só grava depois da confirmação. Um arquivo com erro não interrompe os outros.
   */
  const prepararAcomp = async (files: File[]) => {
    setAtivo('acomp')
    setCardStatus('acomp', { state: 'processing' })
    iniciarLog(files.length > 1 ? [`📚 ${files.length} arquivos de Acompanhamento`] : [])
    const previa: PreviaAcomp = { tipo: 'acomp', arquivos: files.map((f) => f.name), plano: planoAcompVazio(), motivos: [], comErro: [], deOutroHospital: 0 }
    try {
      const base = await lerOCs()
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        addLog(`📄 ${files.length > 1 ? `[${i + 1}/${files.length}] ` : ''}${file.name}`)
        try {
          const motivos = await lerArquivoAcomp(file, previa.plano, base)
          previa.motivos.push(...motivos)
          addLogs(motivos.map((m) => `⚠ Ignorada: ${m}`))
        } catch (err) {
          previa.comErro.push(`${file.name}: ${mensagemErro(err)}`)
          if (err instanceof ArquivoDeOutroHospital) previa.deOutroHospital++
          addLog(`${err instanceof ArquivoDeOutroHospital ? '⚠' : '❌'} ${file.name}: ${mensagemErro(err)}`)
        }
      }
      if (previa.plano.novas.length + previa.plano.atualizacoes.size === 0) await gravarAcomp(previa)
      else {
        setPrevia(previa)
        setCardStatus('acomp', { state: 'processing', message: 'Aguardando sua confirmação logo abaixo.' })
      }
    } catch (err) {
      await falhar('acomp', files.map((f) => f.name).join(', '), err)
    }
  }

  const gravarAcomp = async (p: PreviaAcomp) => {
    setPrevia(null)
    try {
      const { plano } = p
      const falhasNovas = await gravarNovas(
        plano.novas,
        ocRepository.criarOCsImportadas,
        ocRepository.criarOCImportada,
        (n) => `OC ${n.id} — criada e vinculada à Solicitação ${n.solicitacaoId}`,
        'OC',
      )
      const naoGravadas = new Set<number>()
      const falhasAtu = await gravarAtualizacoes<OC>(
        [...plano.atualizacoes.values()],
        async (id, patch) => {
          naoGravadas.add(id)
          await ocRepository.atualizarCamposOC(id, patch)
          naoGravadas.delete(id)
        },
        'OC',
      )
      const feitas = [...plano.atualizacoes.values()].filter((a) => !naoGravadas.has(a.id))
      try {
        const datas = await ocRepository.gravarEntradasOC(plano.entradas.filter((e) => !naoGravadas.has(e.ocId)))
        if (datas) {
          addLog(`ℹ ${contar(datas, 'data de entrada guardada', 'datas de entrada guardadas')} nas OCs deste envio.`)
          await queryClient.invalidateQueries({ queryKey: ['oc_entradas'] })
        }
      } catch (err) {
        // As OCs já foram atualizadas: só o detalhe de cada entrada ficou de fora.
        addLog(`⚠ Não foi possível guardar a data de cada entrada: ${mensagemErro(err)}`)
      }

      const falhas = falhasNovas + falhasAtu
      const criadas = plano.novas.length - falhasNovas
      const gravou = {
        entradas: feitas.filter((a) => a.patch.dataEntregaReal).length,
        vinculos: feitas.filter((a) => a.patch.solicitacaoId).length,
        criadas,
      }
      if (criadas + feitas.length === 0 && plano.semMudanca > 0) addLog('ℹ Nada novo — esses arquivos já parecem ter sido importados antes.')
      const total = p.arquivos.length
      const outrosErros = p.comErro.length - p.deOutroHospital
      const resumo =
        [
          resumoAcomp(plano, gravou, p.motivos.length, falhas),
          p.deOutroHospital ? `${contar(p.deOutroHospital, 'arquivo')} de outro hospital — troque o hospital no topo` : '',
          outrosErros ? `${contar(outrosErros, 'arquivo')} com erro` : '',
        ]
          .filter(Boolean)
          .join(' | ') || 'nada a mudar'
      const todosDeOutro = p.deOutroHospital === total
      const nenhumLido = p.comErro.length === total
      await registrar({
        tipo: 'acompanhamento',
        situacao: todosDeOutro ? 'outro_hospital' : nenhumLido ? 'erro' : p.comErro.length || falhas ? 'com_erros' : 'concluida',
        arquivos: p.arquivos,
        novas: criadas,
        atualizadas: feitas.length,
        semMudanca: plano.semMudanca,
        ignoradas: p.motivos.length + plano.ausentes,
        falhas: falhas + p.comErro.length,
        resumo,
      })
      addLog(`─ Acompanhamento: ${resumo}`)
      setCardStatus('acomp', { state: todosDeOutro ? 'warn' : nenhumLido ? 'error' : 'done', message: resumo })
      await queryClient.invalidateQueries({ queryKey: ['ocs', hospitalId] })
      setAtivo(null)
    } catch (err) {
      await falhar('acomp', p.arquivos.join(', '), err)
    }
  }

  const processando = ativo !== null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Importar</h1>
        <p className="text-sm text-slate-500">Relatórios do SoulMV — CSV de OCs/Solicitações e Acompanhamento (PDF ou planilha)</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <BotaoAtualizarMV />
        <Link to="/ocs/atualizacao-mv" className="text-sm font-medium text-blue-700 hover:underline">
          Configurar
        </Link>
      </div>

      {erroLista && (
        <p role="alert" className="rounded-lg border border-status-red/40 bg-status-red-bg px-3 py-2 text-sm text-status-red">
          Não foi possível carregar o que já está cadastrado, então a importação fica bloqueada. Recarregue a página. ({textoErro(erroLista, 'erro ao carregar')})
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <UploadCard
          title="OCs"
          description="R_ORD_COM_FOR.csv — mostra uma prévia antes de gravar; nunca regride situação; registra a entrega automaticamente quando a OC vira Atendida; previsão fica em branco pra você registrar."
          filenameHint="Arquivo .csv"
          accept=".csv"
          accentClass="border-status-blue/30 bg-status-blue-bg text-status-blue"
          icon={ICON_OCS}
          status={status.ocs}
          disabled={semOCs || (processando && ativo !== 'ocs')}
          onFile={prepararOCs}
        />
        <UploadCard
          title="Solicitações"
          description="R_SOL_PEND_DATA.csv — mostra uma prévia antes de gravar; só preenche campos vazios de solicitações já existentes."
          filenameHint="Arquivo .csv"
          accept=".csv"
          accentClass="border-status-purple/30 bg-status-purple-bg text-status-purple"
          icon={ICON_SOLS}
          status={status.sols}
          disabled={semSols || (processando && ativo !== 'sols')}
          onFile={prepararSols}
        />
        <UploadCard
          title="Acompanhamento de Compras"
          description="Planilha (.xlsx/.xls) ou XML do MV — mostra uma prévia antes de gravar; grava a data de entrada real de cada OC (substitui a estimada) e o vínculo com a Solicitação. Pode selecionar vários arquivos de uma vez. PDF continua aceito só para o vínculo."
          filenameHint="Um ou vários .xlsx, .xls, .xml ou .pdf"
          accept=".xlsx,.xls,.xml,.pdf"
          accentClass="border-status-amber/30 bg-status-amber-bg text-status-amber"
          icon={ICON_PDF}
          status={status.acomp}
          disabled={semOCs || semSols || (processando && ativo !== 'acomp')}
          multiple
          onFiles={prepararAcomp}
        />
      </div>

      {previa && <PreviaImportacao previa={previa} onConfirmar={confirmarPrevia} onCancelar={cancelarPrevia} />}

      {log.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-800 shadow-soft-md">
          <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-800 px-4 py-2">
            <span className="h-2.5 w-2.5 rounded-full bg-status-red/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-status-amber/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-status-green/70" />
            <span className="ml-2 font-mono text-[11px] text-slate-500">log de importação</span>
            {processando && (
              <span className="ml-auto flex items-center gap-1.5 font-mono text-[11px] text-status-blue">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                processando…
              </span>
            )}
          </div>
          <div ref={logRef} className="max-h-96 overflow-y-auto bg-slate-900 p-4 font-mono text-xs text-slate-200">
            {log.map((linha, i) => (
              <LinhaLog key={i} linha={linha} />
            ))}
          </div>
        </div>
      )}

      <HistoricoImportacoes hospitalId={hospitalId} />
    </div>
  )
}
