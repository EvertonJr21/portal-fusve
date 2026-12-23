import type { Page } from '@playwright/test'
import { expect, test, type Banco } from './apoio'

const item = (codigo: string, nome: string, valor: number) => ({ codigo, nome, valor, valor_anterior: null, alterado_em: null, removido_em: null })

function preparar(banco: Banco, admin = false) {
  banco.tabelas.tabela_sus_opme = [
    item('0701020512', 'PRÓTESE MAMÁRIA', 159.6),
    item('0702050032', 'CARGA P/ GRAMPEADOR LINEAR', 254),
    item('0702050270', 'GRAMPEADOR LINEAR', 1033),
    { ...item('0702050288', 'ITEM REMOVIDO', 9), removido_em: '202610' },
  ]
  banco.tabelas.tabela_sus_cargas = [{ competencia: '202611', novos: 3, alterados: 0, removidos: 0 }]
  if (admin) banco.tabelas.profiles[0].role = 'admin'
}

/** Função da Vercel de mentira; devolve os pedidos recebidos. */
async function servidor(page: Page, anterior = 1033) {
  const pedidos: string[] = []
  await page.route('**/api/tabela-sus**', (rota) => {
    const url = new URL(rota.request().url())
    pedidos.push(url.search)
    return rota.fulfill({
      json: url.search
        ? { competencia: '202612', alterados: [{ codigo: '0702050270', anterior, valor: 1100 }], novos: [], removidos: [], uso: { usadas: 41, limite: 100 } }
        : { disponivel: '202612' },
    })
  })
  return pedidos
}

test('pesquisa por nome sem acento, por código e por valor, sem chamar a API', async ({ page, banco }) => {
  preparar(banco)
  const pedidos = await servidor(page)
  await page.goto('/opmes/tabela-sus')
  await expect(page.getByText('Competência 11/2026 · 3 itens')).toBeVisible()
  await expect(page.getByText('ITEM REMOVIDO')).toHaveCount(0)
  const linhas = page.locator('tbody tr')
  const busca = page.getByLabel('Buscar por código SUS ou nome')
  await busca.fill('protese MAMARIA')
  await expect(linhas).toHaveCount(1)
  await expect(linhas.first()).toContainText(/07\.01\.02\.051-2.*11\/2026.*R\$\s159,60/)
  await busca.fill('07.02.05')
  await expect(linhas).toHaveCount(2)
  await page.getByLabel('até R$').fill('300')
  await expect(linhas).toHaveCount(1)
  await busca.fill('inexistente')
  await expect(page.getByText('Nenhum item encontrado')).toBeVisible()
  await expect(page.getByRole('button', { name: /Atualizar para/ })).toHaveCount(0)
  expect(pedidos).toEqual([])
})

test('admin confere a prévia antes de gravar, e abrir de novo não gasta outra consulta', async ({ page, banco }) => {
  preparar(banco, true)
  banco.funcoes.aplicar_tabela_sus = () => null
  const pedidos = await servidor(page)
  await page.goto('/opmes/tabela-sus')
  const atualizar = page.getByRole('button', { name: 'Atualizar para 12/2026' })
  await atualizar.click()
  const previa = page.getByRole('dialog')
  await expect(previa).toContainText(/1 valor alterado.*GRAMPEADOR LINEAR.*1\.033,00 → R\$\s1\.100,00/)
  await previa.getByRole('button', { name: 'Cancelar' }).click()
  expect(banco.gravacoes).toEqual([])
  await atualizar.click()
  await previa.getByRole('button', { name: 'Confirmar atualização' }).click()
  await expect(page.getByText('Tabela SUS atualizada para 12/2026')).toBeVisible()
  expect(pedidos.filter(Boolean)).toHaveLength(1)
  expect(banco.argumentos.aplicar_tabela_sus).toMatchObject({ p_competencia: '202612', p_alterados: [{ codigo: '0702050270', valor: 1100 }] })
})

test('se a nossa tabela não bate com a da API, não deixa gravar', async ({ page, banco }) => {
  preparar(banco, true)
  await servidor(page, 999)
  await page.goto('/opmes/tabela-sus')
  await page.getByRole('button', { name: 'Atualizar para 12/2026' }).click()
  await expect(page.getByRole('alert')).toContainText('não bate')
  await expect(page.getByRole('button', { name: 'Confirmar atualização' })).toBeDisabled()
})

test('o PDF sai com os itens filtrados', async ({ page, banco }) => {
  preparar(banco)
  await page.addInitScript(() => {
    const criar = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (b: Blob) => {
      if (b.type === 'application/pdf') document.documentElement.dataset.pdf = String(b.size)
      return criar(b)
    }
  })
  await page.goto('/opmes/tabela-sus')
  await page.getByLabel('Buscar por código SUS ou nome').fill('grampeador')
  await page.getByRole('button', { name: 'Exportar PDF (2 itens)' }).click()
  await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.pdf ?? 0)), { timeout: 20_000 }).toBeGreaterThan(5_000)
})

test('liga cirurgia e OPME nos dois sentidos', async ({ page, banco }) => {
  preparar(banco)
  banco.tabelas.tabela_sus_cirurgias = [
    { codigo: '0406020094', nome: 'PONTE FEMORAL', tipo: 'Cirurgia vascular' },
    { codigo: '0406010951', nome: 'REVASCULARIZAÇÃO MIOCÁRDICA', tipo: 'Cirurgia cardiovascular' },
  ]
  banco.tabelas.tabela_sus_compatibilidades = [
    { cirurgia: '0406020094', opme: '0702050270', quantidade: 2, obrigatorio: true },
    { cirurgia: '0406010951', opme: '0702050270', quantidade: 1, obrigatorio: false },
    { cirurgia: '0406010951', opme: '0702050032', quantidade: 4, obrigatorio: false },
  ]
  await page.goto('/opmes/tabela-sus')
  const linhas = page.locator('tbody tr')
  await page.getByLabel('Tipo de cirurgia').selectOption({ label: 'Cirurgia cardiovascular (1)' })
  await expect(linhas).toHaveCount(2)
  await page.getByRole('combobox', { name: 'Cirurgia', exact: true }).fill('miocardica')
  await page.keyboard.press('Enter')
  await expect(linhas.first()).toContainText('até 4')
  await page.getByRole('button', { name: 'Tirar a cirurgia do filtro' }).click()
  await linhas.last().getByRole('button', { name: 'Usado em 2 cirurgias' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /PONTE FEMORAL/ }).click()
  await expect(linhas).toHaveCount(1)
  await expect(linhas.first()).toContainText(/GRAMPEADOR LINEAR.*até 2 · obrigatório/)
})
