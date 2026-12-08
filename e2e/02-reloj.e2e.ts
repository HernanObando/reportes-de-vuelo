/** Reloj del encabezado: hora de Colombia (COL, UTC−5) y hora UTC (Z), en 24 h. */
import { expect } from '@playwright/test'
import { comoRol, test } from './apoyo/pruebas.ts'

test.use(comoRol('director'))

/** Minutos del día de "HH:MM". */
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Diferencia en minutos entre dos horas del reloj, sin importar el cambio de día. */
const diferencia = (a: number, b: number) => {
  const d = Math.abs(a - b) % 1440
  return Math.min(d, 1440 - d)
}

function ahoraEn(zona: string): number {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: zona,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
  return minutos(partes)
}

test('muestra la hora de Colombia y la hora UTC, con 5 horas de diferencia', async ({ page }) => {
  await page.goto('/vuelo')
  const reloj = page.getByRole('group', { name: 'Fecha y hora' })
  await expect(reloj).toBeVisible()
  await expect(reloj).toContainText('COL')
  await expect(reloj).toContainText('(UTC−5)')
  await expect(reloj).toContainText('UTC')

  const textoCol = await reloj.getByText(/^Hora de Colombia \d\d:\d\d$/).textContent()
  const textoUtc = await reloj.getByText(/^Hora UTC \d\d:\d\d/).textContent()
  const col = minutos((textoCol ?? '').replace('Hora de Colombia ', ''))
  const utc = minutos((textoUtc ?? '').replace('Hora UTC ', ''))

  // Contra el reloj del computador (tolerancia de 1 minuto por el cambio de minuto).
  expect(diferencia(col, ahoraEn('America/Bogota'))).toBeLessThanOrEqual(1)
  expect(diferencia(utc, ahoraEn('UTC'))).toBeLessThanOrEqual(1)
  // UTC = Colombia + 5 h.
  expect((col + 300) % 1440).toBe(utc)
})

test('el reloj avanza solo (se actualiza cada segundo)', async ({ page }) => {
  await page.goto('/vuelo')
  const hora = page.getByRole('group', { name: 'Fecha y hora' }).getByText(/^Hora de Colombia /)
  const antes = await hora.textContent()
  // Espera al siguiente cambio de minuto (máximo 65 s).
  await expect(hora).not.toHaveText(antes ?? '', { timeout: 65_000 })
})
