import { describe, expect, it } from 'vitest'
import {
  analizarImportacion,
  clavesDeVuelo,
  decisionesSugeridas,
  hayQueCargar,
  leerArchivo,
  nombreSinTitulo,
  rangoDeFechas,
  notaDeCombustible,
  type ArchivoLeido,
  type CatalogosDeImportacion,
  type DecisionesDeImportacion,
} from './importacion'
import type {
  DiaLeido,
  HojaLeida,
  HoraLeida,
  TipoDeArchivo,
  ValorLeido,
  VueloLeido,
} from './importacionLectura'

// --- Datos de prueba -----------------------------------------------------------------------

const catalogos = (cambios: Partial<CatalogosDeImportacion> = {}): CatalogosDeImportacion => ({
  aeronaves: [
    { id: 'a-900', matricula: 'HK900' },
    { id: 'a-5429', matricula: 'HK-5429' },
  ],
  tripulantes: [
    { id: 't-ana', nombre: 'Ana Pérez' },
    { id: 't-luis', nombre: 'LUIS GÓMEZ' },
  ],
  aeropuertos: ['SKBO', 'SKAR'],
  vuelos: [],
  horas: [],
  dias: [],
  ...cambios,
})

const sinDecisiones: DecisionesDeImportacion = { tripulantes: {}, sobrescribirProgramacion: false }
const decidir = (
  tripulantes: DecisionesDeImportacion['tripulantes'],
  sobrescribirProgramacion = false,
): DecisionesDeImportacion => ({ tripulantes, sobrescribirProgramacion })

const vuelo = (cambios: Partial<VueloLeido> = {}): VueloLeido => ({
  hoja: 'B200 HK900',
  fila: 12,
  numero: '1',
  numeroHoja: '185',
  fecha: '2026-12-04',
  matricula: 'HK900',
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
  ...cambios,
})

/** Cambios para que un segundo vuelo no sea el mismo que `vuelo()`. */
const OTRO_VUELO: Partial<VueloLeido> = {
  fila: 13,
  numero: '2',
  numeroHoja: '186',
  encendido: '18:00',
  totalMin: 50,
}

const hora = (cambios: Partial<HoraLeida> = {}): HoraLeida => ({
  hoja: 'DICIEMBRE',
  fila: 10,
  nombre: 'Capt. ANA PÉREZ',
  fecha: '2026-12-04',
  minutos: 660,
  ...cambios,
})

const dia = (cambios: Partial<DiaLeido> = {}): DiaLeido => ({
  hoja: 'DIC',
  fila: 10,
  nombre: 'Capt. ANA PÉREZ',
  fecha: '2026-12-04',
  estado: 'vuelo',
  ...cambios,
})

function archivo<T extends TipoDeArchivo>(
  tipo: T,
  partes: Partial<Pick<ArchivoLeido, 'vuelos' | 'horas' | 'dias' | 'noReconocidas'>>,
): ArchivoLeido & { tipo: T } {
  return {
    nombre: 'libro.xlsx',
    tipo,
    problema: null,
    hojas: [],
    vuelos: [],
    horas: [],
    dias: [],
    noReconocidas: [],
    ...partes,
  }
}

const analizarVuelos = (vuelos: VueloLeido[], cat = catalogos(), decisiones = sinDecisiones) =>
  analizarImportacion(archivo('control', { vuelos }), cat, decisiones)

// --- leerArchivo ---------------------------------------------------------------------------

const ENCABEZADO: ValorLeido[] = ['Vuelo', 'Hoja N°', 'Fecha', 'Mes', 'Equipo', 'Matricula']
const hojaControl = (nombre: string, filas: ValorLeido[][] = []): HojaLeida => ({
  nombre,
  filas: [...Array.from({ length: 10 }, () => []), ENCABEZADO, ...filas],
})
const hojaMes = (
  nombre: string,
  titulo: string,
  serial: ValorLeido,
  pilotos: ValorLeido[][] = [],
) => {
  const filas: ValorLeido[][] = Array.from({ length: 9 }, () => [])
  filas[0] = [null, null, null, null, null, null, null, titulo]
  filas[8] = [null, serial]
  return { nombre, filas: [...filas, ...pilotos] }
}

