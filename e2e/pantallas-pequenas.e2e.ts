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

// H-04: la persona escribe el tiempo como siempre. No guarda nada (el formulario queda incompleto).
test('registrar vuelo: tiempos con «:», con el botón «:» y solo con números', async ({
  page,
}, info) => {
  await page.goto('/vuelo')
  const campo = (etiqueta: string) => page.getByLabel(etiqueta)
  const dosPuntos = (etiqueta: string) =>
    campo(etiqueta).locator('..').getByRole('button', { name: 'Escribir dos puntos' })

  // Con el botón «:» (el teclado numérico del iPhone no lo trae): el campo conserva el foco.
  const encendido = campo('Hora encendido')
  await expect(encendido).toHaveAttribute('inputmode', 'decimal')
  await expect(encendido).toHaveAttribute('placeholder', 'HH:MM (ej. 10:00)')
  await encendido.tap()
  await encendido.pressSequentially('8')
  await dosPuntos('Hora encendido').tap()
  await expect(encendido).toBeFocused()
  await encendido.pressSequentially('00')
  await expect(encendido).toHaveValue('8:00')

  // Escrito con «:», con punto y solo con números; al salir queda HH:MM.
  await campo('Hora apagado').fill('13:00')
  await expect(encendido).toHaveValue('08:00')
  await campo('Hora despegue').fill('8.10')
  await campo('Hora aterrizaje').fill('1250')
  await campo('Tiempo visual (HH:MM)').fill('0200')
  await campo('Tiempo instrumentos (HH:MM)').fill('1:15')
  await campo('Tiempo instrumentos (HH:MM)').blur()
  await expect(campo('Hora despegue')).toHaveValue('08:10')
  await expect(campo('Hora aterrizaje')).toHaveValue('12:50')
  await expect(campo('Tiempo visual (HH:MM)')).toHaveValue('02:00')
  await expect(campo('Tiempo instrumentos (HH:MM)')).toHaveValue('01:15')
  await expect(page.getByTestId('calculo-tiempos')).toHaveText(
    'Tiempo total: 05:00 · Tiempo de vuelo: 04:40',
  )

  // Al tocar un campo con valor se selecciona todo: lo nuevo reemplaza lo anterior.
  await encendido.tap()
  await encendido.pressSequentially('0730')
  await expect(encendido).toHaveValue('0730')
  await encendido.blur()
  await expect(encendido).toHaveValue('07:30')

  await page.getByRole('button', { name: 'Guardar reporte' }).click()
  await expect(page.getByText('Elige la aeronave.')).toBeVisible()
  await expect(page.getByText(/Los minutos van|Escribe la hora como/)).toHaveCount(0)
  await encendido.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('tiempos.png') })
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
