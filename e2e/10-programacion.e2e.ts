/**
 * Programación de marzo de 2031 (director): domingos y festivos en rojo, pintar días, regla de
 * descanso con los casos A–D de Darío y uno que no cumple, guardado automático, propuesta
 * automática, cumplida con «!» y restablecer. El piloto la ve en «Mi programación» sin editar.
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { festivosDelMes } from '@/domain/festivos'
import { MES_E2E, NOMBRE_MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { casilla, comoRol, dialogo, esperarAviso, escapar, test } from './apoyo/pruebas.ts'

const rango = (desde: number, hasta: number) =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i)

/** Casos de Darío (Mejoras 2): días de LIBRE (y VACACIONES en el caso D) y el texto esperado. */
const CASOS = [
  {
    caso: 'A: 12 días, bloque de 3 + tres de 2 + 3 sueltos',
    nombre: TRIPULANTES.diana.nombre,
    libre: [1, 2, 3, 5, 6, 8, 9, 11, 12, 14, 16, 18],
    vacaciones: [] as number[],
    texto: '✔ Cumple el descanso: 9 días contados de 12 de descanso · periodos 3-2-2-2-1-1-1',
  },
  {
    caso: 'B: 10 días LIBRE seguidos (1 al 10)',
    nombre: TRIPULANTES.eva.nombre,
    libre: rango(1, 10),
    vacaciones: [] as number[],
    texto: '✔ Cumple el descanso: 10 días contados de 10 de descanso · periodos 10',
  },
  {
    caso: 'C: 9 días en bloques 3+3+3',
    nombre: TRIPULANTES.fede.nombre,
    libre: [...rango(1, 3), ...rango(7, 9), ...rango(13, 15)],
    vacaciones: [] as number[],
    texto: '✔ Cumple el descanso: 9 días contados de 9 de descanso · periodos 3-3-3',
  },
  {
    caso: 'D: 15 días de VACACIONES seguidos + 4 días LIBRE',
    nombre: TRIPULANTES.gina.nombre,
    libre: rango(20, 23),
    vacaciones: rango(1, 15),
    texto: '✔ Cumple el descanso: 19 días contados de 19 de descanso · periodos 15-4',
  },
  {
    caso: 'no cumple: 8 días en bloques',
    nombre: TRIPULANTES.hugo.nombre,
    libre: [...rango(1, 3), ...rango(6, 7), ...rango(10, 12)],
    vacaciones: [] as number[],
    texto:
      '✖ No cumple el descanso: 8 días contados de 8 de descanso · periodos 3-2-3 · falta 1 día en periodos de 2 o más',
  },
]

const tabla = (page: Page, hoja: 'programada' | 'cumplida') =>
  page.getByRole('region', { name: `Programación ${hoja} de ${NOMBRE_MES_E2E}` })

const filaDe = (contenedor: Locator, nombre: string) =>
  contenedor
    .getByRole('row')
    .filter({ has: contenedor.page().getByRole('rowheader', { name: nombre, exact: true }) })

async function abrirMes(page: Page) {
  await page.goto('/direccion/programacion')
  await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
  await expect(tabla(page, 'programada')).toBeVisible()
}

async function pincel(page: Page, nombre: 'L LIBRE' | 'VC VACACIONES' | 'S SIMULADOR') {
  const boton = page
    .getByRole('group', { name: 'Estado para asignar' })
    .getByRole('button', { name: nombre })
  await boton.click()
  await expect(boton).toHaveAttribute('aria-pressed', 'true')
}

const guardado = (page: Page) =>
  expect(
    page.getByRole('status').filter({ hasText: 'Todos los cambios están guardados.' }),
  ).toBeVisible()

async function rojo(celda: Locator): Promise<boolean> {
  const color = await celda.evaluate((el) => getComputedStyle(el).color)
  const [r, g, b] = (color.match(/\d+/g) ?? []).map(Number)
  return r > g + 60 && r > b + 60
}

test.describe.configure({ mode: 'serial' })

