/**
 * Pantallas pequeñas (proyectos «ipad» e «iphone», emulados en Chromium): el menú se abre con el
 * botón «Menú», la página no se sale de lado a lado y cada pantalla principal carga. Las capturas
 * quedan en el informe para que Darío juzgue el diseño.
 */
import { expect, test } from '@playwright/test'
import { comoRol } from './apoyo/pruebas.ts'

test.use(comoRol('director'))

const PANTALLAS: [ruta: string, titulo: string][] = [
  ['/vuelo', 'Registrar vuelo'],
  ['/horas', 'Horas'],
  ['/mantenimiento', 'Mantenimiento'],
  ['/historial', 'Historial de vuelos'],
  ['/direccion', 'Dirección'],
  ['/direccion/programacion', 'Programación de tripulaciones'],
  ['/direccion/aerocivil/reportes', 'Aerocivil · Reportes'],
]

// H-04: el teclado numérico del iPhone no tiene «:». No guarda nada (el formulario queda incompleto).
test('registrar vuelo: horas y duraciones escritas solo con números', async ({ page }) => {
  await page.goto('/vuelo')
  for (const [etiqueta, teclas, esperado] of [
    ['Hora encendido', '0800', '08:00'],
    ['Hora apagado', '1300', '13:00'],
    ['Hora despegue', '0810', '08:10'],
    ['Hora aterrizaje', '1250', '12:50'],
  ]) {
    const campo = page.getByLabel(etiqueta)
    await expect(campo).toHaveAttribute('inputmode', 'numeric')
    await campo.pressSequentially(teclas)
    await expect(campo).toHaveValue(esperado)
  }
  for (const etiqueta of ['Tiempo visual (H:MM)', 'Tiempo instrumentos (H:MM)']) {
    const campo = page.getByLabel(etiqueta)
    await expect(campo).toHaveAttribute('inputmode', 'decimal')
    await campo.pressSequentially('0200')
    await campo.blur()
    await expect(campo).toHaveValue('2:00')
  }
  await page.getByRole('button', { name: 'Guardar reporte' }).click()
  await expect(page.getByText('Elige la aeronave.')).toBeVisible()
  await expect(page.getByText(/Escribe la duración|Los minutos van|Escribe la hora/)).toHaveCount(0)
})

test('el menú se abre con «Menú» y se cierra al navegar', async ({ page }) => {
  await page.goto('/vuelo')
  const boton = page.getByRole('button', { name: 'Menú' })
  await expect(boton).toBeVisible()
  await expect(boton).toHaveAttribute('aria-expanded', 'false')
  await boton.click()
  await expect(boton).toHaveAttribute('aria-expanded', 'true')
  const menu = page.getByRole('navigation', { name: 'Menú principal' })
  await menu.getByRole('link', { name: 'Horas', exact: true }).click()
  await expect(page).toHaveURL(/\/horas$/)
  await expect(boton).toHaveAttribute('aria-expanded', 'false')
})

for (const [ruta, titulo] of PANTALLAS) {
  test(`${ruta}: carga y no se sale de lado a lado`, async ({ page }, info) => {
    await page.goto(ruta)
    await expect(page.getByRole('heading', { name: titulo, exact: true }).first()).toBeVisible()
    // Se mide cuando terminaron de cargar los datos (las tablas llegan después del título).
    await page.waitForLoadState('networkidle')
    await info.attach(`captura ${ruta}`, {
      body: await page.screenshot({ fullPage: true }),
      contentType: 'image/png',
    })
    const { desborde, seSalen } = await page.evaluate(() => {
      const ancho = document.documentElement.clientWidth
      const recorta = (e: Element) => /auto|scroll|hidden|clip/.test(getComputedStyle(e).overflowX)
      // Lo que sobrepasa el borde derecho, salvo lo que va dentro de un recuadro con desplazamiento
      // propio que sí cabe (así deben verse las tablas anchas).
      const fuera = [...document.querySelectorAll('body *')].filter((e) => {
        if (e.getBoundingClientRect().right <= ancho + 1) return false
        // Lo fijo (avisos, menú) sigue al ancho de la página: es consecuencia, no causa.
        if (getComputedStyle(e).position === 'fixed') return false
        // Un elemento absoluto escapa del recorte de los ancestros que están antes de su bloque contenedor.
        let escapa = getComputedStyle(e).position === 'absolute'
        for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
          if (escapa && getComputedStyle(a).position !== 'static') escapa = false
          if (!escapa && recorta(a) && a.getBoundingClientRect().right <= ancho + 1) return false
        }
        return true
      })
      const externos = fuera.filter((e) => !fuera.includes(e.parentElement as Element))
      return {
        desborde: document.documentElement.scrollWidth - ancho,
        seSalen: externos.slice(0, 5).map((e) => {
          const nombre = e.getAttribute('aria-label') ?? e.getAttribute('role') ?? ''
          const clase = [...e.classList].join('.')
          const px = Math.round(e.getBoundingClientRect().right - ancho)
          return `<${e.tagName.toLowerCase()}${nombre ? ` «${nombre}»` : ''}${clase ? ` .${clase}` : ''}> +${px} px`
        }),
      }
    })
    expect(
      desborde,
      `la página es más ancha que la pantalla; se salen: ${seSalen.join(' · ') || '(no identificado)'}`,
    ).toBeLessThanOrEqual(1)
  })
}
