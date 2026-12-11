/**
 * Retención de documentos (Fase 9.2d, ADR-0018). NECESITA la migración
 * 20261210120000_archivo_de_documentos.sql aplicada (la prueba Duvan en el entorno de prueba).
 *
 * Datos: dos vuelos de HKE2E1 con un PDF cada uno, en marzo y abril de 2020, que crea esta prueba
 * por la API como admin (antes comprueba que esos meses no tienen documentos para archivar). El de
 * marzo se archiva (copia ZIP y «Eliminar de la app»); el de abril se aplaza («Mantener por ahora»).
 * La limpieza borra los vuelos con HKE2E1 y los aplazamientos de esos dos meses. El paquete
 * registrado queda en la base (no se puede borrar): ver docs/pruebas/PLAN-DE-DATOS-E2E.md.
 */
import { expect, type Page } from '@playwright/test'
import JSZip from 'jszip'
import {
  conectarComoAdmin,
  desconectar,
  prepararRetencion,
  type DatosDeRetencion,
} from './apoyo/baseDeDatos.ts'
import { AERONAVES, RETENCION } from './apoyo/constantes.ts'
import { leerEntorno } from './apoyo/entorno.ts'
import {
  comoRol,
  descargar,
  dialogo,
  esperarAviso,
  fechaCorta,
  hoyEnColombia,
  pdfDePrueba,
  test,
} from './apoyo/pruebas.ts'

const MARZO = 'Documentos de marzo de 2020 cumplieron 12 meses: 1 archivo'
const ABRIL = 'Documentos de abril de 2020 cumplieron 12 meses: 1 archivo'

/** El mes de la alerta (puede haber otros meses de datos reales en la misma lista). */
const mesDeLaAlerta = (page: Page, texto: string) =>
  page
    .getByRole('list', { name: 'Documentos para archivar' })
    .getByRole('listitem')
    .filter({ hasText: texto })

/** "2026-12-10" → "01/01/2027": el día 1 del mes siguiente. */
function primerDiaDelMesSiguiente(hoy: string): string {
  const anio = Number(hoy.slice(0, 4))
  const mes = Number(hoy.slice(5, 7))
  const [a, m] = mes === 12 ? [anio + 1, 1] : [anio, mes + 1]
  return `01/${String(m).padStart(2, '0')}/${a}`
}

let datos: DatosDeRetencion

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  const c = await conectarComoAdmin(leerEntorno())
  try {
    const { buffer } = await pdfDePrueba(RETENCION.archivar.archivo)
    datos = await prepararRetencion(c, buffer)
  } finally {
    await desconectar(c)
  }
})

test.describe('director', () => {
  test.use(comoRol('director'))

  test('no ve la alerta de retención ni en el tablero ni en Documentos', async ({ page }) => {
    await page.goto('/direccion')
    await expect(page.getByRole('region', { name: 'Alertas de horas' })).toBeVisible()
    await page.goto('/direccion/documentos')
    await expect(page.getByRole('table', { name: 'Documentos subidos' })).toBeVisible()
    await expect(page.getByText(/cumplieron 12 meses/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Eliminar de la app' })).toHaveCount(0)
  })
})

test.describe('admin', () => {
  test.use(comoRol('admin'))

  test('Documentos muestra los meses vencidos; «Eliminar» espera la copia', async ({ page }) => {
    await page.goto('/direccion/documentos')
    const marzo = mesDeLaAlerta(page, MARZO)
    await expect(marzo).toBeVisible({ timeout: 60_000 })
    await expect(marzo.getByRole('button', { name: 'Descargar copia' })).toBeEnabled()
    await expect(marzo.getByRole('button', { name: 'Eliminar de la app' })).toBeDisabled()
    await expect(mesDeLaAlerta(page, ABRIL)).toBeVisible()
  })

  test('«Mantener por ahora» oculta abril hasta el mes siguiente (guardado en la base)', async ({
    page,
  }) => {
    await page.goto('/direccion/documentos')
    const abril = mesDeLaAlerta(page, ABRIL)
    await abril.getByRole('button', { name: 'Mantener por ahora' }).click()
    await esperarAviso(
      page,
      `La alerta de abril de 2020 volverá a aparecer el ${primerDiaDelMesSiguiente(hoyEnColombia())}.`,
    )
    await expect(abril).toHaveCount(0)
    // Otra visita (otra lectura de la base): sigue oculta; marzo sigue visible.
    await page.reload()
    await expect(mesDeLaAlerta(page, MARZO)).toBeVisible({ timeout: 60_000 })
    await expect(mesDeLaAlerta(page, ABRIL)).toHaveCount(0)
  })

  test('en el tablero: «Descargar copia» baja el ZIP por carpetas y habilita «Eliminar de la app»', async ({
    page,
  }) => {
    await page.goto('/direccion')
    const marzo = mesDeLaAlerta(page, MARZO)
    await expect(marzo).toBeVisible({ timeout: 60_000 })
    const { descarga, datos: zip } = await descargar(page, () =>
      marzo.getByRole('button', { name: 'Descargar copia' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe('documentos-2020-03.zip')
    const contenido = await JSZip.loadAsync(zip)
    const ruta = `vuelos/${RETENCION.archivar.fecha}/${AERONAVES.principal.matricula}/${RETENCION.archivar.archivo}`
    expect(Object.keys(contenido.files).filter((n) => !contenido.files[n].dir)).toEqual([ruta])
    const pdf = await contenido.file(ruta)?.async('uint8array')
    expect(
      Buffer.from(pdf ?? [])
        .subarray(0, 5)
        .toString('latin1'),
    ).toBe('%PDF-')
    await esperarAviso(page, 'Copia descargada: documentos-2020-03.zip.')

    await expect(marzo.getByText(/^Copia descargada el \d\d\/\d\d\/\d{4}/)).toBeVisible()
    await expect(marzo.getByRole('button', { name: 'Eliminar de la app' })).toBeEnabled()
  })

  test('«Eliminar de la app» confirma, archiva y deja la constancia en el vuelo', async ({
    page,
  }) => {
    await page.goto('/direccion')
    const marzo = mesDeLaAlerta(page, MARZO)
    await marzo.getByRole('button', { name: 'Eliminar de la app' }).click()
    const confirmar = dialogo(page, 'Eliminar documentos de la app')
    await expect(confirmar).toContainText(
      'Se eliminarán 1 documento de la app. Asegúrate de haber guardado la copia.',
    )
    await confirmar.getByRole('button', { name: 'Eliminar de la app' }).click()
    await esperarAviso(page, 'Se eliminaron 1 documento(s) de marzo de 2020 de la app.')
    await expect(marzo).toHaveCount(0)

    await page.goto(`/historial/${datos.vueloArchivar}`)
    await expect(page.getByRole('list', { name: 'Documentos archivados del vuelo' })).toContainText(
      `${RETENCION.archivar.archivo}Documento archivado fuera de la app (paquete documentos-2020-03.zip, ${fechaCorta(hoyEnColombia())})`,
    )
    await expect(page.getByRole('list', { name: 'Documentos del vuelo' })).toHaveCount(0)

    // El vuelo de abril conserva su documento.
    await page.goto(`/historial/${datos.vueloPosponer}`)
    await expect(page.getByRole('list', { name: 'Documentos del vuelo' })).toContainText(
      RETENCION.posponer.archivo,
    )
  })
})
