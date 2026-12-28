import type { LigacoesSus, UsoSus } from './cirurgiasSus'
import type { AbaExcel } from './exportar'
import { formatarCodigoSus, nomeForma, rotuloCompetencia, rotuloIdade, type ItemSus } from './tabelaSus'

export interface DadosPlanilhaSus {
  itens: ItemSus[]
  competencia: string
  /** Filtros por extenso; vazio = nenhum. */
  filtro: string
  /** Só com uma cirurgia escolhida: OPME → quanto ela aceita. */
  usos?: Map<string, UsoSus>
  ligacoes: LigacoesSus | null | undefined
  favoritos: Set<string>
}

/** Os itens da tela, na mesma ordem, e uma aba dizendo de onde vieram. */
export function planilhaTabelaSus({ itens, competencia, filtro, usos, ligacoes, favoritos }: DadosPlanilhaSus): AbaExcel[] {
  const separado = itens.some((i) => i.sh !== null)
  const linhas = itens.map((i) => {
    const uso = usos?.get(i.codigo)
    return {
      'Código SUS': formatarCodigoSus(i.codigo),
      Nome: i.nome,
      Especialidade: nomeForma(i.codigo),
      ...(separado ? { 'Internação (R$)': i.sh || null, 'Ambulatorial (R$)': i.sa || null } : { 'Internação + ambulatorial (R$)': i.valor }),
      ...(usos && { 'Qtd. aceita na cirurgia': uso?.quantidade || null, 'Obrigatório na cirurgia': uso?.obrigatorio ? 'Sim' : 'Não' }),
      ...(separado && {
        'Quantidade máxima': i.detalhe?.qtdMaxima ?? null,
        Idade: i.detalhe ? rotuloIdade(i.detalhe.idadeMin, i.detalhe.idadeMax) : '',
        Financiamento: i.detalhe?.financiamento ?? '',
      }),
      'Procedimentos que aceitam': ligacoes?.porOpme.get(i.codigo)?.length ?? 0,
      Favorito: favoritos.has(i.codigo) ? 'Sim' : '',
      ...(separado && { Descrição: i.detalhe?.descricao ?? '' }),
    }
  })
  const largura = (coluna: string) => (coluna === 'Nome' || coluna === 'Descrição' ? 60 : coluna === 'Especialidade' || coluna === 'Financiamento' ? 34 : 18)
  return [
    { nome: 'Tabela SUS', linhas, larguras: Object.keys(linhas[0] ?? {}).map(largura) },
    {
      nome: 'Sobre',
      linhas: [
        { Informação: 'Competência', Valor: rotuloCompetencia(competencia) },
        { Informação: 'Itens', Valor: itens.length },
        { Informação: 'Filtros', Valor: filtro || 'nenhum' },
        { Informação: 'Fonte', Valor: 'SIGTAP/DATASUS' },
        { Informação: 'Atenção', Valor: 'Internação e ambulatorial são valores de atendimentos diferentes: não somar. Não são preços de compra.' },
      ],
      larguras: [18, 90],
    },
  ]
}
