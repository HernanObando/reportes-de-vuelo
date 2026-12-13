import { describe, expect, it } from 'vitest'
import {
  aeronavesDelControl,
  filasDeControl,
  serialDeFecha,
  type AeronaveParaReporte,
  type VueloParaReporte,
} from '@/domain/reportesAerocivil'
import { generarLibroControl } from './controlVuelos'
import { elementos, parsearXml } from './libroExcel'
import {
  abrirConExcelJs,
  estructuraDeHoja,
  filasDeTabla,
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
const HOJA_5195 = 'PA31T PIPER CHEYENNE HK-5195'
/** Hoja nueva de HK900 (no tiene hoja en la plantilla). */
const HOJA_900 = 'B200 HK900'

const aeronaves: AeronaveParaReporte[] = [
  { id: 'a1', matricula: 'HK5429', modelo: 'C208B', activa: true },
  { id: 'a2', matricula: 'HK-5124', modelo: 'PA-31', activa: true },
  { id: 'a3', matricula: 'HK900', modelo: 'B200', activa: true },
  // Inactiva y sin vuelos: no lleva hoja.
  { id: 'a4', matricula: 'HK901', modelo: 'C208', activa: false },
]
/** Solo aeronaves que ya tienen hoja en la plantilla. */
const flotaDeLaPlantilla = aeronaves.slice(0, 2)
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
  referenciaHoraria: 'COL',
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
  // HK900 no tiene hoja en la plantilla: se agrega.
  vuelo({ fecha: '2026-12-06', aeronaveId: 'a3' }),
]

