import type { Page } from '@playwright/test'
import { br, dia, expect, oc, relatorioOCs, test } from './apoio'

/**
 * Usa os mesmos textos e seletores de `ferramentas/atualizar-ocs/portal.py` (o
 * programa que roda sozinho às 9h e às 17h). Se um destes testes quebrar por
 * causa de um texto mudado na tela, o programa instalado quebra junto.
 */
const cartao = (page: Page) => page.locator('div.group').filter({ has: page.getByRole('heading', { name: 'OCs', exact: true }) })
const previa = (page: Page) => page.locator('div.rounded-xl').filter({ has: page.getByRole('heading', { name: /Prévia da importação/ }) })
const fim = (page: Page) => page.locator('div.font-mono > div').filter({ hasText: /^─/ }).last()

async function enviar(page: Page, arquivo: ReturnType<typeof relatorioOCs>) {
  await page.goto('/ocs/importar')
  await expect(page.getByRole('heading', { name: 'Importar', exact: true })).toBeVisible()
  await cartao(page).locator('input[type=file]:not([disabled])').setInputFiles(arquivo)
}

test('mostra a prévia, só grava ao confirmar e guarda no histórico', async ({ page, banco }) => {
  await enviar(page, relatorioOCs([{ id: 80001, sit: 'Atendida' }, { id: 80010, fornId: 777, forn: 'FORNECEDOR INEDITO' }]))
  await expect(previa(page)).toBeVisible()
  await expect(previa(page).locator('div.text-xl')).toHaveText(['1', '1', '0', '0', '0'])
  await expect(previa(page)).toContainText('777 FORNECEDOR INEDITO')
  expect(banco.gravacoes).toEqual([])

  await previa(page).getByRole('button', { name: 'Confirmar importação', exact: true }).click()
  await expect(fim(page)).toContainText('1 novas | 1 atualizadas')
  await expect(cartao(page).getByText('Concluído', { exact: true })).toBeVisible()

  // O aviso de fim só aparece com tudo já gravado: o programa fecha a janela ao vê-lo.
  expect(banco.tabelas.ocs.find((o) => o.id === 80001)).toMatchObject({ sit: 'Atendida', data_entrega_origem: 'estimada', data_entrega_real_date: dia(0) })
  expect(banco.tabelas.ocs.find((o) => o.id === 80010)).toMatchObject({ fornecedor_id: 777, previsao_forn_date: null })
  expect(banco.tabelas.forns.find((f) => f.id === 777)).toMatchObject({ nome: 'FORNECEDOR INEDITO' })
  expect(banco.tabelas.forns.find((f) => f.id === 501)).toMatchObject({ email: 'alfa@exemplo.com' })
  expect(banco.tabelas.importacoes).toHaveLength(1)
  expect(banco.tabelas.importacoes[0]).toMatchObject({ tipo: 'ocs', situacao: 'concluida', origem: 'programa', novas: 1, atualizadas: 1, hospital_id: 'huv' })

  const historico = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Histórico de importações' }) })
  await historico.getByRole('button', { name: /OCs/ }).click()
  await expect(historico.getByText('OC 80010 — Autorizada (nova)')).toBeVisible()
})

test('cancelar a prévia não grava nada', async ({ page, banco }) => {
  await enviar(page, relatorioOCs([{ id: 80011 }]))
  await previa(page).getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(previa(page)).toBeHidden()
  expect(banco.gravacoes).toEqual([])
})

test('relatório do outro hospital é recusado', async ({ page, banco }) => {
  await enviar(page, relatorioOCs([{ id: 80003, sit: 'Atendida' }]))
  await expect(cartao(page).getByText('Hospital diferente', { exact: true })).toBeVisible()
  expect(banco.gravacoes).toEqual(['POST importacoes'])
  expect(banco.tabelas.importacoes[0]).toMatchObject({ situacao: 'outro_hospital' })
  expect(banco.tabelas.ocs.find((o) => o.id === 80003)).toMatchObject({ sit: 'Autorizada' })
})

test('reimportar não volta a situação nem apaga a data real', async ({ page, banco }) => {
  await enviar(page, relatorioOCs([{ id: 80002, sit: 'Autorizada' }]))
  await expect(fim(page)).toContainText('1 sem mudança')
  expect(banco.tabelas.ocs.find((o) => o.id === 80002)).toMatchObject({ sit: 'Atendida', data_entrega_origem: 'mv' })
})

