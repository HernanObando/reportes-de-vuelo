import { describe, expect, it } from 'vitest'
import {
  claveCorta,
  clasificarHoja,
  detectarArchivo,
  duracionDeCelda,
  fechaDeSerial,
  filaDeEncabezadoDeControl,
  leerHoras,
  leerProgramacion,
  leerVuelos,
  matriculaDeLaHoja,
  nombreNormalizado,
  normalizarTexto,
  textoDeCelda,
  tipoDeVueloDeObservaciones,
  type HojaLeida,
  type ValorLeido,
} from './importacionLectura'

/** Minutos → fracción del día, como los guarda Excel. */
const f = (horas: number, minutos = 0): number => (horas * 60 + minutos) / 1440
/** 2026-12-04 */
const SERIAL_4_DIC = 46360

const ENCABEZADO = [
  'Vuelo ',
  'Hoja N°',
  'Fecha',
  'Mes',
  'Equipo',
  'Matricula',
  'Origen',
  'Destino',
  'Taxi In',
  'Taxi Out',
  'Tiempo Total',
  'Takeoff',
  'Landing',
  'Tiempo de Vuelo',
  'Piloto',
  'Copiloto',
  'Operador',
  'Observaciones',
]

function hojaDeControl(
  filas: ValorLeido[][],
  nombre = 'TEXTRON GRAND CARAVAN HK-5429',
  extra: ValorLeido[] = [],
): HojaLeida {
  return {
    nombre,
    filas: [...Array.from({ length: 10 }, () => []), [...ENCABEZADO, ...extra], ...filas],
  }
}

/** Fila de vuelo completa; `cambios` reemplaza columnas por índice. */
function vueloFila(cambios: Record<number, ValorLeido> = {}): ValorLeido[] {
  const base: ValorLeido[] = [
    1,
    185,
    SERIAL_4_DIC,
    'diciembre',
    'C208B',
    'HK-5429',
    'skbo',
    'SKAR',
    f(15, 10),
    f(16, 54),
    f(1, 44),
    f(15, 24),
    f(16, 49),
    f(1, 25),
    'Capt. ANA PÉREZ',
    'Capt. LUIS GÓMEZ',
    'PEDRO MORA',
    'SURVEY',
  ]
  return base.map((v, i) => (i in cambios ? cambios[i] : v))
}

function hojaDeMes(
  nombre: string,
  titulo: string,
  serial: ValorLeido,
  pilotos: ValorLeido[][],
): HojaLeida {
  const filas: ValorLeido[][] = Array.from({ length: 9 }, () => [])
  filas[0] = [null, null, null, null, null, null, null, titulo]
  filas[8] = [null, serial]
  return { nombre, filas: [...filas, ...pilotos] }
}

describe('textos y nombres', () => {
  it('textoDeCelda recorta y devuelve vacío para null', () => {
    expect(textoDeCelda(null)).toBe('')
    expect(textoDeCelda('  hola ')).toBe('hola')
    expect(textoDeCelda(5)).toBe('5')
  })

  it('normalizarTexto quita tildes, mayúsculas y signos', () => {
    expect(normalizarTexto('  Cap. Pérez-Ñandú ')).toBe('CAP PEREZ NANDU')
  })

  it('nombreNormalizado quita Capt., CAP. e INST. del inicio', () => {
    expect(nombreNormalizado('Capt. JUAN Pérez')).toBe('JUAN PEREZ')
    expect(nombreNormalizado('CAP. juan  perez')).toBe('JUAN PEREZ')
    expect(nombreNormalizado('INST. Héctor Vargas')).toBe('HECTOR VARGAS')
    expect(nombreNormalizado('Capt. INST. Ana Ruiz')).toBe('ANA RUIZ')
    // Una sola palabra no se vacía; un apellido que empieza igual no es un título.
    expect(nombreNormalizado('Capt')).toBe('CAPT')
    expect(nombreNormalizado('Capelo Ruiz')).toBe('CAPELO RUIZ')
  })

  it('claveCorta usa la primera y la última palabra', () => {
    expect(claveCorta('Capt. Juan Carlos Pérez Gómez')).toBe('JUAN|GOMEZ')
    expect(claveCorta('')).toBe('|')
  })
})

