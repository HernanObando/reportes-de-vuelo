import { describe, expect, it } from 'vitest'
import type { HorasImportadasDia, RegistroHoras, VueloParaHoras } from './horas'
import {
  acumuladosAlCierreDelMes,
  aeronavesDelControl,
  filasDeControl,
  finDelMes,
  fraccionDeHora,
  fraccionDeMinutos,
  gruposDeHoja,
  HOJAS_DE_HORAS,
  HOJAS_DE_PROGRAMACION,
  hojasDelMesParaPdf,
  horasDePilotosDelMes,
  LETRA_DE_ESTADO,
  matriculaDeHoja,
  mensajeSinDatosPdf,
  mesesDeHoras,
  mesesDeProgramacion,
  mesesDelAnio,
  momentoDeGeneracion,
  nombreDeArchivo,
  nombreDeHojaDeAeronave,
  nombreDeHojaDelGrupo,
  nombreEnReporte,
  normalizarMatricula,
  programacionDelMes,
  serialDeFecha,
  textoDeFatiga,
  textoDeRevision,
  tituloDelPdf,
  tituloDeProgramacion,
  type DiaDeProgramacion,
  type VueloParaReporte,
} from './reportesAerocivil'
import { evaluarLimite } from './limites'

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

const aeronaves = [
  { id: 'a1', matricula: 'HK900', modelo: 'C208B', activa: true },
  { id: 'a2', matricula: 'HK901', modelo: null, activa: false },
]
const tripulantes = [
  { id: 'p1', nombre: 'PRUEBA Piloto' },
  { id: 'c1', nombre: 'PRUEBA Copiloto' },
]

describe('fechas, horas y nombres de Excel', () => {
  it('serialDeFecha usa el sistema 1900 de Excel (como la plantilla)', () => {
    expect(serialDeFecha('2025-12-01')).toBe(45992)
    expect(serialDeFecha('2025-12-31')).toBe(46022)
    expect(serialDeFecha('2026-12-01')).toBe(46357)
  })

  it('fraccionDeHora acepta HH:MM y HH:MM:SS; lo inválido es null', () => {
    expect(fraccionDeHora('15:10:00')).toBeCloseTo(0.631944444, 8)
    expect(fraccionDeHora('06:00')).toBe(0.25)
    expect(fraccionDeHora(null)).toBeNull()
    expect(fraccionDeHora(undefined)).toBeNull()
    expect(fraccionDeHora('25:00')).toBeNull()
    expect(fraccionDeMinutos(1440)).toBe(1)
  })

  it('matrículas: normaliza y saca la de la hoja de aeronave', () => {
    expect(normalizarMatricula(' hk-5429 ')).toBe('HK5429')
    expect(matriculaDeHoja('TEXTRON GRAND CARAVAN HK-5429')).toBe('HK5429')
    expect(matriculaDeHoja('PA31T PIPER CHEYENNE HK5195')).toBe('HK5195')
    expect(matriculaDeHoja('Resumen Vuelos')).toBeNull()
  })

  it('grupos de 5 pilotos por hoja y nombres de las hojas extra', () => {
    expect(gruposDeHoja([])).toEqual([[]])
    expect(gruposDeHoja([1, 2, 3, 4, 5, 6, 7])).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7],
    ])
    expect(nombreDeHojaDelGrupo('DIC', 0)).toBe('DIC')
    expect(nombreDeHojaDelGrupo('DIC', 1)).toBe('DIC (2)')
  })

  it('meses del año, fin de mes y hojas de las plantillas', () => {
    expect(mesesDelAnio(2026)).toHaveLength(12)
    expect(mesesDelAnio(2026)[11]).toBe('2026-12')
    expect(finDelMes('2028-02')).toBe('2028-02-29')
    expect(HOJAS_DE_HORAS[11]).toBe('DICIEMBRE')
    expect(HOJAS_DE_PROGRAMACION[10]).toBe('NOV')
  })

  it('momento de generación en hora de Colombia (UTC−5), 24 h', () => {
    // 2026-12-06 03:05 UTC = 2026-12-05 22:05 en Bogotá.
    expect(momentoDeGeneracion(new Date('2026-12-06T03:05:00Z'))).toEqual({
      fecha: '2026-12-05',
      texto: '05/12/2026 22:05',
    })
    expect(momentoDeGeneracion(new Date('2026-01-01T05:00:00Z')).texto).toBe('01/01/2026 00:00')
  })

  it('nombre de archivo por libro; un mes inválido lanza error', () => {
    expect(nombreDeArchivo('control', '2026-12')).toBe('CONTROL_VUELOS_2026-12.xlsx')
    expect(nombreDeArchivo('horas', '2026-12')).toBe(
      'HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.xlsx',
    )
    expect(nombreDeArchivo('programada', '2026-01')).toBe('PROGRAMACION_PILOTOS_2026-01.xlsx')
    expect(nombreDeArchivo('cumplida', '2026-01')).toBe(
      'PROGRAMACION_PILOTOS_CUMPLIDA_2026-01.xlsx',
    )
    expect(() => nombreDeArchivo('control', '2026-13')).toThrow(RangeError)
  })
})

