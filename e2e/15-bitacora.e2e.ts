/**
 * Bitácora de horas de pilotos (Fase 9.3a, ADR-0019). Las horas salen del TIEMPO TOTAL del reporte
 * (encendido → apagado): NOCHE = minutos entre 18:00 y 06:00 hora Colombia; Instrum. = los
 * instrumentos reportados; Día = el resto. Vuelos que dejan las pruebas anteriores en marzo de 2031
 * (V1, V2 y V6, ver 07-vuelos):
 *   V1  02/03  Ana piloto  encendido 08:00–13:00  instrumentos 01:00  total 05:00
 *       → Día 04:00, Instrum 01:00
 *   V2  05/03  Ana piloto  encendido 23:30–01:00  sin instrumentos  total 01:30  → Noche 01:30
 *   V6  12/03  PRUEBA Piloto  encendido 09:00–10:00  total 01:00  → Día 01:00
 * y lo que registra esta prueba:
 *   V7  25/03  Ana piloto  reportado en UTC (escogido a mano, ADR-0020): encendido 23:20–01:10 Z
 *       (= 18:20–20:10 COL)  total 01:50  → Noche 01:50, como si se hubiera reportado en COL.
 *   S1  20/03  sesión de simulador de Ana, C208, 02:00, con certificado PDF: renglón propio en la
 *       columna Simulador, sin sumar en el tiempo total.
 * La prueba cambia solo datos E2E: la aeronave HKE2E1 (marca, clase, tipo y motor), las horas de
 * la última bitácora de E2E-Ana Piloto (se borran con la ficha, en cascada) y su sesión de
 * simulador (la limpieza la borra con su certificado antes que la ficha). Del piloto PRUEBA solo
 * se lee: ve el formulario del simulador, pero no guarda nada; sus horas de la última bitácora son
 * de Darío: la prueba las lee en Mis Datos y comprueba que el TOTAL ANTERIOR de la primera hoja del
 * Excel sea exactamente esas horas en un periodo que empieza el día siguiente a su fecha.
 */
