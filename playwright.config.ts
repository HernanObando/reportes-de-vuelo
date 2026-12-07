/**
 * Prueba E2E de la plataforma (Playwright). Corre contra la app local (Vite en el puerto 5199) y la
 * base REAL de Supabase con las cuentas de prueba. Datos y limpieza: docs/pruebas/PLAN-DE-DATOS-E2E.md.
 * Comandos: npm run e2e · npm run e2e:informe · npm run e2e:limpiar.
 */
import { defineConfig, devices } from '@playwright/test'

const PUERTO = 5199
const URL_APP = `http://localhost:${PUERTO}`

export default defineConfig({
  testDir: './e2e',
  tsconfig: './tsconfig.e2e.json',
  // Una sola pestaña a la vez y en orden: las pruebas comparten la base real y el mes de trabajo.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  globalSetup: './e2e/preparacion.ts',
  globalTeardown: './e2e/cierre.ts',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['./e2e/apoyo/informeEnEspanol.ts'],
  ],
  use: {
    baseURL: URL_APP,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    acceptDownloads: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'sesiones', testMatch: /sesiones\.setup\.ts$/ },
    {
      name: 'escritorio',
      testMatch: /\d\d-.*\.e2e\.ts$/,
      dependencies: ['sesiones'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'ipad',
      testMatch: /pantallas-pequenas\.e2e\.ts$/,
      dependencies: ['sesiones'],
      use: { ...devices['iPad (gen 7)'], browserName: 'chromium' },
    },
    {
      name: 'iphone',
      testMatch: /pantallas-pequenas\.e2e\.ts$/,
      dependencies: ['sesiones'],
      use: { ...devices['iPhone 15'], browserName: 'chromium' },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PUERTO} --strictPort`,
    url: URL_APP,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
