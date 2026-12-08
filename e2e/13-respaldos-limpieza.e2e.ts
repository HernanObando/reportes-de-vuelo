/**
 * Respaldos y Limpieza (solo admin). El respaldo de la prueba lleva la nota «E2E …» y se borra al
 * final. En Limpieza solo se abre la lista: la prueba NUNCA pulsa borrar (podría haber archivos que
 * no creó).
 */
import { expect } from '@playwright/test'
import { PREFIJO_NOTA_RESPALDO } from './apoyo/constantes.ts'
import { comoRol, descargar, dialogo, esperarAviso, test } from './apoyo/pruebas.ts'

const NOTA = `${PREFIJO_NOTA_RESPALDO} prueba automática`

test.describe.configure({ mode: 'serial' })

test.describe('admin', () => {
  test.use(comoRol('admin'))

  test('crear un respaldo: se descarga el JSON y queda guardado; luego se borra', async ({
    page,
  }) => {
    await page.goto('/direccion/respaldos')
    await page.getByLabel('Nota (opcional)').fill(NOTA)
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar respaldo' }).click(),
    )
    expect(descarga.suggestedFilename()).toMatch(/\.json$/)
    const contenido = JSON.parse(datos.toString('utf8')) as Record<string, unknown>
    expect(Object.keys(contenido).length).toBeGreaterThan(0)
    expect(JSON.stringify(contenido)).toContain('E2E-Ana Piloto')
    await esperarAviso(page, /quedó guardado en el servidor/)

    const tabla = page.getByRole('table', { name: 'Respaldos guardados' })
    const fila = tabla.getByRole('row').filter({ hasText: NOTA })
    await expect(fila).toBeVisible()
    await fila.getByRole('button', { name: /^Borrar el respaldo del/ }).click()
    await dialogo(page, 'Borrar respaldo').getByRole('button', { name: 'Borrar respaldo' }).click()
    await expect(tabla.getByRole('row').filter({ hasText: NOTA })).toHaveCount(0)
  })

  test('limpieza: la lista de archivos huérfanos se abre (sin borrar nada)', async ({ page }) => {
    await page.goto('/direccion/limpieza')
    await expect(
      page.getByRole('heading', { name: 'Limpieza de archivos huérfanos' }),
    ).toBeVisible()
    const vacia = page.getByText('No hay archivos huérfanos.')
    const tabla = page.getByRole('table', { name: 'Archivos huérfanos' })
    await expect(vacia.or(tabla)).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText('No se pudieron buscar los archivos')).toHaveCount(0)
  })
})

test.describe('director', () => {
  test.use(comoRol('director'))

  test('no ve Respaldos ni Limpieza en Dirección', async ({ page }) => {
    await page.goto('/direccion')
    const secciones = page.getByRole('navigation', { name: 'Secciones de Dirección' })
    await expect(secciones.getByRole('link', { name: 'Tablero de operaciones' })).toBeVisible()
    await expect(secciones.getByRole('link', { name: 'Respaldos' })).toHaveCount(0)
    await expect(secciones.getByRole('link', { name: 'Limpieza' })).toHaveCount(0)
  })
})
