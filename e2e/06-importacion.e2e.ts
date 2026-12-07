/**
 * Importar Excel (solo admin): los tres libros de la compañía generados con datos de la prueba
 * (HK0E2E2, tripulantes E2E-, marzo de 2031). Vista previa, cargar y deshacer. Cada carga deja una
 * fila «deshecha» permanente en el registro de importaciones (decisión de Darío en el plan).
 */
import { expect, test, type Page } from '@playwright/test'
import {
  libroDeControlE2E,
  libroDeHorasE2E,
  libroDeProgramacionE2E,
  NOMBRE_NUEVO_IMPORTADO,
  type ArchivoParaSubir,
} from './apoyo/archivosDeImportacion.ts'
import { comoRol, dialogo, esperarAviso } from './apoyo/pruebas.ts'

/** Número de un indicador de la vista previa (<dt>título</dt><dd>número</dd>). */
const indicador = (page: Page, titulo: string) =>
  page
    .locator('dt', { hasText: new RegExp(`^${titulo}$`) })
    .locator('xpath=following-sibling::dd[1]')

async function subir(page: Page, archivo: ArchivoParaSubir) {
  await page.goto('/direccion/aerocivil/importar')
  await expect(page.getByRole('heading', { name: '1. Archivo de Excel' })).toBeVisible()
  await page.getByLabel('Libro de Excel (.xlsx)').setInputFiles(archivo)
  await expect(
    page.getByRole('heading', { name: '2. Vista previa (nada se ha guardado todavía)' }),
  ).toBeVisible({ timeout: 60_000 })
}

async function cargarYDeshacer(page: Page, archivo: ArchivoParaSubir, filas: number, extra = '') {
  await page.getByRole('button', { name: `Confirmar y cargar ${filas} filas` }).click()
  await dialogo(page, 'Confirmar la importación').getByRole('button', { name: 'Cargar' }).click()
  const estado = page.getByRole('status').filter({ hasText: `Se importó ${archivo.name}` })
  await expect(estado).toContainText(
    `${filas} ${filas === 1 ? 'fila cargada' : 'filas cargadas'}${extra}`,
  )

  const registro = page.getByRole('table', { name: 'Importaciones anteriores' })
  const fila = registro.getByRole('row').filter({ hasText: archivo.name }).first()
  await expect(fila).toContainText('Aplicada')
  await page.getByRole('button', { name: `Deshacer la importación de ${archivo.name}` }).click()
  await dialogo(page, 'Deshacer la importación')
    .getByRole('button', { name: 'Deshacer importación' })
    .click()
  await esperarAviso(page, `Se deshizo la importación de ${archivo.name}.`)
  await expect(fila).toContainText('Deshecha el')
}

test.describe.configure({ mode: 'serial' })

test.describe('admin', () => {
  test.use(comoRol('admin'))

  test('CONTROL DE VUELOS: tripulante nuevo, cargar y deshacer', async ({ page }) => {
    const archivo = await libroDeControlE2E()
    await subir(page, archivo)
    await expect(page.getByText('Control de vuelos', { exact: false }).first()).toBeVisible()
    await expect(indicador(page, 'Filas leídas')).toHaveText('2')

    const desconocidos = page.getByRole('table', { name: 'Tripulantes sin coincidencia' })
    await expect(desconocidos).toContainText(NOMBRE_NUEVO_IMPORTADO)
    await page
      .getByRole('combobox', { name: new RegExp(`^Qué hacer con .*${NOMBRE_NUEVO_IMPORTADO}`) })
      .selectOption('crear')
    await expect(indicador(page, 'Se cargarán')).toHaveText('2')
    await expect(indicador(page, 'Con problemas')).toHaveText('0')
    await cargarYDeshacer(page, archivo, 2, ' y 1 tripulante nuevo')
  })

  test('HORAS: cargar y deshacer', async ({ page }) => {
    const archivo = await libroDeHorasE2E()
    await subir(page, archivo)
    await expect(page.getByText('Marzo de 2031').first()).toBeVisible()
    const cargar = Number(await indicador(page, 'Se cargarán').textContent())
    expect(cargar).toBeGreaterThan(0)
    await expect(indicador(page, 'Con problemas')).toHaveText('0')
    await cargarYDeshacer(page, archivo, cargar)
  })

  test('PROGRAMACIÓN: cargar y deshacer', async ({ page }) => {
    const archivo = await libroDeProgramacionE2E()
    await subir(page, archivo)
    await expect(indicador(page, 'Se cargarán')).toHaveText('2')
    await expect(indicador(page, 'Con problemas')).toHaveText('0')
    await cargarYDeshacer(page, archivo, 2)
  })

  test('un archivo que no es de la compañía no se puede importar', async ({ page }) => {
    await page.goto('/direccion/aerocivil/importar')
    await page.getByLabel('Libro de Excel (.xlsx)').setInputFiles({
      name: 'E2E_no_es_excel.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from('esto no es un libro de Excel'),
    })
    await expect(page.getByText('No se pudo leer el archivo')).toBeVisible({ timeout: 30_000 })
  })
})

test.describe('director', () => {
  test.use(comoRol('director'))

  test('no ve «Importar Excel» en Aerocivil', async ({ page }) => {
    await page.goto('/direccion/aerocivil/reportes')
    const secciones = page.getByRole('navigation', { name: 'Secciones de Aerocivil' })
    await expect(secciones.getByRole('link', { name: 'Reportes' })).toBeVisible()
    await expect(secciones.getByRole('link', { name: 'Importar Excel' })).toHaveCount(0)
  })
})