describe('leerArchivo', () => {
  it('un libro que no se reconoce trae el problema y las hojas sin nota', () => {
    const a = leerArchivo('x.xlsx', [{ nombre: 'Hoja1', filas: [] }])
    expect(a.tipo).toBeNull()
    expect(a.problema).toMatch(/No se reconoce/)
    expect(a.hojas).toEqual([
      { nombre: 'Hoja1', tipo: null, anioMes: null, cantidad: 0, nota: null },
    ])
  })

  it('H-03: lee la hoja de una aeronave de la flota cuya matrícula no es «HK» + números', () => {
    // Sin matrícula en la columna F: sale de la hoja.
    const fila: ValorLeido[] = [
      1,
      185,
      46360,
      'diciembre',
      'C208',
      null,
      'SKBO',
      'SKAR',
      null,
      null,
      0.05,
      null,
      null,
      0.04,
      'Capt. ANA',
    ]
    const hojas = [hojaControl('C208 N123AB', [fila])]
    expect(leerArchivo('control.xlsx', hojas).tipo).toBeNull()
    const a = leerArchivo('control.xlsx', hojas, ['HK900', 'N123AB'])
    expect(a.tipo).toBe('control')
    expect(a.vuelos).toHaveLength(1)
    expect(a.vuelos[0].matricula).toBe('N123AB')
    expect(a.hojas).toEqual([
      { nombre: 'C208 N123AB', tipo: 'control', anioMes: null, cantidad: 1, nota: null },
    ])
  })

  it('CONTROL: lee las hojas de aeronave e ignora las demás con su motivo', () => {
    const fila: ValorLeido[] = [
      1,
      185,
      46360,
      'diciembre',
      'B200',
      'HK900',
      'SKBO',
      'SKAR',
      null,
      null,
      0.05,
      null,
      null,
      0.04,
      'Capt. ANA',
    ]
    const a = leerArchivo('control.xlsx', [
      { nombre: 'DASHBOARD', filas: [] },
      hojaControl('Resumen Vuelos', [fila]),
      hojaControl('B200 HK900', [fila]),
    ])
    expect(a.tipo).toBe('control')
    expect(a.vuelos).toHaveLength(1)
    expect(a.hojas.map((h) => [h.nombre, h.cantidad, h.nota])).toEqual([
      ['DASHBOARD', 0, 'No es una hoja de datos: se ignora.'],
      ['Resumen Vuelos', 0, expect.stringContaining('no trae la matrícula')],
      ['B200 HK900', 1, null],
    ])
  })

  it('HORAS: lee los meses y avisa de las hojas sin mes', () => {
    const a = leerArchivo('horas.xlsx', [
      hojaMes('DICIEMBRE', 'HORAS DE VUELO', 46357, [
        ['Capt. ANA', null, null, null, 0.4583333333333333],
      ]),
      hojaMes('ENERO', 'HORAS DE VUELO', null),
    ])
    expect(a.tipo).toBe('horas')
    expect(a.horas).toHaveLength(1)
    expect(a.hojas.map((h) => [h.nombre, h.cantidad, h.nota])).toEqual([
      ['DICIEMBRE', 1, null],
      ['ENERO', 0, expect.stringContaining('No se pudo leer el mes')],
    ])
  })

  it('PROGRAMACIÓN: lee los días, separa lo que no entiende y no importa la cumplida', () => {
    const a = leerArchivo('programacion.xlsx', [
      hojaMes('DIC', 'PROGRAMACION PILOTOS', 46357, [['Capt. ANA', 'V', 'Q']]),
      hojaMes('NOV', 'PROGRAMACION CUMPLIDA PILOTOS', 46327, [['Capt. ANA', 'V']]),
      hojaMes('OCT', 'PROGRAMACION PILOTOS', null),
    ])
    expect(a.tipo).toBe('programacion')
    expect(a.dias).toHaveLength(1)
    expect(a.noReconocidas).toHaveLength(1)
    expect(a.hojas.map((h) => [h.nombre, h.cantidad, h.nota])).toEqual([
      ['DIC', 1, null],
      ['NOV', 0, expect.stringContaining('cumplida')],
      ['OCT', 0, expect.stringContaining('No se pudo leer el mes')],
    ])
  })
})

// --- Utilidades ----------------------------------------------------------------------------

