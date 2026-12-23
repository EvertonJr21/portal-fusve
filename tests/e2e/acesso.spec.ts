import { expect, test } from './apoio'

test.describe('sem login', () => {
  test.use({ logado: false })

  test('mostra só o login e não pede nenhum dado', async ({ page, banco }) => {
    await page.goto('/ocs/ordens')
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible()
    expect(banco.pedidos).toEqual([])
  })

  test('senha errada avisa e continua no login', async ({ page }) => {
    await page.goto('/')
    await page.locator('input[type=email]').fill('teste@exemplo.com')
    await page.locator('input[type=password]').fill('senha-errada')
    await page.locator('form button[type=submit]').click()
    await expect(page.getByText('E-mail ou senha inválidos.')).toBeVisible()
  })

  test('o link dos médicos abre sem login e não lê as tabelas', async ({ page, banco }) => {
    await page.goto(`/consulta/pareceres/${'a'.repeat(64)}`)
    await expect(page.getByText('SERINGA DE TESTE').filter({ visible: true })).toBeVisible()
    expect(new Set(banco.pedidos)).toEqual(new Set(['POST consulta_pareceres']))
  })
})

test('conta suspensa não entra em nenhum módulo', async ({ page, banco }) => {
  banco.tabelas.profiles[0].suspensa = true
  await page.goto('/ocs/ordens')
  await expect(page.getByText('Conta suspensa')).toBeVisible()
})

test('módulo sem permissão volta para o início', async ({ page, banco }) => {
  banco.tabelas.permissoes_modulo.find((p) => p.modulo === 'contratos')!.pode_ver = false
  await page.goto('/contratos')
  await expect(page).toHaveURL('/')
  await expect(page.getByText('Acordo de teste')).toHaveCount(0)
})

test('quem não é admin não abre a Administração', async ({ page }) => {
  await page.goto('/admin/usuarios')
  await expect(page.getByText(/restrita/i).first()).toBeVisible()
})
