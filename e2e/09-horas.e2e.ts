/**
 * Horas y Control de horas con los vuelos de 07-vuelos (V4 ya eliminado en 08-historial):
 * Ana: 02/03 05:00 y 05/03 01:30 → mes 06:30. PRUEBA Piloto: 12/03 01:00.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { TRIPULANTES } from './apoyo/constantes.ts'
import { comoRol, test } from './apoyo/pruebas.ts'

const metros = (page: Page) => page.getByRole('list', { name: 'Horas por periodo' })
const metro = (page: Page, periodo: string): Locator =>
  metros(page)
    .getByRole('listitem')
    .filter({ hasText: new RegExp(`^${periodo}`) })

test.describe('director', () => {
  test.use(comoRol('director'))

  test('horas de Ana el 5 de marzo: día, quincena y mes', async ({ page }) => {
    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: TRIPULANTES.ana.nombre })
    await page.getByLabel('Fecha de referencia').fill('2031-03-05')
    await expect(
      page.getByRole('heading', { name: `Horas de ${TRIPULANTES.ana.nombre}` }),
    ).toBeVisible()
    await expect(metro(page, 'Día')).toContainText('01:30 · Límite: 9 h')
    await expect(metro(page, 'Quincena')).toContainText('06:30 · Límite: 50 h')
    await expect(metro(page, 'Mes')).toContainText('06:30 · Límite: 90 h')
    await expect(metro(page, 'Año')).toContainText('06:30 · Límite: 1000 h')
  })

  test('el 2 de marzo Ana está en ámbar (55 % del día)', async ({ page }) => {
    await page.goto(`/horas?fecha=2031-03-02`)
    await page.getByLabel('Tripulante').selectOption({ label: TRIPULANTES.ana.nombre })
    await expect(metro(page, 'Día')).toContainText('05:00 · Límite: 9 h')
    await expect(metro(page, 'Día').locator('[data-nivel]').last()).toHaveAttribute(
      'data-nivel',
      'ambar',
    )
    await expect(metro(page, 'Día')).toContainText('Atención: 55 % del límite')
    await expect(page.getByText(/Ámbar · Día 55 %/)).toBeVisible()
  })

  test('control de horas de todos con enlace a las horas de cada uno', async ({ page }) => {
    await page.goto('/direccion/horas')
    await page.getByLabel('Fecha de referencia').fill('2031-03-05')
    const tabla = page.getByRole('table', { name: 'Horas por tripulante' })
    const fila = tabla.getByRole('row').filter({ hasText: TRIPULANTES.ana.nombre })
    await expect(fila).toContainText('01:30')
    await expect(fila).toContainText('06:30')
    const carla = tabla.getByRole('row').filter({ hasText: TRIPULANTES.carla.nombre })
    await expect(carla).toContainText('05:00')
    await fila.getByRole('link', { name: TRIPULANTES.ana.nombre }).click()
    await expect(page).toHaveURL(/\/horas\?tripulante=.+&fecha=2031-03-05$/)
    await expect(
      page.getByRole('heading', { name: `Horas de ${TRIPULANTES.ana.nombre}` }),
    ).toBeVisible()
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('ve solo sus horas, sin elegir tripulante', async ({ page }) => {
    await page.goto('/horas')
    await expect(page.getByLabel('Tripulante')).toHaveCount(0)
    await page.getByLabel('Fecha de referencia').fill('2031-03-12')
    await expect(page.getByRole('heading', { name: 'Horas de PRUEBA Piloto' })).toBeVisible()
    await expect(metro(page, 'Día')).toContainText('01:00 · Límite: 9 h')
    await expect(metro(page, 'Mes')).toContainText('01:00 · Límite: 90 h')
  })
})
