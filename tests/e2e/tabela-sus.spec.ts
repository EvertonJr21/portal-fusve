import type { Page } from '@playwright/test'
import { expect, test, type Banco } from './apoio'

const item = (codigo: string, nome: string, sh: number, sa = 0) => ({
  codigo, nome, valor: sh + sa, valor_sh: sh, valor_sa: sa, valor_anterior: null, alterado_em: null, removido_em: null, descricao: '', qtd_maxima: 2, idade_min: null, idade_max: null,
  financiamento: 'MAC', modalidades: ['Hospitalar'], registros: ['AIH'], habilitacoes: [], exigencias: [], cids: ['C50'], cbos: [], detalhe_em: '202611',
})

function preparar(banco: Banco, admin = false) {
  banco.tabelas.tabela_sus_opme = [
    item('0701020512', 'PRÓTESE MAMÁRIA', 0, 159.6),
    item('0702050032', 'CARGA P/ GRAMPEADOR LINEAR', 254, 100),
    item('0702050270', 'GRAMPEADOR LINEAR', 1033),
    { ...item('0702050288', 'ITEM REMOVIDO', 9), removido_em: '202610' },
  ]
  banco.tabelas.tabela_sus_historico = [
    { codigo: '0702050270', competencia: '202610', valor_sh: 500, valor_sa: 0, conferir: false },
    { codigo: '0702050270', competencia: '202611', valor_sh: 1033, valor_sa: 0, conferir: false },
  ]
  banco.tabelas.tabela_sus_nomes = [{ tipo: 'cid', codigo: 'C50', nome: 'CID DE TESTE' }]
  banco.tabelas.tabela_sus_cirurgias = [
    { codigo: '0406020094', nome: 'PONTE FEMORAL', tipo: 'Cirurgia vascular', area: 'Cirurgia do aparelho circulatório', habilitacoes: [] },
    { codigo: '0406010951', nome: 'REVASCULARIZAÇÃO MIOCÁRDICA', tipo: 'Cirurgia cardiovascular', area: 'Cirurgia do aparelho circulatório', habilitacoes: [] },
  ]
  banco.tabelas.tabela_sus_compatibilidades = [
    { cirurgia: '0406020094', opme: '0702050270', quantidade: 2, obrigatorio: true, atendimento: 'internacao' },
    { cirurgia: '0406010951', opme: '0702050270', quantidade: 1, obrigatorio: false, atendimento: 'internacao' },
    { cirurgia: '0406010951', opme: '0702050032', quantidade: 4, obrigatorio: false, atendimento: 'internacao' },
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
        ? { competencia: '202612', alterados: [{ codigo: '0702050270', anterior, sh: 1100, sa: 0 }], novos: [], removidos: [], uso: { usadas: 41, limite: 100 } }
        : { disponivel: '202612' },
    })
  })
  return pedidos
}

const campoBusca = (page: Page) => page.getByLabel('Buscar material, cirurgia ou código SUS')
const linhas = (page: Page) => page.getByRole('region', { name: 'Consulta' }).getByRole('listitem')

test('pesquisa por nome sem acento, por código e por valor, sem chamar a API', async ({ page, banco }) => {
  preparar(banco)
  const pedidos = await servidor(page)
  await page.goto('/opmes/tabela-sus')
  await expect(linhas(page)).toHaveCount(3)
  await expect(page.getByText('ITEM REMOVIDO')).toHaveCount(0)
  await campoBusca(page).fill('protese MAMARIA')
  await expect(linhas(page)).toHaveCount(1)
  await expect(linhas(page).first()).toContainText(/R\$\s159,60 ambulatorial/)
  await campoBusca(page).fill('07.02.05')
  // Os dois valores aparecem separados, nunca somados.
  await expect(linhas(page).first()).toContainText(/R\$\s254,00 internação.*R\$\s100,00 ambulatorial/)
  await page.getByLabel('Até R$', { exact: true }).fill('300')
  await expect(linhas(page)).toHaveCount(1)
  await campoBusca(page).fill('inexistente')
  await expect(page.getByText('Nenhum material encontrado')).toBeVisible()
  await expect(page.getByRole('button', { name: /Atualizar para/ })).toHaveCount(0)
  expect(pedidos).toEqual([])
})

test('banco sem a migration nova: mostra a soma, avisa e não deixa atualizar', async ({ page, banco }) => {
  preparar(banco, true)
  await page.route(/rest\/v1\/tabela_sus_(opme|cirurgias|compatibilidades)\?.*(valor_sh|area|atendimento)/, (r) => r.fulfill({ status: 400, json: { code: '42703', message: 'column does not exist' } }))
  await page.goto('/opmes/tabela-sus')
  await expect(page.getByText('falta rodar a migration 202612280001')).toBeVisible()
  await expect(linhas(page).nth(1)).toContainText(/R\$\s354,00/)
  await expect(page.getByRole('button', { name: /^Cirurgias/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Atualizar para/ })).toHaveCount(0)
})