describe('utilidades', () => {
  it('nombreSinTitulo quita Capt./CAP./INST. y conserva las mayúsculas', () => {
    expect(nombreSinTitulo('Capt. Ana Pérez')).toBe('Ana Pérez')
    expect(nombreSinTitulo('  INST.  HÉCTOR VARGAS ')).toBe('HÉCTOR VARGAS')
    expect(nombreSinTitulo('Capt')).toBe('Capt')
  })

  it('notaDeCombustible deja el valor original en una nota', () => {
    expect(notaDeCombustible([])).toBe('')
    expect(
      notaDeCombustible([
        { titulo: 'Combustible total', valor: '120' },
        { titulo: 'Combustible remanente', valor: '30 lb' },
      ]),
    ).toBe(
      'Combustible original (sin tipo, no se cargó): Combustible total: 120; Combustible remanente: 30 lb',
    )
  })

  it('clavesDeVuelo: número, hoja + encendido + ruta, y fecha + ruta + total + piloto', () => {
    const base = {
      aeronaveId: 'a',
      fecha: '2026-12-04',
      numeroImportado: '2026-3',
      hoja: '185',
      encendido: '15:10',
      origen: 'SKBO',
      destino: 'SKAR',
      totalMin: 104,
      piloto: 'p',
    }
    expect(clavesDeVuelo(base)).toEqual([
      'n|a|2026-3',
      'h|a|2026-12-04|185|15:10|SKBO|SKAR',
      't|a|2026-12-04|SKBO|SKAR|104|p',
    ])
    expect(clavesDeVuelo({ ...base, numeroImportado: null, hoja: '', encendido: null })).toEqual([
      't|a|2026-12-04|SKBO|SKAR|104|p',
    ])
    expect(clavesDeVuelo({ ...base, hoja: '' })[1]).toBe('h|a|2026-12-04||15:10|SKBO|SKAR')
    expect(clavesDeVuelo({ ...base, encendido: null })[1]).toBe('h|a|2026-12-04|185||SKBO|SKAR')
  })
})

// --- Vuelos --------------------------------------------------------------------------------

