/**
 * Mantenimiento: el admin crea una aeronave (horas en H:MM y «Faltan para el próximo servicio»),
 * la edita, registra un servicio con documento (el contador vuelve a cero), hace un ajuste manual,
 * filtra por tipo y la elimina. El director edita pero no crea ni elimina; el piloto solo consulta.
 */
import { expect, test, type Page } from '@playwright/test'
import {
  comoRol,
  dialogo,
  esperarAviso,
  fechaCorta,
  hoyEnColombia,
  pdfDePrueba,
} from './apoyo/pruebas.ts'

const MATRICULA = 'HKE2E3'
const hoy = hoyEnColombia()

const flota = (page: Page) => page.getByRole('table', { name: 'Flota' })
const filaDe = (page: Page, matricula: string) =>
  flota(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: matricula, exact: true }) })

test.describe.configure({ mode: 'serial' })

test.describe('admin', () => {
  test.use(comoRol('admin'))

  test('crear aeronave: H:MM, «Faltan» calculado y validaciones', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: '+ Nueva aeronave' }).click()
    const d = dialogo(page, 'Nueva aeronave')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d.getByText('Escribe la matrícula.')).toBeVisible()
    await expect(d.getByText('Elige cada cuántas horas es el servicio.')).toBeVisible()

    await d.getByLabel('Matrícula').fill(MATRICULA)
    await d.getByLabel('Modelo').fill('E2E-C172')
    await d.getByLabel('Servicio cada').selectOption({ label: '50 h' })
    await d.getByLabel('Horas iniciales (H:MM)').fill('1250:75')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(
      d.getByText('Escribe las horas en formato H:MM (ej. 1250:30).').first(),
    ).toBeVisible()

    await d.getByLabel('Horas iniciales (H:MM)').fill('1250:30')
    await d.getByLabel('Horas al último servicio (H:MM)').fill('1220:30')
    // 1250:30 − 1220:30 = 30:00 desde el servicio → faltan 20:00 de 50 h.
    await expect(d.getByLabel('Faltan para el próximo servicio (H:MM)')).toHaveValue('20:00')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeronave agregada.')

    const fila = filaDe(page, MATRICULA)
    await expect(fila).toContainText('E2E-C172')
    await expect(fila).toContainText('50 h')
    await expect(fila).toContainText('1250:30')
    await expect(fila).toContainText('30:00')
    await expect(fila.locator('[data-nivel]')).toHaveAttribute('data-nivel', 'verde')
    await expect(fila.locator('[data-nivel]')).toHaveText(/Al día · faltan 20:00/)
  })

  test('matrícula repetida: no deja guardar', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: '+ Nueva aeronave' }).click()
    const d = dialogo(page, 'Nueva aeronave')
    await d.getByLabel('Matrícula').fill(MATRICULA)
    await d.getByLabel('Servicio cada').selectOption({ label: '100 h' })
    await d.getByLabel('Horas iniciales (H:MM)').fill('10:00')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d.getByRole('alert')).toContainText(
      `Ya existe una aeronave con la matrícula ${MATRICULA}.`,
    )
    await d.getByRole('button', { name: 'Cancelar' }).click()
  })

  test('editar «Faltan» sin servicios cambia la base (estado ámbar)', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: `Editar ${MATRICULA}` }).click()
    const d = dialogo(page, `Editar aeronave ${MATRICULA}`)
    await expect(d.getByLabel('Faltan para el próximo servicio (H:MM)')).toHaveValue('20:00')
    await d.getByLabel('Faltan para el próximo servicio (H:MM)').fill('4:00')
    // Base = 1250:30 − (50:00 − 4:00) = 1204:30.
    await expect(d.getByLabel('Horas al último servicio (H:MM)')).toHaveValue('1204:30')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeronave actualizada.')
    const estado = filaDe(page, MATRICULA).locator('[data-nivel]')
    await expect(estado).toHaveAttribute('data-nivel', 'ambar')
    await expect(estado).toHaveText(/Servicio próximo · faltan 4:00/)
  })

  test('registrar un servicio con documento: el contador vuelve a cero', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('link', { name: `Servicios de ${MATRICULA}` }).click()
    await expect(page.getByRole('heading', { name: `Servicios · ${MATRICULA}` })).toBeVisible()
    await page.getByRole('button', { name: 'Registrar servicio realizado' }).first().click()
    const d = dialogo(page, `Registrar servicio · ${MATRICULA}`)
    await expect(d.getByLabel('Fecha del servicio')).toHaveValue(hoy)
    await expect(d.getByLabel('Horas de la aeronave (H:MM)')).toHaveValue('1250:30')
    await d.getByLabel('Descripción / notas').fill('E2E servicio de 50 horas')
    await d
      .getByLabel('Documentos del servicio')
      .setInputFiles(await pdfDePrueba('e2e-orden-servicio.pdf'))
    await expect(d.getByRole('list', { name: 'Archivos para adjuntar' })).toContainText(
      'e2e-orden-servicio.pdf',
    )
    await d.getByRole('button', { name: 'Confirmar servicio' }).click()
    await esperarAviso(page, `Servicio registrado en ${MATRICULA} con 1 documento(s).`)

    const resumen = page.getByRole('region', { name: 'Estado de mantenimiento' })
    await expect(resumen).toContainText('Desde el último servicio 0:00')
    await expect(resumen.locator('[data-nivel]')).toHaveText(/Al día · faltan 50:00/)
    const tabla = page.getByRole('table', { name: 'Servicios realizados' })
    await expect(tabla).toContainText(fechaCorta(hoy))
    await expect(tabla).toContainText('E2E servicio de 50 horas')
    await expect(
      tabla.getByRole('list', { name: `Documentos del ${fechaCorta(hoy)}` }),
    ).toContainText('e2e-orden-servicio.pdf')
  })

  test('ajuste manual de «Faltan» con servicios: queda en el historial y se filtra por tipo', async ({
    page,
  }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: `Editar ${MATRICULA}` }).click()
    const d = dialogo(page, `Editar aeronave ${MATRICULA}`)
    await expect(d.getByLabel('Horas al último servicio (H:MM)')).toHaveAttribute('readonly', '')
    await expect(d.getByLabel('Faltan para el próximo servicio (H:MM)')).toHaveValue('50:00')
    await d.getByLabel('Faltan para el próximo servicio (H:MM)').fill('30:00')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeronave actualizada.')
    await expect(filaDe(page, MATRICULA).locator('[data-nivel]')).toHaveText(/faltan 30:00/)

    await page.getByRole('link', { name: `Servicios de ${MATRICULA}` }).click()
    const tabla = page.getByRole('table', { name: 'Servicios realizados' })
    await expect(tabla.getByRole('row')).toHaveCount(3) // encabezado + servicio + ajuste
    await expect(tabla).toContainText('Ajuste manual')

    await page.getByLabel('Mostrar').selectOption({ label: 'Ajustes manuales' })
    await expect(tabla.getByRole('row')).toHaveCount(2)
    await expect(tabla).toContainText('Ajuste manual')
    await expect(tabla).not.toContainText('E2E servicio de 50 horas')

    await page.getByLabel('Mostrar').selectOption({ label: 'Servicios' })
    await expect(tabla.getByRole('row')).toHaveCount(2)
    await expect(tabla).toContainText('E2E servicio de 50 horas')

    await page.getByLabel('Mostrar').selectOption({ label: 'Todos' })
    await expect(tabla.getByRole('row')).toHaveCount(3)
  })
})

