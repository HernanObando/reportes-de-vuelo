/**
 * Bitácora de horas de pilotos (Fase 9.3a, ADR-0019). Las horas salen del TIEMPO TOTAL del reporte
 * (encendido → apagado): NOCHE = minutos entre 18:00 y 06:00 hora Colombia; Instrum. = los
 * instrumentos reportados; Día = el resto. Vuelos que dejan las pruebas anteriores en marzo de 2031
 * (V1, V2 y V6, ver 07-vuelos):
 *   V1  02/03  Ana piloto  encendido 08:00–13:00  instrumentos 01:00  total 05:00
 *       → Día 04:00, Instrum 01:00
 *   V2  05/03  Ana piloto  encendido 23:30–01:00  sin instrumentos  total 01:30, tipo
 *       «Entrenamiento» → ESCUELA · Noche 01:30 (no Autónomo)
 *   V6  12/03  PRUEBA Piloto  encendido 09:00–10:00  total 01:00  → Día 01:00
 * y lo que registra esta prueba:
 *   V7  25/03  Ana piloto  reportado en UTC (escogido a mano, ADR-0020): encendido 23:20–01:10 Z
 *       (= 18:20–20:10 COL)  total 01:50  → Noche 01:50, como si se hubiera reportado en COL.
 *   S1  20/03  sesión de simulador de Ana, «Simulador estático IFR», 02:00, con certificado PDF:
 *       renglón propio con «-» en el avión y en Etapas, el tipo en Observaciones y el tiempo en
 *       Entrenador, sin sumar en el tiempo total.
 * OBSERVACIONES de los renglones de vuelo lleva el «tipo de vuelo» escogido al registrarlo (V1
 * Survey, V2 Entrenamiento, V6 Ferry, V7 Ferry; decisión de Darío, 12-dic-2026, ADR-0019).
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
const TIPO_DE_SIMULADOR = 'Simulador estático IFR'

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
  const filas = tabla.locator('tbody tr')
  const total = await filas.count()
  const resultado: string[][] = []
  for (let i = 0; i < total; i++) {
    resultado.push((await filas.nth(i).getByRole('cell').allTextContents()).map((t) => t.trim()))
  }
  return resultado
}

/** Horas (12 columnas, Simulador … Tiempo total) de la fila TOTAL, TOTAL ANTERIOR o GRAN TOTAL. */
async function filaDeTotal(tabla: Locator, titulo: string): Promise<string[]> {
  const fila = tabla
    .locator('tfoot tr')
    .filter({ has: tabla.page().getByRole('rowheader', { name: titulo, exact: true }) })
  return (await fila.getByRole('cell').allTextContents()).map((t) => t.trim())
}

