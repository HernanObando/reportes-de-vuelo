/**
 * Vuelos externos (Fase 9.3b, ADR-0021; decisiones de Darío, 14-dic-2026). Vuelos de un piloto por
 * fuera de la compañía, en una aeronave escrita a mano: van en su bitácora (renglón propio) y en
 * sus horas y fatiga, pero no en el Historial ni en las horas de la flota.
 *
 * Corre después de 15-bitacora (marzo de 2031, E2E-Ana Piloto). Lo que registra:
 *   E1  25/03  autónomo, 08:00–09:30 COL, instrumentos 00:20, soporte PDF
 *       → renglón propio ANTES del de V7 (18:20 COL del mismo día): Autónomo Día 01:10, Instrum
 *         00:20, tiempo total 01:30; OBSERVACIONES «Vuelo externo – E2E-Aerotaxi».
 *   E2  26/03  copiloto, reportado en UTC 23:00–00:30 Z (= 18:00–19:30 COL), sin soporte
 *       → Copiloto Noche 01:30. Después el director lo corrige y lo elimina.
 * Solo datos E2E: la limpieza borra los vuelos externos de los tripulantes E2E- (con sus soportes)
 * antes que su ficha. Del piloto PRUEBA solo se abre el formulario: no se guarda nada.
 */
import { expect, type Locator } from '@playwright/test'
import { AERONAVES, MES_E2E, TRIPULANTES } from './apoyo/constantes.ts'
import { comoRol, dialogo, esperarAviso, llenarTiempo, pdfDePrueba, test } from './apoyo/pruebas.ts'

const ANA = TRIPULANTES.ana.nombre
const COMPANIA = 'E2E-Aerotaxi'
const MATRICULA = 'NE2E77'
const SOPORTE = 'e2e-vuelo-externo.pdf'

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

interface Externo {
  fecha: string
  cargo: 'Copiloto' | 'Autónomo (piloto al mando)' | 'Entrenamiento'
  referencia: 'COL' | 'UTC'
  encendido: string
  apagado: string
  instrumentos?: string
}

async function llenar(f: Locator, e: Externo) {
  await f.getByLabel('Tripulante').selectOption({ label: ANA })
  await f.getByLabel('Fecha del vuelo').fill(e.fecha)
  await f.getByLabel('Compañía u operador').fill(COMPANIA)
  await f.getByLabel('Cargo en ese vuelo').selectOption({ label: e.cargo })
  await f.getByLabel('Marca', { exact: true }).fill('E2E-Cessna')
  await f.getByLabel('Clase').selectOption('Mono')
  await f.getByLabel('Tipo', { exact: true }).fill('E2E-C208')
  await f.getByLabel('Matrícula').fill(MATRICULA)
  await f.getByLabel('Origen (OACI)').fill('QQEX')
  await f.getByLabel('Destino (OACI)').fill('QQEY')
  await f.getByLabel('Horas reportadas en').selectOption(e.referencia)
  await llenarTiempo(f, 'Hora encendido', e.encendido)
  await llenarTiempo(f, 'Hora apagado', e.apagado)
  if (e.instrumentos) await llenarTiempo(f, 'Tiempo instrumentos (HH:MM)', e.instrumentos)
}

