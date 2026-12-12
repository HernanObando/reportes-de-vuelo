/**
 * Registrar vuelo (marzo de 2031, aeronave HKE2E1), todos en hora Colombia (COL). Quedan registrados estos vuelos, que usan las
 * pruebas siguientes (historial, horas, programación, reportes y cartas):
 *   V1  02/03  Ana + Carla  08:00–13:00 (05:00; vuelo 04:40)  QQEA→QQEB  Survey, combustible y PDF
 *   V2  05/03  Ana          23:30–01:00 (01:30; vuelo 01:10)  QQEB→QQED  cruza la medianoche; QQED se crea solo
 *   V4  20/03  Beto         10:00–11:00 (01:00; vuelo 00:50)  día LIBRE  (08-historial lo edita y lo elimina)
 *   V6  12/03  PRUEBA Piloto (lo registra el piloto) 09:00–10:00 (01:00; vuelo 00:50)
 */
import { expect, type Page } from '@playwright/test'
import { AERONAVES, AEROPUERTOS, TRIPULANTES } from './apoyo/constantes.ts'
import {
  comoRol,
  dialogo,
  esperarAviso,
  pdfDePrueba,
  esperarTiempo,
  llenarTiempo,
  test,
} from './apoyo/pruebas.ts'

const MATRICULA = AERONAVES.principal.matricula

interface Vuelo {
  fecha: string
  tipo: string
  hoja: string
  origen: string
  destino: string
  piloto?: string
  copiloto?: string
  operador?: string
  horas: [string, string, string, string]
}

async function llenar(page: Page, v: Vuelo) {
  await page.getByLabel('Fecha', { exact: true }).fill(v.fecha)
  await page.getByLabel('Aeronave', { exact: true }).selectOption({ label: MATRICULA })
  await page.getByLabel('Tipo de vuelo').selectOption({ label: v.tipo })
  await page.getByLabel('Hoja N°').fill(v.hoja)
  await page.getByLabel('Origen').fill(v.origen)
  await page.getByLabel('Destino').fill(v.destino)
  // La referencia horaria es obligatoria y no viene escogida (ADR-0020): estos vuelos de la
  // prueba se reportan en hora Colombia.
  const referencia = page.getByLabel('Horas reportadas en')
  await expect(referencia).toHaveValue('')
  await referencia.selectOption('COL')
  if (v.piloto) await page.getByLabel('Piloto', { exact: true }).selectOption({ label: v.piloto })
  if (v.copiloto) await page.getByLabel('Copiloto').selectOption({ label: v.copiloto })
  if (v.operador) await page.getByLabel('Operador').selectOption({ label: v.operador })
  const [encendido, apagado, despegue, aterrizaje] = v.horas
  await llenarTiempo(page, 'Hora encendido', encendido)
  await llenarTiempo(page, 'Hora apagado', apagado)
  await llenarTiempo(page, 'Hora despegue', despegue)
  await llenarTiempo(page, 'Hora aterrizaje', aterrizaje)
}

const guardar = (page: Page) => page.getByRole('button', { name: 'Guardar reporte' }).click()
const calculo = (page: Page) => page.getByTestId('calculo-tiempos')

test.describe.configure({ mode: 'serial' })