test.describe('director', () => {
  test.use(comoRol('director'))

  test('domingos y festivos del mes salen en rojo', async ({ page }) => {
    await abrirMes(page)
    const t = tabla(page, 'programada')
    for (const domingo of [2, 9, 16, 23, 30]) {
      const encabezado = t.locator(`th:has(abbr[title="Día ${domingo}, domingo"])`)
      await expect(encabezado).toBeVisible()
      expect(await rojo(encabezado), `día ${domingo} en rojo`).toBe(true)
    }
    const festivos = festivosDelMes(MES_E2E)
    expect(festivos.length).toBeGreaterThan(0)
    for (const f of festivos) {
      const dia = Number(f.fecha.slice(8))
      const encabezado = t.locator(`th:has(abbr[title^="Día ${dia}, festivo:"])`)
      await expect(encabezado).toHaveAttribute('data-festivo', 'true')
      expect(await rojo(encabezado), `festivo ${f.nombre} en rojo`).toBe(true)
    }
    // Un día hábil no sale en rojo (el 4 de marzo de 2031 es martes).
    expect(await rojo(t.locator('th:has(abbr[title="Día 4"])'))).toBe(false)
  })

  test('los vuelos registrados marcan VUELO y se ve el día LIBRE/VACACIONES', async ({ page }) => {
    await abrirMes(page)
    const t = tabla(page, 'programada')
    await expect(casilla(t, 'PRUEBA Piloto', 12)).toHaveAttribute('data-estado', 'vuelo')
    await expect(casilla(t, TRIPULANTES.ana.nombre, 2)).toHaveAttribute('data-estado', 'vuelo')
    await expect(casilla(t, TRIPULANTES.ana.nombre, 5)).toHaveAttribute('data-estado', 'vuelo')
    // V4 (día LIBRE de Beto) dejó VUELO; al eliminar el vuelo la programación queda como estaba.
    await expect(casilla(t, TRIPULANTES.beto.nombre, 20)).toHaveAttribute('data-estado', 'vuelo')
    await expect(casilla(t, TRIPULANTES.beto.nombre, 21)).toHaveAttribute(
      'data-estado',
      'vacaciones',
    )
  })

  for (const c of CASOS) {
    test(`regla de descanso, caso ${c.caso}`, async ({ page }) => {
      await abrirMes(page)
      const t = tabla(page, 'programada')
      if (c.vacaciones.length > 0) {
        await pincel(page, 'VC VACACIONES')
        for (const d of c.vacaciones) await casilla(t, c.nombre, d).click()
      }
      await pincel(page, 'L LIBRE')
      for (const d of c.libre) await casilla(t, c.nombre, d).click()
      await expect(casilla(t, c.nombre, c.libre[0])).toHaveAttribute('data-estado', 'libre')
      await expect(filaDe(t, c.nombre)).toContainText(c.texto)
      await guardado(page)

      // Quedó guardado: al volver a abrir el mes se ve igual.
      await abrirMes(page)
      await expect(filaDe(tabla(page, 'programada'), c.nombre)).toContainText(c.texto)
    })
  }

  test('aviso general cuando alguien no cumple', async ({ page }) => {
    await abrirMes(page)
    await expect(page.getByText('Hay tripulantes que no cumplen.')).toBeVisible()
  })

  test('tocar de nuevo con el mismo estado deja el día vacío', async ({ page }) => {
    await abrirMes(page)
    const t = tabla(page, 'programada')
    await pincel(page, 'L LIBRE')
    const dia = casilla(t, TRIPULANTES.hugo.nombre, 28)
    await dia.click()
    await expect(dia).toHaveAttribute('data-estado', 'libre')
    await dia.click()
    await expect(dia).toHaveAttribute('data-estado', 'vacio')
    await guardado(page)
  })

  test('propuesta automática: todos cumplen y se conservan las VACACIONES', async ({ page }) => {
    await abrirMes(page)
    await page.getByRole('button', { name: 'Generar propuesta automática' }).click()
    const d = dialogo(page, 'Generar propuesta automática')
    await expect(d).toContainText(`Se reemplazará la programación de ${NOMBRE_MES_E2E}`)
    await d.getByRole('button', { name: 'Generar propuesta' }).click()
    await esperarAviso(page, 'Propuesta generada.')
    await guardado(page)

    const t = tabla(page, 'programada')
    await expect(t.getByText('✖ No cumple el descanso')).toHaveCount(0)
    await expect(t.getByText(/✖ Máximo seguidos/)).toHaveCount(0)
    await expect(page.getByText('Hay tripulantes que no cumplen.')).toHaveCount(0)
    for (const d of rango(1, 15)) {
      await expect(casilla(t, TRIPULANTES.gina.nombre, d)).toHaveAttribute(
        'data-estado',
        'vacaciones',
      )
    }
    await expect(casilla(t, TRIPULANTES.beto.nombre, 21)).toHaveAttribute(
      'data-estado',
      'vacaciones',
    )
  })

  test('cumplida: VUELO de los días con vuelo; ajustar un día con vuelo muestra «!» y se restablece', async ({
    page,
  }) => {
    await abrirMes(page)
    await page.getByRole('tab', { name: 'Cumplida' }).click()
    const t = tabla(page, 'cumplida')
    await expect(t).toBeVisible()
    const ana5 = casilla(t, TRIPULANTES.ana.nombre, 5)
    await expect(ana5).toHaveAttribute('data-estado', 'vuelo')
    await expect(casilla(t, 'PRUEBA Piloto', 12)).toHaveAttribute('data-estado', 'vuelo')

    // SIMULADOR: la propuesta automática nunca lo asigna, así que siempre difiere de lo programado.
    await pincel(page, 'S SIMULADOR')
    await ana5.click()
    await expect(ana5).toHaveAttribute('data-estado', 'simulador')
    await expect(ana5).toHaveAttribute('data-ajustado', 'true')
    await expect(ana5).toHaveText('S!')
    await expect(ana5).toHaveAttribute('aria-label', /hay vuelo reportado este día/)
    await expect(filaDe(t, TRIPULANTES.ana.nombre)).toContainText('1 cambio')
    await guardado(page)

    await page.getByRole('button', { name: 'Restablecer cumplida' }).click()
    await dialogo(page, 'Restablecer cumplida').getByRole('button', { name: 'Restablecer' }).click()
    await esperarAviso(page, 'Programación cumplida restablecida.')
    await expect(ana5).toHaveAttribute('data-estado', 'vuelo')
    await expect(ana5).not.toHaveText(/!/)
  })
})

test.describe('piloto en «Mi programación»', () => {
  test.use(comoRol('piloto'))

  test('ve su programación del mes en solo lectura', async ({ page }) => {
    await page.goto('/mi-programacion')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    const cumplida = page.getByRole('region', {
      name: `Mi programación cumplida de ${NOMBRE_MES_E2E}`,
    })
    await expect(cumplida).toBeVisible()
    await expect(casilla(cumplida, 'PRUEBA Piloto', 12)).toHaveAttribute('data-estado', 'vuelo')
    await expect(
      page.getByRole('button', { name: new RegExp(`^${escapar('PRUEBA Piloto')}, día`) }),
    ).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Generar propuesta automática' })).toHaveCount(0)
    await expect(page.getByText('Consulta en solo lectura.', { exact: false })).toBeVisible()
  })
})
