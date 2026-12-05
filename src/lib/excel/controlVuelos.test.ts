import { describe, expect, it } from 'vitest'
import { filasDeControl, serialDeFecha, type VueloParaReporte } from '@/domain/reportesAerocivil'
import { generarLibroControl } from './controlVuelos'
import { elementos, parsearXml } from './libroExcel'
import {
  abrirConExcelJs,
  estructuraDeHoja,
  leerPlantilla,
  numeroDe,
  partesXml,
  resultadoDe,
  rutaDeHoja,
} from './paraPruebas'

const encabezado = {
  codigo: '4_XCL_AVI_BOG_COL_018',
  revision: 'Rev. Original',
  fechaRevision: 'Abril de 2025',
}

const HOJA_5429 = 'TEXTRON GRAND CARAVAN HK-5429'
const HOJA_5124 = 'PIPER NAVAJO HK-5124'

const aeronaves = [
  { id: 'a1', matricula: 'HK5429', modelo: 'C208B' },
  { id: 'a2', matricula: 'HK-5124', modelo: 'PA-31' },
  { id: 'a3', matricula: 'HK900', modelo: 'PRUEBA' },
]
const tripulantes = [
  { id: 'p1', nombre: 'PRUEBA Piloto' },
  { id: 'c1', nombre: 'PRUEBA Copiloto' },
]

const vuelo = (cambios: Partial<VueloParaReporte>): VueloParaReporte => ({
  fecha: '2026-12-04',
  numeroHoja: '185',
  aeronaveId: 'a1',
  origen: 'SKBO',
  destino: 'SKAR',
  horaEncendido: '15:10:00',
  horaApagado: '16:54:00',
  horaDespegue: '15:24:00',
  horaAterrizaje: '16:49:00',
  tiempoTotalMin: 104,
  tiempoVueloMin: 85,
  pilotoId: 'p1',
  copilotoId: 'c1',
  operador: 'PEDRO MORA',
  observaciones: 'SURVEY',
  ...cambios,
})

const vuelos = [
  vuelo({ fecha: '2026-01-10', numeroHoja: '100' }),
  vuelo({ fecha: '2026-12-04' }),
  // Importado sin horas: Tiempo Total y de Vuelo sin fórmula.
  vuelo({
    fecha: '2026-12-05',
    aeronaveId: 'a2',
    numeroHoja: null,
    horaEncendido: null,
    horaApagado: null,
    horaDespegue: null,
    horaAterrizaje: null,
    tiempoTotalMin: 90,
    tiempoVueloMin: 70,
    copilotoId: null,
  }),
  // HK900 no tiene hoja en la plantilla.
  vuelo({ fecha: '2026-12-06', aeronaveId: 'a3' }),
]

async function generar(lista = vuelos) {
  const resultado = await generarLibroControl(leerPlantilla('control-vuelos'), {
    encabezado,
    filas: filasDeControl(lista, aeronaves, tripulantes, '2026-12'),
    generadoSerial: serialDeFecha('2026-12-05'),
    generadoTexto: '05/12/2026 14:30',
  })
  return {
    ...resultado,
    excel: await abrirConExcelJs(resultado.datos),
    partes: await partesXml(resultado.datos),
  }
}

