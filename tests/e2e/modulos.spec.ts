import { br, dia, expect, test } from './apoio'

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

  for (const rota of ['/', '/ocs/ordens', '/ocs/ordens/80002', '/ocs/importar', '/ocs/metricas', '/contratos', '/contratos/c1', '/pareceres/base', '/opmes', '/cotacoes']) {
    test(`${rota} não rola para o lado`, async ({ page }) => {
      await page.goto(rota)
      await expect(page.locator('h1').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      const [conteudo, tela] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
      expect(conteudo).toBeLessThanOrEqual(tela)
    })
  }
})
