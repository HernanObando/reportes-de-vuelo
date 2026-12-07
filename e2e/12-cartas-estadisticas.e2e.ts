/**
 * Cartas (estadística del mes y certificación de horas), Estadísticas y Bases de datos (director).
 * Los PDF se revisan por tamaño de página y páginas; el texto de las cartas (por ejemplo «Capt.» y
 * solo las horas por aeronave) lo revisa Darío a mano: los PDF llevan las fuentes incrustadas y el
 * proyecto no tiene una librería para extraer su texto.
 */
import { expect, test, type Page } from '@playwright/test'
import {
  AERONAVES,
  CERTIFICACION_PROPIA,
  MES_E2E,
  NOMBRE_MES_E2E,
  PRIMER_DIA_E2E,
  TRIPULANTES,
  ULTIMO_DIA_E2E,
} from './apoyo/constantes.ts'
import { resumenDelPdf, textosDelLibro } from './apoyo/documentos.ts'
import { comoRol, descargar, esperarAviso, hoyEnColombia } from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula
const A4 = { ancho: 595.3, alto: 841.9 }

const indicador = (page: Page, titulo: string) =>
  page
    .locator('dt', { hasText: new RegExp(`^${titulo}$`) })
    .locator('xpath=following-sibling::dd[1]')

test.use(comoRol('director'))
test.describe.configure({ mode: 'serial' })

test('carta de estadística del mes (PDF A4), queda en el archivo', async ({ page }) => {
  await page.goto('/direccion/aerocivil/reportes')
  await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
  await expect(
    page.getByRole('heading', { name: `Carta de estadística · ${NOMBRE_MES_E2E}` }),
  ).toBeVisible()
  await expect(page.getByLabel('Destinatario')).not.toHaveValue('')
  const archivo = `ESTADISTICA_MENSUAL_${MES_E2E}.pdf`
  const { descarga, datos } = await descargar(page, () =>
    page.getByRole('button', { name: 'Descargar carta de estadística (PDF)' }).click(),
  )
  expect(descarga.suggestedFilename()).toBe(archivo)
  const pdf = await resumenDelPdf(datos)
  expect(pdf.paginas).toBeGreaterThanOrEqual(1)
  expect(pdf.tamanos[0].ancho).toBeCloseTo(A4.ancho, 0)
  expect(pdf.tamanos[0].alto).toBeCloseTo(A4.alto, 0)
  await esperarAviso(page, `Se descargó ${archivo} y quedó en el archivo.`)
  await expect(page.getByRole('region', { name: 'Reportes archivados por mes' })).toContainText(
    archivo,
  )
})

test('certificación de horas de Ana en marzo (PDF A4), queda archivada', async ({ page }) => {
  await page.goto('/direccion/certificaciones')
  await page.getByRole('button', { name: 'Generar certificación (PDF)' }).click()
  await expect(page.getByText('Elige el piloto o copiloto.')).toBeVisible()

  await page
    .getByLabel('Piloto o copiloto')
    .selectOption({ label: `${TRIPULANTES.ana.nombre} · Piloto` })
  await page.getByLabel('Desde').fill('2031-03-01')
  await page.getByLabel('Hasta').fill('2031-03-31')
  const archivo = 'CERTIFICACION_HORAS_E2E_ANA_PILOTO_2031-03-01_2031-03-31.pdf'
  const { descarga, datos } = await descargar(page, () =>
    page.getByRole('button', { name: 'Generar certificación (PDF)' }).click(),
  )
  expect(descarga.suggestedFilename()).toBe(archivo)
  const pdf = await resumenDelPdf(datos)
  expect(pdf.paginas).toBeGreaterThanOrEqual(1)
  expect(pdf.tamanos[0].ancho).toBeCloseTo(A4.ancho, 0)
  await esperarAviso(page, `Se descargó ${archivo} y quedó en el archivo.`)
  const archivadas = page.getByRole('region', { name: 'Certificaciones archivadas por mes' })
  await expect(archivadas).toContainText(archivo)
})

