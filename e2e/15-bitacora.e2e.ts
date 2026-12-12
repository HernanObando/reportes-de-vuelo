/**
 * Bitácora de horas de pilotos (Fase 9.3a, ADR-0019), con los vuelos que dejan las pruebas
 * anteriores en marzo de 2031 (V1, V2 y V6, ver 07-vuelos):
 *   V1  02/03  Ana piloto  despegue 08:10–12:50  visual 04:00 + instrumentos 01:00  total 05:00
 *   V2  05/03  Ana piloto  despegue 23:40–00:50  sin visual ni instrumentos (noche 01:10)  total 01:30
 *   V6  12/03  PRUEBA Piloto  despegue 09:05–09:55  sin visual ni instrumentos  total 01:00
 * y uno que registra esta prueba, reportado en UTC (ADR-0020):
 *   V7  25/03  Ana piloto  despegue 23:30–01:00 UTC (= 18:30–20:00 COL)  visual 01:30  total 01:50
 *       → toda la noche: Noche 01:30, como si se hubiera reportado en hora Colombia.
 * La prueba cambia solo datos E2E: la aeronave HKE2E1 (marca, clase y tipo) y las horas previas de
 * E2E-Ana Piloto, que la limpieza borra con la ficha (en cascada). Del piloto PRUEBA solo se lee.
 */
