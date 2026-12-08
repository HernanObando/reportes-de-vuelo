/**
 * Funciones de paridad de la Fase 9.2b (solo lectura, con los datos que dejan las pruebas
 * anteriores en marzo de 2031: V1, V2 y V6): indicadores y alertas en Dirección, horas por
 * aeronave, exportar el historial y la pantalla de Documentos.
 */
import { expect, type Page } from '@playwright/test'
import { AERONAVES, MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { textosDelLibro } from './apoyo/documentos.ts'
import { comoRol, descargar, test } from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula

const indicador = (page: Page, titulo: string) =>
  page
    .locator('dt', { hasText: new RegExp(`^${titulo}$`) })
    .locator('xpath=following-sibling::dd[1]')

test.describe('director', () => {
  test.use(comoRol('director'))

  test('indicadores del mes y alertas de horas en Dirección', async ({ page }) => {
    await page.goto('/direccion')
    await expect(page.getByRole('heading', { name: 'Alertas de horas' })).toBeVisible()
    await page.getByLabel('Mes de los indicadores').fill(MES_E2E)
    await expect(indicador(page, 'Vuelos')).toHaveText('3')
    await expect(indicador(page, 'Tiempo total')).toHaveText('07:30')
    await expect(indicador(page, 'Tiempo de vuelo')).toHaveText('06:40')
    // Ana y Carla llegaron a 05:00 el 2 de marzo (55 % del límite del día).
    await expect(indicador(page, 'Tripulantes en ámbar / rojo')).toHaveText('2 / 0')
  })

  test('horas por aeronave de la flota y por piloto', async ({ page }) => {
    await page.goto('/direccion/horas?fecha=2031-03-05')
    const flota = page.getByRole('table', { name: 'Tiempo de la flota por aeronave' })
    await expect(flota.getByRole('row').filter({ hasText: MATRICULA })).toContainText('07:30')
    const cruzada = page.getByRole('table', { name: 'Tiempo por piloto y aeronave' })
    await expect(
      cruzada.getByRole('row').filter({ hasText: TRIPULANTES.ana.nombre }),
    ).toContainText('06:30')
  })

  test('exportar el historial a Excel con los filtros', async ({ page }) => {
    await page.goto('/historial')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await expect(page.getByTestId('totales-vuelos')).toContainText('3 vuelos')
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Exportar a Excel' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`historial-de-vuelos-${MES_E2E}.xlsx`)
    const textos = (await textosDelLibro(datos)).get('Historial') ?? []
    expect(textos).toContain(MATRICULA)
    expect(textos).toContain(TRIPULANTES.ana.nombre)
    expect(textos).toContain('Tiempo total')
  })

  test('documentos: filtrar y descargar el de un vuelo', async ({ page }) => {
    await page.goto('/direccion/documentos')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await page.getByLabel('Tipo de documento').selectOption({ label: 'Vuelo' })
    await page.getByLabel('Aeronave', { exact: true }).selectOption({ label: MATRICULA })
    const tabla = page.getByRole('table', { name: 'Documentos subidos' })
    await expect(tabla.getByRole('row')).toHaveCount(2) // encabezado + el de V1
    await expect(tabla).toContainText('e2e-hoja-vuelo.pdf')
    const { descarga, datos } = await descargar(page, () =>
      tabla.getByRole('button', { name: 'Descargar e2e-hoja-vuelo.pdf' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe('e2e-hoja-vuelo.pdf')
    expect(datos.subarray(0, 4).toString()).toBe('%PDF')
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('no entra a Documentos y exporta solo sus vuelos', async ({ page }) => {
    await page.goto('/direccion/documentos')
    await expect(page.getByRole('heading', { name: 'No tienes acceso' })).toBeVisible()
    await page.goto('/mis-vuelos')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await expect(page.getByTestId('totales-vuelos')).toContainText('1 vuelo')
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Exportar a Excel' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`mis-vuelos-${MES_E2E}.xlsx`)
    const textos = (await textosDelLibro(datos)).get('Historial') ?? []
    // Solo V6 (PRUEBA Piloto): los vuelos de Ana no son suyos y la base no se los entrega.
    expect(textos).toContain('PRUEBA Piloto')
    expect(textos.filter((t) => t === MATRICULA)).toHaveLength(1)
    expect(textos).not.toContain(TRIPULANTES.ana.nombre)
  })
})
