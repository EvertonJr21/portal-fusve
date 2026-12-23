import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

/**
 * Testes no navegador (`npm run e2e`). Nunca falam com o Supabase de verdade: o
 * portal sobe com o `.env.test` e `tests/e2e/apoio.ts` responde no lugar dele.
 */
const chromiumPronto = '/opt/pw-browsers/chromium'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: 'http://localhost:5198',
    viewport: { width: 1280, height: 800 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    screenshot: 'only-on-failure',
    launchOptions: existsSync(chromiumPronto) ? { executablePath: chromiumPronto } : {},
  },
  webServer: {
    // `--mode test` carrega o .env.test e vale mais que um .env.local que exista na máquina.
    // É a versão de produção, com os cabeçalhos do vercel.json: o que a política de segurança barrar, o teste vê.
    command: 'npx vite build --mode test --outDir node_modules/.e2e --logLevel error && npx vite preview --mode test --outDir node_modules/.e2e --port 5198 --strictPort',
    url: 'http://localhost:5198',
    reuseExistingServer: false,
  },
})
