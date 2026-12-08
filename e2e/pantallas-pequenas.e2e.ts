/**
 * Pantallas pequeñas (proyectos «ipad» e «iphone», emulados en Chromium): el menú se abre con el
 * botón «Menú», la página no se sale de lado a lado y cada pantalla principal carga. Las capturas
 * quedan en el informe para que Darío juzgue el diseño.
 */
import { expect, type Locator } from '@playwright/test'
import { comoRol, esperarTiempo, partesDeTiempo, test } from './apoyo/pruebas.ts'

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

// H-04: casilla [HH] : [MM] con los dos puntos fijos. No guarda nada (el formulario queda incompleto).
test('registrar vuelo: tiempos en dos partes, salto solo, borrado y pegado', async ({
  page,
}, info) => {
  await page.goto('/vuelo')
  const campo = (etiqueta: string) => partesDeTiempo(page, etiqueta)
  const pegar = (parte: Locator, texto: string) =>
    parte.evaluate((input, pegado) => {
      const datos = new DataTransfer()
      datos.setData('text/plain', pegado)
      input.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: datos, bubbles: true, cancelable: true }),
      )
    }, texto)

  // Teclado numérico y ningún botón de «:».
  const encendido = campo('Hora encendido')
  for (const parte of [encendido.horas, encendido.minutos]) {
    await expect(parte).toHaveAttribute('inputmode', 'numeric')
  }
  await expect(page.getByRole('button', { name: 'Escribir dos puntos' })).toHaveCount(0)

  // Hora del día: 1 0 0 0 → 10:00; al segundo dígito pasa solo a los minutos.
  await encendido.horas.tap()
  await page.keyboard.type('10')
  await expect(encendido.minutos).toBeFocused()
  await page.keyboard.type('00')
  await esperarTiempo(page, 'Hora encendido', '10:00')

  // Borrar en los minutos vacíos regresa a las horas, con el cursor al final y sin seleccionar.
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await expect(encendido.horas).toBeFocused()
  await expect(encendido.horas).toHaveValue('10')
  // Desde ahí cada borrado quita solo el último número.
  await page.keyboard.press('Backspace')
  await expect(encendido.horas).toHaveValue('1')
  await page.keyboard.press('Backspace')
  await expect(encendido.horas).toHaveValue('')
  await page.keyboard.type('0900')
  await esperarTiempo(page, 'Hora encendido', '09:00')

  // Al entrar a una parte con valor se selecciona: lo nuevo lo reemplaza.
  await encendido.horas.tap()
  await page.keyboard.type('0800')
  await esperarTiempo(page, 'Hora encendido', '08:00')

  // Pegar reparte horas y minutos, en cualquiera de las dos partes.
  await pegar(campo('Hora apagado').minutos, '13:00')
  await pegar(campo('Hora despegue').horas, '8.10')
  await pegar(campo('Hora aterrizaje').horas, '1250')
  await esperarTiempo(page, 'Hora apagado', '13:00')
  await esperarTiempo(page, 'Hora aterrizaje', '12:50')

  // Duración: las horas no saltan solas; se pasa tocando los minutos y se completa con ceros.
  const visual = campo('Tiempo visual (HH:MM)')
  await visual.horas.tap()
  await page.keyboard.type('2')
  await visual.minutos.tap()
  await esperarTiempo(page, 'Tiempo visual (HH:MM)', '02:')
  const instrumentos = campo('Tiempo instrumentos (HH:MM)')
  await instrumentos.horas.tap()
  await esperarTiempo(page, 'Tiempo visual (HH:MM)', '02:00')
  await page.keyboard.type('1')
  await page.keyboard.press('Enter')
  await expect(instrumentos.minutos).toBeFocused()
  await page.keyboard.type('15')
  await instrumentos.minutos.blur()
  await esperarTiempo(page, 'Tiempo instrumentos (HH:MM)', '01:15')
  await esperarTiempo(page, 'Hora despegue', '08:10')
  await expect(page.getByTestId('calculo-tiempos')).toHaveText(
    'Tiempo total: 05:00 · Tiempo de vuelo: 04:40',
  )

  // La casilla mide lo mismo de alto que las demás y los dos puntos quedan en el centro.
  const casillaTiempo = page.getByRole('group', { name: 'Hora encendido' })
  const caja = (await casillaTiempo.boundingBox())!
  const fecha = (await page.getByLabel('Fecha', { exact: true }).boundingBox())!
  const puntos = (await casillaTiempo.locator('span').boundingBox())!
  expect(Math.abs(caja.height - fecha.height)).toBeLessThanOrEqual(2)
  expect(Math.abs(puntos.x + puntos.width / 2 - (caja.x + caja.width / 2))).toBeLessThanOrEqual(1)

  await page.getByRole('heading', { name: 'Horas del vuelo (24 h)' }).evaluate((e) => {
    e.scrollIntoView()
  })
  await page.screenshot({ path: info.outputPath('tiempos.png') })

  // Límites: se avisan al salir del campo y siguen al intentar guardar.
  await pegar(encendido.horas, '25:00')
  await pegar(campo('Hora apagado').horas, '13:75')
  await instrumentos.horas.tap()
  await expect(page.getByText('La hora va de 00 a 23')).toBeVisible()
  await expect(page.getByText('Los minutos van de 00 a 59')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar reporte' }).click()
  await expect(page.getByText('Elige la aeronave.')).toBeVisible()
  await expect(page.getByText('La hora va de 00 a 23')).toBeVisible()
  await casillaTiempo.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('tiempos-error.png') })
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
