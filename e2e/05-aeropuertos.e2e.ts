/**
 * Aeropuertos (Dirección): crear, validar, desactivar, activar y eliminar. La creación automática al
 * registrar un vuelo con un código nuevo se prueba en 07-vuelos.
 */
import { expect, type Page } from '@playwright/test'
import { AEROPUERTOS } from './apoyo/constantes.ts'
import { comoRol, dialogo, esperarAviso, test } from './apoyo/pruebas.ts'

const { c: nuevo, a: existente } = AEROPUERTOS

const filaDe = (page: Page, codigo: string) =>
  page
    .getByRole('table', { name: 'Aeropuertos' })
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: codigo, exact: true }) })

test.describe.configure({ mode: 'serial' })

test.describe('director', () => {
  test.use(comoRol('director'))

  test('crear un aeropuerto con validaciones', async ({ page }) => {
    await page.goto('/direccion/aeropuertos')
    await page.getByRole('button', { name: '+ Nuevo aeropuerto' }).click()
    const d = dialogo(page, 'Nuevo aeropuerto')
    await d.getByLabel('Código OACI').fill('QQ1')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d.getByText('El código OACI son 4 letras (A-Z), por ejemplo SKBO.')).toBeVisible()
    await expect(d.getByText('Escribe el nombre y la ciudad del aeropuerto.')).toBeVisible()

    await d.getByLabel('Código OACI').fill(nuevo.codigo.toLowerCase())
    await d.getByLabel('Descripción').fill(nuevo.descripcion)
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeropuerto agregado.')
    await expect(filaDe(page, nuevo.codigo)).toContainText(nuevo.descripcion)
  })

  test('código repetido: no deja guardar', async ({ page }) => {
    await page.goto('/direccion/aeropuertos')
    await page.getByRole('button', { name: '+ Nuevo aeropuerto' }).click()
    const d = dialogo(page, 'Nuevo aeropuerto')
    await d.getByLabel('Código OACI').fill(existente.codigo)
    await d.getByLabel('Descripción').fill('Repetido E2E')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(d.getByRole('alert')).toContainText(
      `Ya existe un aeropuerto con el código ${existente.codigo}.`,
    )
    await d.getByRole('button', { name: 'Cancelar' }).click()
  })

  test('buscar, desactivar y volver a activar', async ({ page }) => {
    await page.goto('/direccion/aeropuertos')
    await page.getByLabel('Buscar').fill(nuevo.codigo)
    await expect(filaDe(page, nuevo.codigo)).toBeVisible()
    await page.getByRole('button', { name: `Desactivar ${nuevo.codigo}` }).click()
    await expect(filaDe(page, nuevo.codigo).getByText('Inactivo')).toBeVisible()
    await page.getByRole('button', { name: `Activar ${nuevo.codigo}` }).click()
    await expect(filaDe(page, nuevo.codigo).getByText('Inactivo')).toHaveCount(0)
  })

  test('eliminar el aeropuerto', async ({ page }) => {
    await page.goto('/direccion/aeropuertos')
    await page.getByRole('button', { name: `Eliminar ${nuevo.codigo}` }).click()
    await dialogo(page, 'Eliminar aeropuerto').getByRole('button', { name: 'Eliminar' }).click()
    await esperarAviso(page, `Se eliminó ${nuevo.codigo}.`)
    await expect(filaDe(page, nuevo.codigo)).toHaveCount(0)
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('no entra a la lista de aeropuertos', async ({ page }) => {
    await page.goto('/direccion/aeropuertos')
    await expect(page.getByRole('heading', { name: 'No tienes acceso' })).toBeVisible()
  })
})