describe('PDF de los reportes (Fase 7.2)', () => {
  it('nombre del PDF: el mismo del Excel con extensión .pdf', () => {
    expect(nombreDeArchivo('control', '2026-12', 'pdf')).toBe('CONTROL_VUELOS_2026-12.pdf')
    expect(nombreDeArchivo('cumplida', '2026-12', 'pdf')).toBe(
      'PROGRAMACION_PILOTOS_CUMPLIDA_2026-12.pdf',
    )
  })

  it('hojas del mes: la del mes y una más por cada 5 pilotos', () => {
    expect(hojasDelMesParaPdf('DICIEMBRE', 0)).toEqual(['DICIEMBRE'])
    expect(hojasDelMesParaPdf('DICIEMBRE', 5)).toEqual(['DICIEMBRE'])
    expect(hojasDelMesParaPdf('DIC', 6)).toEqual(['DIC', 'DIC (2)'])
    expect(hojasDelMesParaPdf('DIC', 11)).toEqual(['DIC', 'DIC (2)', 'DIC (3)'])
  })

  it('mensaje sin datos y título del PDF, con el mes en palabras', () => {
    expect(mensajeSinDatosPdf('control', '2026-06')).toBe(
      'No hay vuelos registrados de enero a junio de 2026 en ninguna aeronave: no se generó el PDF de control de vuelos.',
    )
    expect(mensajeSinDatosPdf('horas', '2026-06')).toBe(
      'Ningún piloto tiene horas en junio de 2026: no se generó el PDF de horas de pilotos.',
    )
    expect(mensajeSinDatosPdf('cumplida', '2026-06')).toBe(
      'No hay programación cumplida en junio de 2026: no se generó el PDF de programación cumplida.',
    )
    expect(tituloDelPdf('control', '2026-12')).toBe('Control de vuelos · diciembre de 2026')
    expect(tituloDelPdf('horas', '2026-12')).toBe(
      'Horas diarias, quincenales y mensuales de pilotos · diciembre de 2026',
    )
    expect(tituloDelPdf('cumplida', '2026-01')).toBe(
      'Programación cumplida de pilotos · enero de 2026',
    )
    expect(() => tituloDelPdf('horas', '2026-00')).toThrow(RangeError)
  })
})

describe('nombres de los tripulantes y de las hojas nuevas de aeronave', () => {
  it('«Capt.» antes del nombre de pilotos y copilotos, sin repetirlo', () => {
    expect(nombreEnReporte('PRUEBA Copiloto')).toBe('Capt. PRUEBA Copiloto')
    expect(nombreEnReporte('  Ana Pérez ')).toBe('Capt. Ana Pérez')
    expect(nombreEnReporte('Capt. Ana Pérez')).toBe('Capt. Ana Pérez')
    expect(nombreEnReporte('CAPT Ana')).toBe('CAPT Ana')
    expect(nombreEnReporte('Captain Ana')).toBe('Capt. Captain Ana')
    expect(nombreEnReporte('  ')).toBe('')
  })

  it('hoja nueva: «<modelo> <matrícula>», válida para Excel y sin repetir', () => {
    expect(nombreDeHojaDeAeronave('HK900', 'B200', [])).toBe('B200 HK900')
    expect(nombreDeHojaDeAeronave('HK901', null, [])).toBe('HK901')
    expect(nombreDeHojaDeAeronave('HK-1', "'A/B:C*[D]?\\E'", [])).toBe('A B C D E HK-1')
    const largo = nombreDeHojaDeAeronave('HK5555', 'TEXTRON GRAND CARAVAN EX 208B', [])
    expect(largo).toBe('TEXTRON GRAND CARAVAN EX HK5555')
    expect(largo).toHaveLength(31)
    expect(nombreDeHojaDeAeronave('', '', [])).toBe('AERONAVE')
    expect(nombreDeHojaDeAeronave('HK900', 'B200', ['b200 hk900'])).toBe('B200 HK900 (2)')
    expect(
      nombreDeHojaDeAeronave('HK5555', 'TEXTRON GRAND CARAVAN EX 208B', [
        largo,
        `${largo.slice(0, 27)} (2)`,
      ]),
    ).toBe('TEXTRON GRAND CARAVAN EX HK (3)')
  })

  it('llevan hoja las aeronaves activas y las inactivas con vuelos', () => {
    const flota = [
      { id: 'a1', matricula: 'HK900', modelo: 'B200', activa: true },
      { id: 'a2', matricula: 'HK-901', modelo: null, activa: false },
      { id: 'a3', matricula: 'HK902', modelo: null, activa: false },
    ]
    const filas = filasDeControl([vuelo({ aeronaveId: 'a2' })], flota, tripulantes, '2026-12')
    expect(aeronavesDelControl(flota, filas).map((a) => a.matricula)).toEqual(['HK900', 'HK-901'])
  })
})

