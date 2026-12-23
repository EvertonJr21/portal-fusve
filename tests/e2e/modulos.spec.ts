import { br, dia, expect, oc, test } from './apoio'

test('a página da OC mostra cada entrada do MV com a sua data', async ({ page }) => {
  await page.goto('/ocs/ordens/80002')
  const entradas = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Entradas no MV (2)' }) })
  await expect(entradas.getByRole('row').nth(1)).toContainText(`7001${br(dia(-6))}4 dias`)
  await expect(entradas.getByRole('row').nth(2)).toContainText(`7002${br(dia(-2))}8 dias`)
})

test('registrar a entrega na OC grava como data digitada', async ({ page, banco }) => {
  await page.goto('/ocs/ordens/80001')
  await page.getByLabel('Entrega total').fill(dia(-1))
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button').last().click()
  await expect(page.getByText('OC 80001 atualizada')).toBeVisible()
  expect(banco.tabelas.ocs.find((o) => o.id === 80001)).toMatchObject({ data_entrega_real_date: dia(-1), data_entrega_origem: 'manual', sit: 'Atendida' })
})

test('salvar o contrato manda contrato e produtos numa chamada só', async ({ page, banco }) => {
  await page.goto('/contratos/c1?editar=1')
  await expect(page.getByPlaceholder(/Nome do produto/)).toHaveValue('LUVA DE TESTE')
  await page.getByRole('button', { name: 'Salvar contrato' }).click()
  await expect(page.getByText('Contrato atualizado!')).toBeVisible()
  expect(banco.gravacoes).toEqual(['RPC salvar_contrato_completo'])
  expect(banco.argumentos.salvar_contrato_completo.p_contrato).toMatchObject({ id: 'c1', titulo: 'Acordo de teste' })
  expect(banco.argumentos.salvar_contrato_completo.p_produtos).toHaveLength(1)
})

test('parecer excluído volta com Desfazer', async ({ page, banco }) => {
  await page.goto('/pareceres/base/99001')
  await page.getByRole('button', { name: /Apagar|Excluir/ }).click()
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeVisible()
  expect(banco.tabelas.pareceres[0].deleted_at).not.toBeNull()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(() => banco.tabelas.pareceres[0].deleted_at).toBeNull()
})

test.describe('no celular', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  for (const rota of ['/', '/ocs/ordens', '/ocs/ordens/80002', '/ocs/importar', '/ocs/metricas', '/contratos', '/contratos/c1', '/pareceres/base', '/opmes', '/opmes/tabela-sus', '/cotacoes']) {
    test(`${rota} não rola para o lado`, async ({ page }) => {
      await page.goto(rota)
      await expect(page.locator('h1').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      const [conteudo, tela] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(conteudo).toBeLessThanOrEqual(tela)
    })
  }
})

test('alteração que o banco não aceita aparece como erro, não como sucesso', async ({ page, banco }) => {
  banco.bloqueadas.add('80001')
  await page.goto('/ocs/ordens/80001')
  await page.getByLabel('Próxima ação / observação').fill('Teste')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/Nada foi gravado/)).toBeVisible()
  await expect(page.getByText('OC 80001 atualizada')).toHaveCount(0)
})

test('entrega anterior à OC é barrada', async ({ page, banco }) => {
  await page.goto('/ocs/ordens/80001')
  await page.getByLabel('Entrega total').fill(dia(-20))
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText(/anterior à data da OC/)).toBeVisible()
  expect(banco.gravacoes).toEqual([])
})

test('editar a OC grava só o que mudou', async ({ page, banco }) => {
  await page.goto('/ocs/ordens/80002')
  await page.getByRole('button', { name: 'Editar' }).first().click()
  // Enquanto o formulário está aberto, uma importação grava outra data.
  Object.assign(banco.tabelas.ocs.find((o) => o.id === 80002)!, { data_entrega_real_date: dia(-1) })
  await page.getByRole('dialog').getByLabel('Data da OC *').fill(dia(-9))
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('OC 80002 atualizada')).toBeVisible()
  expect(banco.tabelas.ocs.find((o) => o.id === 80002)).toMatchObject({ data_solic_date: dia(-9), data_entrega_real_date: dia(-1), entrada_mv: '7001, 7002' })
})

test('fornecedor novo com código que já existe não apaga o contato do antigo', async ({ page, banco }) => {
  await page.goto('/ocs/cadastro-fornecedores')
  await page.getByRole('button', { name: /Novo|Fornecedor/ }).first().click()
  const janela = page.getByRole('dialog')
  await janela.getByLabel(/ID/).fill('501')
  await janela.getByLabel(/^Nome \*/).fill('OUTRA EMPRESA')
  await janela.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText(/Já existe um registro com esse número/)).toBeVisible()
  expect(banco.tabelas.forns.find((f) => f.id === 501)).toMatchObject({ nome: 'ALFA TESTE', email: 'alfa@exemplo.com' })
})

test('OC excluída pode ser restaurada em Nova OC', async ({ page, banco }) => {
  banco.tabelas.ocs.push(oc(80020, { deleted_at: '2026-01-01T00:00:00Z' }))
  await page.goto('/ocs/ordens')
  await page.getByRole('button', { name: /Nova OC/ }).click()
  await page.getByRole('dialog').getByLabel('Nº OC *').fill('80020')
  await page.getByRole('button', { name: 'Restaurar a OC' }).click()
  await expect.poll(() => banco.tabelas.ocs.find((o) => o.id === 80020)?.deleted_at).toBeNull()
})

test('o histórico do parecer mostra o que entrou e o que saiu', async ({ page, banco }) => {
  banco.tabelas.historico_alteracoes = [
    { id: 1, tabela: 'pareceres', registro_id: '99001', campo: 'proibidas', de: '["MARCA X"]', para: '["MARCA Y"]', user_email: 'teste@exemplo.com', created_at: '2026-12-01T12:00:00Z' },
  ]
  await page.goto('/pareceres/base/99001')
  await expect(page.getByText('Marcas proibidas: entrou MARCA Y; saiu MARCA X')).toBeVisible()
})

test('o relatório em PDF é gerado com a política de segurança do site', async ({ page }) => {
  const barrados: string[] = []
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && barrados.push(m.text()))
  // Confere o arquivo gerado, e não a aba: o Chromium do GitHub não tem leitor de PDF e baixa em vez de mostrar.
  await page.addInitScript(() => {
    const criar = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (b: Blob) => {
      if (b.type === 'application/pdf') document.documentElement.dataset.pdf = String(b.size)
      return criar(b)
    }
  })
  await page.goto('/contratos/c1')
  await page.getByRole('button', { name: /Imprimir resumo/ }).click()
  await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.pdf ?? 0)), { timeout: 20_000 }).toBeGreaterThan(5_000)
  expect(barrados).toEqual([])
})