test.describe('director registra vuelos', () => {
  test.use(comoRol('director'))

  test.beforeEach(async ({ page }) => {
    await page.goto('/vuelo')
    await expect(page.getByRole('heading', { name: 'Registrar vuelo' })).toBeVisible()
  })

  test('sin datos no deja guardar y dice qué falta', async ({ page }) => {
    await page.getByLabel('Fecha', { exact: true }).fill('')
    await guardar(page)
    await expect(page.getByText('Elige la fecha del vuelo.')).toBeVisible()
    await expect(page.getByText('Elige la aeronave.')).toBeVisible()
    await expect(page.getByText('Elige el tipo de vuelo.')).toBeVisible()
    await expect(page.getByText('Elige el piloto.')).toBeVisible()
    await expect(page.getByText('Escoge si las horas son locales (COL) o UTC')).toBeVisible()
    await expect(
      page.getByText('Escribe el código OACI de origen (4 letras, ej. SKAR).'),
    ).toBeVisible()
  })

  test('V1: cálculo en vivo, visual + instrumentos, combustible, adjunto y nota ámbar', async ({
    page,
  }, info) => {
    await llenar(page, {
      fecha: '2031-03-02',
      tipo: 'Survey',
      hoja: '9101',
      origen: AEROPUERTOS.a.codigo.toLowerCase(),
      destino: AEROPUERTOS.b.codigo,
      piloto: TRIPULANTES.ana.nombre,
      copiloto: TRIPULANTES.carla.nombre,
      operador: TRIPULANTES.olga.nombre,
      horas: ['0800', '13:00', '08:10', '12:50'],
    })
    // El origen escrito en minúsculas pasa a mayúsculas; la hora «0800» queda «08:00».
    await expect(page.getByLabel('Origen')).toHaveValue(AEROPUERTOS.a.codigo)
    await esperarTiempo(page, 'Hora encendido', '08:00')
    await expect(calculo(page)).toHaveText('Tiempo total: 05:00 · Tiempo de vuelo: 04:40')

    // Visual + instrumentos mayor que el tiempo total: error.
    await llenarTiempo(page, 'Tiempo visual (HH:MM)', '04:00')
    await llenarTiempo(page, 'Tiempo instrumentos (HH:MM)', '02:00')
    await guardar(page)
    await expect(
      page.getByText('Visual + instrumentos (06:00) no pueden superar el tiempo total (05:00).'),
    ).toBeVisible()
    await llenarTiempo(page, 'Tiempo instrumentos (HH:MM)', '01:00')
    // Captura de la tarjeta completa (ventana alta para que el encabezado fijo no la tape).
    const ventana = page.viewportSize()!
    await page.setViewportSize({ width: ventana.width, height: 1400 })
    await page.screenshot({ path: info.outputPath('tiempos-pc.png') })
    await page.setViewportSize(ventana)

    // Combustible en lb y gal: 1000 lb − 120 gal × 6,7 = 196 lb (29,3 gal).
    await page.getByLabel('Tipo de combustible').selectOption({ label: 'Jet A1' })
    await page.getByLabel('Total en aeronave').fill('1000')
    await page.getByLabel('Unidad total').selectOption('lb')
    await page.getByLabel('Remanente', { exact: true }).fill('120')
    await page.getByLabel('Unidad remanente').selectOption('gal')
    await expect(page.getByTestId('calculo-combustible')).toHaveText('Consumido: 196 lb · 29,3 gal')

    await page
      .getByLabel('Documentos del vuelo')
      .setInputFiles(await pdfDePrueba('e2e-hoja-vuelo.pdf'))
    await expect(page.getByRole('list', { name: 'Archivos para adjuntar' })).toContainText(
      'e2e-hoja-vuelo.pdf',
    )
    await page
      .getByRole('textbox', { name: 'Observaciones' })
      .fill('E2E vuelo 1 con combustible y documento')

    // Nota ámbar (sin diálogo): 05:00 de 09:00 h = 55 % del límite del día.
    const nota = page.getByRole('status', { name: 'Nota sobre límites de horas' })
    await expect(nota).toContainText(
      `${TRIPULANTES.ana.nombre} llegaría al 55 % del límite del día (05:00 de 09:00 h).`,
    )
    await expect(nota).toContainText(
      `${TRIPULANTES.carla.nombre} llegaría al 55 % del límite del día (05:00 de 09:00 h).`,
    )

    await guardar(page)
    await esperarAviso(page, 'Vuelo registrado correctamente.')
    // El formulario queda limpio para el siguiente vuelo.
    await expect(page.getByLabel('Origen')).toHaveValue('')
  })

  test('V2: cruza la medianoche y crea solo el aeropuerto nuevo', async ({ page }) => {
    await llenar(page, {
      fecha: '2031-03-05',
      tipo: 'Entrenamiento',
      hoja: '9102',
      origen: AEROPUERTOS.b.codigo,
      destino: AEROPUERTOS.d.codigo,
      piloto: TRIPULANTES.ana.nombre,
      horas: ['23:30', '01:00', '23:40', '00:50'],
    })
    await expect(calculo(page)).toHaveText('Tiempo total: 01:30 · Tiempo de vuelo: 01:10')
    await guardar(page)
    await esperarAviso(page, 'Vuelo registrado correctamente.')

    await page.goto('/direccion/aeropuertos')
    const fila = page
      .getByRole('table', { name: 'Aeropuertos' })
      .getByRole('row')
      .filter({ has: page.getByRole('cell', { name: AEROPUERTOS.d.codigo, exact: true }) })
    await expect(fila).toBeVisible()
    await expect(fila.locator('[data-nivel="ambar"]')).toHaveText(/Sin descripción/)
  })

  test('límite superado: diálogo rojo; al cancelar no se guarda', async ({ page }) => {
    await llenar(page, {
      fecha: '2031-03-02',
      tipo: 'Ferry',
      hoja: '9103',
      origen: AEROPUERTOS.b.codigo,
      destino: AEROPUERTOS.a.codigo,
      piloto: TRIPULANTES.ana.nombre,
      horas: ['14:00', '18:30', '14:10', '18:20'],
    })
    await guardar(page)
    const d = dialogo(page, 'Revisa antes de guardar')
    await expect(d).toContainText(
      `${TRIPULANTES.ana.nombre} superaría el límite del día: 09:30 de 09:00 h (105 %).`,
    )
    await d.getByRole('button', { name: 'Cancelar' }).click()
    await expect(d).toHaveCount(0)
    // Sigue en el formulario con los datos (no se guardó).
    await expect(page.getByLabel('Hoja N°')).toHaveValue('9103')
  })

  test('V4: día LIBRE, aviso y «Guardar de todos modos»', async ({ page }) => {
    await llenar(page, {
      fecha: '2031-03-20',
      tipo: 'Ferry',
      hoja: '9104',
      origen: AEROPUERTOS.a.codigo,
      destino: AEROPUERTOS.b.codigo,
      piloto: TRIPULANTES.beto.nombre,
      horas: ['10:00', '11:00', '10:05', '10:55'],
    })
    await guardar(page)
    const d = dialogo(page, 'Revisa antes de guardar')
    await expect(d).toContainText(`${TRIPULANTES.beto.nombre} estaba programado en LIBRE ese día.`)
    await d.getByRole('button', { name: 'Guardar de todos modos' }).click()
    await esperarAviso(page, 'Vuelo registrado correctamente.')
  })

  test('día de VACACIONES: aviso; al cancelar no se guarda', async ({ page }) => {
    await llenar(page, {
      fecha: '2031-03-21',
      tipo: 'Ferry',
      hoja: '9105',
      origen: AEROPUERTOS.a.codigo,
      destino: AEROPUERTOS.b.codigo,
      piloto: TRIPULANTES.beto.nombre,
      horas: ['10:00', '11:00', '10:05', '10:55'],
    })
    await guardar(page)
    const d = dialogo(page, 'Revisa antes de guardar')
    await expect(d).toContainText(
      `${TRIPULANTES.beto.nombre} estaba programado en VACACIONES ese día.`,
    )
    await d.getByRole('button', { name: 'Cancelar' }).click()
  })
})

test.describe('piloto registra su vuelo', () => {
  test.use(comoRol('piloto'))

  test('V6: el piloto queda fijo (es él) y el vuelo se guarda', async ({ page }) => {
    await page.goto('/vuelo')
    const piloto = page.getByLabel('Piloto', { exact: true })
    await expect(piloto).toBeDisabled()
    await expect(piloto).toHaveValue(/.+/)
    await expect(piloto.locator('option:checked')).toHaveText('PRUEBA Piloto')
    await expect(
      page.getByText('Eres tú: un piloto solo registra sus propios vuelos.'),
    ).toBeVisible()
    await llenar(page, {
      fecha: '2031-03-12',
      tipo: 'Ferry',
      hoja: '9106',
      origen: AEROPUERTOS.a.codigo,
      destino: AEROPUERTOS.b.codigo,
      horas: ['09:00', '10:00', '09:05', '09:55'],
    })
    await expect(calculo(page)).toHaveText('Tiempo total: 01:00 · Tiempo de vuelo: 00:50')
    await guardar(page)
    await esperarAviso(page, 'Vuelo registrado correctamente.')
  })
})