describe('fechas y duraciones', () => {
  it('fechaDeSerial convierte números de serie razonables', () => {
    expect(fechaDeSerial(SERIAL_4_DIC)).toBe('2026-12-04')
    expect(fechaDeSerial(SERIAL_4_DIC + 0.75)).toBe('2026-12-04')
    expect(fechaDeSerial(36525)).toBeNull()
    expect(fechaDeSerial(73051)).toBeNull()
    expect(fechaDeSerial(Number.NaN)).toBeNull()
  })

  it('duracionDeCelda lee fracciones del día y texto H:MM', () => {
    expect(duracionDeCelda(f(1, 44))).toBe(104)
    expect(duracionDeCelda(0)).toBe(0)
    expect(duracionDeCelda('11:30')).toBe(690)
    expect(duracionDeCelda('0:75')).toBeNull()
    expect(duracionDeCelda('abc')).toBeNull()
    expect(duracionDeCelda(null)).toBeNull()
    expect(duracionDeCelda(-1)).toBeNull()
    expect(duracionDeCelda(Number.NaN)).toBeNull()
    expect(duracionDeCelda(true)).toBeNull()
  })
})

describe('matriculaDeLaHoja (H-03)', () => {
  it('busca las matrículas de la flota sin importar guiones, espacios ni mayúsculas', () => {
    expect(matriculaDeLaHoja('E2E-B200 HKE2E1', ['HKE2E1'])).toBe('HKE2E1')
    expect(matriculaDeLaHoja('C208 n-123ab', ['N123AB'])).toBe('N123AB')
    expect(matriculaDeLaHoja('C208-HK 900', ['hk-900'])).toBe('HK900')
    expect(matriculaDeLaHoja('TEXTRON GRAND CARAVAN HK-5429', ['HK5429'])).toBe('HK5429')
  })

  it('la matrícula va como palabra completa y gana la más larga', () => {
    expect(matriculaDeLaHoja('C208 HK9001', ['HK900', 'HK9001'])).toBe('HK9001')
    // HK900 no cuenta dentro de «HK9001»: se toma la matrícula colombiana del nombre.
    expect(matriculaDeLaHoja('C208 HK9001', ['HK900'])).toBe('HK9001')
    expect(matriculaDeLaHoja('B200 XHKE2E1', ['HKE2E1'])).toBeNull()
  })

  it('sin la aeronave en la flota acepta matrículas colombianas «HK» y «HJ» + números', () => {
    expect(matriculaDeLaHoja('TEXTRON GRAND CARAVAN HK-5429')).toBe('HK5429')
    expect(matriculaDeLaHoja('C208 hj-1234', [])).toBe('HJ1234')
    expect(matriculaDeLaHoja('E2E-B200 HKE2E1', ['HK900'])).toBeNull()
    expect(matriculaDeLaHoja('Resumen Vuelos', ['HK900', ''])).toBeNull()
  })
})