test.describe('director', () => {
  test.use(comoRol('director'))

  test('edita, pero no crea ni elimina aeronaves', async ({ page }) => {
    await page.goto('/mantenimiento')
    await expect(filaDe(page, MATRICULA)).toBeVisible()
    await expect(page.getByRole('button', { name: '+ Nueva aeronave' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: `Editar ${MATRICULA}` })).toBeVisible()
    await expect(page.getByRole('button', { name: `Eliminar ${MATRICULA}` })).toHaveCount(0)
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('consulta en solo lectura y no ve los documentos de los servicios', async ({ page }) => {
    await page.goto('/mantenimiento')
    await expect(page.getByText('Consulta en solo lectura.', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: `Editar ${MATRICULA}` })).toHaveCount(0)
    await page.getByRole('link', { name: `Servicios de ${MATRICULA}` }).click()
    await expect(page.getByRole('button', { name: 'Registrar servicio realizado' })).toHaveCount(0)
    await expect(page.getByRole('table', { name: 'Servicios realizados' })).toContainText(
      'Solo director y administrador',
    )
  })
})

test.describe('admin elimina', () => {
  test.use(comoRol('admin'))

  test('eliminar la aeronave (con su historial de servicios)', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: `Eliminar ${MATRICULA}` }).click()
    await dialogo(page, 'Eliminar aeronave').getByRole('button', { name: 'Eliminar' }).click()
    await esperarAviso(page, `Se eliminó la aeronave ${MATRICULA}.`)
    await expect(filaDe(page, MATRICULA)).toHaveCount(0)
  })
})