test('admin confere a prévia antes de gravar, e abrir de novo não gasta outra consulta', async ({ page, banco }) => {
  preparar(banco, true)
  banco.funcoes.aplicar_tabela_sus = () => null
  const pedidos = await servidor(page)
  await page.goto('/opmes/tabela-sus')
  const atualizar = page.getByRole('button', { name: 'Atualizar para 12/2026' })
  await atualizar.click()
  const previa = page.getByRole('dialog')
  await expect(previa).toContainText(/1 valor alterado.*GRAMPEADOR LINEAR.*1\.033,00 → Internação R\$\s1\.100,00/)
  await previa.getByRole('button', { name: 'Cancelar' }).click()
  expect(banco.gravacoes).toEqual([])
  await atualizar.click()
  await previa.getByRole('button', { name: 'Confirmar atualização' }).click()
  await expect(page.getByText('Tabela SUS atualizada para 12/2026')).toBeVisible()
  expect(pedidos.filter(Boolean)).toHaveLength(1)
  expect(banco.argumentos.aplicar_tabela_sus).toMatchObject({ p_competencia: '202612', p_alterados: [{ codigo: '0702050270', sh: 1100, sa: 0 }] })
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
  await campoBusca(page).fill('grampeador')
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  await expect.poll(() => page.evaluate(() => Number(document.documentElement.dataset.pdf ?? 0)), { timeout: 20_000 }).toBeGreaterThan(5_000)
})

test('liga cirurgia e material nos dois sentidos, com regras e histórico', async ({ page, banco }) => {
  preparar(banco)
  await page.goto('/opmes/tabela-sus')
  const painel = page.getByRole('complementary', { name: 'Detalhes' })
  await campoBusca(page).fill('miocardica')
  await expect(page.getByText('Mas há 1 cirurgia ou procedimento com essa busca, na outra aba.')).toBeVisible()
  await page.getByRole('button', { name: /^Cirurgias/ }).click()
  await expect(linhas(page).first()).toContainText('Circulatório › Cirurgia cardiovascular')
  await linhas(page).first().getByRole('button').click()
  await painel.getByRole('button', { name: 'Ver estes materiais na lista' }).click()
  await expect(linhas(page)).toHaveCount(2)
  await expect(linhas(page).first()).toContainText('até 4')
  await linhas(page).last().getByRole('button', { name: /GRAMPEADOR LINEAR.*Valor mudou/ }).click()
  await expect(painel).toContainText('(+106,6%) desde 10/2026')
  await painel.getByText('CIDs aceitos (1)').click()
  await expect(painel.getByText('CID DE TESTE')).toBeVisible()
  await painel.getByRole('button', { name: /PONTE FEMORAL até 2 · obrigatório/ }).click()
  await expect(painel.getByRole('heading', { name: 'PONTE FEMORAL' })).toBeVisible()
})

test('compara materiais, guarda favoritos e exporta a planilha filtrada', async ({ page, banco }) => {
  preparar(banco)
  await page.goto('/opmes/tabela-sus')
  await page.getByLabel('Comparar GRAMPEADOR LINEAR', { exact: true }).check()
  await page.getByLabel('Comparar CARGA P/ GRAMPEADOR LINEAR').check()
  await page.getByRole('button', { name: 'Comparar', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('row', { name: /^Internação/ })).toContainText(/1\.033,00.*254,00/)
  await expect(page.getByRole('dialog')).toContainText('1 procedimento aceita todos')
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click()
  await page.getByLabel('Favoritar PRÓTESE MAMÁRIA').click()
  await page.reload()
  await page.getByLabel('Só favoritos').check()
  await expect(linhas(page)).toHaveCount(1)
  const baixando = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Excel' }).click()
  expect((await baixando).suggestedFilename()).toBe('Tabela SUS de OPME 11-2026.xlsx')
})

test('no celular os detalhes abrem por cima, e voltar fecha', async ({ page, banco }) => {
  preparar(banco)
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/opmes/tabela-sus')
  const botao = linhas(page).first().getByRole('button').first()
  await botao.click()
  await expect(page.getByRole('dialog', { name: 'Detalhes' })).toContainText('PRÓTESE MAMÁRIA')
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await botao.click()
  await page.keyboard.press('Escape')
  await expect(botao).toBeFocused()
})