describe('detección de hojas', () => {
  it('reconoce la tabla de CONTROL por su encabezado y la matrícula del nombre', () => {
    const hoja = hojaDeControl([])
    expect(filaDeEncabezadoDeControl(hoja)).toBe(10)
    expect(clasificarHoja(hoja)).toMatchObject({ tipo: 'control', sinMatricula: false })
  })

  it('una hoja con la tabla pero sin matrícula en el nombre se ignora', () => {
    expect(clasificarHoja(hojaDeControl([], 'Resumen Vuelos'))).toMatchObject({
      tipo: null,
      sinMatricula: true,
    })
  })

  it('H-03: con la flota reconoce la hoja de cualquier aeronave, no solo «HK» + números', () => {
    const hoja = hojaDeControl([vueloFila({ 5: null })], 'E2E-B200 HKE2E1')
    expect(clasificarHoja(hoja)).toMatchObject({ tipo: null, sinMatricula: true })
    expect(clasificarHoja(hoja, ['HKE2E1'])).toMatchObject({
      tipo: 'control',
      matricula: 'HKE2E1',
    })
    expect(detectarArchivo([hoja], ['HKE2E1']).tipo).toBe('control')
    const [v] = leerVuelos(hoja, 'HKE2E1')
    expect(v.matricula).toBe('HKE2E1')
  })

  it('no encuentra encabezado si no es «Vuelo | Hoja»', () => {
    expect(filaDeEncabezadoDeControl({ nombre: 'X', filas: [['Vuelo', 'Otra']] })).toBeNull()
    expect(filaDeEncabezadoDeControl({ nombre: 'X', filas: [[], ['vuelo']] })).toBeNull()
  })

  it('reconoce HORAS y PROGRAMACIÓN por el título y lee el mes de B9', () => {
    expect(
      clasificarHoja(hojaDeMes('DICIEMBRE', 'REGISTRO MENSUAL HORAS DE VUELO PILOTOS ', 46357, [])),
    ).toEqual({
      nombre: 'DICIEMBRE',
      tipo: 'horas',
      anioMes: '2026-12',
      cumplida: false,
      sinMatricula: false,
      matricula: null,
    })
    expect(
      clasificarHoja(hojaDeMes('DIC', 'PROGRAMACION PILOTOS  DICIEMBRE 2026', 46357, [])),
    ).toMatchObject({ tipo: 'programacion', anioMes: '2026-12', cumplida: false })
    expect(
      clasificarHoja(hojaDeMes('DIC', 'PROGRAMACIÓN CUMPLIDA PILOTOS', 46357, [])),
    ).toMatchObject({ tipo: 'programacion', cumplida: true })
  })

  it('el mes puede venir como texto AAAA-MM-DD; si no se puede leer queda sin mes', () => {
    const titulo = 'REGISTRO MENSUAL HORAS DE VUELO PILOTOS'
    expect(clasificarHoja(hojaDeMes('A', titulo, '2026-12-01', [])).anioMes).toBe('2026-12')
    expect(clasificarHoja(hojaDeMes('A', titulo, '2026-02-30', [])).anioMes).toBeNull()
    expect(clasificarHoja(hojaDeMes('A', titulo, 'hola', [])).anioMes).toBeNull()
    expect(clasificarHoja(hojaDeMes('A', titulo, null, [])).anioMes).toBeNull()
    expect(clasificarHoja({ nombre: 'A', filas: [] }).tipo).toBeNull()
  })

  it('ignora las hojas que no son de datos', () => {
    expect(clasificarHoja({ nombre: 'DASHBOARD', filas: [['Resumen']] }).tipo).toBeNull()
    expect(clasificarHoja({ nombre: 'LISTA ', filas: [[null, 'Festivos']] }).tipo).toBeNull()
  })

  it('detectarArchivo decide el tipo del libro o explica por qué no', () => {
    const control = hojaDeControl([])
    const horas = hojaDeMes('ENERO', 'HORAS DE VUELO', 46357, [])
    expect(detectarArchivo([control, { nombre: 'DASHBOARD', filas: [] }])).toMatchObject({
      tipo: 'control',
      problema: null,
    })
    expect(detectarArchivo([{ nombre: 'X', filas: [] }])).toMatchObject({
      tipo: null,
      problema: expect.stringContaining('No se reconoce'),
    })
    expect(detectarArchivo([control, horas])).toMatchObject({
      tipo: null,
      problema: expect.stringContaining('mezcla'),
    })
  })
})

