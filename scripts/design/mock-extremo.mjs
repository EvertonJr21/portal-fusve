import { tabelas as base } from './mock.mjs'
const longo = 'Distribuidora de Produtos Médico-Hospitalares e Correlatos Fictícia Internacional Comércio Importação e Exportação Ltda'
const prodLongo = 'CATETER VENOSO CENTRAL DUPLO LUMEN 7FR X 20CM KIT COMPLETO COM FIO GUIA DILATADOR E AGULHA INTRODUTORA ESTERIL USO UNICO RADIOPACO'
const ocs = Array.from({ length: 600 }, (_, i) => ({ ...base.ocs[i % base.ocs.length], id: 100000 + i, fornecedor_nome: i % 3 ? longo : base.ocs[i % 40].fornecedor_nome, estoque: 'SUP ALMOXARIFADO CENTRAL DE MATERIAIS MEDICOS', solicitacao_id: 60000 + (i % 30), motivo_atraso: i % 2 ? 'Transportadora / logística do fornecedor' : null }))
const sols = Array.from({ length: 30 }, (_, i) => ({ ...base.sols[0], id: 60000 + i, produto: prodLongo, solicitante: 'NOME DE SOLICITANTE MUITO COMPRIDO PARA TESTE', qtd: 123456 }))
const forns = base.forns.map((f, i) => ({ ...f, nome: i % 2 ? longo : f.nome }))
const contratos = base.contratos.map((c, i) => ({ ...c, titulo: i % 2 ? 'Acordo de fornecimento de materiais de hemodinâmica, stents farmacológicos e cateteres balão' : c.titulo, fornecedor_nome: longo }))
const opmes = Array.from({ length: 40 }, (_, i) => ({ ...base.opmes[i % 10], id: 'x' + i, paciente: 'Maria Aparecida dos Santos Oliveira de Souza Fictícia ' + i, observacao: 'Observação longa de teste '.repeat(8) }))
const pareceres = base.pareceres.map((p) => ({ ...p, nome: prodLongo, padrao: ['MARCA COM NOME MUITO LONGO INDUSTRIA', 'B', 'C', 'D', 'E'], requisito_tecnico: 'Exigência técnica longa: somente silicone grau médico, radiopaco, com certificado e registro vigente.' }))
export const tabelas = { ...base, ocs, sols, forns, contratos, opmes, pareceres }
