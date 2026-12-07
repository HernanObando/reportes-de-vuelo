/**
 * Historial (director): filtros y totales del mes, detalle con combustible y documento, editar y
 * eliminar. «Mis vuelos» del piloto: solo los suyos y sin editar. Usa los vuelos de 07-vuelos.
 */
import { expect, test, type Page } from '@playwright/test'
import { AERONAVES, MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { aviso, comoRol, dialogo, esperarAviso } from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula
const totales = (page: Page) => page.getByTestId('totales-vuelos')

async function listaDelMes(page: Page, ruta: string) {
  await page.goto(ruta)
  await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
}

// Sin modo serial: si una prueba falla (por ejemplo, editar), las siguientes igual corren.

test.describe('director en el historial', () => {
  test.use(comoRol('director'))

  test('totales del mes y filtros', async ({ page }) => {
    await listaDelMes(page, '/historial')
    // V1 05:00 + V2 01:30 + V4 01:00 + V6 01:00 = 08:30; vuelo 04:40 + 01:10 + 00:50 + 00:50 = 07:30.
    await expect(totales(page)).toHaveText(
      '4 vuelos · Tiempo total: 08:30 · Tiempo de vuelo: 07:30',
    )

    await page.getByLabel('Tripulante').selectOption({ label: TRIPULANTES.ana.nombre })
    await expect(totales(page)).toHaveText(
      '2 vuelos · Tiempo total: 06:30 · Tiempo de vuelo: 05:50',
    )
    await page.getByLabel('Tripulante').selectOption({ label: '(Todos)' })

    await page.getByLabel('Tipo de vuelo').selectOption({ label: 'Ferry' })
    await expect(totales(page)).toHaveText(
      '2 vuelos · Tiempo total: 02:00 · Tiempo de vuelo: 01:40',
    )
    await page.getByLabel('Tipo de vuelo').selectOption({ label: '(Todos)' })

    await page.getByLabel('Aeronave', { exact: true }).selectOption({ label: MATRICULA })
    await expect(totales(page)).toContainText('4 vuelos')
  })

  test('detalle del vuelo con combustible, condiciones y documento', async ({ page }) => {
    await listaDelMes(page, '/historial')
    await page
      .getByRole('link', { name: `Ver vuelo del 02/03/2031 de ${MATRICULA}, QQEA a QQEB` })
      .click()
    await expect(
      page.getByRole('heading', { name: `Vuelo del 02/03/2031 · ${MATRICULA}` }),
    ).toBeVisible()
    await expect(page.getByText('Jet A1 · consumido 196 lb · 29,3 gal')).toBeVisible()
    await expect(page.getByText('Visual 04:00 · Instrumentos 01:00')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Documentos del vuelo' })).toContainText(
      'e2e-hoja-vuelo.pdf',
    )
    await expect(page.getByText('E2E vuelo 1 con combustible y documento')).toBeVisible()
    const datos = page.getByRole('region', { name: 'Datos del vuelo' })
    await expect(datos).toContainText(TRIPULANTES.ana.nombre)
    await expect(datos).toContainText(TRIPULANTES.carla.nombre)
    await expect(datos).toContainText(TRIPULANTES.olga.nombre)
    await expect(datos).toContainText('Survey')
  })

  test('editar un vuelo', async ({ page }) => {
    await listaDelMes(page, '/historial')
    await page
      .getByRole('link', { name: `Ver vuelo del 20/03/2031 de ${MATRICULA}, QQEA a QQEB` })
      .click()
    await page.getByRole('link', { name: 'Editar' }).click()
    await page.getByRole('textbox', { name: 'Observaciones' }).fill('E2E vuelo editado')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    // Puede salir el diálogo de avisos (programación o límites) o guardarse directamente.
    const revisar = dialogo(page, 'Revisa antes de guardar')
    const listo = aviso(page, 'Vuelo actualizado correctamente.')
    await expect(listo.or(revisar).first()).toBeVisible()
    if (await revisar.isVisible()) {
      await revisar.getByRole('button', { name: 'Guardar de todos modos' }).click()
    }
    await expect(listo.first()).toBeVisible()
    await expect(page.getByText('E2E vuelo editado')).toBeVisible()
  })

  test('eliminar un vuelo', async ({ page }) => {
    await listaDelMes(page, '/historial')
    await page
      .getByRole('link', { name: `Ver vuelo del 20/03/2031 de ${MATRICULA}, QQEA a QQEB` })
      .click()
    await page.getByRole('button', { name: 'Eliminar' }).click()
    await dialogo(page, 'Eliminar vuelo').getByRole('button', { name: 'Eliminar vuelo' }).click()
    await esperarAviso(page, 'Vuelo eliminado.')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await expect(totales(page)).toHaveText(
      '3 vuelos · Tiempo total: 07:30 · Tiempo de vuelo: 06:40',
    )
  })
})

test.describe('piloto en «Mis vuelos»', () => {
  test.use(comoRol('piloto'))

  test('ve solo sus vuelos y sin botones de editar o eliminar', async ({ page }) => {
    await listaDelMes(page, '/mis-vuelos')
    await expect(totales(page)).toHaveText('1 vuelo · Tiempo total: 01:00 · Tiempo de vuelo: 00:50')
    await expect(page.getByLabel('Tripulante')).toHaveCount(0)
    await page
      .getByRole('link', { name: `Ver vuelo del 12/03/2031 de ${MATRICULA}, QQEA a QQEB` })
      .click()
    await expect(
      page.getByRole('heading', { name: `Vuelo del 12/03/2031 · ${MATRICULA}` }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Editar' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Eliminar' })).toHaveCount(0)
  })

  test('no abre el detalle por la ruta del historial', async ({ page }) => {
    await listaDelMes(page, '/mis-vuelos')
    const enlace = page.getByRole('link', { name: /^Ver vuelo del 12\/03\/2031/ })
    const ruta = (await enlace.getAttribute('href')) ?? ''
    await page.goto(ruta.replace('/mis-vuelos/', '/historial/'))
    await expect(page.getByRole('heading', { name: 'No tienes acceso' })).toBeVisible()
  })
})