describe('CONTROL DE VUELOS', () => {
  it('toma el año hasta fin del mes, en orden de fecha y encendido, numerado por aeronave', () => {
    const filas = filasDeControl(
      [
        vuelo({ fecha: '2026-12-04', horaEncendido: '15:10:00' }),
        vuelo({ fecha: '2026-12-04', horaEncendido: '08:00:00', aeronaveId: 'a2' }),
        vuelo({ fecha: '2026-11-04', horaEncendido: null }),
        vuelo({ fecha: '2025-12-31' }), // otro año
        vuelo({ fecha: '2027-01-01' }), // después del mes
      ],
      aeronaves,
      tripulantes,
      '2026-12',
    )
    expect(filas.map((f) => [f.fecha, f.matricula, f.numeroEnAeronave])).toEqual([
      ['2026-11-04', 'HK900', 1],
      ['2026-12-04', 'HK901', 1],
      ['2026-12-04', 'HK900', 2],
    ])
  })

  it('en el mismo día, un vuelo sin hora de encendido va primero', () => {
    const filas = filasDeControl(
      [
        vuelo({ observaciones: 'CON HORA', horaEncendido: '07:00:00' }),
        vuelo({ observaciones: 'SIN HORA', horaEncendido: null }),
        vuelo({ observaciones: 'OTRA', horaEncendido: '06:00:00' }),
      ],
      aeronaves,
      tripulantes,
      '2026-12',
    )
    expect(filas.map((f) => f.observaciones)).toEqual(['SIN HORA', 'OTRA', 'CON HORA'])
  })

  it('ordena el día por hora Colombia (ADR-0020) e imprime las horas tal como se reportaron', () => {
    const filas = filasDeControl(
      [
        vuelo({ observaciones: 'COL 08:00', horaEncendido: '08:00:00' }),
        // 12:00 UTC = 07:00 COL: va antes, aunque «12:00» sea mayor.
        vuelo({ observaciones: 'UTC 12:00', horaEncendido: '12:00:00', referenciaHoraria: 'UTC' }),
      ],
      aeronaves,
      tripulantes,
      '2026-12',
    )
    expect(filas.map((f) => f.observaciones)).toEqual(['UTC 12:00', 'COL 08:00'])
    expect(filas[0].taxiIn).toBeCloseTo(12 / 24)
  })

  it('el mes elegido corta el periodo (noviembre no incluye diciembre)', () => {
    const filas = filasDeControl(
      [vuelo({ fecha: '2026-12-04' }), vuelo({ fecha: '2026-11-30' })],
      aeronaves,
      tripulantes,
      '2026-11',
    )
    expect(filas.map((f) => f.fecha)).toEqual(['2026-11-30'])
  })

  it('arma los valores de cada columna', () => {
    const [f] = filasDeControl([vuelo({})], aeronaves, tripulantes, '2026-12')
    expect(f).toMatchObject({
      hoja: 185,
      fechaSerial: serialDeFecha('2026-12-04'),
      mes: 'diciembre',
      equipo: 'C208B',
      matricula: 'HK900',
      origen: 'SKBO',
      destino: 'SKAR',
      piloto: 'Capt. PRUEBA Piloto',
      copiloto: 'Capt. PRUEBA Copiloto',
      operador: 'PEDRO MORA',
      observaciones: 'SURVEY',
    })
    expect(f.taxiIn).toBeCloseTo(0.631944444, 8)
    expect(f.taxiOut).toBeCloseTo(0.704166667, 8)
    expect(f.despegue).toBeCloseTo(0.641666667, 8)
    expect(f.aterrizaje).toBeCloseTo(0.700694444, 8)
    expect(f.tiempoTotal).toBeCloseTo(104 / 1440, 10)
    expect(f.tiempoVuelo).toBeCloseTo(85 / 1440, 10)
  })

  it('cruce de medianoche, datos que faltan y textos vacíos', () => {
    const [f] = filasDeControl(
      [
        vuelo({
          aeronaveId: 'desconocida',
          numeroHoja: 'A-12',
          horaEncendido: '23:30:00',
          horaApagado: '01:00:00',
          horaDespegue: '23:40:00',
          horaAterrizaje: '00:50:00',
          copilotoId: null,
          pilotoId: 'otro',
          operador: null,
          observaciones: null,
        }),
      ],
      aeronaves,
      tripulantes,
      '2026-12',
    )
    expect(f.taxiOut).toBeCloseTo(1 + 60 / 1440, 10)
    expect(f.aterrizaje).toBeCloseTo(1 + 50 / 1440, 10)
    expect(f).toMatchObject({
      hoja: 'A-12',
      matricula: '',
      equipo: '',
      piloto: '',
      copiloto: '',
      operador: '',
      observaciones: '',
    })
    const [sinDatos] = filasDeControl(
      [
        vuelo({
          aeronaveId: 'a2',
          numeroHoja: null,
          horaEncendido: null,
          horaApagado: null,
          horaDespegue: null,
          horaAterrizaje: '10:00:00',
        }),
      ],
      aeronaves,
      tripulantes,
      '2026-12',
    )
    expect(sinDatos).toMatchObject({
      hoja: '',
      equipo: '',
      taxiIn: null,
      taxiOut: null,
      despegue: null,
    })
    expect(sinDatos.aterrizaje).toBeCloseTo(10 / 24, 10)
  })

  it('texto de la revisión', () => {
    expect(
      textoDeRevision({ codigo: 'X', revision: 'Rev. Original', fechaRevision: 'Abril de 2025' }),
    ).toBe('Rev. Original Abril de 2025')
  })
})