describe('analizarImportacion: vuelos', () => {
  it('un vuelo con todo resuelto se carga, con aeronave y tripulantes por nombre sin título', () => {
    const vista = analizarVuelos([vuelo()])
    expect(vista.contadores).toEqual({
      total: 1,
      cargar: 1,
      actualizar: 0,
      duplicados: 0,
      conflictos: 0,
      conProblemas: 0,
      conAvisos: 0,
    })
    expect(vista.filas[0]).toMatchObject({
      hoja: 'B200 HK900',
      fila: 12,
      estado: 'cargar',
      resumen: '2026-12-04 · HK900 SKBO→SKAR · 01:44',
    })
    expect(vista.carga.vuelos).toEqual([
      {
        fecha: '2026-12-04',
        aeronave_id: 'a-900',
        piloto_id: 't-ana',
        piloto_clave: null,
        copiloto_id: 't-luis',
        copiloto_clave: null,
        origen: 'SKBO',
        destino: 'SKAR',
        hora_encendido: '15:10',
        hora_apagado: '16:54',
        hora_despegue: '15:24',
        hora_aterrizaje: '16:49',
        tiempo_total_min: 104,
        tiempo_vuelo_min: 85,
        tipo_vuelo: 'survey',
        numero_hoja: '185',
        operador: 'PEDRO MORA',
        observaciones: 'SURVEY',
        numero_vuelo_importado: '2026-1',
      },
    ])
    expect(vista.meses).toEqual(['2026-12'])
    expect(hayQueCargar(vista)).toBe(true)
    expect(vista.carga.resumen).toEqual({
      meses: ['2026-12'],
      contadores: vista.contadores,
      tripulantes_nuevos: 0,
    })
  })

  it('compara la matrícula sin guion y sin importar mayúsculas', () => {
    const vista = analizarVuelos([vuelo({ matricula: 'hk5429', hoja: 'X' })])
    expect(vista.carga.vuelos[0].aeronave_id).toBe('a-5429')
  })

  it('sin copiloto, sin operador, sin observaciones y sin número: se carga con campos vacíos', () => {
    const vista = analizarVuelos([
      vuelo({
        copiloto: '',
        operador: '',
        observaciones: '',
        numero: null,
        numeroHoja: null,
        vueloMin: null,
      }),
    ])
    expect(vista.carga.vuelos[0]).toMatchObject({
      copiloto_id: null,
      operador: null,
      observaciones: null,
      numero_vuelo_importado: null,
      numero_hoja: null,
      tipo_vuelo: null,
      tiempo_vuelo_min: 0,
    })
  })

  it('una aeronave que no existe es un problema y se cuenta (nunca se crea)', () => {
    const vista = analizarVuelos([
      vuelo({ matricula: 'HK1234' }),
      vuelo({ matricula: 'HK1234', fila: 13 }),
      vuelo({ matricula: '', fila: 14 }),
    ])
    expect(vista.filas.map((f) => f.problemas)).toEqual([
      ['La aeronave HK1234 no está registrada.'],
      ['La aeronave HK1234 no está registrada.'],
      ['No tiene matrícula.'],
    ])
    expect(vista.aeronavesFaltantes).toEqual([{ codigo: 'HK1234', filas: 2 }])
    expect(hayQueCargar(vista)).toBe(false)
  })

  it('un aeropuerto que no existe o con código inválido es un problema', () => {
    const vista = analizarVuelos([
      vuelo({ origen: 'SKZZ' }),
      vuelo({ destino: 'BOG', fila: 13 }),
      vuelo({ origen: 'SKZZ', destino: 'SKZZ', fila: 14 }),
    ])
    expect(vista.filas[0].problemas).toEqual(['El aeropuerto SKZZ (origen) no está registrado.'])
    expect(vista.filas[1].problemas).toEqual(['El destino «BOG» no es un código OACI de 4 letras.'])
    expect(vista.aeropuertosFaltantes).toEqual([{ codigo: 'SKZZ', filas: 3 }])
  })

  it('los problemas de lectura (fecha, tiempo total) impiden cargar y se conservan los avisos', () => {
    const vista = analizarVuelos([
      vuelo({
        fecha: null,
        totalMin: null,
        problemas: ['La fecha no es válida.', 'No tiene tiempo total.'],
        avisos: ['aviso'],
      }),
    ])
    expect(vista.filas[0]).toMatchObject({
      estado: 'problema',
      resumen: 'sin fecha · HK900 SKBO→SKAR · —',
      problemas: ['La fecha no es válida.', 'No tiene tiempo total.'],
      avisos: ['aviso'],
    })
    expect(vista.meses).toEqual([])
  })

  it('sin piloto, o con piloto y copiloto iguales, es un problema', () => {
    const vista = analizarVuelos([
      vuelo({ piloto: '' }),
      vuelo({ copiloto: 'ANA PEREZ', fila: 13 }),
    ])
    expect(vista.filas[0].problemas).toEqual(['No tiene piloto.'])
    expect(vista.filas[1].problemas).toEqual(['El piloto y el copiloto son la misma persona.'])
  })

  describe('tripulantes que no están en la base', () => {
    const conDesconocidos = [
      vuelo({ piloto: 'Capt. Ana M. Pérez', copiloto: 'INST. Carlos Ruiz' }),
      vuelo({ piloto: 'Capt. Ana M. Pérez', copiloto: 'Capt. Carlos Ruiz', ...OTRO_VUELO }),
    ]

    it('quedan pendientes: bloquean la fila y se listan con sugerencias y usos', () => {
      const vista = analizarVuelos(conDesconocidos)
      expect(vista.contadores.conProblemas).toBe(2)
      expect(vista.filas[0].problemas).toEqual([
        'Falta resolver al tripulante «Capt. Ana M. Pérez» (piloto).',
        'Falta resolver al tripulante «INST. Carlos Ruiz» (copiloto).',
      ])
      expect(vista.desconocidos).toEqual([
        {
          clave: 'ANA M PEREZ',
          nombre: 'Capt. Ana M. Pérez',
          usos: 2,
          cargo: 'piloto',
          sugerencias: [{ id: 't-ana', nombre: 'Ana Pérez' }],
          decision: null,
        },
        {
          clave: 'CARLOS RUIZ',
          nombre: 'INST. Carlos Ruiz',
          usos: 2,
          cargo: 'copiloto',
          sugerencias: [],
          decision: null,
        },
      ])
    })

    it('asociar a uno existente, crear u omitir', () => {
      const vista = analizarVuelos(
        conDesconocidos,
        catalogos(),
        decidir({
          'ANA M PEREZ': { tipo: 'existente', id: 't-ana' },
          'CARLOS RUIZ': { tipo: 'crear' },
        }),
      )
      expect(vista.contadores.cargar).toBe(2)
      expect(vista.carga.vuelos[0]).toMatchObject({
        piloto_id: 't-ana',
        piloto_clave: null,
        copiloto_id: null,
        copiloto_clave: 'CARLOS RUIZ',
      })
      expect(vista.carga.tripulantes_nuevos).toEqual([
        { clave: 'CARLOS RUIZ', nombre: 'Carlos Ruiz', cargo: 'copiloto' },
      ])
      expect(vista.carga.resumen.tripulantes_nuevos).toBe(1)
    })

    it('un nombre creado como piloto en una fila y copiloto en otra queda como piloto', () => {
      const vista = analizarVuelos(
        [
          vuelo({ piloto: 'Ana Pérez', copiloto: 'Zoe Rey', numero: '1' }),
          vuelo({ piloto: 'Zoe Rey', copiloto: 'Ana Pérez', ...OTRO_VUELO }),
        ],
        catalogos(),
        decidir({ 'ZOE REY': { tipo: 'crear' } }),
      )
      expect(vista.carga.tripulantes_nuevos).toEqual([
        { clave: 'ZOE REY', nombre: 'Zoe Rey', cargo: 'piloto' },
      ])
    })

    it('un piloto omitido bloquea el vuelo; un copiloto omitido solo avisa', () => {
      const vista = analizarVuelos(
        [vuelo({ piloto: 'Zoe Rey' }), vuelo({ copiloto: 'Zoe Rey', fila: 13, numero: '2' })],
        catalogos(),
        decidir({ 'ZOE REY': { tipo: 'omitir' } }),
      )
      expect(vista.filas[0]).toMatchObject({
        estado: 'problema',
        problemas: ['El tripulante «Zoe Rey» (piloto) se omitió: no se carga.'],
      })
      expect(vista.filas[1]).toMatchObject({
        estado: 'cargar',
        avisos: ['El copiloto se omitió: el vuelo se carga sin copiloto.'],
      })
      expect(vista.contadores.conAvisos).toBe(1)
      expect(vista.carga.vuelos[0].copiloto_id).toBeNull()
    })

    it('un nombre repetido en la base no se asocia solo: se pide decidir entre los dos', () => {
      const cat = catalogos({
        tripulantes: [
          { id: 'a', nombre: 'Ana Pérez' },
          { id: 'b', nombre: 'ANA PEREZ' },
        ],
      })
      const vista = analizarVuelos([vuelo({ copiloto: '' })], cat)
      expect(vista.filas[0].estado).toBe('problema')
      expect(vista.desconocidos[0].sugerencias.map((s) => s.id).sort()).toEqual(['a', 'b'])
    })

    it('un vuelo con otro problema no crea al tripulante nuevo', () => {
      const vista = analizarVuelos(
        [vuelo({ piloto: 'Zoe Rey', matricula: 'HK1234' })],
        catalogos(),
        decidir({ 'ZOE REY': { tipo: 'crear' } }),
      )
      expect(vista.carga.tripulantes_nuevos).toEqual([])
    })
  })

  describe('vuelos repetidos', () => {
    const enLaBase = (cambios = {}) => ({
      aeronaveId: 'a-900',
      fecha: '2026-12-04',
      pilotoId: 't-ana',
      copilotoId: null,
      numeroHoja: '185',
      horaEncendido: '15:10:00',
      origen: 'SKBO',
      destino: 'SKAR',
      tiempoTotalMin: 104,
      numeroVueloImportado: null,
      ...cambios,
    })

    it.each([
      [
        'el mismo número de vuelo',
        {
          numeroVueloImportado: '2026-1',
          numeroHoja: null,
          horaEncendido: null,
          tiempoTotalMin: 1,
          pilotoId: 'otro',
        },
      ],
      [
        'la misma hoja, encendido y ruta',
        { numeroHoja: '185', tiempoTotalMin: 1, pilotoId: 'otro' },
      ],
      ['la misma fecha, ruta, tiempo y piloto', { numeroHoja: null, horaEncendido: null }],
    ])('ya cargado en la base: %s', (_motivo, cambios) => {
      const vista = analizarVuelos([vuelo()], catalogos({ vuelos: [enLaBase(cambios)] }))
      expect(vista.filas[0]).toMatchObject({
        estado: 'duplicado',
        avisos: ['Ya está cargado: no se vuelve a cargar.'],
      })
      expect(vista.carga.vuelos).toEqual([])
      expect(hayQueCargar(vista)).toBe(false)
    })

    it('un vuelo distinto en la base no cuenta como repetido', () => {
      const vista = analizarVuelos(
        [vuelo()],
        catalogos({
          vuelos: [enLaBase({ fecha: '2026-12-05', numeroHoja: null, horaEncendido: null })],
        }),
      )
      expect(vista.contadores.cargar).toBe(1)
    })

    it('repetido dentro del archivo: se carga el primero', () => {
      const vista = analizarVuelos([vuelo(), vuelo({ fila: 13 })])
      expect(vista.filas.map((f) => f.estado)).toEqual(['cargar', 'duplicado'])
      expect(vista.filas[1].avisos).toEqual(['Repetido en el archivo: no se vuelve a cargar.'])
      expect(vista.contadores.duplicados).toBe(1)
    })

    it('el año forma parte del número: el vuelo 1 de otro año no es el mismo', () => {
      const vista = analizarVuelos(
        [
          vuelo({ fecha: '2025-12-04', numeroHoja: null, encendido: null }),
          vuelo({ numeroHoja: '186', encendido: '18:00', totalMin: 50 }),
        ],
        catalogos({
          vuelos: [
            enLaBase({ numeroVueloImportado: '2025-1', numeroHoja: null, horaEncendido: null }),
          ],
        }),
      )
      expect(vista.filas.map((f) => f.estado)).toEqual(['duplicado', 'cargar'])
      expect(vista.carga.vuelos[0].numero_vuelo_importado).toBe('2026-1')
    })
  })

  describe('combustible sin tipo (regla provisional)', () => {
    it('se carga vacío y el valor original queda en las observaciones', () => {
      const vista = analizarVuelos([
        vuelo({ combustible: [{ titulo: 'Combustible total', valor: '120' }] }),
        vuelo({
          combustible: [{ titulo: 'Combustible total', valor: '50 gal' }],
          observaciones: '',
          ...OTRO_VUELO,
        }),
      ])
      expect(vista.filas[0]).toMatchObject({
        estado: 'cargar',
        avisos: [
          'Trae combustible sin tipo: se carga vacío y el valor original queda en las observaciones.',
        ],
      })
      expect(vista.carga.vuelos[0].observaciones).toBe(
        'SURVEY\nCombustible original (sin tipo, no se cargó): Combustible total: 120',
      )
      expect(vista.carga.vuelos[1].observaciones).toBe(
        'Combustible original (sin tipo, no se cargó): Combustible total: 50 gal',
      )
      expect(Object.keys(vista.carga.vuelos[0]).some((k) => k.startsWith('combustible'))).toBe(
        false,
      )
    })

    it('las observaciones no pasan de 2000 caracteres', () => {
      const vista = analizarVuelos([vuelo({ observaciones: 'x'.repeat(2500) })])
      expect(vista.carga.vuelos[0].observaciones).toHaveLength(2000)
    })
  })
})

