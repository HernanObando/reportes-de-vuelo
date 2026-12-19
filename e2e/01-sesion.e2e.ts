/**
 * Sesión: entrar con cada rol, contraseña equivocada, cerrar sesión, rutas protegidas y
 * «No tienes acceso» según el rol.
 */
import { expect, type Page } from '@playwright/test'
import { leerEntorno, type Rol } from './apoyo/entorno.ts'
import { comoRol, test } from './apoyo/pruebas.ts'

const entorno = leerEntorno()

const SIN_SESION = { storageState: { cookies: [], origins: [] } }

async function entrar(page: Page, rol: Rol) {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(entorno.cuentas[rol].correo)
  await page.getByLabel('Contraseña').fill(entorno.cuentas[rol].clave)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Menú principal' })

test.describe('sin sesión', () => {
  test.use(SIN_SESION)

  test('una ruta protegida lleva a «Iniciar sesión»', async ({ page }) => {
    await page.goto('/direccion')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()
  })

  test('contraseña equivocada: mensaje claro y no entra', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Correo').fill(entorno.cuentas.piloto.correo)
    await page.getByLabel('Contraseña').fill('clave-equivocada-E2E')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('campos vacíos: pide correo y contraseña', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByText('Escribe un correo válido.')).toBeVisible()
    await expect(page.getByText('Escribe tu contraseña.')).toBeVisible()
  })

  test('piloto: entra, ve su menú y cierra sesión', async ({ page }) => {
    await entrar(page, 'piloto')
    await expect(page).toHaveURL(/\/vuelo$/)
    for (const opcion of [
      'Vuelo',
      'Mis vuelos',
      'Mi programación',
      'Horas',
      'Mantenimiento',
      'Mis Datos',
    ]) {
      await expect(menu(page).getByRole('link', { name: opcion, exact: true })).toBeVisible()
    }
    for (const opcion of ['Historial', 'Dirección', 'Configuración']) {
      await expect(menu(page).getByRole('link', { name: opcion, exact: true })).toHaveCount(0)
    }
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.goto('/vuelo')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('director: entra y ve Historial, Dirección y Configuración (su firma)', async ({ page }) => {
    await entrar(page, 'director')
    await expect(page).toHaveURL(/\/vuelo$/)
    await expect(menu(page).getByRole('link', { name: 'Historial', exact: true })).toBeVisible()
    await expect(menu(page).getByRole('link', { name: 'Dirección', exact: true })).toBeVisible()
    // Desde la Fase 9.3c el director entra a Configuración, a su sección de la firma (ADR-0022).
    await expect(menu(page).getByRole('link', { name: 'Configuración', exact: true })).toBeVisible()
    await expect(menu(page).getByRole('link', { name: 'Mis vuelos', exact: true })).toHaveCount(0)
  })

  test('admin: entra y ve Configuración', async ({ page }) => {
    await entrar(page, 'admin')
    await expect(page).toHaveURL(/\/vuelo$/)
    await expect(menu(page).getByRole('link', { name: 'Configuración', exact: true })).toBeVisible()
  })

  test('después de entrar vuelve a la ruta que se pidió', async ({ page }) => {
    await page.goto('/horas')
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('Correo').fill(entorno.cuentas.director.correo)
    await page.getByLabel('Contraseña').fill(entorno.cuentas.director.clave)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/horas$/)
  })
})

const NO_ACCESO = (page: Page) => page.getByRole('heading', { name: 'No tienes acceso' })

test.describe('piloto: rutas de otros roles', () => {
  test.use(comoRol('piloto'))
  for (const ruta of ['/historial', '/direccion', '/direccion/programacion', '/configuracion']) {
    test(`${ruta} muestra «No tienes acceso»`, async ({ page }) => {
      await page.goto(ruta)
      await expect(NO_ACCESO(page)).toBeVisible()
    })
  }
})

test.describe('director: rutas solo del admin', () => {
  test.use(comoRol('director'))
  for (const ruta of [
    '/direccion/respaldos',
    '/direccion/limpieza',
    '/direccion/aerocivil/importar',
    '/mis-vuelos',
    '/mi-programacion',
  ]) {
    test(`${ruta} muestra «No tienes acceso»`, async ({ page }) => {
      await page.goto(ruta)
      await expect(NO_ACCESO(page)).toBeVisible()
    })
  }
})

test.describe('admin: entra a lo que es solo suyo', () => {
  test.use(comoRol('admin'))
  for (const [ruta, titulo] of [
    ['/configuracion', /Configuración/],
    ['/direccion/respaldos', 'Respaldo completo'],
    ['/direccion/limpieza', 'Limpieza de archivos huérfanos'],
  ] as const) {
    test(`${ruta} se abre`, async ({ page }) => {
      await page.goto(ruta)
      await expect(page.getByRole('heading', { name: titulo }).first()).toBeVisible()
      await expect(NO_ACCESO(page)).toHaveCount(0)
    })
  }
})
