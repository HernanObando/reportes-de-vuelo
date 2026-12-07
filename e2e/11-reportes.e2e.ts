/**
 * Reportes Aerocivil de marzo de 2031 (director): vista previa del mes, los libros de Excel
 * (control, horas, programación cumplida y programada) y los tres PDF, que quedan en el archivo.
 * Se revisa tamaño, hojas o páginas y textos clave; que se vean como las plantillas lo revisa Darío
 * a mano (docs/pruebas/PRUEBA-MANUAL-COMPLETA.md).
 */
import { expect, test, type Page } from '@playwright/test'
import { AERONAVES, MES_E2E, NOMBRE_MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { resumenDelPdf, textosDelLibro } from './apoyo/documentos.ts'
import { comoRol, descargar, esperarAviso } from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula

async function abrirMes(page: Page) {
  await page.goto('/direccion/aerocivil/reportes')
  await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
  await expect(page.getByRole('heading', { name: `Vuelos de ${NOMBRE_MES_E2E}` })).toBeVisible()
}

const contiene = (textos: string[] | undefined, buscado: string) =>
  (textos ?? []).some((t) => t.includes(buscado))

test.use(comoRol('director'))
test.describe.configure({ mode: 'serial' })

test('vista previa del mes: vuelos, horas por piloto y programación cumplida', async ({ page }) => {
  await abrirMes(page)
  const vuelos = page.getByRole('table', { name: 'Tabla de vuelos del mes' })
  await expect(vuelos.getByRole('row')).toHaveCount(4) // encabezado + V1, V2 y V6
  await expect(vuelos).toContainText(MATRICULA)
  await expect(vuelos).toContainText('QQED')
  const horas = page.getByRole('table', { name: 'Tabla de horas por piloto' })
  await expect(horas).toContainText(TRIPULANTES.ana.nombre)
  await expect(horas).toContainText('06:30')
  await expect(page.getByRole('table', { name: 'Tabla de programación cumplida' })).toBeVisible()
})

test('Excel: control de vuelos', async ({ page }) => {
  await abrirMes(page)
  const { descarga, datos } = await descargar(page, () =>
    page.getByRole('button', { name: 'Descargar control de vuelos', exact: true }).click(),
  )
  expect(descarga.suggestedFilename()).toBe(`CONTROL_VUELOS_${MES_E2E}.xlsx`)
  expect(datos.length).toBeGreaterThan(10_000)
  const hojas = await textosDelLibro(datos)
  // La app nombra la hoja «modelo matrícula» («E2E-B200 HKE2E1»).
  const hoja = [...hojas.keys()].find((n) => n.endsWith(` ${MATRICULA}`))
  expect(hoja, `hoja de ${MATRICULA} en ${[...hojas.keys()].join(', ')}`).toBeTruthy()
  const textos = hojas.get(hoja as string)
  expect(contiene(textos, 'QQEA')).toBe(true)
  expect(contiene(textos, 'QQED')).toBe(true)
  expect(contiene(textos, TRIPULANTES.ana.nombre)).toBe(true)
  expect(contiene(textos, 'PRUEBA Piloto')).toBe(true)
  await esperarAviso(page, `Se descargó CONTROL_VUELOS_${MES_E2E}.xlsx.`)
})

test('Excel: horas de pilotos', async ({ page }) => {
  await abrirMes(page)
  const { descarga, datos } = await descargar(page, () =>
    page.getByRole('button', { name: 'Descargar horas de pilotos', exact: true }).click(),
  )
  expect(descarga.suggestedFilename()).toBe(
    `HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_${MES_E2E}.xlsx`,
  )
  const hojas = await textosDelLibro(datos)
  const marzo = [...hojas.keys()].find((n) => n.toUpperCase().startsWith('MARZO'))
  expect(marzo, `hoja de marzo en ${[...hojas.keys()].join(', ')}`).toBeTruthy()
  expect(contiene(hojas.get(marzo as string), TRIPULANTES.ana.nombre)).toBe(true)
})

test('Excel: programación cumplida y programada', async ({ page }) => {
  await abrirMes(page)
  for (const [boton, archivo] of [
    ['Descargar programación cumplida', `PROGRAMACION_PILOTOS_CUMPLIDA_${MES_E2E}.xlsx`],
    ['Descargar programación programada', `PROGRAMACION_PILOTOS_${MES_E2E}.xlsx`],
  ] as const) {
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: boton, exact: true }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(archivo)
    const hojas = await textosDelLibro(datos)
    expect(hojas.size).toBeGreaterThanOrEqual(12) // el libro del año: una hoja por mes
    // En estos libros la hoja del mes es «MAR», y «MAR (2)», «MAR (3)»… si hay más de 5 pilotos.
    const marzo = [...hojas.keys()].filter((n) => /^MAR( \(\d+\))?$/i.test(n.trim()))
    expect(marzo.length, `hojas de marzo en ${[...hojas.keys()].join(', ')}`).toBeGreaterThan(0)
    expect(marzo.some((n) => contiene(hojas.get(n), TRIPULANTES.ana.nombre))).toBe(true)
  }
})

test('PDF: control (A3 horizontal), horas y cumplida (carta horizontal); quedan en el archivo', async ({
  page,
}) => {
  await abrirMes(page)
  const casos = [
    ['control de vuelos', `CONTROL_VUELOS_${MES_E2E}.pdf`, 1190.55, 841.89],
    ['horas de pilotos', `HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_${MES_E2E}.pdf`, 792, 612],
    ['programación cumplida', `PROGRAMACION_PILOTOS_CUMPLIDA_${MES_E2E}.pdf`, 792, 612],
  ] as const
  for (const [libro, archivo, ancho, alto] of casos) {
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: `Descargar ${libro} en PDF` }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(archivo)
    expect(datos.subarray(0, 5).toString()).toBe('%PDF-')
    const pdf = await resumenDelPdf(datos)
    expect(pdf.paginas).toBeGreaterThanOrEqual(1)
    for (const t of pdf.tamanos) {
      expect(t.ancho).toBeCloseTo(ancho, 0)
      expect(t.alto).toBeCloseTo(alto, 0)
    }
    await esperarAviso(page, `Se descargó ${archivo} y quedó en el archivo.`)
  }

  const archivo = page.getByRole('region', { name: 'Reportes archivados por mes' })
  for (const [, nombre] of casos) await expect(archivo).toContainText(nombre)
  await expect(
    archivo.getByRole('button', { name: `Descargar CONTROL_VUELOS_${MES_E2E}.pdf` }),
  ).toBeVisible()
})