// --- Horas ---------------------------------------------------------------------------------

describe('analizarImportacion: horas', () => {
  const analizar = (horas: HoraLeida[], cat = catalogos(), decisiones = sinDecisiones) =>
    analizarImportacion(archivo('horas', { horas }), cat, decisiones)

  it('carga las horas nuevas de tripulantes existentes', () => {
    const vista = analizar([hora()])
    expect(vista.filas[0]).toMatchObject({
      estado: 'cargar',
      resumen: 'Capt. ANA PÉREZ · 2026-12-04 · 11:00',
      avisos: [],
    })
    expect(vista.carga.horas).toEqual([
      { tripulante_id: 't-ana', tripulante_clave: null, fecha: '2026-12-04', minutos: 660 },
    ])
    expect(vista.meses).toEqual(['2026-12'])
  })

  it('no repite lo ya cargado y actualiza lo que cambió, mostrando el cambio', () => {
    const vista = analizar(
      [hora(), hora({ fecha: '2026-12-05', minutos: 90 })],
      catalogos({
        horas: [
          { tripulanteId: 't-ana', fecha: '2026-12-04', minutos: 660 },
          { tripulanteId: 't-ana', fecha: '2026-12-05', minutos: 60 },
        ],
      }),
    )
    expect(vista.filas.map((f) => f.estado)).toEqual(['duplicado', 'actualizar'])
    expect(vista.filas[0].avisos).toEqual(['Ya está cargado: no se vuelve a cargar.'])
    expect(vista.filas[1].avisos).toEqual(['Cambia de 01:00 a 01:30.'])
    expect(vista.carga.horas).toHaveLength(1)
    expect(vista.contadores).toMatchObject({ duplicados: 1, actualizar: 1, conAvisos: 1 })
  })

  it('avisa que no se sumarán en un mes donde el tripulante ya tiene vuelos', () => {
    const vista = analizar(
      [hora()],
      catalogos({
        vuelos: [
          {
            aeronaveId: 'a-900',
            fecha: '2026-12-20',
            pilotoId: 't-luis',
            copilotoId: 't-ana',
            numeroHoja: null,
            horaEncendido: null,
            origen: 'SKBO',
            destino: 'SKAR',
            tiempoTotalMin: 60,
            numeroVueloImportado: null,
          },
        ],
      }),
    )
    expect(vista.filas[0]).toMatchObject({
      estado: 'cargar',
      avisos: ['No se sumará: el tripulante ya tiene vuelos registrados ese mes.'],
    })
  })

  it('más de 24 horas en un día es un problema', () => {
    const vista = analizar([hora({ minutos: 1500 })])
    expect(vista.filas[0]).toMatchObject({
      estado: 'problema',
      problemas: ['Tiene más de 24 horas en un día.'],
    })
  })

  it('el mismo día repetido: igual se ignora, distinto es un problema', () => {
    const vista = analizar([
      hora(),
      hora({ hoja: 'DICIEMBRE (2)' }),
      hora({ hoja: 'DICIEMBRE (3)', minutos: 90 }),
    ])
    expect(vista.filas.map((f) => f.estado)).toEqual(['cargar', 'duplicado', 'problema'])
    expect(vista.filas[2].problemas).toEqual([
      'El archivo trae dos valores distintos para el mismo día (11:00 y 01:30).',
    ])
  })

  it('un tripulante pendiente, creado u omitido', () => {
    const horas = [
      hora({ nombre: 'Capt. ZOE REY' }),
      hora({ nombre: 'Capt. ZOE REY', fecha: '2026-12-05' }),
    ]
    const pendiente = analizar(horas)
    expect(pendiente.contadores.conProblemas).toBe(2)
    expect(pendiente.desconocidos).toMatchObject([{ clave: 'ZOE REY', usos: 2, cargo: 'piloto' }])

    const creada = analizar(horas, catalogos(), decidir({ 'ZOE REY': { tipo: 'crear' } }))
    expect(creada.carga.horas).toEqual([
      { tripulante_id: null, tripulante_clave: 'ZOE REY', fecha: '2026-12-04', minutos: 660 },
      { tripulante_id: null, tripulante_clave: 'ZOE REY', fecha: '2026-12-05', minutos: 660 },
    ])
    expect(creada.carga.tripulantes_nuevos).toEqual([
      { clave: 'ZOE REY', nombre: 'ZOE REY', cargo: 'piloto' },
    ])

    const omitida = analizar(horas, catalogos(), decidir({ 'ZOE REY': { tipo: 'omitir' } }))
    expect(omitida.filas[0].problemas).toEqual([
      'El tripulante «Capt. ZOE REY» (horas) se omitió: no se carga.',
    ])
  })
})

