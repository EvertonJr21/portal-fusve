/**
 * Fase de refinamento visual (item 124): captura cada tela no navegador com dados FICTÍCIOS
 * (nunca dados reais), em 1440px e 390px, e acusa rolagem horizontal, salto de layout (CLS > 0,1)
 * e erro de console.
 *
 *   cp .env.test .env.local && npx vite --port 5199 --strictPort   (em outro terminal)
 *   node scripts/design/capturas.mjs <pasta-saida> <prefixo> /,/ocs/ordens,/contratos
 *   MOCK=./mock-extremo.mjs node scripts/design/capturas.mjs ...   (nomes enormes, 600 OCs)
 *   MOCK=./mock-vazio.mjs   node scripts/design/capturas.mjs ...   (tudo vazio)
 *
 * Depois apagar o .env.local. As imagens ficam fora do repositório.
 */
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const { tabelas } = await import(new URL(process.env.MOCK || './mock.mjs', import.meta.url).href)
const [out, prefixo, rotasArg] = process.argv.slice(2)
const rotas = rotasArg.split(',')
const user = { id: 'u1', email: 'teste@exemplo.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
const sess = { access_token: 'x.eyJzdWIiOiJ1MSJ9.x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const browser = await chromium.launch()
const erros = []
for (const [suf, vp] of [['d', { width: 1440, height: 900 }], ['m', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 })
  await ctx.addInitScript((s) => {
    localStorage.setItem('sb-test-auth-token', JSON.stringify(s))
    window.__cls = 0
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })
  }, sess)
  await ctx.route('https://test.supabase.co/**', async (route) => {
    const req = route.request(); const url = new URL(req.url())
    if (url.pathname.startsWith('/auth/')) return route.fulfill({ json: url.pathname.endsWith('/user') ? user : sess })
    const m = url.pathname.match(/\/rest\/v1\/(?:rpc\/)?([^/?]+)/)
    const id = url.searchParams.get('id')?.match(/^eq\.(.+)$/)?.[1]
    const rows = ((m && tabelas[m[1]]) || []).filter((l) => !id || String(l.id) === id)
    const um = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    await new Promise((r) => setTimeout(r, 400))
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'content-range': `0-${rows.length}/${rows.length}` }, body: JSON.stringify(um ? rows[0] ?? null : rows) })
  })
  const page = await ctx.newPage()
  page.on('console', (m) => m.type() === 'error' && erros.push(m.text().slice(0, 200)))
  page.on('pageerror', (e) => erros.push('pageerror ' + e.message.slice(0, 200)))
  for (const r of rotas) {
    await page.goto('http://localhost:5199' + r); await page.waitForTimeout(2200)
    const [sw, iw, cls] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth, window.__cls])
    if (sw > iw) erros.push(`rolagem horizontal ${r} ${suf}: ${sw}>${iw}`)
    if (cls > 0.1) erros.push(`CLS ${cls.toFixed(3)} em ${r} ${suf}`)
    await page.screenshot({ path: `${out}/${prefixo}${r.replace(/[^a-z0-9]/gi, '_')}_${suf}.png` })
  }
  await ctx.close()
}
await browser.close()
console.log(erros.length ? [...new Set(erros)].join('\n') : 'sem erros')
