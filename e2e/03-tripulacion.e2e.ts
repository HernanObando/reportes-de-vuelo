/**
 * Tablero de operaciones (Dirección): crear tripulante, licencias, certificados con alertas verde,
 * ámbar y rojo, adjuntar y quitar un PDF, desactivar y eliminar. El piloto ve su ficha sin editar.
 */
import { expect, type Page } from '@playwright/test'
import { sumarMeses } from '@/domain/vencimientos'
import {
  comoRol,
  dialogo,
  esperarAviso,
  fechaCorta,
  hoyEnColombia,
  pdfDePrueba,
  test,
} from './apoyo/pruebas.ts'

const NOMBRE = 'E2E-Tablero Uno'
const hoy = hoyEnColombia()

/** Suma días a "AAAA-MM-DD". */
function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

// Médico de hoy con 12 meses: vence en un año (verde).
const fechaMedico = hoy
// CRM (24 meses): que venza a 1 mes y 9 días de hoy → ámbar (entre 1 y 2 meses).
const venceCrm = sumarDias(sumarMeses(hoy, 1), 9)
const fechaCrm = sumarMeses(venceCrm, -24)
// Ditching (24 meses) de hace 3 años: vencido (rojo).
const fechaDitching = sumarMeses(hoy, -36)

test.describe.configure({ mode: 'serial' })