import { expect, type Locator } from '@playwright/test'
import { AERONAVES, AEROPUERTOS, MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { horasDeLaFila, textosDelLibro } from './apoyo/documentos.ts'
import {
  comoRol,
  descargar,
  dialogo,
  esperarAviso,
  llenarTiempo,
  pdfDePrueba,
  test,
} from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula
const ANA = TRIPULANTES.ana.nombre
const TIPO = 'E2E-BE20'
const MOTOR = 'E2E-PT6A'
const CERTIFICADO = 'e2e-simulador.pdf'

/** Columnas de horas de la plantilla (SIMULADOR … TIEMPO TOTAL) y fila del TOTAL ANTERIOR. */
const COLUMNAS_DE_HORAS = ['M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X'] as const
const FILA_TOTAL_ANTERIOR = 15

/** «DD/MM/AAAA» → el día siguiente en «AAAA-MM-DD». */
function diaSiguiente(fecha: string): string {
  const [dia, mes, anio] = fecha.split('/').map(Number)
  return new Date(Date.UTC(anio, mes - 1, dia + 1)).toISOString().slice(0, 10)
}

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

  test('completa los datos de la aeronave para la bitácora (con el motor)', async ({ page }) => {
    await page.goto('/mantenimiento')
    await page.getByRole('button', { name: `Editar ${MATRICULA}` }).click()
    const d = dialogo(page, `Editar aeronave ${MATRICULA}`)
    await d.getByLabel('Marca', { exact: true }).fill('E2E-Beech')
    await d.getByLabel('Clase').selectOption('Bimo')
    await d.getByLabel('Tipo').fill(TIPO)
    await d.getByLabel('Motor').fill(MOTOR)
    await d.getByLabel('H.P.').fill('850')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await esperarAviso(page, 'Aeronave actualizada.')
    await expect(d).toHaveCount(0)
  })

  test('registra las horas de la última bitácora de Ana en su ficha', async ({ page }) => {
    await page.goto('/direccion')
    await page.getByRole('table', { name: 'Tripulantes' }).getByRole('link', { name: ANA }).click()
    const seccion = page.getByRole('region', { name: 'Horas de la última bitácora' })
    const guardar = seccion.getByRole('button', { name: 'Guardar horas de la última bitácora' })
    await expect(guardar).toBeVisible()
    await seccion.getByLabel('Fecha de la última bitácora').fill('2031-02-28')
    await llenarTiempo(seccion, 'Autónomo · Día (HH:MM)', '100:00')
    await llenarTiempo(seccion, 'Tiempo total (HH:MM)', '120:00')
    await guardar.click()
    await esperarAviso(page, 'Horas de la última bitácora guardadas.')
  })

  test('V7: la referencia se escoge a mano (UTC) y se guarda con el vuelo', async ({ page }) => {
    await page.goto('/vuelo')
    await page.getByLabel('Fecha', { exact: true }).fill('2031-03-25')
    await page.getByLabel('Aeronave', { exact: true }).selectOption({ label: MATRICULA })
    await page.getByLabel('Tipo de vuelo').selectOption({ label: 'Ferry' })
    await page.getByLabel('Hoja N°').fill('9107')
    await page.getByLabel('Origen').fill(AEROPUERTOS.b.codigo)
    await page.getByLabel('Destino').fill(AEROPUERTOS.a.codigo)
    // Sin opción preseleccionada ni sugerencia por los aeropuertos.
    const referencia = page.getByLabel('Horas reportadas en')
    await expect(referencia).toHaveValue('')
    await page.getByLabel('Piloto', { exact: true }).selectOption({ label: ANA })
    await llenarTiempo(page, 'Hora encendido', '23:20')
    await llenarTiempo(page, 'Hora apagado', '01:10')
    await llenarTiempo(page, 'Hora despegue', '23:30')
    await llenarTiempo(page, 'Hora aterrizaje', '01:00')
    await llenarTiempo(page, 'Tiempo visual (HH:MM)', '01:30')
    // Sin escoger no guarda.
    await page.getByRole('button', { name: 'Guardar reporte' }).click()
    await expect(page.getByText('Escoge si las horas son locales (COL) o UTC')).toBeVisible()
    await referencia.selectOption('UTC')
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

  test('S1: reporta una sesión de simulador de Ana con su certificado', async ({ page }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Simulador' })
    await seccion.getByRole('button', { name: 'Reportar simulador' }).click()
    const f = page.getByRole('form', { name: 'Reportar simulador' })
    // Sin certificado no guarda (es obligatorio).
    await f.getByRole('button', { name: 'Guardar sesión' }).click()
    await expect(f.getByText('Adjunta el certificado de la sesión (PDF, JPG o PNG).')).toBeVisible()
    await f.getByLabel('Tripulante').selectOption({ label: ANA })
    await f.getByLabel('Fecha de la sesión').fill('2031-03-20')
    await llenarTiempo(f, 'Tiempo de simulador', '02:00')
    await f.getByLabel('Tipo de equipo simulado').fill('C208')
    await f.getByLabel('Certificado del simulador').setInputFiles(await pdfDePrueba(CERTIFICADO))
    await f.getByRole('button', { name: 'Guardar sesión' }).click()
    await esperarAviso(page, 'Sesión de simulador registrada.')
    const tabla = seccion.getByRole('table', { name: 'Sesiones de simulador' })
    await expect(tabla.getByRole('row', { name: /20\/03\/2031/ })).toContainText(
      /E2E-Ana Piloto\s*C208\s*02:00/,
    )
    await expect(tabla.getByRole('button', { name: `Ver ${CERTIFICADO}` })).toBeVisible()
  })

  test('el certificado del simulador aparece en Documentos con el tipo «Simulador»', async ({
    page,
  }) => {
    await page.goto('/direccion/documentos')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await page.getByLabel('Tipo de documento').selectOption({ label: 'Simulador' })
    const tabla = page.getByRole('table', { name: 'Documentos subidos' })
    await expect(tabla.getByRole('row')).toHaveCount(2) // encabezado + el de S1
    await expect(tabla).toContainText(CERTIFICADO)
    await expect(tabla).toContainText('Simulador C208')
  })

  test('bitácora de Ana en Horas: renglones, simulador, totales y Excel', async ({ page }) => {
    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: `Bitácora de ${ANA}, marzo de 2031` })
    await expect(tabla.getByRole('row')).toHaveCount(5)
    const avion = `${MATRICULA} · ${TIPO}`
    // Simulador · Copiloto (Día, Noche, Instrum.) · Autónomo (Día, Noche, Instrum.) · Tiempo total.
    expect(await renglones(tabla)).toEqual([
      ['02/03/2031', avion, 'QQEA - QQEB', '', '', '', '', '04:00', '', '01:00', '05:00'],
      ['05/03/2031', avion, 'QQEB - QQED', '', '', '', '', '', '01:30', '', '01:30'],
      ['20/03/2031', 'Simulador · C208', '', '02:00', '', '', '', '', '', '', ''],
      ['25/03/2031', avion, 'QQEB - QQEA', '', '', '', '', '', '01:50', '', '01:50'],
    ])
    await expect(page.getByText(/Vuelos por verificar/)).toHaveCount(0)

    const totales = page.getByRole('table', { name: 'Totales de la bitácora' })
    // Total del mes · Total anterior (última bitácora) · Gran total.
    await expect(totales.getByRole('row', { name: /^Simulador/ })).toContainText(
      /02:00\s*00:00\s*02:00/,
    )
    await expect(totales.getByRole('row', { name: /^Autónomo · Día/ })).toContainText(
      /04:00\s*100:00\s*104:00/,
    )
    await expect(totales.getByRole('row', { name: /^Autónomo · Noche/ })).toContainText(
      /03:20\s*00:00\s*03:20/,
    )
    // El simulador no suma en el tiempo total: 05:00 + 01:30 + 01:50.
    await expect(totales.getByRole('row', { name: /^Tiempo total/ })).toContainText(
      /08:20\s*120:00\s*128:20/,
    )

    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_E2E_Ana_Piloto_${MES_E2E}.xlsx`)
    const hojas = await textosDelLibro(datos)
    expect([...hojas.keys()]).toEqual([`${ANA} ${MES_E2E}`])
    const textos = hojas.get(`${ANA} ${MES_E2E}`) ?? []
    expect(textos).toEqual(expect.arrayContaining(['E2E-Beech', 'Bimo', TIPO, MATRICULA, MOTOR]))
    expect(textos).toEqual(expect.arrayContaining(['QQEA - QQEB', 'QQEB - QQED', 'C208']))
    expect(textos).toEqual(expect.arrayContaining(['GRAN TOTAL']))
    // TOTAL ANTERIOR de la primera hoja = horas de su última bitácora (28/02/2031): el periodo
    // empieza el día siguiente. Autónomo · Día 100:00 y tiempo total 120:00; lo demás 00:00.
    expect(await horasDeLaFila(datos, FILA_TOTAL_ANTERIOR, COLUMNAS_DE_HORAS)).toEqual([
      '00:00',
      '00:00',
      '00:00',
      '00:00',
      '00:00',
      '00:00',
      '00:00',
      '00:00',
      '100:00',
      '00:00',
      '00:00',
      '120:00',
    ])
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('ve y descarga solo su bitácora; sus horas de la última bitácora son de solo lectura', async ({
    page,
  }) => {
    await page.goto('/horas')
    await expect(page.getByLabel('Tripulante')).toHaveCount(0)
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: 'Bitácora de PRUEBA Piloto, marzo de 2031' })
    await expect(tabla.getByRole('row')).toHaveCount(2)
    expect(await renglones(tabla)).toEqual([
      [
        '12/03/2031',
        `${MATRICULA} · ${TIPO}`,
        'QQEA - QQEB',
        '',
        '',
        '',
        '',
        '01:00',
        '',
        '',
        '01:00',
      ],
    ])
    // Las horas de la última bitácora de PRUEBA Piloto son de Darío: solo se comprueba el mes.
    await expect(
      page.getByRole('table', { name: 'Totales de la bitácora' }).getByRole('row', {
        name: /^Tiempo total/,
      }),
    ).toContainText(/^Tiempo total\s*01:00/)
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_PRUEBA_Piloto_${MES_E2E}.xlsx`)
    // Solo la suya: su vuelo del 12 y nada de Ana (QQEB - QQED ni su simulador C208).
    const hojas = await textosDelLibro(datos)
    expect([...hojas.keys()]).toEqual([`PRUEBA Piloto ${MES_E2E}`])
    const textos = hojas.get(`PRUEBA Piloto ${MES_E2E}`) ?? []
    expect(textos).toContain('QQEA - QQEB')
    expect(textos).not.toContain('QQEB - QQED')
    expect(textos).not.toContain('C208')

    await page.goto('/mis-datos')
    const seccion = page.getByRole('region', { name: 'Horas de la última bitácora' })
    await expect(seccion).toBeVisible()
    await expect(seccion.getByRole('button')).toHaveCount(0)
  })

  test('TOTAL ANTERIOR de la primera hoja = sus horas de la última bitácora', async ({ page }) => {
    // Lo que ve en Mis Datos (solo lectura): fecha y las 12 columnas en el orden del formato.
    await page.goto('/mis-datos')
    const seccion = page.getByRole('region', { name: 'Horas de la última bitácora' })
    const vacia = seccion.getByText(/Sin horas de la última bitácora registradas/)
    const datosPrevios = seccion.locator('dd')
    await expect(vacia.or(datosPrevios.first())).toBeVisible()
    const sinHoras = (await vacia.count()) > 0
    const [fecha, ...previas] = sinHoras
      ? ['', ...COLUMNAS_DE_HORAS.map(() => '00:00')]
      : (await datosPrevios.allTextContents()).map((t) => t.trim())
    expect(previas).toHaveLength(COLUMNAS_DE_HORAS.length)

    await page.goto('/horas')
    if (sinHoras) {
      await expect(
        page.getByText(
          'No hay horas de la última bitácora registradas; pídele al director de operaciones que las ingrese.',
        ),
      ).toBeVisible()
    }
    // Con fecha: un periodo que empieza el día siguiente (TOTAL ANTERIOR = exactamente esas horas).
    // Sin horas o sin fecha se usa el mes E2E y se compara con la columna «Total anterior».
    const conFecha = /^\d\d\/\d\d\/\d{4}$/.test(fecha)
    if (conFecha) {
      const desde = diaSiguiente(fecha)
      await page.getByLabel('Periodo de la bitácora').selectOption('rango')
      await page.getByLabel('Hasta').fill(desde)
      await page.getByLabel('Desde').fill(desde)
    } else {
      await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    }
    const totales = page.getByRole('table', { name: 'Totales de la bitácora' })
    await expect(totales.getByRole('row')).toHaveCount(1 + COLUMNAS_DE_HORAS.length)
    const enPantalla: string[] = []
    for (let i = 1; i <= COLUMNAS_DE_HORAS.length; i++) {
      enPantalla.push(
        (await totales.getByRole('row').nth(i).getByRole('cell').nth(1).innerText()).trim(),
      )
    }
    if (conFecha || sinHoras) expect(enPantalla).toEqual(previas)

    const { datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar bitácora (Excel)' }).click(),
    )
    const enElExcel = await horasDeLaFila(datos, FILA_TOTAL_ANTERIOR, COLUMNAS_DE_HORAS)
    expect(enElExcel).toEqual(enPantalla)
    if (conFecha || sinHoras) expect(enElExcel).toEqual(previas)
  })

  test('en Vuelo puede reportar simulador solo para sí mismo (no se guarda nada)', async ({
    page,
  }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Simulador' })
    await seccion.getByRole('button', { name: 'Reportar simulador' }).click()
    const f = page.getByRole('form', { name: 'Reportar simulador' })
    await expect(f.getByLabel('Tripulante')).toBeDisabled()
    await expect(f.getByLabel('Tripulante')).toContainText('PRUEBA Piloto')
    await expect(seccion.getByRole('button', { name: /^Eliminar sesión/ })).toHaveCount(0)
    await f.getByRole('button', { name: 'Cancelar' }).click()
    await expect(f).toHaveCount(0)
  })
})