test.describe('el piloto desde «Mis Datos»', () => {
  test.use(comoRol('piloto'))

  test('genera su propio certificado de horas (PDF A4) y queda archivado', async ({ page }) => {
    await page.goto('/mis-datos')
    // Solo la propia: no hay dónde elegir otro tripulante.
    await expect(page.getByLabel('Piloto o copiloto')).toHaveCount(0)
    await expect(page.getByLabel('Destinatario')).toHaveValue('A quien corresponda')
    await page.getByLabel('Desde').fill(PRIMER_DIA_E2E)
    await page.getByLabel('Hasta').fill(ULTIMO_DIA_E2E)
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Generar certificado de horas' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(CERTIFICACION_PROPIA)
    const pdf = await resumenDelPdf(datos)
    expect(pdf.tamanos[0].ancho).toBeCloseTo(A4.ancho, 0)
    expect(pdf.tamanos[0].alto).toBeCloseTo(A4.alto, 0)
    await esperarAviso(page, `Se descargó ${CERTIFICACION_PROPIA} y quedó en el archivo.`)
  })

  test('lo ve en «Mis certificados», lo descarga del archivo y no ve los ajenos', async ({
    page,
  }) => {
    await page.goto('/mis-datos')
    const mios = page.getByRole('region', { name: 'Mis certificados por mes' })
    const propio = mios.getByRole('listitem').filter({ hasText: CERTIFICACION_PROPIA })
    await expect(propio).toContainText('periodo del 01/03/2031 al 31/03/2031')
    await expect(propio).toContainText(
      `expedida el ${hoyEnColombia().split('-').reverse().join('/')}`,
    )
    await expect(propio.getByRole('button', { name: `Ver ${CERTIFICACION_PROPIA}` })).toBeVisible()
    // La de Ana la generó la Dirección en la prueba anterior: aquí no sale.
    await expect(mios).not.toContainText('CERTIFICACION_HORAS_E2E_')
    const { descarga, datos } = await descargar(page, () =>
      propio.getByRole('button', { name: `Descargar ${CERTIFICACION_PROPIA}` }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(CERTIFICACION_PROPIA)
    expect((await resumenDelPdf(datos)).paginas).toBeGreaterThanOrEqual(1)
  })
})

test('el director ve la del piloto con «Generada por el tripulante»', async ({ page }) => {
  await page.goto('/direccion/certificaciones')
  const archivadas = page.getByRole('region', { name: 'Certificaciones archivadas por mes' })
  const delPiloto = archivadas.getByRole('listitem').filter({ hasText: CERTIFICACION_PROPIA })
  await expect(delPiloto).toContainText('Generada por el tripulante')
  const deLaDireccion = archivadas
    .getByRole('listitem')
    .filter({ hasText: 'CERTIFICACION_HORAS_E2E_ANA_PILOTO' })
  await expect(deLaDireccion).not.toContainText('Generada por el tripulante')
  await expect(
    delPiloto.getByRole('button', { name: `Descargar ${CERTIFICACION_PROPIA}` }),
  ).toBeVisible()
})

test('estadísticas del mes', async ({ page }) => {
  await page.goto('/direccion/aerocivil/estadisticas')
  await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
  // V1 05:00 (vuelo 04:40), V2 01:30 (01:10) y V6 01:00 (00:50).
  await expect(indicador(page, 'Vuelos')).toHaveText('3')
  await expect(indicador(page, 'Tiempo total')).toHaveText('07:30')
  await expect(indicador(page, 'Tiempo de vuelo')).toHaveText('06:40')
  await expect(indicador(page, 'Visual')).toHaveText('04:00')
  await expect(indicador(page, 'Instrumentos')).toHaveText('01:00')
  const porAeronave = page.getByRole('table', { name: 'Estadística por aeronave' })
  await expect(porAeronave.getByRole('row').filter({ hasText: MATRICULA })).toContainText('07:30')
  const detalle = page.getByRole('table', { name: 'Detalle del mes por tripulante' })
  await expect(detalle.getByRole('row').filter({ hasText: TRIPULANTES.ana.nombre })).toContainText(
    '06:30',
  )
})

test('bases de datos: pestañas y exportar a Excel (una hoja por tabla)', async ({ page }) => {
  await page.goto('/direccion/aerocivil/bases-de-datos')
  const pestanas = page.getByRole('tablist', { name: 'Tablas' }).getByRole('tab')
  await expect(pestanas.first()).toBeVisible()
  const cuantas = await pestanas.count()
  expect(cuantas).toBeGreaterThan(3)
  const { descarga, datos } = await descargar(page, () =>
    page.getByRole('button', { name: 'Exportar a Excel' }).click(),
  )
  expect(descarga.suggestedFilename()).toBe(`bases-de-datos-${hoyEnColombia()}.xlsx`)
  const hojas = await textosDelLibro(datos)
  expect(hojas.size).toBe(cuantas)
  const todas = [...hojas.values()].flat()
  expect(todas.some((t) => t.includes(TRIPULANTES.ana.nombre))).toBe(true)
  await esperarAviso(page, `Se descargó bases-de-datos-${hoyEnColombia()}.xlsx.`)
})