// --- Programación --------------------------------------------------------------------------

describe('analizarImportacion: programación', () => {
  const analizar = (
    dias: DiaLeido[],
    cat = catalogos(),
    decisiones = sinDecisiones,
    noReconocidas: ArchivoLeido['noReconocidas'] = [],
  ) => analizarImportacion(archivo('programacion', { dias, noReconocidas }), cat, decisiones)

  it('carga los días nuevos con su estado programado', () => {
    const vista = analizar([dia(), dia({ fecha: '2026-12-05', estado: 'escuela_tierra' })])
    expect(vista.filas.map((f) => [f.estado, f.resumen])).toEqual([
      ['cargar', 'Capt. ANA PÉREZ · 2026-12-04 · Vuelo'],
      ['cargar', 'Capt. ANA PÉREZ · 2026-12-05 · Escuela de tierra'],
    ])
    expect(vista.carga.programacion[0]).toEqual({
      tripulante_id: 't-ana',
      tripulante_clave: null,
      fecha: '2026-12-04',
      estado: 'vuelo',
    })
  })

  it('no repite lo ya programado y completa un día que solo tenía estado cumplido', () => {
    const vista = analizar(
      [dia(), dia({ fecha: '2026-12-05' })],
      catalogos({
        dias: [
          { tripulanteId: 't-ana', fecha: '2026-12-04', estadoProgramado: 'vuelo' },
          { tripulanteId: 't-ana', fecha: '2026-12-05', estadoProgramado: null },
        ],
      }),
    )
    expect(vista.filas.map((f) => f.estado)).toEqual(['duplicado', 'cargar'])
  })

  const conOtroEstado = catalogos({
    dias: [{ tripulanteId: 't-ana', fecha: '2026-12-04', estadoProgramado: 'libre' }],
  })

  it('lo que la app ya tiene distinto se conserva (conflicto) salvo que se confirme', () => {
    const vista = analizar([dia()], conOtroEstado)
    expect(vista.filas[0]).toMatchObject({
      estado: 'conflicto',
      avisos: ['Ya tiene «Libre» en la app: se conserva (marque «Sobrescribir» para cambiarlo).'],
    })
    expect(vista.contadores.conflictos).toBe(1)
    expect(vista.carga.programacion).toEqual([])
    expect(vista.carga.sobrescribir_programacion).toBe(false)
  })

  it('con la confirmación, se actualiza y se muestra el cambio', () => {
    const vista = analizar([dia()], conOtroEstado, decidir({}, true))
    expect(vista.filas[0]).toMatchObject({
      estado: 'actualizar',
      avisos: ['Cambia de «Libre» a «Vuelo».'],
    })
    expect(vista.carga.programacion).toHaveLength(1)
    expect(vista.carga.sobrescribir_programacion).toBe(true)
  })

  it('el mismo día repetido: igual se ignora, distinto es un problema', () => {
    const vista = analizar([
      dia(),
      dia({ hoja: 'DIC (2)' }),
      dia({ hoja: 'DIC (3)', estado: 'libre' }),
    ])
    expect(vista.filas.map((f) => f.estado)).toEqual(['cargar', 'duplicado', 'problema'])
    expect(vista.filas[2].problemas).toEqual([
      'El archivo trae dos estados distintos para el mismo día (Vuelo y Libre).',
    ])
  })

  it('lo que no se reconoce es un problema; un tripulante pendiente también', () => {
    const vista = analizar([dia({ nombre: 'Capt. ZOE REY' })], catalogos(), sinDecisiones, [
      { hoja: 'DIC', fila: 10, nombre: 'Capt. ANA', fecha: '2026-12-09', texto: 'Q' },
    ])
    expect(vista.filas.map((f) => [f.estado, f.problemas])).toEqual([
      ['problema', ['«Q» no se reconoce como un estado de programación.']],
      ['problema', ['Falta resolver al tripulante «Capt. ZOE REY» (programación).']],
    ])
    expect(vista.filas[0].resumen).toBe('Capt. ANA · 2026-12-09 · «Q»')
  })

  it('un tripulante creado se carga por su clave', () => {
    const vista = analizar(
      [dia({ nombre: 'Capt. ZOE REY' })],
      catalogos(),
      decidir({ 'ZOE REY': { tipo: 'crear' } }),
    )
    expect(vista.carga.programacion[0]).toMatchObject({
      tripulante_id: null,
      tripulante_clave: 'ZOE REY',
    })
  })
})