async function generar(lista = vuelos, flota = aeronaves) {
  const filas = filasDeControl(lista, flota, tripulantes, '2026-12')
  const resultado = await generarLibroControl(leerPlantilla('control-vuelos'), {
    encabezado,
    filas,
    aeronaves: aeronavesDelControl(flota, filas),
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
      'Capt. PRUEBA Piloto',
      'Capt. PRUEBA Copiloto',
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
    const hoja = excel.getWorksheet(HOJA_5195)!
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
    expect(ref('Tabla24_2')).toEqual(['A11:R12', 'A11:R12'])
    expect(ref('DatosConsolidados')).toEqual(['A1:R5', 'A1:R5'])
    // El orden guardado de los datos de ejemplo se quita.
    expect(tablas.some(([, x]) => x.includes('<sortState'))).toBe(false)
  })

  it('Resumen Vuelos con todos los vuelos, DASHBOARD y aviso de la hoja agregada', async () => {
    const { excel, avisos } = await generar()
    expect(avisos).toEqual(['Se agregó una hoja para las aeronaves que no tenían: «B200 HK900».'])
    const resumen = excel.getWorksheet('Resumen Vuelos')!
    expect(resumen.getCell('A1').value).toBe('Vuelo')
    expect(
      [2, 3, 4, 5].map((r) => [resumen.getCell(`A${r}`).value, resumen.getCell(`F${r}`).value]),
    ).toEqual([
      [1, 'HK5429'],
      [2, 'HK5429'],
      [3, 'HK-5124'],
      [4, 'HK900'],
    ])
    expect(resumen.getCell('D3').value).toBe('diciembre')
    expect(resumen.getCell('A6').value).toBeNull()
    // Lo que no es la tabla de vuelos (resumen ejecutivo, ajustes) sigue en su sitio.
    expect(resumen.getCell('T1').value).toContain('RESUMEN EJECUTIVO')
    expect(resumen.getCell('AO2').value).not.toBeNull()
    expect(excel.getWorksheet('DASHBOARD')!.getCell('B3').value).toBe(
      'Última actualización: 05/12/2026 14:30',
    )
  })

  it('sin vuelos ni aeronaves nuevas no hay aviso y las tablas quedan con una fila vacía', async () => {
    const { excel, avisos } = await generar([], flotaDeLaPlantilla)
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
      HOJA_5195,
      HOJA_900,
    ])
    for (const nombre of excel.worksheets.map((w) => w.name).slice(0, 5)) {
      expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, nombre))!)).toBe(
        estructuraDeHoja(original.get(rutaDeHoja(original, nombre))!),
      )
    }
    // La hoja nueva tiene la estructura de la primera hoja de aeronave de la plantilla.
    expect(
      estructuraDeHoja(partes.get(rutaDeHoja(partes, HOJA_900))!).replace(
        /Tabla24_2\[/g,
        'Tabla24[',
      ),
    ).toBe(estructuraDeHoja(original.get(rutaDeHoja(original, HOJA_5429))!))
    expect(partes.get('xl/styles.xml')).toBe(original.get('xl/styles.xml'))
  })

  it('los vuelos se ven: filas visibles, dentro de la tabla y sin filtro guardado', async () => {
    // La hoja HK-5429 de la plantilla trae un filtro guardado (Piloto = ANDRES HERNANDEZ)
    // que oculta 83 filas, entre ellas la 12; las hojas nuevas se copian de esa hoja.
    const { excel, partes } = await generar()
    const esperadas: [string, string | undefined, number[]][] = [
      [HOJA_5429, undefined, [12, 13]],
      [HOJA_5124, undefined, [12]],
      [HOJA_900, undefined, [12]],
      ['Resumen Vuelos', 'DatosConsolidados', [2, 3, 4, 5]],
    ]
    const leidas = esperadas.map(([hoja, tabla]) => ({
      hoja,
      ...filasDeTabla(partes, excel, hoja, tabla),
    }))
    expect(leidas).toEqual(
      esperadas.map(([hoja, , filas]) => ({
        hoja,
        // La tabla va del encabezado a la última fila con un vuelo…
        encabezado: filas[0] - 1,
        ultima: filas[filas.length - 1],
        criterios: 0,
        // …todas sus filas tienen un vuelo y ninguna está oculta.
        conDatos: filas,
        ocultas: [],
      })),
    )
  })

  it('aeronave sin hoja (HK900): hoja nueva copiada de la plantilla, con sus vuelos y su tabla', async () => {
    const { excel, partes } = await generar()
    const hoja = excel.getWorksheet(HOJA_900)!
    expect(numeroDe(hoja.getCell('I2').value)).toBe(serialDeFecha('2026-12-05'))
    expect(hoja.getCell('I5').value).toBe('4_XCL_AVI_BOG_COL_018')
    expect(hoja.getCell('I6').value).toBe('Rev. Original Abril de 2025')
    expect(hoja.getCell('H7').value).toBe('CONTROL DE OPERACIONES AEREAS')
    expect(hoja.getCell('A11').value).toBe('Vuelo ')
    expect('AEFOP'.split('').map((c) => resultadoDe(hoja.getCell(`${c}12`).value))).toEqual([
      1,
      'B200',
      'HK900',
      'Capt. PRUEBA Piloto',
      'Capt. PRUEBA Copiloto',
    ])
    // Fórmulas de la tabla nueva (Tabla24_2) y el mismo formato de fila que la plantilla.
    expect((hoja.getCell('K12').value as { formula: string }).formula).toBe(
      'Tabla24_2[[#This Row],[Taxi Out ]]-Tabla24_2[[#This Row],[Taxi In ]]',
    )
    const estilosFila12 = (nombre: string) =>
      [...partes.get(rutaDeHoja(partes, nombre))!.matchAll(/<c r="([A-R])12" s="(\d+)"/g)].map(
        (m) => `${m[1]}:${m[2]}`,
      )
    expect(estilosFila12(HOJA_900)).toEqual(estilosFila12(HOJA_5429))
    expect(hoja.getColumn(1).width).toBe(excel.getWorksheet(HOJA_5429)!.getColumn(1).width)
    const xml = partes.get(rutaDeHoja(partes, HOJA_900))!
    expect(xml).not.toContain('<row r="13"')
    expect(xml).not.toContain('tabSelected')
    // HK900 ya no sale en otra hoja.
    expect(excel.getWorksheet(HOJA_5429)!.getCell('F14').value).toBeNull()
  })

  it('vuelo de una aeronave desconocida: solo sale en Resumen Vuelos y se avisa', async () => {
    const { excel, avisos } = await generar(
      [vuelo({ aeronaveId: 'desconocida' })],
      flotaDeLaPlantilla,
    )
    expect(avisos).toEqual([
      'Vuelos sin hoja de aeronave (solo salen en «Resumen Vuelos»): sin matrícula.',
    ])
    expect(excel.getWorksheet('Resumen Vuelos')!.getCell('A2').value).toBe(1)
  })
})