import { expect, type Locator } from '@playwright/test'
import { AERONAVES, AEROPUERTOS, MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { textosDelLibro } from './apoyo/documentos.ts'
import { comoRol, descargar, dialogo, esperarAviso, llenarTiempo, test } from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula
const ANA = TRIPULANTES.ana.nombre
const TIPO = 'E2E-BE20'

/** Textos de las celdas de cada renglón de datos (sin el encabezado). */
async function renglones(tabla: Locator): Promise<string[][]> {
  const filas = tabla.getByRole('row')
  const total = await filas.count()
  const resultado: string[][] = []
  for (let i = 1; i < total; i++) {
    resultado.push((await filas.nth(i).getByRole('cell').allTextContents()).map((t) => t.trim()))
  }
  return resultado
}

test.describe('director', () => {
  test.describe.configure({ mode: 'serial' })
  test.use(comoRol('director'))

  test('completa los datos de la aeronave para la bitácora', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: `Editar ${MATRICULA}` }).click()
    const d = dialogo(page, `Editar aeronave ${MATRICULA}`)
    await d.getByLabel('Marca', { exact: true }).fill('E2E-Beech')
    await d.getByLabel('Clase').selectOption('Bimo')
    await d.getByLabel('Tipo').fill(TIPO)
    await d.getByLabel('H.P.').fill('850')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeronave actualizada.')
    await expect(d).toHaveCount(0)
  })

  test('registra las horas previas de Ana en su ficha', async ({ page }) => {
    await page.goto('/direccion')
    await page.getByRole('table', { name: 'Tripulantes' }).getByRole('link', { name: ANA }).click()
    const seccion = page.getByRole('region', { name: 'Horas previas (bitácora)' })
    await expect(seccion.getByRole('button', { name: 'Guardar horas previas' })).toBeVisible()
    await seccion.getByLabel('Fecha de corte').fill('2031-02-28')
    await llenarTiempo(seccion, 'Autónomo · Día (HH:MM)', '100:00')
    await llenarTiempo(seccion, 'Tiempo total (HH:MM)', '120:00')
    await seccion.getByRole('button', { name: 'Guardar horas previas' }).click()
    await esperarAviso(page, 'Horas previas guardadas.')
  })

  test('V7: un vuelo fuera de Colombia sugiere UTC y se guarda con su referencia', async ({
    page,
  }) => {
    await page.goto('/vuelo')
    await page.getByLabel('Fecha', { exact: true }).fill('2031-03-25')
    await page.getByLabel('Aeronave', { exact: true }).selectOption({ label: MATRICULA })
    await page.getByLabel('Tipo de vuelo').selectOption({ label: 'Ferry' })
    await page.getByLabel('Hoja N°').fill('9107')
    const referencia = page.getByLabel('Horas reportadas en')
    await expect(referencia).toHaveValue('COL')
    await page.getByLabel('Origen').fill(AEROPUERTOS.b.codigo)
    await page.getByLabel('Destino').fill(AEROPUERTOS.a.codigo)
    // QQE… no empieza por «SK»: se sugiere UTC y cada hora lo indica.
    await expect(referencia).toHaveValue('UTC')
    await page.getByLabel('Piloto', { exact: true }).selectOption({ label: ANA })
    await llenarTiempo(page, 'Hora encendido', '23:20')
    await llenarTiempo(page, 'Hora apagado', '01:10')
    await llenarTiempo(page, 'Hora despegue', '23:30')
    await llenarTiempo(page, 'Hora aterrizaje', '01:00')
    await llenarTiempo(page, 'Tiempo visual (HH:MM)', '01:30')
    await expect(page.getByLabel('Hora despegue, horas')).toHaveAccessibleDescription(/UTC/)
    await page.getByRole('button', { name: 'Guardar reporte' }).click()
    // Si la propuesta de programación dejó a Ana en LIBRE ese día, se confirma.
    const confirmar = dialogo(page, 'Revisa antes de guardar').getByRole('button', {
      name: 'Guardar de todos modos',
    })
    const aviso = page.getByText('Vuelo registrado correctamente.')
    await expect(confirmar.or(aviso)).toBeVisible()
    if (await confirmar.isVisible()) await confirmar.click()
    await esperarAviso(page, 'Vuelo registrado correctamente.')

    await page.goto('/historial')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await page.getByRole('link', { name: /Ver vuelo del 25\/03\/2031/ }).click()
    await expect(page.getByText('UTC (Z)')).toBeVisible()
    await expect(page.getByText('23:30 UTC')).toBeVisible()
  })

  test('bitácora de Ana en Horas: renglones, totales y Excel', async ({ page }) => {
    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: `Bitácora de ${ANA}, marzo de 2031` })
    await expect(tabla.getByRole('row')).toHaveCount(4)
    expect(await renglones(tabla)).toEqual([
      [
        '02/03/2031',
        `${MATRICULA} · ${TIPO}`,
        'QQEA - QQEB',
        '',
        '',
        '',
        '04:00',
        '',
        '01:00',
        '05:00',
      ],
      ['05/03/2031', `${MATRICULA} · ${TIPO}`, 'QQEB - QQED', '', '', '', '', '01:10', '', '01:30'],
      ['25/03/2031', `${MATRICULA} · ${TIPO}`, 'QQEB - QQEA', '', '', '', '', '01:30', '', '01:50'],
    ])
    await expect(page.getByText(/Vuelos por verificar/)).toHaveCount(0)

    const totales = page.getByRole('table', { name: 'Totales de la bitácora' })
    // Total del mes · Total anterior (horas previas) · Gran total.
    await expect(totales.getByRole('row', { name: /^Autónomo · Día/ })).toContainText(
      /04:00\s*100:00\s*104:00/,
    )
    await expect(totales.getByRole('row', { name: /^Autónomo · Noche/ })).toContainText(
      /02:40\s*00:00\s*02:40/,
    )
    await expect(totales.getByRole('row', { name: /^Tiempo total/ })).toContainText(
      /08:20\s*120:00\s*128:20/,
    )

    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_E2E_Ana_Piloto_${MES_E2E}.xlsx`)
    const hojas = await textosDelLibro(datos)
    expect([...hojas.keys()]).toEqual([`${ANA} ${MES_E2E}`])
    const textos = hojas.get(`${ANA} ${MES_E2E}`) ?? []
    expect(textos).toEqual(expect.arrayContaining(['E2E-Beech', 'Bimo', TIPO, MATRICULA]))
    expect(textos).toEqual(expect.arrayContaining(['QQEA - QQEB', 'QQEB - QQED', 'GRAN TOTAL']))
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('ve y descarga solo su bitácora; sus horas previas son de solo lectura', async ({
    page,
  }) => {
    await page.goto('/horas')
    await expect(page.getByLabel('Tripulante')).toHaveCount(0)
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: 'Bitácora de PRUEBA Piloto, marzo de 2031' })
    await expect(tabla.getByRole('row')).toHaveCount(2)
    expect(await renglones(tabla)).toEqual([
      ['12/03/2031', `${MATRICULA} · ${TIPO}`, 'QQEA - QQEB', '', '', '', '', '', '', '01:00'],
    ])
    // Las horas previas de PRUEBA Piloto son de Darío: solo se comprueba el total del mes.
    await expect(
      page.getByRole('table', { name: 'Totales de la bitácora' }).getByRole('row', {
        name: /^Tiempo total/,
      }),
    ).toContainText(/^Tiempo total\s*01:00/)
    const { descarga } = await descargar(page, () =>
      page.getByRole('button', { name: 'Bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_PRUEBA_Piloto_${MES_E2E}.xlsx`)

    await page.goto('/mis-datos')
    const seccion = page.getByRole('region', { name: 'Horas previas (bitácora)' })
    await expect(seccion).toBeVisible()
    await expect(seccion.getByRole('button')).toHaveCount(0)
  })
})