/** 12 columnas de horas en 00:00 salvo las indicadas (índice: 0 Simulador … 11 Tiempo total). */
function horas(cambios: Record<number, string>): string[] {
  return Array.from({ length: 12 }, (_, i) => cambios[i] ?? '00:00')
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
    await f.getByLabel('Descripción (va en Etapas, opcional)').fill(TIPO_DE_SIMULADOR)
    await f.getByLabel('Certificado del simulador').setInputFiles(await pdfDePrueba(CERTIFICADO))
    await f.getByRole('button', { name: 'Guardar sesión' }).click()
    await esperarAviso(page, 'Sesión de simulador registrada.')
    const tabla = seccion.getByRole('table', { name: 'Sesiones de simulador' })
    await expect(tabla.getByRole('row', { name: /20\/03\/2031/ })).toContainText(
      /E2E-Ana Piloto\s*Simulador estático IFR\s*02:00/,
    )
    await expect(tabla.getByRole('button', { name: `Ver ${CERTIFICADO}` })).toBeVisible()
  })

  test('S1b: sesión de simulador sin descripción (opcional) se guarda con «-» en Etapas', async ({
    page,
  }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Simulador' })
    await seccion.getByRole('button', { name: 'Reportar simulador' }).click()
    const f = page.getByRole('form', { name: 'Reportar simulador' })
    await f.getByLabel('Tripulante').selectOption({ label: ANA })
    // Fuera de marzo de 2031 (el mes de las demás pruebas): no toca la bitácora ya verificada.
    await f.getByLabel('Fecha de la sesión').fill('2031-04-01')
    await llenarTiempo(f, 'Tiempo de simulador', '00:45')
    await f.getByLabel('Certificado del simulador').setInputFiles(await pdfDePrueba(CERTIFICADO))
    await f.getByRole('button', { name: 'Guardar sesión' }).click()
    await esperarAviso(page, 'Sesión de simulador registrada.')

    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    await page.getByLabel('Mes de la bitácora').fill('2031-04')
    const tabla = page.getByRole('table', { name: `Bitácora de ${ANA}, abril de 2031` })
    await expect(tabla.locator('tbody tr')).toHaveCount(1)
    const [fila] = await renglones(tabla)
    expect(fila?.slice(1, 9)).toEqual([...Array<string>(6).fill('-'), '-', 'Simulador'])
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
    await expect(tabla).toContainText(TIPO_DE_SIMULADOR)
  })

  test('bitácora de Ana en Horas: renglones, simulador, totales y Excel', async ({ page }) => {
    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: `Bitácora de ${ANA}, marzo de 2031` })
    await expect(tabla.locator('tbody tr')).toHaveCount(4)
    await expect(page.getByText('Hoja 1 de 1')).toBeVisible()
    // Fecha · Marca, Clase, Tipo, Matrícula, Marca motor, H.P. · Etapas · Observaciones · Simulador ·
    // Escuela (4) · Copiloto (Día, Noche, Instrum) · Autónomo (Día, Noche, Instrum) · Tiempo total.
    const avion = ['E2E-Beech', 'Bimo', TIPO, MATRICULA, MOTOR, '850']
    const vacias = (n: number) => Array<string>(n).fill('')
    // V1 (02/03) es «Survey», V2 (05/03) es «Entrenamiento» y V7 (25/03) es «Ferry» (07-vuelos):
    // sus tipos de vuelo van en OBSERVACIONES (decisión de Darío, 12-dic-2026).
    expect(await renglones(tabla)).toEqual([
      [
        '02/03/2031',
        ...avion,
        'QQEA - QQEB',
        'Survey',
        ...vacias(8),
        '04:00',
        '',
        '01:00',
        '05:00',
      ],
      // V2 es de entrenamiento: su noche va en ESCUELA · Noche, no en AUTÓNOMO (Darío, 12-dic-2026).
      [
        '05/03/2031',
        ...avion,
        'QQEB - QQED',
        'Entrenamiento',
        ...vacias(3),
        '01:30',
        ...vacias(7),
        '01:30',
      ],
      [
        '20/03/2031',
        ...Array<string>(6).fill('-'),
        TIPO_DE_SIMULADOR,
        'Simulador',
        '02:00',
        ...vacias(11),
      ],
      ['25/03/2031', ...avion, 'QQEB - QQEA', 'Ferry', ...vacias(8), '', '01:50', '', '01:50'],
    ])
    await expect(page.getByText(/Vuelos por verificar/)).toHaveCount(0)

    // Al final de la hoja, como en el Excel (0 Simulador, 3 Escuela · Noche, 8–10 Autónomo, 11
    // Tiempo total). El simulador no suma en el tiempo total: 05:00 + 01:30 + 01:50; el
    // entrenamiento (V2) sí suma.
    expect(await filaDeTotal(tabla, 'TOTAL')).toEqual(
      horas({ 0: '02:00', 3: '01:30', 8: '04:00', 9: '01:50', 10: '01:00', 11: '08:20' }),
    )
    expect(await filaDeTotal(tabla, 'TOTAL ANTERIOR')).toEqual(horas({ 8: '100:00', 11: '120:00' }))
    expect(await filaDeTotal(tabla, 'GRAN TOTAL')).toEqual(
      horas({ 0: '02:00', 3: '01:30', 8: '104:00', 9: '01:50', 10: '01:00', 11: '128:20' }),
    )

    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_E2E_Ana_Piloto_${MES_E2E}.xlsx`)
    const hojas = await textosDelLibro(datos)
    expect([...hojas.keys()]).toEqual([`${ANA} ${MES_E2E}`])
    const textos = hojas.get(`${ANA} ${MES_E2E}`) ?? []
    expect(textos).toEqual(expect.arrayContaining(['E2E-Beech', 'Bimo', TIPO, MATRICULA, MOTOR]))
    expect(textos).toEqual(
      expect.arrayContaining([
        'QQEA - QQEB',
        'Survey',
        'QQEB - QQED',
        'Entrenamiento',
        '-',
        TIPO_DE_SIMULADOR,
        'Simulador',
        'Ferry',
      ]),
    )
    expect(textos).toEqual(expect.arrayContaining(['GRAN TOTAL']))
    // TOTAL ANTERIOR de la primera hoja = horas de su última bitácora (28/02/2031): el periodo
    // empieza el día siguiente. Autónomo · Día 100:00 y tiempo total 120:00; lo demás 00:00.
    expect(await horasDeLaFila(datos, FILA_TOTAL_ANTERIOR, COLUMNAS_DE_HORAS)).toEqual(
      await filaDeTotal(tabla, 'TOTAL ANTERIOR'),
    )
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('ve y descarga solo su bitácora; sus horas de la última bitácora son de solo lectura', async ({
    page,
  }) => {
    await page.goto('/horas')
    // Su bitácora va primero: el botón se ve sin bajar.
    await expect(page.getByRole('button', { name: 'Descargar bitácora (Excel)' })).toBeInViewport()
    await expect(page.getByLabel('Tripulante')).toHaveCount(0)
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: 'Bitácora de PRUEBA Piloto, marzo de 2031' })
    await expect(tabla.locator('tbody tr')).toHaveCount(1)
    const vacias = (n: number) => Array<string>(n).fill('')
    // V6 (12/03) es «Ferry» (07-vuelos): su tipo de vuelo va en OBSERVACIONES.
    expect(await renglones(tabla)).toEqual([
      [
        '12/03/2031',
        'E2E-Beech',
        'Bimo',
        TIPO,
        MATRICULA,
        MOTOR,
        '850',
        'QQEA - QQEB',
        'Ferry',
        ...vacias(8),
        '01:00',
        '',
        '',
        '01:00',
      ],
    ])
    // Las horas de la última bitácora de PRUEBA Piloto son de Darío: solo se comprueba el mes.
    expect((await filaDeTotal(tabla, 'TOTAL')).at(-1)).toBe('01:00')
    const { descarga, datos } = await descargar(page, () =>
      page.getByRole('button', { name: 'Descargar bitácora (Excel)' }).click(),
    )
    expect(descarga.suggestedFilename()).toBe(`BITACORA_HORAS_PRUEBA_Piloto_${MES_E2E}.xlsx`)
    // Solo la suya: su vuelo del 12 y nada de Ana (QQEB - QQED ni su simulador).
    const hojas = await textosDelLibro(datos)
    expect([...hojas.keys()]).toEqual([`PRUEBA Piloto ${MES_E2E}`])
    const textos = hojas.get(`PRUEBA Piloto ${MES_E2E}`) ?? []
    expect(textos).toContain('QQEA - QQEB')
    expect(textos).not.toContain('QQEB - QQED')
    expect(textos).not.toContain(TIPO_DE_SIMULADOR)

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
    // Sin horas o sin fecha se usa el mes E2E y se compara con la fila TOTAL ANTERIOR en pantalla.
    const conFecha = /^\d\d\/\d\d\/\d{4}$/.test(fecha)
    if (conFecha) {
      const desde = diaSiguiente(fecha)
      await page.getByLabel('Periodo de la bitácora').selectOption('rango')
      await page.getByLabel('Hasta').fill(desde)
      await page.getByLabel('Desde').fill(desde)
    } else {
      await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    }
    const tabla = page.getByRole('table', { name: /^Bitácora de PRUEBA Piloto, / })
    await expect(page.getByText(/^Hoja 1 de \d+$/)).toBeVisible()
    const enPantalla = await filaDeTotal(tabla, 'TOTAL ANTERIOR')
    expect(enPantalla).toHaveLength(COLUMNAS_DE_HORAS.length)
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
