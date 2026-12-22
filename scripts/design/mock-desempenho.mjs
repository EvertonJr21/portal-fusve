// 10 meses de entregas FICTÍCIAS, com o formato dos dados reais (maioria em até 7 dias, alguns atrasos e fracionadas).
import { tabelas as base, hoje } from './mock.mjs'
const d = (n) => { const x = new Date(hoje); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10) }
let s = 7
const r = () => (s = (s * 16807) % 2147483647) / 2147483647
const nomes = Array.from({ length: 24 }, (_, i) => `Fornecedor Teste ${String.fromCharCode(65 + i)} Hospitalar Ltda`)
const ocs = Array.from({ length: 700 }, (_, i) => {
  const idade = Math.floor(r() * 290), f = Math.floor(r() ** 2 * 24)
  const tempo = Math.max(0, Math.round(1 + r() * 9 + (r() < 0.12 + (f % 5) * 0.03 ? r() * 40 : 0)))
  const chegou = tempo <= idade
  return { ...base.ocs[0], id: 80000 + i, fornecedor_id: 100 + f, fornecedor_nome: nomes[f], data_solic_date: d(-idade), solicitacao_id: 60000 + i, estoque: ['SUP CAF', 'SUP HEMODINAMICA', 'FARMACIA'][i % 3],
    sit: i % 19 === 0 ? 'Cancelada' : chegou ? 'Atendida' : 'Autorizada', data_entrega_real_date: chegou ? d(tempo - idade) : null, data_entrega_origem: chegou ? (i % 17 ? 'mv' : 'estimada') : null, qtd_entradas: r() < 0.13 ? 2 : 1, previsao_forn_date: i % 9 ? null : d(8 - idade), owner_id: i % 6 ? 'u1' : 'u2' }
})
const sols = ocs.map((o) => ({ ...base.sols[0], id: o.solicitacao_id, data_date: (() => { const x = new Date(o.data_solic_date); x.setDate(x.getDate() - Math.floor(r() * 7)); return x.toISOString().slice(0, 10) })() }))
export const tabelas = { ...base, ocs, sols, forns: nomes.map((nome, i) => ({ ...base.forns[0], id: 100 + i, nome, cnpj: null })), profiles: [...base.profiles, { ...base.profiles[0], id: 'u2', email: 'teste2@exemplo.com' }] }