test.describe('director en el tablero', () => {
  test.use(comoRol('director'))

  async function abrirFicha(page: Page) {
    await page.goto('/direccion')
    await page
      .getByRole('table', { name: 'Tripulantes' })
      .getByRole('link', { name: NOMBRE })
      .click()
    await expect(page.getByRole('heading', { name: NOMBRE, level: 2 })).toBeVisible()
  }

  test('crear un tripulante', async ({ page }) => {
    await page.goto('/direccion')
    await expect(page.getByRole('heading', { name: 'Tablero de operaciones' })).toBeVisible()
    await page.getByRole('link', { name: '+ Nuevo tripulante' }).click()
    // Sin nombre no deja crear.
    await page.getByRole('button', { name: 'Crear tripulante' }).click()
    await expect(page.getByText('Escribe el nombre completo.')).toBeVisible()

    await page.getByLabel('Nombre completo').fill(NOMBRE)
    await page.getByLabel('Cargo').selectOption({ label: 'Piloto' })
    await page.getByLabel('Documento de identidad').fill('9900000001')
    await page.getByLabel('Fecha de vinculación').fill('2024-02-01')
    await page.getByRole('button', { name: 'Crear tripulante' }).click()
    await esperarAviso(page, 'Tripulante creado.')
    await expect(page.getByRole('heading', { name: NOMBRE, level: 2 })).toBeVisible()
  })

  test('licencias: agregar, editar y eliminar', async ({ page }) => {
    await abrirFicha(page)
    await page.getByRole('button', { name: '+ Agregar licencia' }).click()
    const d = dialogo(page, 'Agregar licencia')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d.getByText('Escribe el tipo o el número de la licencia.')).toBeVisible()
    await d.getByLabel('Tipo de licencia').fill('PCA')
    await d.getByLabel('Número').fill('E2E-777')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Licencia agregada.')
    await expect(page.getByText('PCA · E2E-777')).toBeVisible()

    await page.getByRole('button', { name: 'Editar licencia PCA · E2E-777' }).click()
    const e = dialogo(page, 'Editar licencia')
    await e.getByLabel('Tipo de licencia').fill('PTL')
    await e.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Licencia actualizada.')
    await expect(page.getByText('PTL · E2E-777')).toBeVisible()

    await page.getByRole('button', { name: 'Eliminar licencia PTL · E2E-777' }).click()
    await dialogo(page, 'Eliminar licencia').getByRole('button', { name: 'Eliminar' }).click()
    await esperarAviso(page, 'Licencia eliminada.')
    await expect(page.getByText('PTL · E2E-777')).toHaveCount(0)
  })

  test('certificados: verde, ámbar y rojo', async ({ page }) => {
    await abrirFicha(page)

    await page.getByRole('button', { name: 'Agregar: Certificado médico' }).click()
    let d = dialogo(page, 'Agregar: Certificado médico')
    await d.getByLabel('Fecha de expedición').fill(fechaMedico)
    await expect(d.getByLabel('Vigencia')).toHaveValue('12')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Ítem agregado.')

    await page.getByRole('button', { name: 'Agregar: Curso CRM' }).click()
    d = dialogo(page, 'Agregar: Curso CRM')
    await d.getByLabel(/^Fecha/).fill(fechaCrm)
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Ítem agregado.')

    await page.getByRole('button', { name: 'Agregar: Curso Ditching' }).click()
    d = dialogo(page, 'Agregar: Curso Ditching')
    await d.getByLabel(/^Fecha/).fill(fechaDitching)
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Ítem agregado.')

    const certificados = page.getByRole('region', { name: 'Certificados y cursos' })
    const medico = certificados.locator('[data-nivel]').filter({
      hasText: `Venc. ${fechaCorta(sumarMeses(fechaMedico, 12))}`,
    })
    await expect(medico).toHaveAttribute('data-nivel', 'verde')
    const crm = certificados
      .locator('[data-nivel]')
      .filter({ hasText: `Venc. ${fechaCorta(venceCrm)}` })
    await expect(crm).toHaveAttribute('data-nivel', 'ambar')
    await expect(crm).toContainText('vence en 2 meses o menos')
    const ditching = certificados
      .locator('[data-nivel]')
      .filter({ hasText: `Venc. ${fechaCorta(sumarMeses(fechaDitching, 24))}` })
    await expect(ditching).toHaveAttribute('data-nivel', 'rojo')
    await expect(ditching).toContainText('vencido')

    // Alertas de la ficha: ámbar y rojo (el verde no es alerta).
    await expect(page.getByRole('heading', { name: 'Alertas de vencimiento (2)' })).toBeVisible()

    // En el tablero: «1 en rojo» y «1 en ámbar» en su fila.
    await page.goto('/direccion')
    const fila = page
      .getByRole('table', { name: 'Tripulantes' })
      .getByRole('row', { name: new RegExp(NOMBRE) })
    await expect(fila.locator('[data-nivel="rojo"]')).toHaveText(/1 en rojo/)
    await expect(fila.locator('[data-nivel="ambar"]')).toHaveText(/1 en ámbar/)
    const alertas = page.getByRole('table', { name: 'Alertas de vencimiento' })
    await expect(
      alertas.getByRole('row', { name: new RegExp(`${NOMBRE}.*Curso Ditching`) }),
    ).toBeVisible()
  })

  test('adjuntar un PDF al certificado médico, verlo en la lista y quitarlo', async ({ page }) => {
    await abrirFicha(page)
    const nombreItem = `Certificado médico del ${fechaCorta(fechaMedico)}`
    await page
      .getByLabel(`Adjuntar soporte: ${nombreItem}`)
      .setInputFiles(await pdfDePrueba('e2e-certificado-medico.pdf'))
    await esperarAviso(page, 'Se adjuntó «e2e-certificado-medico.pdf».')
    const lista = page.getByRole('list', { name: `Soportes de ${nombreItem}` })
    await expect(lista.getByText('e2e-certificado-medico.pdf')).toBeVisible()
    await expect(
      lista.getByRole('button', { name: 'Descargar e2e-certificado-medico.pdf' }),
    ).toBeVisible()

    await lista.getByRole('button', { name: 'Quitar e2e-certificado-medico.pdf' }).click()
    await dialogo(page, 'Quitar archivo').getByRole('button', { name: 'Quitar' }).click()
    await esperarAviso(page, 'Se quitó «e2e-certificado-medico.pdf».')
    await expect(page.getByText('e2e-certificado-medico.pdf')).toHaveCount(0)
  })

  test('un archivo que no es PDF, JPG ni PNG se rechaza', async ({ page }) => {
    await abrirFicha(page)
    const nombreItem = `Certificado médico del ${fechaCorta(fechaMedico)}`
    await page.getByLabel(`Adjuntar soporte: ${nombreItem}`).setInputFiles({
      name: 'e2e-notas.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('no es un PDF'),
    })
    await esperarAviso(page, /e2e-notas\.txt/)
    await expect(page.getByRole('list', { name: `Soportes de ${nombreItem}` })).toHaveCount(0)
  })

  test('desactivar: queda «Inactivo» y no genera alertas', async ({ page }) => {
    await abrirFicha(page)
    await page.getByLabel('Activo').uncheck()
    await page.getByRole('button', { name: 'Guardar datos' }).click()
    await esperarAviso(page, 'Datos guardados.')
    await expect(
      page.locator('header [data-nivel="neutro"]').filter({ hasText: 'Inactivo' }),
    ).toBeVisible()

    await page.goto('/direccion')
    const fila = page
      .getByRole('table', { name: 'Tripulantes' })
      .getByRole('row', { name: new RegExp(NOMBRE) })
    await expect(fila.getByText('Inactivo')).toBeVisible()
    await expect(fila.locator('[data-nivel="rojo"], [data-nivel="ambar"]')).toHaveCount(0)
    await expect(
      page.getByRole('table', { name: 'Alertas de vencimiento' }).getByText(NOMBRE),
    ).toHaveCount(0)
  })

  test('eliminar el tripulante', async ({ page }) => {
    await abrirFicha(page)
    await page.getByRole('button', { name: 'Eliminar tripulante' }).click()
    const d = dialogo(page, 'Eliminar tripulante')
    await expect(d).toContainText(`¿Eliminar a ${NOMBRE}?`)
    await d.getByRole('button', { name: 'Eliminar' }).click()
    await esperarAviso(page, `Se eliminó a ${NOMBRE}.`)
    await expect(page.getByRole('heading', { name: 'Tablero de operaciones' })).toBeVisible()
    await expect(page.getByRole('link', { name: NOMBRE })).toHaveCount(0)
  })

  test('filtro por cargo', async ({ page }) => {
    await page.goto('/direccion')
    const filtros = page.getByRole('group', { name: 'Filtrar por cargo' })
    await filtros.getByRole('button', { name: /^Operadores/ }).click()
    const tabla = page.getByRole('table', { name: 'Tripulantes' })
    await expect(tabla.getByRole('link', { name: 'E2E-Olga Operadora' })).toBeVisible()
    await expect(tabla.getByRole('link', { name: 'E2E-Ana Piloto' })).toHaveCount(0)
  })
})

test.describe('piloto en «Mis Datos»', () => {
  test.use(comoRol('piloto'))

  test('ve su ficha en solo lectura', async ({ page }) => {
    // La dirección anterior redirige a la nueva.
    await page.goto('/mi-ficha')
    await expect(page).toHaveURL(/\/mis-datos$/)
    await expect(page.getByRole('heading', { name: 'Mis Datos', level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'PRUEBA Piloto', level: 2 })).toBeVisible()
    await expect(page.getByRole('button', { name: '+ Agregar licencia' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Agregar:/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Eliminar tripulante' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Guardar datos' })).toHaveCount(0)
  })
})
