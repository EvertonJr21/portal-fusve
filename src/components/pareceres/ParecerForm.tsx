import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { useConfirm } from '@/hooks/useConfirm'
import { useAnexosParecer, useExcluirAnexo, useSalvarAnexo, useAbrirAnexo, useRenomearMarcaAnexos } from '@/hooks/useParecerAnexos'
import { useSalvarParecer } from '@/hooks/usePareceres'
import { useToast } from '@/hooks/useToast'
import type { Produto } from '@/data/produtos'
import type { MarcaCategoria, Parecer } from '@/types'
import { LIMITE_PDF, problemaTamanho } from '@/utils/arquivo'
import { toInput, fromInput } from '@/utils/date'
import { temConteudoParecer } from '@/utils/marcas'
import { FornecedorPadraoCampo } from './FornecedorPadrao'
import { MarcasEditor, type AnexosPendentes, type MarcasPorCategoria } from './MarcasEditor'
import { textoErro } from '@/utils/erro'

interface ParecerFormProps {
  produto: Produto
  parecerExistente: Parecer | null
  onSalvo: () => void
}

const MARCAS_VAZIAS: MarcasPorCategoria = { padrao: [], permitidas: [], restritas: [], proibidas: [] }
const ANEXOS_PENDENTES_VAZIO: AnexosPendentes = { padrao: {}, permitidas: {}, restritas: {}, proibidas: {} }