describe('rangoDeFechas y decisionesSugeridas', () => {
  it('rangoDeFechas va del primer día del primer mes al último día del último mes', () => {
    expect(
      rangoDeFechas(
        archivo('control', {
          vuelos: [
            vuelo({ fecha: '2026-11-20' }),
            vuelo({ fecha: '2026-12-04' }),
            vuelo({ fecha: null }),
          ],
        }),
      ),
    ).toEqual({ desde: '2026-11-01', hasta: '2026-12-31' })
    expect(rangoDeFechas(archivo('horas', { horas: [hora({ fecha: '2027-02-10' })] }))).toEqual({
      desde: '2027-02-01',
      hasta: '2027-02-28',
    })
    expect(
      rangoDeFechas(archivo('programacion', { dias: [dia({ fecha: '2026-03-05' })] })),
    ).toEqual({
      desde: '2026-03-01',
      hasta: '2026-03-31',
    })
    expect(rangoDeFechas(archivo('control', {}))).toBeNull()
    expect(rangoDeFechas(archivo('control', { vuelos: [vuelo({ fecha: null })] }))).toBeNull()
  })

  it('decisionesSugeridas asocia solo los nombres con un único parecido', () => {
    const vista = analizarVuelos([
      vuelo({ piloto: 'Capt. Ana M. Pérez', copiloto: 'Capt. Carlos Ruiz' }),
    ])
    expect(decisionesSugeridas(vista)).toEqual({
      'ANA M PEREZ': { tipo: 'existente', id: 't-ana' },
    })
  })
})