describe('leerVuelos', () => {
  it('lee una fila completa de la plantilla', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila()]))
    expect(v).toEqual({
      hoja: 'TEXTRON GRAND CARAVAN HK-5429',
      fila: 12,
      numero: '1',
      numeroHoja: '185',
      fecha: '2026-12-04',
      matricula: 'HK5429',
      origen: 'SKBO',
      destino: 'SKAR',
      encendido: '15:10',
      apagado: '16:54',
      despegue: '15:24',
      aterrizaje: '16:49',
      totalMin: 104,
      vueloMin: 85,
      piloto: 'Capt. ANA PÉREZ',
      copiloto: 'Capt. LUIS GÓMEZ',
      operador: 'PEDRO MORA',
      observaciones: 'SURVEY',
      combustible: [],
      problemas: [],
      avisos: [],
    })
  })

  it('no lee nada si la hoja no tiene la tabla', () => {
    expect(leerVuelos({ nombre: 'X HK900', filas: [] })).toEqual([])
  })

  it('ignora las filas vacías aunque tengan el consecutivo de la columna A', () => {
    const vacia: ValorLeido[] = [2, null, null, 'enero']
    expect(leerVuelos(hojaDeControl([vacia, vueloFila(), []]))).toHaveLength(1)
  })

  it('usa la matrícula de la hoja si la fila no la trae, y «N/A» como sin operador', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila({ 5: null, 16: 'N/A' })], 'B200 HK900'))
    expect(v).toMatchObject({ matricula: 'HK900', operador: '' })
    const [sinOperador] = leerVuelos(hojaDeControl([vueloFila({ 16: null })]))
    expect(sinOperador.operador).toBe('')
  })

  it('sin matrícula en la fila ni en el nombre de la hoja, la matrícula queda vacía', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila({ 5: null })], 'Hoja sin matrícula'))
    expect(v.matricula).toBe('')
  })

  it('calcula el tiempo total y el de vuelo por diferencia cuando las celdas están vacías', () => {
    const [v] = leerVuelos(
      hojaDeControl([
        vueloFila({ 8: f(23, 30), 9: f(0, 20), 10: null, 11: '10:00', 12: '10:50', 13: null }),
      ]),
    )
    expect(v).toMatchObject({ encendido: '23:30', apagado: '00:20', totalMin: 50, vueloMin: 50 })
    expect(v.problemas).toEqual([])
  })

  it('acepta horas como texto y descarta las inválidas', () => {
    const [v] = leerVuelos(
      hojaDeControl([
        vueloFila({ 8: '9:05', 9: '25:00', 10: '1:30', 11: 'abc', 12: -1, 13: null }),
      ]),
    )
    expect(v).toMatchObject({ encendido: '09:05', apagado: null, despegue: null, aterrizaje: null })
    expect(v.totalMin).toBe(90)
  })

  it('marca como problema la fecha inválida y la falta de tiempo total', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila({ 2: 'ayer', 8: null, 9: null, 10: null })]))
    expect(v.fecha).toBeNull()
    expect(v.totalMin).toBeNull()
    expect(v.problemas).toEqual(['La fecha no es válida.', 'No tiene tiempo total.'])
  })

  it('avisa si no hay tiempo de vuelo', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila({ 11: null, 12: null, 13: null })]))
    expect(v.vueloMin).toBeNull()
    expect(v.avisos).toEqual(['No tiene tiempo de vuelo: se carga en 0.'])
  })

  it('lee «Vuelo» y «Hoja N°» como texto si no son números enteros', () => {
    const [v] = leerVuelos(hojaDeControl([vueloFila({ 0: ' A-1 ', 1: null })]))
    expect(v).toMatchObject({ numero: 'A-1', numeroHoja: null })
    expect(leerVuelos(hojaDeControl([vueloFila({ 0: 2.5 })]))[0].numero).toBe('2.5')
  })

  it('lee las columnas de combustible si el archivo las trae', () => {
    const extra: ValorLeido[] = ['Combustible total', 'Notas', 'FUEL remanente']
    const fila = [...vueloFila(), '120 lb', 'x', null]
    const [v] = leerVuelos(hojaDeControl([fila], undefined, extra))
    expect(v.combustible).toEqual([{ titulo: 'Combustible total', valor: '120 lb' }])
  })
})

