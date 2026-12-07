/**
 * Proyecto «sesiones»: entra con cada cuenta de prueba por la pantalla de inicio de sesión y guarda
 * la sesión del navegador para las demás pruebas (así no se escribe la contraseña en cada una).
 */
import { expect, test as preparar } from '@playwright/test'
import { leerEntorno, ROLES } from './apoyo/entorno.ts'
import { archivoDeSesion } from './apoyo/sesiones.ts'

const entorno = leerEntorno()

for (const rol of ROLES) {
  preparar(`entrar como ${rol} y guardar la sesión`, async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Correo').fill(entorno.cuentas[rol].correo)
    await page.getByLabel('Contraseña').fill(entorno.cuentas[rol].clave)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page).toHaveURL(/\/vuelo$/)
    await expect(page.getByRole('heading', { name: 'Registrar vuelo' })).toBeVisible()
    await page.context().storageState({ path: archivoDeSesion(rol) })
  })
}