test.describe('director', () => {
  test.describe.configure({ mode: 'serial' })
  test.use(comoRol('director'))

  test('E1: registra un vuelo externo de Ana con soporte (sin compañía no guarda)', async ({
    page,
  }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Vuelos externos' })
    await seccion.getByRole('button', { name: 'Registrar vuelo externo' }).click()
    const f = page.getByRole('form', { name: 'Registrar vuelo externo' })
    await llenar(f, {
      fecha: '2031-03-25',
      cargo: 'Autónomo (piloto al mando)',
      referencia: 'COL',
      encendido: '08:00',
      apagado: '09:30',
      instrumentos: '00:20',
    })
    await expect(f.getByTestId('calculo-tiempo-externo')).toHaveText('Tiempo total: 01:30')
    await f.getByLabel('Compañía u operador').fill('')
    await f.getByRole('button', { name: 'Guardar vuelo externo' }).click()
    await expect(f.getByText('Escribe la compañía u operador del vuelo.')).toBeVisible()
    await f.getByLabel('Compañía u operador').fill(COMPANIA)
    await f.getByLabel('Soporte del vuelo (opcional)').setInputFiles(await pdfDePrueba(SOPORTE))
    await f.getByRole('button', { name: 'Guardar vuelo externo' }).click()
    await esperarAviso(page, 'Vuelo externo registrado.')
    const tabla = seccion.getByRole('table', { name: 'Vuelos externos registrados' })
    await expect(tabla.getByRole('row', { name: /25\/03\/2031/ })).toContainText(
      `${ANA}${MATRICULA} · E2E-C208QQEX → QQEY${COMPANIA}Autónomo (piloto al mando)01:30`,
    )
    await expect(tabla.getByRole('button', { name: `Ver ${SOPORTE}` })).toBeVisible()
  })

  test('E2: vuelo externo como copiloto reportado en UTC, sin soporte', async ({ page }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Vuelos externos' })
    await seccion.getByRole('button', { name: 'Registrar vuelo externo' }).click()
    const f = page.getByRole('form', { name: 'Registrar vuelo externo' })
    await llenar(f, {
      fecha: '2031-03-26',
      cargo: 'Copiloto',
      referencia: 'UTC',
      encendido: '23:00',
      apagado: '00:30',
    })
    await expect(f.getByLabel('Hora encendido, horas')).toHaveAccessibleDescription(/UTC/)
    await f.getByRole('button', { name: 'Guardar vuelo externo' }).click()
    await esperarAviso(page, 'Vuelo externo registrado.')
    await expect(
      seccion
        .getByRole('table', { name: 'Vuelos externos registrados' })
        .getByRole('row', { name: /26\/03\/2031/ }),
    ).toContainText('Sin soporte')
  })

  test('bitácora de Ana: cada externo en su renglón, en orden con V7 del mismo día', async ({
    page,
  }) => {
    await page.goto('/horas')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    await page.getByLabel('Mes de la bitácora').fill(MES_E2E)
    const tabla = page.getByRole('table', { name: `Bitácora de ${ANA}, marzo de 2031` })
    await expect(tabla.locator('tbody tr')).toHaveCount(6)
    const filas = await renglones(tabla)
    const vacias = (n: number) => Array<string>(n).fill('')
    const avion = ['E2E-Cessna', 'Mono', 'E2E-C208', MATRICULA, '', '']
    const observaciones = `Vuelo externo – ${COMPANIA}`
    // 25/03: el externo (08:00 COL) va antes que V7 (23:20 Z = 18:20 COL); no se unen.
    expect(filas[3]).toEqual([
      '25/03/2031',
      ...avion,
      'QQEX - QQEY',
      observaciones,
      ...vacias(8),
      '01:10',
      '',
      '00:20',
      '01:30',
    ])
    expect(filas[4].slice(0, 9)).toEqual([
      '25/03/2031',
      'E2E-Beech',
      'Bimo',
      'E2E-BE20',
      'HKE2E1',
      'E2E-PT6A',
      '850',
      'QQEB - QQEA',
      'Ferry',
    ])
    // 26/03: 18:00–19:30 COL, todo noche, como copiloto.
    expect(filas[5]).toEqual([
      '26/03/2031',
      ...avion,
      'QQEX - QQEY',
      observaciones,
      ...vacias(6),
      '01:30',
      ...vacias(4),
      '01:30',
    ])
  })

  test('cuentan en las horas de Ana (marcados «externo») y no en las horas de la flota', async ({
    page,
  }) => {
    await page.goto('/horas?fecha=2031-03-26')
    await page.getByLabel('Tripulante').selectOption({ label: ANA })
    const porAeronave = page.getByRole('table', { name: 'Tiempo volado por aeronave' })
    // E1 01:30 + E2 01:30 en la misma matrícula escrita a mano, sin tiempo de vuelo.
    await expect(porAeronave.getByRole('row', { name: `${MATRICULA} (externo)` })).toContainText(
      '03:00',
    )

    await page.goto('/direccion/horas')
    await page.getByLabel('Fecha de referencia').fill('2031-03-26')
    await expect(
      page.getByRole('table', { name: 'Tiempo de la flota por aeronave' }),
    ).toContainText(AERONAVES.principal.matricula)
    await expect(
      page.getByRole('table', { name: 'Tiempo de la flota por aeronave' }),
    ).not.toContainText(MATRICULA)
    await expect(
      page.getByRole('table', { name: 'Tiempo por piloto y aeronave' }),
    ).not.toContainText(MATRICULA)
  })

  test('no salen en el Historial de vuelos de la compañía', async ({ page }) => {
    await page.goto('/historial')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await expect(page.getByRole('link', { name: /Ver vuelo del 25\/03\/2031/ })).toHaveCount(1)
    await expect(page.getByRole('link', { name: /Ver vuelo del 26\/03\/2031/ })).toHaveCount(0)
    await expect(page.getByText(MATRICULA)).toHaveCount(0)
  })

  test('el soporte aparece en Documentos con el tipo «Vuelo externo»', async ({ page }) => {
    await page.goto('/direccion/documentos')
    await page.getByLabel('Mes', { exact: true }).fill(MES_E2E)
    await page.getByLabel('Tipo de documento').selectOption({ label: 'Vuelo externo' })
    const tabla = page.getByRole('table', { name: 'Documentos subidos' })
    await expect(tabla.getByRole('row')).toHaveCount(2) // encabezado + el de E1
    await expect(tabla).toContainText(SOPORTE)
    await expect(tabla).toContainText(`${MATRICULA} (externo)`)
    await expect(tabla).toContainText(`${COMPANIA}: QQEX → QQEY`)
  })

  test('el director corrige y elimina E2', async ({ page }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Vuelos externos' })
    await seccion
      .getByRole('button', { name: `Corregir vuelo externo del 26/03/2031 (${MATRICULA})` })
      .click()
    const f = page.getByRole('form', { name: 'Corregir vuelo externo' })
    await expect(f.getByLabel('Horas reportadas en')).toHaveValue('UTC')
    await f.getByLabel('Cargo en ese vuelo').selectOption({ label: 'Entrenamiento' })
    await f.getByRole('button', { name: 'Guardar corrección' }).click()
    await esperarAviso(page, 'Vuelo externo corregido.')
    const fila = seccion
      .getByRole('table', { name: 'Vuelos externos registrados' })
      .getByRole('row', { name: /26\/03\/2031/ })
    await expect(fila).toContainText('Entrenamiento')

    await seccion
      .getByRole('button', { name: `Eliminar vuelo externo del 26/03/2031 (${MATRICULA})` })
      .click()
    const d = dialogo(page, 'Eliminar vuelo externo')
    await d.getByRole('button', { name: 'Eliminar vuelo externo' }).click()
    await esperarAviso(page, 'Vuelo externo eliminado.')
    await expect(fila).toHaveCount(0)
  })
})

test.describe('piloto', () => {
  test.use(comoRol('piloto'))

  test('puede registrar vuelos externos solo para sí mismo; no corrige ni elimina (no se guarda nada)', async ({
    page,
  }) => {
    await page.goto('/vuelo')
    const seccion = page.getByRole('region', { name: 'Vuelos externos' })
    await seccion.getByRole('button', { name: 'Registrar vuelo externo' }).click()
    const f = page.getByRole('form', { name: 'Registrar vuelo externo' })
    await expect(f.getByLabel('Tripulante')).toBeDisabled()
    await expect(f.getByLabel('Tripulante')).toContainText('PRUEBA Piloto')
    // Los de Ana no los ve (RLS): solo los suyos.
    await expect(seccion.getByText(MATRICULA)).toHaveCount(0)
    await expect(seccion.getByRole('button', { name: /^Corregir vuelo externo/ })).toHaveCount(0)
    await expect(seccion.getByRole('button', { name: /^Eliminar vuelo externo/ })).toHaveCount(0)
    await f.getByRole('button', { name: 'Cancelar' }).click()
    await expect(f).toHaveCount(0)
  })
})