describe('tipo de vuelo', () => {
  it.each([
    ['Vuelo FERRY a Bogotá', 'ferry'],
    ['survey de la zona', 'survey'],
    ['Test flight', 'test_flight'],
    ['prueba de motor', 'test_flight'],
    ['Comprobación', 'test_flight'],
    ['entrenamiento de pilotos', 'entrenamiento'],
    ['Training', 'entrenamiento'],
    ['proficiencia', 'entrenamiento'],
    ['chequeo', 'entrenamiento'],
    ['check ride', 'entrenamiento'],
    ['carga normal', null],
    ['', null],
  ])('%s → %s', (observaciones, esperado) => {
    expect(tipoDeVueloDeObservaciones(observaciones)).toBe(esperado)
  })
})

describe('leerHoras', () => {
  it('lee las horas de las filas de pilotos con nombre (10 a 15; de la 16 en adelante es resumen)', () => {
    const hoja = hojaDeMes('DICIEMBRE', 'HORAS', 46357, [
      ['Capt. ANA PÉREZ', null, null, null, f(11), null, '1:30', 0, 'x', true],
      [null, f(5)],
      ['TOTAL', f(5)],
      ['Capt. LUIS GÓMEZ', f(2)],
      [],
      // Fila 15: sexto piloto del formato anterior.
      ['Capt. SEXTO', f(9)],
      // Fila 16: resumen semanal, no se lee.
      ['Capt. FUERA', f(7)],
    ])
    expect(leerHoras(hoja, '2026-12')).toEqual([
      { hoja: 'DICIEMBRE', fila: 10, nombre: 'Capt. ANA PÉREZ', fecha: '2026-12-04', minutos: 660 },
      { hoja: 'DICIEMBRE', fila: 10, nombre: 'Capt. ANA PÉREZ', fecha: '2026-12-06', minutos: 90 },
      {
        hoja: 'DICIEMBRE',
        fila: 13,
        nombre: 'Capt. LUIS GÓMEZ',
        fecha: '2026-12-01',
        minutos: 120,
      },
      { hoja: 'DICIEMBRE', fila: 15, nombre: 'Capt. SEXTO', fecha: '2026-12-01', minutos: 540 },
    ])
  })

  it('solo lee los días del mes (febrero)', () => {
    const celdas: ValorLeido[] = ['Capt. ANA', ...Array.from({ length: 31 }, () => f(1))]
    const hoja = hojaDeMes('FEBRERO', 'HORAS', 46054, [celdas])
    expect(leerHoras(hoja, '2027-02')).toHaveLength(28)
  })
})

describe('leerProgramacion', () => {
  it('lee los estados por letra, incluida V/E como vuelo, y separa lo que no reconoce', () => {
    const hoja = hojaDeMes('DIC', 'PROGRAMACION PILOTOS', 46357, [
      ['Capt. ANA PÉREZ', 'V', 'l', ' R ', 'S', 'E', 'B', 'VA', 'O', 'V/E', 'X', null, ''],
    ])
    const { dias, noReconocidas } = leerProgramacion(hoja, '2026-12')
    expect(dias.map((d) => [d.fecha.slice(8), d.estado])).toEqual([
      ['01', 'vuelo'],
      ['02', 'libre'],
      ['03', 'reserva'],
      ['04', 'simulador'],
      ['05', 'escuela_tierra'],
      ['06', 'blanco'],
      ['07', 'vacaciones'],
      ['08', 'operaciones'],
      ['09', 'vuelo'],
    ])
    expect(noReconocidas).toEqual([
      { hoja: 'DIC', fila: 10, nombre: 'Capt. ANA PÉREZ', fecha: '2026-12-10', texto: 'X' },
    ])
  })
})