describe('HORAS DIARIAS, QUINCENALES Y MENSUALES', () => {
  const reg = (fecha: string, minutos: number): RegistroHoras => ({
    fecha,
    minutos,
    origen: 'vuelo',
  })

  it('acumulados al cierre: día máximo, quincena mayor, mes, trimestre y año hasta fin de mes', () => {
    const registros = [
      reg('2026-12-02', 60),
      reg('2026-12-02', 30), // mismo día: 90
      reg('2026-12-20', 120),
      reg('2026-12-21', 50), // 2.ª quincena: 170
      reg('2026-10-15', 600), // trimestre (oct-nov-dic)
      reg('2026-09-30', 1000), // fuera del trimestre, dentro del año
      reg('2025-12-31', 77), // otro año
    ]
    expect(acumuladosAlCierreDelMes(registros, '2026-12')).toEqual({
      dia: 120,
      quincena: 170,
      mes: 260,
      trimestre: 860,
      anio: 1860,
    })
    // Noviembre: trimestre sep-oct-nov y año solo hasta el 30 de noviembre.
    expect(acumuladosAlCierreDelMes(registros, '2026-11')).toEqual({
      dia: 0,
      quincena: 0,
      mes: 0,
      trimestre: 1600,
      anio: 1600,
    })
  })

  it('texto de fatiga con el estado y el porcentaje truncado', () => {
    expect(textoDeFatiga(evaluarLimite('dia', 60))).toBe('VERDE 11 %')
    expect(textoDeFatiga(evaluarLimite('mes', 2699 + 1))).toBe('AMBAR 50 %')
    expect(textoDeFatiga(evaluarLimite('quincena', 2999))).toBe('AMBAR 99 %')
    expect(textoDeFatiga(evaluarLimite('dia', 540))).toBe('ROJO 100 %')
  })

  const vuelos: VueloParaHoras[] = [
    { fecha: '2026-12-01', pilotoId: 'p1', copilotoId: 'c1', tiempoTotalMin: 120 },
    { fecha: '2026-12-08', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 300 },
    { fecha: '2026-12-31', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 60 },
  ]
  const importadas: HorasImportadasDia[] = [
    { tripulanteId: 'i1', fecha: '2026-12-15', minutos: 45 },
    { tripulanteId: 'p1', fecha: '2026-12-02', minutos: 999 }, // mes con vuelos: no cuenta
  ]
  const conImportado = [...tripulantes, { id: 'i1', nombre: 'IMPORTADO' }, { id: 'x', nombre: 'X' }]

  it('pilotos con horas en el mes: días, total, semanas y fatiga; sin horas no salen', () => {
    const pilotos = horasDePilotosDelMes(conImportado, vuelos, importadas, '2026-12')
    expect(pilotos.map((p) => p.nombre)).toEqual([
      'Capt. PRUEBA Piloto',
      'Capt. PRUEBA Copiloto',
      'Capt. IMPORTADO',
    ])
    const [p1, c1, i1] = pilotos
    expect(p1.minutosPorDia).toHaveLength(31)
    expect(p1.minutosPorDia[0]).toBe(120)
    expect(p1.totalMin).toBe(480)
    expect(p1.semanasMin).toEqual([120, 300, 0, 60])
    // El día 8 (300 de 540 min) es el límite más exigido: 55 % → ámbar.
    expect(p1.nivel.periodo).toBe('dia')
    expect(p1.textoFatiga).toBe('AMBAR 55 %')
    expect(c1.totalMin).toBe(120)
    expect(i1.semanasMin).toEqual([0, 0, 45, 0])
  })

  it('libro de horas: enero al mes elegido con datos; los meses siguientes sin pilotos', () => {
    const meses = mesesDeHoras(conImportado, vuelos, importadas, '2026-11')
    expect(meses).toHaveLength(12)
    expect(meses[10]).toEqual({ anioMes: '2026-11', pilotos: [] })
    expect(meses[11].pilotos).toEqual([])
    const diciembre = mesesDeHoras(conImportado, vuelos, importadas, '2026-12')
    expect(diciembre[11].pilotos).toHaveLength(3)
  })
})

