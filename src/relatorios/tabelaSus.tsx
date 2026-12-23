import { Document, pdf, Text } from '@react-pdf/renderer'
import { formatarCodigoSus, formatarReais, nomeForma, nomeFormaCompleto, ordenarTabelaSus, rotuloCompetencia, type ItemSus } from '@/utils/tabelaSus'
import type { UsoSus } from '@/utils/cirurgiasSus'
import { contar } from '@/utils/texto'
import { Barras, CabecalhoTabela, CaixaNumero, contarNomes, COR, est, LinhaTabela, PaginaCapa, PaginaCorrida, Secao, TituloPagina, type ColunaTabela } from './identidade'

/** Tabela SUS dos itens de OPME em PDF, no padrão FUSVE (item 153). A lista sai na ordem da tela. */

const BARRA = 'Tabela SUS · OPME · Setor de Compras'
const MAIORES = 5
/** Até aqui a lista cabe na própria capa e o relatório sai em uma página. */
const CABE_NA_CAPA = 12

const COLUNAS: ColunaTabela[] = [
  { titulo: 'Código SUS', largura: 86 },
  { titulo: 'Item' },
  { titulo: 'Especialidade', largura: 190 },
  { titulo: 'Competência', largura: 72 },
  { titulo: 'Valor SUS', largura: 84, direita: true },
]
const COLUNAS_CAPA: ColunaTabela[] = [COLUNAS[0], COLUNAS[1], COLUNAS[4]]

export interface DadosRelatorioSus {
  itens: ItemSus[]
  competencia: string
  /** Total sem filtro: aparece na capa quando a lista está filtrada. */
  total: number
  /** Filtros aplicados, por extenso; vazio = tabela inteira. */
  filtro: string
  /** Só quando há uma cirurgia escolhida: quanto de cada item ela aceita. */
  usos?: Map<string, UsoSus | undefined>
}

const COL_QTD: ColunaTabela = { titulo: 'Qtd. aceita', largura: 74 }
const textoQtd = (u: UsoSus | undefined) => [!!u?.quantidade && `até ${u.quantidade}`, u?.obrigatorio && 'obrigatório'].filter(Boolean).join(' · ') || '—'

function RelatorioSus({ itens, competencia, total, filtro, usos }: DadosRelatorioSus) {
  const comp = rotuloCompetencia(competencia)
  const documento = `Tabela SUS de OPME · ${comp}`
  const porValor = ordenarTabelaSus(itens, 'valor', -1)
  const comValor = porValor.filter((i) => i.valor > 0)
  const semValor = itens.length - comValor.length
  const especialidades = contarNomes(itens.map((i) => nomeFormaCompleto(i.codigo)), 8)
  const nEspecialidades = new Set(itens.map((i) => i.codigo.slice(0, 6))).size
  const colunas = usos ? [...COLUNAS.slice(0, 4), COL_QTD, COLUNAS[4]] : COLUNAS
  const colunasCapa = usos ? [...COLUNAS_CAPA.slice(0, 2), COL_QTD, COLUNAS_CAPA[2]] : COLUNAS_CAPA
  const qtd = (i: ItemSus) => (usos ? [textoQtd(usos.get(i.codigo))] : [])
  const curto = itens.length <= CABE_NA_CAPA
  return (
    <Document title={documento} author="FUSVE · Setor de Compras">
      <PaginaCapa
        barra={BARRA}
        documento={documento}
        rotulo={`Competência ${comp}`}
        titulo="Tabela SUS de OPME"
        subtitulo={filtro ? `Filtrado: ${itens.length} de ${total}\n${filtro}` : 'Todos os itens'}
        coluna={
          <>
            <CaixaNumero rotulo="Itens" valor={String(itens.length)} detalhe={contar(nEspecialidades, 'especialidade')} />
            {comValor.length > 0 && (
              <>
                <CaixaNumero rotulo="Maior valor" valor={formatarReais(comValor[0].valor)} />
                <CaixaNumero rotulo="Menor valor" valor={formatarReais(comValor[comValor.length - 1].valor)} />
              </>
            )}
          </>
        }
      >
        <Text style={[est.tituloPagina, { fontSize: 19, marginBottom: 6 }]}>Visão geral</Text>
        <Text style={[est.texto, { marginBottom: 12 }]}>
          {`Valores que o SUS paga ao hospital por órteses, próteses e materiais especiais (grupo 07 do SIGTAP) na competência ${comp}. Não são preços de compra.`}
          {semValor ? ` ${contar(semValor, 'item aparece', 'itens aparecem')} com R$ 0,00, como o SUS publica.` : ''}
        </Text>
        <Secao numero="01" titulo={curto ? 'Itens e valores' : 'Maiores valores'}>
          <CabecalhoTabela colunas={colunasCapa} />
          {(curto ? itens : porValor.slice(0, MAIORES)).map((i, n) => (
            <LinhaTabela key={i.codigo} indice={n} colunas={colunasCapa} celulas={[{ texto: formatarCodigoSus(i.codigo), cor: COR.azul, negrito: true }, i.nome, ...qtd(i), { texto: formatarReais(i.valor), negrito: true }]} />
          ))}
        </Secao>
        {!curto && nEspecialidades > 1 && (
          <Secao numero="02" titulo="Por especialidade">
            <Barras titulo={nEspecialidades > especialidades.length ? `As ${especialidades.length} com mais itens` : 'Itens por especialidade'} itens={especialidades} />
          </Secao>
        )}
        <Text style={{ fontSize: 7.5, color: COR.suave }}>Fonte: SIGTAP/DATASUS, pela API UniSUS Dados.</Text>
      </PaginaCapa>

      {!curto && (
        <PaginaCorrida barra={BARRA} documento={documento} tabela={colunas}>
          <TituloPagina texto="Itens e valores" contagem={`(${itens.length})`} />
          <CabecalhoTabela colunas={colunas} />
          {itens.map((i, n) => (
            <LinhaTabela
              key={i.codigo}
              indice={n}
              colunas={colunas}
              celulas={[
                { texto: formatarCodigoSus(i.codigo), cor: COR.azul, negrito: true },
                i.nome,
                { texto: nomeForma(i.codigo), cor: COR.suave },
                comp,
                ...qtd(i),
                { texto: formatarReais(i.valor), negrito: true },
              ]}
            />
          ))}
        </PaginaCorrida>
      )}
    </Document>
  )
}

export async function gerarTabelaSusPDF(dados: DadosRelatorioSus): Promise<Blob> {
  return pdf(<RelatorioSus {...dados} />).toBlob()
}
