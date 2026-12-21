import produtosJson from './produtos.json'

export interface Produto {
  cod: string
  nome: string
  cat: string
  /** Categoria principal (Espécie do SoulMV agrupada: Medicamentos, Material Médico, Nutrição…). */
  grupo?: string
}

/**
 * Base de 19.754 produtos do SoulMV — só usada dentro do módulo Pareceres, carregada sob demanda.
 * Expandida em 15/09/2026 a partir de R_PRODUTO.csv (export completo do SoulMV) além do material
 * médico hospitalar original: medicamentos, laboratório, odontologia, manutenção, limpeza,
 * rouparia/uniformes, segurança do trabalho, produtos químicos, gases, terapia nutricional,
 * informática, acessórios/equipamentos, oncológicos e doados. Categorias fora do fluxo de
 * compras/parecer de marca (patrimônio, energia, decoração, gráficos, obras, refeitório,
 * alimentícios, consignado, papelaria) foram deixadas de fora por decisão do Everton.
 * Atualizada em 17/12/2026 com um R_PRODUTO.csv novo: nomes e categorias renovados, 577 produtos
 * novos; os 484 códigos que não vieram no arquivo novo foram mantidos (podem ter parecer ou contrato).
 * Em 21/12/2026 cada produto ganhou `grupo` (categoria principal, a partir da Espécie do R_PRODUTO.csv;
 * códigos que não estão no arquivo herdam o grupo mais comum da sua subcategoria).
 * Também em 21/12/2026 entrou a Espécie 006 (alimentícios e mantimentos, 1.444 itens) a pedido do
 * Everton, porque outros compradores cuidam dessas compras. Tudo no grupo "Nutrição" (é a compradora
 * de nutrição que cuida desses itens); nutrição enteral/fórmulas/suplementos com as subcategorias de lá.
 */
export const PRODUTOS_SOULMV: Produto[] = produtosJson as Produto[]