describe('PROGRAMACIÓN DE PILOTOS', () => {
  const dias: DiaDeProgramacion[] = [
    { tripulanteId: 'p1', fecha: '2026-12-01', estadoProgramado: 'libre', estadoCumplido: null },
    {
      tripulanteId: 'p1',
      fecha: '2026-12-02',
      estadoProgramado: 'vuelo',
      estadoCumplido: 'reserva',
    },
    {
      tripulanteId: 'p1',
      fecha: '2026-12-03',
      estadoProgramado: 'vacaciones',
      estadoCumplido: null,
    },
    { tripulanteId: 'c1', fecha: '2026-12-05', estadoProgramado: 'blanco', estadoCumplido: null },
  ]
  // p1 vuela el 1 (estaba LIBRE): en la cumplida ese día es VUELO.
  const vuelos: VueloParaHoras[] = [
    { fecha: '2026-12-01', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 60 },
  ]

  it('programada: letras de la plantilla, vacío sin asignar; solo BLANCO no sale', () => {
    const pilotos = programacionDelMes(tripulantes, dias, vuelos, [], '2026-12', 'programada')
    expect(pilotos.map((p) => p.nombre)).toEqual(['Capt. PRUEBA Piloto'])
    expect(pilotos[0].letras.slice(0, 4)).toEqual(['L', 'V', 'VA', ''])
    expect(pilotos[0].letras).toHaveLength(31)
  })

  it('cumplida: ajuste del director, luego vuelo reportado, luego lo programado', () => {
    const [p1] = programacionDelMes(tripulantes, dias, vuelos, [], '2026-12', 'cumplida')
    expect(p1.dias.slice(0, 4)).toEqual(['vuelo', 'reserva', 'vacaciones', null])
    expect(p1.letras.slice(0, 4)).toEqual(['V', 'R', 'VA', ''])
  })

  it('libro del año: 12 meses; un mes sin programación queda sin pilotos', () => {
    const meses = mesesDeProgramacion(tripulantes, dias, vuelos, [], 2026, 'cumplida')
    expect(meses).toHaveLength(12)
    expect(meses[0].pilotos).toEqual([])
    expect(meses[11].pilotos).toHaveLength(1)
  })

  it('título de la hoja y letras de todos los estados', () => {
    expect(tituloDeProgramacion('2026-12', 'programada')).toBe(
      'PROGRAMACION PILOTOS  DICIEMBRE 2026',
    )
    expect(tituloDeProgramacion('2026-12', 'cumplida')).toBe(
      'PROGRAMACION CUMPLIDA PILOTOS  DICIEMBRE 2026',
    )
    expect(Object.values(LETRA_DE_ESTADO)).toEqual(['V', 'R', 'L', 'S', 'E', 'B', 'VA', 'O'])
  })
})