export function ParecerForm({ produto, parecerExistente, onSalvo }: ParecerFormProps) {
  const salvar = useSalvarParecer()
  const toast = useToast()
  const confirmar = useConfirm()

  const { data: anexosExistentes = [] } = useAnexosParecer(produto.cod)
  const salvarAnexo = useSalvarAnexo()
  const excluirAnexo = useExcluirAnexo(produto.cod)
  const abrirAnexo = useAbrirAnexo()
  const [anexosPendentes, setAnexosPendentes] = useState<AnexosPendentes>(ANEXOS_PENDENTES_VAZIO)
  const renomearAnexos = useRenomearMarcaAnexos()
  // Marca renomeada nesta edição → nome com que os PDFs dela estão salvos (aplicado no Salvar).
  const [nomesSalvos, setNomesSalvos] = useState<Record<MarcaCategoria, Record<string, string>>>({
    padrao: {},
    permitidas: {},
    restritas: {},
    proibidas: {},
  })
  const nomeSalvo = (c: MarcaCategoria, m: string) => nomesSalvos[c][m] ?? m

  const handleRenomear = (categoria: MarcaCategoria, de: string, para: string) => {
    setMarcas((prev) => ({ ...prev, [categoria]: prev[categoria].map((m) => (m === de ? para : m)) }))
    setNomesSalvos((prev) => {
      const doCat = { ...prev[categoria] }
      const original = doCat[de] ?? de
      delete doCat[de]
      if (original !== para) doCat[para] = original
      return { ...prev, [categoria]: doCat }
    })
    setAnexosPendentes((prev) => {
      const doCat = { ...prev[categoria] }
      if (doCat[de]) {
        doCat[para] = doCat[de]
        delete doCat[de]
      }
      return { ...prev, [categoria]: doCat }
    })
  }

  const [marcas, setMarcas] = useState<MarcasPorCategoria>(
    parecerExistente
      ? {
          padrao: parecerExistente.padrao,
          permitidas: parecerExistente.permitidas,
          restritas: parecerExistente.restritas,
          proibidas: parecerExistente.proibidas,
        }
      : MARCAS_VAZIAS,
  )
  const [requisitoTecnico, setRequisitoTecnico] = useState(parecerExistente?.requisitoTecnico ?? '')
  const fornecedorOriginal = parecerExistente?.fornecedorPadraoId ?? null
  const [fornecedorPadraoId, setFornecedorPadraoId] = useState<number | null>(fornecedorOriginal)
  const [observacao, setObservacao] = useState(parecerExistente?.observacao ?? '')
  const [responsavel, setResponsavel] = useState(parecerExistente?.responsavel ?? '')
  const [data, setData] = useState(toInput(parecerExistente?.dataParecer))
  // "PDF geral do parecer" foi retirado do formulário (22/09/2026, pedido do Everton —
  // só PDF por marca daqui pra frente). Parecer antigo que já tinha um PDF geral
  // preserva o campo intacto (nunca apagado por aqui), só não tem mais como editar.

  const handleAnexarPendente = (categoria: MarcaCategoria, marca: string, file: File) => {
    const problema = problemaTamanho(file, LIMITE_PDF)
    if (problema) {
      toast.show(problema, 'warn')
      return
    }
    setAnexosPendentes((prev) => ({
      ...prev,
      [categoria]: { ...prev[categoria], [marca]: [...(prev[categoria][marca] ?? []), file] },
    }))
  }

  const handleRemoverPendente = (categoria: MarcaCategoria, marca: string, index: number) => {
    setAnexosPendentes((prev) => ({
      ...prev,
      [categoria]: { ...prev[categoria], [marca]: prev[categoria][marca].filter((_, i) => i !== index) },
    }))
  }

  const handleExcluirExistente = async (anexo: (typeof anexosExistentes)[number]) => {
    if (!(await confirmar({ message: `Remover o PDF "${anexo.nomeArquivo}" da marca ${anexo.marca}?`, tone: 'danger', confirmLabel: 'Remover' })))
      return
    try {
      await excluirAnexo.mutateAsync(anexo.id)
      toast.show('PDF removido')
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao remover PDF'), 'error')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!temConteudoParecer({ ...marcas, requisitoTecnico })) {
      toast.show('Informe ao menos uma marca ou um requisito técnico de compra', 'warn')
      return
    }
    try {
      await salvar.mutateAsync({
        cod: produto.cod,
        nome: produto.nome,
        cat: produto.cat,
        ...marcas,
        requisitoTecnico,
        // Parecer novo sempre envia: recadastrar um código excluído não pode herdar o fornecedor antigo.
        fornecedorPadraoId: !parecerExistente || fornecedorPadraoId !== fornecedorOriginal ? fornecedorPadraoId : undefined,
        observacao,
        responsavel,
        dataParecer: data ? fromInput(data) : '',
        // PDF geral não é mais editável por aqui — preserva o que já estava salvo
        // (parecer antigo que ainda tem um), nunca apaga.
        parecer: parecerExistente?.parecer ?? '',
        pdfPath: parecerExistente?.pdfPath ?? null,
        pdfDataUrl: parecerExistente?.pdfDataUrl ?? null,
      })

      // Marcas renomeadas: os PDFs já salvos passam a apontar pro nome novo.
      for (const categoria of Object.keys(nomesSalvos) as MarcaCategoria[]) {
        for (const [para, de] of Object.entries(nomesSalvos[categoria])) {
          if (!marcas[categoria].includes(para)) continue
          if (!anexosExistentes.some((a) => a.categoria === categoria && a.marca === de)) continue
          await renomearAnexos.mutateAsync({ parecerCod: produto.cod, categoria, de, para })
        }
      }

      // Parecer já existe (upsert acima garante isso) — agora sobe os PDFs pendentes por marca.
      for (const categoria of Object.keys(anexosPendentes) as MarcaCategoria[]) {
        for (const [marca, arquivos] of Object.entries(anexosPendentes[categoria])) {
          for (const arquivo of arquivos) {
            await salvarAnexo.mutateAsync({ parecerCod: produto.cod, categoria, marca, file: arquivo })
          }
        }
      }
      setAnexosPendentes(ANEXOS_PENDENTES_VAZIO)

      toast.show(parecerExistente ? 'Parecer atualizado!' : 'Produto cadastrado!')
      onSalvo()
    } catch (err) {
      toast.show(textoErro(err, 'Erro ao salvar parecer'), 'error')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-md bg-slate-50 px-3 py-2">
        <span className="rounded bg-status-blue-bg px-2 py-1 font-mono text-xs font-bold text-status-blue">
          {produto.cod}
        </span>
        <div>
          <div className="text-sm font-semibold text-slate-800">{produto.nome}</div>
          <div className="text-xs text-slate-500">{produto.cat}</div>
        </div>
      </div>

      <MarcasEditor
        value={marcas}
        onChange={setMarcas}
        anexosExistentes={anexosExistentes}
        anexosPendentes={anexosPendentes}
        onAnexarPendente={handleAnexarPendente}
        onRemoverPendente={handleRemoverPendente}
        onExcluirExistente={handleExcluirExistente}
        onAbrirExistente={(a) => abrirAnexo.abrir(a.pdfPath)}
        onRenomear={handleRenomear}
        nomeSalvo={nomeSalvo}
      />

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Requisito técnico de compra</span>
        <span className="text-xs text-slate-500">
          Exigência que vale pra qualquer marca — ex.: “só comprar se for de silicone”. Um parecer pode ter só
          o requisito, sem nenhuma marca definida.
        </span>
        <textarea
          className="h-16 rounded-md border border-status-amber/40 bg-status-amber-bg/30 px-2 py-1.5 focus:border-status-amber focus:outline-none"
          value={requisitoTecnico}
          onChange={(e) => setRequisitoTecnico(e.target.value)}
          placeholder="Opcional"
        />
      </label>

      <FornecedorPadraoCampo value={fornecedorPadraoId} onChange={setFornecedorPadraoId} />

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Observação</span>
        <textarea
          className="h-20 rounded-md border border-slate-300 px-2 py-1.5"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Responsável</span>
          <input
            type="text"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={responsavel}
            onChange={(e) => setResponsavel(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">Data do parecer</span>
          <input
            type="date"
            className="rounded-md border border-slate-300 px-2 py-1.5"
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </label>
      </div>

      <Button type="submit" loading={salvar.isPending} className="self-start">
        {parecerExistente ? 'Atualizar parecer' : 'Cadastrar parecer'}
      </Button>
    </form>
  )
}
