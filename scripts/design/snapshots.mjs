/**
 * Gera cópias estáticas (HTML + CSS) das telas com dados FICTÍCIOS, pra rodar o detector do impeccable,
 * que só avalia contraste/tamanho de texto/títulos numa página desenhada (item 124):
 *
 *   node scripts/design/snapshots.mjs <pasta> /,/ocs/ordens,...   (com o vite em :5199, como em capturas.mjs)
 *   (cd <pasta> && python3 -m http.server 5288)
 *   CHROME_PATH=/opt/pw-browsers/chromium npx impeccable detect --json http://localhost:5288/_ocs_ordens.html
 */
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const { tabelas } = await import(new URL(process.env.MOCK || './mock.mjs', import.meta.url).href)
const out = process.argv[2]
const rotas = process.argv[3].split(',')
const vw = Number(process.argv[4] || 1440)
const user = { id: 'u1', email: 'teste@exemplo.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
const sess = { access_token: 'x.eyJzdWIiOiJ1MSJ9.x', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: vw, height: 900 } })
await ctx.addInitScript((s) => localStorage.setItem('sb-test-auth-token', JSON.stringify(s)), sess)
await ctx.route('https://test.supabase.co/**', async (route) => {
  const req = route.request(); const url = new URL(req.url())
  if (url.pathname.startsWith('/auth/')) return route.fulfill({ json: url.pathname.endsWith('/user') ? user : sess })
  const m = url.pathname.match(/\/rest\/v1\/(?:rpc\/)?([^/?]+)/)
  const rows = (m && tabelas[m[1]]) || []
  const um = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
  return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'content-range': `0-${rows.length}/${rows.length}` }, body: JSON.stringify(um ? rows[0] ?? null : rows) })
})
const page = await ctx.newPage()
for (const r of rotas) {
  await page.goto('http://localhost:5199' + r); await page.waitForTimeout(1800)
  const html = await page.evaluate(() => {
    const css = [...document.styleSheets].map((s) => { try { return [...s.cssRules].map((x) => x.cssText).join('\n') } catch { return '' } }).join('\n')
    document.querySelectorAll('script, link[rel=stylesheet], style').forEach((e) => e.remove())
    return '<!doctype html><html lang="pt-BR" class="' + document.documentElement.className + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + css + '</style></head>' + document.body.outerHTML + '</html>'
  })
  require('fs').writeFileSync(`${out}/${r.replace(/[^a-z0-9]/gi, '_') || 'home'}.html`, html)
}
await browser.close()