test('sem as tabelas novas no banco, a importação continua funcionando', async ({ page, banco }) => {
  const responder = banco.responder.bind(banco)
  banco.responder = (req) => (req.url().includes('/importacoes') ? { status: 404, corpo: { code: 'PGRST205', message: 'não existe' } } : responder(req))
  await enviar(page, relatorioOCs([{ id: 80012 }]))
  await previa(page).getByRole('button', { name: 'Confirmar importação', exact: true }).click()
  await expect(fim(page)).toContainText('1 novas')
  await expect(page.getByText('não ficou no histórico')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Histórico de importações' })).toHaveCount(0)
})

test('Acompanhamento grava a data real e cada entrada da OC', async ({ page, banco }) => {
  const [d1, d2] = [dia(-5), dia(-1)]
  const linha = (numero: string, data: string) =>
    `<Table1><TEXT2>80001</TEXT2><TEXT22>${br(dia(-10))}</TEXT22><TEXT8>2</TEXT8><TEXT1>ALFA TESTE</TEXT1><TEXT23>${numero}</TEXT23><TEXT16>${br(data)}</TEXT16><TEXT11>2</TEXT11></Table1>`
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Acompanhamento_de_Compras>${linha('70001', d1)}${linha('70002', d2)}</Acompanhamento_de_Compras>`
  await page.goto('/ocs/importar')
  await page.locator('input[type=file][multiple]:not([disabled])').setInputFiles({ name: 'acomp.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) })
  await expect(page.getByRole('heading', { name: 'Prévia da importação — nada foi gravado ainda' })).toBeVisible()
  await expect(page.locator('div.text-xl')).toHaveText(['1', '0', '0', '0', '0'])
  expect(banco.gravacoes).toEqual([])
  await page.getByRole('button', { name: 'Confirmar importação' }).click()
  await expect(fim(page)).toContainText('Acompanhamento: 1 entrada gravada')
  expect(banco.tabelas.ocs.find((o) => o.id === 80001)).toMatchObject({ data_entrega_real_date: d2, data_parcial_date: d1, data_entrega_origem: 'mv', qtd_entradas: 2 })
  expect(banco.argumentos.gravar_entradas_oc.p_entradas).toEqual([
    { oc_id: 80001, numero: '70001', data: d1 },
    { oc_id: 80001, numero: '70002', data: d2 },
  ])
  expect(banco.tabelas.importacoes[0]).toMatchObject({ tipo: 'acompanhamento', situacao: 'concluida', atualizadas: 1 })
})

test('Acompanhamento mostra a divergência e uma OC recusada não derruba as outras', async ({ page, banco }) => {
  banco.tabelas.ocs.push(oc(80010, { data_entrega_real_date: dia(-3), data_entrega_origem: 'manual' }), oc(80011))
  banco.bloqueadas.add('80011')
  const linha = (id: number) =>
    `<Table1><TEXT2>${id}</TEXT2><TEXT22>${br(dia(-10))}</TEXT22><TEXT8>2</TEXT8><TEXT1>ALFA TESTE</TEXT1><TEXT23>7${id}</TEXT23><TEXT16>${br(dia(-1))}</TEXT16><TEXT11>2</TEXT11></Table1>`
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Acompanhamento_de_Compras>${[80001, 80010, 80011].map(linha).join('')}</Acompanhamento_de_Compras>`
  await page.goto('/ocs/importar')
  await page.locator('input[type=file][multiple]:not([disabled])').setInputFiles({ name: 'acomp.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) })
  await expect(page.getByRole('listitem').filter({ hasText: 'OC 80010: entrega manual' })).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar importação' }).click()
  await expect(fim(page)).toContainText('1 entrada gravada | 1 divergência no log | 1 com erro')
  expect(banco.tabelas.ocs.find((o) => o.id === 80001)).toMatchObject({ data_entrega_origem: 'mv' })
  expect(banco.tabelas.ocs.find((o) => o.id === 80010)).toMatchObject({ data_entrega_real_date: dia(-3) })
  expect(banco.argumentos.gravar_entradas_oc.p_entradas).not.toContainEqual(expect.objectContaining({ oc_id: 80011 }))
  expect(banco.tabelas.importacoes[0]).toMatchObject({ situacao: 'com_erros', atualizadas: 1, falhas: 1 })
})