describe('libro CONTROL DE VUELOS', () => {
  it('llena la hoja de cada aeronave con los vuelos del año hasta el mes', async () => {
    const { excel, partes } = await generar()
    const hoja = excel.getWorksheet(HOJA_5429)!
    expect(numeroDe(hoja.getCell('I2').value)).toBe(serialDeFecha('2026-12-05'))
    expect(hoja.getCell('I5').value).toBe('4_XCL_AVI_BOG_COL_018')
    expect(hoja.getCell('I6').value).toBe('Rev. Original Abril de 2025')
    // Encabezados de la tabla intactos.
    expect(hoja.getCell('A11').value).toBe('Vuelo ')
    const fila = (r: number) =>
      'ABCDEFGHOPQR'.split('').map((c) => resultadoDe(hoja.getCell(`${c}${r}`).value))
    expect(fila(12)).toEqual([
      1,
      100,
      expect.any(Date),
      'enero',
      'C208B',
      'HK5429',
      'SKBO',
      'SKAR',
      'PRUEBA Piloto',
      'PRUEBA Copiloto',
      'PEDRO MORA',
      'SURVEY',
    ])
    expect(numeroDe(hoja.getCell('C13').value)).toBe(serialDeFecha('2026-12-04'))
    expect(resultadoDe(hoja.getCell('D13').value)).toBe('diciembre')
    expect(numeroDe(hoja.getCell('I13').value)).toBeCloseTo(15 / 24 + 10 / 1440, 10)
    expect(numeroDe(hoja.getCell('J13').value)).toBeCloseTo(16 / 24 + 54 / 1440, 10)
    // Mes, Tiempo Total y Tiempo de Vuelo conservan las fórmulas de la tabla.
    expect((hoja.getCell('D13').value as { formula: string }).formula).toContain('TEXT(')
    expect((hoja.getCell('K13').value as { formula: string }).formula).toContain('[Taxi Out ]]')
    expect(numeroDe(hoja.getCell('K13').value)).toBeCloseTo(104 / 1440, 10)
    expect(numeroDe(hoja.getCell('N13').value)).toBeCloseTo(85 / 1440, 10)
    // Los vuelos de ejemplo de la plantilla ya no están.
    const xml = partes.get(rutaDeHoja(partes, HOJA_5429))!
    expect(xml).toContain('<dimension ref="A1:X13"/>')
    expect(xml).not.toContain('<row r="14"')
  })

  it('vuelo sin horas: tiempos guardados sin fórmula; matrícula con guion emparejada', async () => {
    const { excel } = await generar()
    const hoja = excel.getWorksheet(HOJA_5124)!
    expect(hoja.getCell('A12').value).toBe(1)
    expect(hoja.getCell('B12').value).toBeNull()
    expect(hoja.getCell('I12').value).toBeNull()
    expect(numeroDe(hoja.getCell('K12').value)).toBeCloseTo(90 / 1440, 10)
    expect(hoja.getCell('K12').formula).toBeUndefined()
    expect(numeroDe(hoja.getCell('N12').value)).toBeCloseTo(70 / 1440, 10)
    expect(hoja.getCell('P12').value).toBeNull()
  })

  it('aeronave de la plantilla sin vuelos: la tabla queda con una fila vacía', async () => {
    const { excel, partes } = await generar()
    const hoja = excel.getWorksheet('PA31T PIPER CHEYENNE HK-5195')!
    expect(hoja.getCell('A12').value).toBeNull()
    const tablas = [...partes.entries()].filter(([ruta]) => ruta.startsWith('xl/tables/'))
    const ref = (nombre: string) => {
      const xml = tablas.find(([, x]) => x.includes(`name="${nombre}"`))![1]
      const tabla = parsearXml(xml, nombre).documentElement
      return [tabla.getAttribute('ref'), elementos(tabla, 'autoFilter')[0].getAttribute('ref')]
    }
    expect(ref('Tabla24')).toEqual(['A11:R13', 'A11:R13'])
    expect(ref('Tabla243')).toEqual(['A11:R12', 'A11:R12'])
    expect(ref('Tabla242')).toEqual(['A11:R12', 'A11:R12'])
    expect(ref('DatosConsolidados')).toEqual(['A1:R4', 'A1:R4'])
    // El orden guardado de los datos de ejemplo se quita.
    expect(tablas.some(([, x]) => x.includes('<sortState'))).toBe(false)
  })

  it('Resumen Vuelos, DASHBOARD y aviso de las aeronaves sin hoja', async () => {
    const { excel, avisos } = await generar()
    expect(avisos).toEqual([
      'Aeronaves sin hoja en la plantilla (sus vuelos no salen en el libro): HK900.',
    ])
    const resumen = excel.getWorksheet('Resumen Vuelos')!
    expect(resumen.getCell('A1').value).toBe('Vuelo')
    expect(
      [2, 3, 4].map((r) => [resumen.getCell(`A${r}`).value, resumen.getCell(`F${r}`).value]),
    ).toEqual([
      [1, 'HK5429'],
      [2, 'HK5429'],
      [3, 'HK-5124'],
    ])
    expect(resumen.getCell('D3').value).toBe('diciembre')
    expect(resumen.getCell('A5').value).toBeNull()
    // Lo que no es la tabla de vuelos (resumen ejecutivo, ajustes) sigue en su sitio.
    expect(resumen.getCell('T1').value).toContain('RESUMEN EJECUTIVO')
    expect(resumen.getCell('AO2').value).not.toBeNull()
    expect(excel.getWorksheet('DASHBOARD')!.getCell('B3').value).toBe(
      'Última actualización: 05/12/2026 14:30',
    )
  })

  it('sin vuelos no hay aviso y las tablas quedan con una fila vacía', async () => {
    const { excel, avisos } = await generar([])
    expect(avisos).toEqual([])
    expect(excel.getWorksheet(HOJA_5429)!.getCell('A12').value).toBeNull()
    expect(excel.getWorksheet('Resumen Vuelos')!.getCell('A2').value).toBeNull()
  })

  it('el XML es válido, las hojas son las mismas y su estructura no cambia', async () => {
    const original = await partesXml(leerPlantilla('control-vuelos'))
    const { partes, excel } = await generar()
    for (const [ruta, xml] of partes) expect(() => parsearXml(xml, ruta)).not.toThrow()
    expect(excel.worksheets.map((w) => w.name)).toEqual([
      'DASHBOARD',
      'Resumen Vuelos',
      HOJA_5429,
      HOJA_5124,
      'PA31T PIPER CHEYENNE HK-5195',
    ])
    for (const nombre of excel.worksheets.map((w) => w.name)) {
      expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, nombre))!)).toBe(
        estructuraDeHoja(original.get(rutaDeHoja(original, nombre))!),
      )
    }
    expect(partes.get('xl/styles.xml')).toBe(original.get('xl/styles.xml'))
  })
})
