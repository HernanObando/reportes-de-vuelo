/**
 * Ayudas comunes de las pruebas E2E: sesión por rol, avisos (toasts), archivos PDF de prueba,
 * descargas y fechas de «hoy» en Colombia.
 */
import { expect, type Download, type Locator, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { archivoDeSesion } from './sesiones.ts'
import type { Rol } from './entorno.ts'

/** Opción `use` para que un grupo de pruebas corra con la sesión guardada de ese rol. */
export const comoRol = (rol: Rol) => ({ storageState: archivoDeSesion(rol) })

/** Aviso breve (toast) con ese texto. Los de error tienen role="alert"; los demás, "status". */
export function aviso(page: Page, texto: string | RegExp): Locator {
  return page
    .locator('[aria-live="polite"] > [role="status"], [aria-live="polite"] > [role="alert"]')
    .filter({ hasText: texto })
}

export async function esperarAviso(page: Page, texto: string | RegExp): Promise<void> {
  await expect(aviso(page, texto).first()).toBeVisible()
}

/** Diálogo modal abierto con ese título. */
export function dialogo(page: Page, titulo: string | RegExp): Locator {
  return page.getByRole('dialog', { name: titulo })
}

/** Un PDF de una página, válido, para adjuntar (lo genera pdf-lib en memoria). */
export async function pdfDePrueba(
  nombre: string,
): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const doc = await PDFDocument.create()
  doc.setTitle(`Documento de prueba E2E ${nombre}`)
  doc.addPage([300, 200])
  return { name: nombre, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}

/** Hace clic y espera la descarga; devuelve la descarga y sus bytes. */
export async function descargar(
  page: Page,
  accion: () => Promise<void>,
): Promise<{ descarga: Download; datos: Buffer }> {
  const [descarga] = await Promise.all([page.waitForEvent('download'), accion()])
  const flujo = await descarga.createReadStream()
  const trozos: Buffer[] = []
  for await (const trozo of flujo) trozos.push(trozo as Buffer)
  return { descarga, datos: Buffer.concat(trozos) }
}

/** Fecha de hoy en Colombia, "AAAA-MM-DD" (la app usa la misma zona). */
export function hoyEnColombia(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** "2031-03-02" → "02/03/2031", como muestra la app. */
export const fechaCorta = (fecha: string) =>
  `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`

/** Celda de la programación de un tripulante en un día (botón o casilla de solo lectura). */
export function casilla(contenedor: Page | Locator, nombre: string, dia: number): Locator {
  return contenedor.getByLabel(new RegExp(`^${escapar(nombre)}, día ${dia}:`))
}

/** Las dos partes de un campo de tiempo [HH] : [MM]. */
export function partesDeTiempo(contenedor: Page | Locator, etiqueta: string) {
  return {
    horas: contenedor.getByLabel(`${etiqueta}, horas`, { exact: true }),
    minutos: contenedor.getByLabel(`${etiqueta}, minutos`, { exact: true }),
  }
}

/** Pone un tiempo completo de una vez («13:00», o «0800» en una hora del día). */
export async function llenarTiempo(contenedor: Page | Locator, etiqueta: string, texto: string) {
  await partesDeTiempo(contenedor, etiqueta).horas.fill(texto)
}

/** Comprueba lo que muestra el campo («HH:MM», o «» si está vacío). */
export async function esperarTiempo(
  contenedor: Page | Locator,
  etiqueta: string,
  esperado: string,
) {
  const [h = '', m = ''] = esperado.split(':')
  const { horas, minutos } = partesDeTiempo(contenedor, etiqueta)
  await expect(horas).toHaveValue(h)
  await expect(minutos).toHaveValue(m)
}

export const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
