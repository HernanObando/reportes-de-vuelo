import {
  aeronavesIncompletas,
  bitacoraDelPiloto,
  CLASES_DE_AERONAVE,
  COLUMNAS_DE_HORAS,
  COLUMNAS_DE_VUELO,
  encabezadoDeBitacora,
  errorDelPeriodo,
  etiquetaDeColumna,
  FIN_DE_LA_NOCHE,
  hojasDeBitacora,
  horasDeLaSesion,
  horasDelVuelo,
  horasEnCero,
  INICIO_DE_LA_NOCHE,
  limitesDelPeriodo,
  minutosNocturnos,
  motivoPorVerificar,
  nombreDeArchivoDeBitacora,
  nombreDeHojaDeBitacora,
  OBSERVACIONES_DE_SIMULADOR,
  renglonesDeBitacora,
  RENGLONES_POR_HOJA,
  repartirTiempos,
  SIN_DATO_DE_SIMULADOR,
  sumarHoras,
  textoDeEtapas,
  textoDeObservaciones,
  textoDelPeriodo,
  textosDelRenglon,
  tiempoTotalDeCasillas,
  type AeronaveDeBitacora,
  type HorasDeBitacora,
  type RenglonDeBitacora,
  type RenglonDeVuelo,
  type SesionDeSimulador,
  type VueloDeBitacora,
} from './bitacora'
import { formatearHora, MINUTOS_POR_DIA, parsearHora } from './tiempos'

const YO = 'trip-1'
const OTRO = 'trip-2'

const NAVAJO: AeronaveDeBitacora = {
  id: 'av-1',
  matricula: 'HK5000',
  marca: 'Piper',
  clase: 'Bimo',
  tipo: 'PA31',
  marcaMotor: 'Lycoming',
  hp: 350,
}
const CARAVAN: AeronaveDeBitacora = {
  id: 'av-2',
  matricula: 'HK6000',
  marca: 'Cessna',
  clase: 'Mono',
  tipo: 'C208',
  marcaMotor: 'PT6A',
  hp: null,
}

let n = 0
/** Vuelo de día: encendido 08:00, apagado 09:20, tiempo total 01:20, sin instrumentos. */
function vuelo(datos: Partial<VueloDeBitacora> = {}): VueloDeBitacora {
  n += 1
  return {
    id: `v-${n}`,
    fecha: '2026-12-10',
    pilotoId: YO,
    copilotoId: OTRO,
    aeronave: NAVAJO,
    origen: 'SKGY',
    destino: 'SKPE',
    horaEncendido: '08:00',
    horaApagado: '09:20',
    referencia: 'COL',
    tiempoTotalMin: 80,
    tiempoInstrumentosMin: 0,
    tipoVueloEtiqueta: null,
    esEntrenamiento: false,
    ...datos,
  }
}

function sesion(datos: Partial<SesionDeSimulador> = {}): SesionDeSimulador {
  n += 1
  return {
    id: `s-${n}`,
    tripulanteId: YO,
    fecha: '2026-12-10',
    equipo: 'C208',
    tiempoMin: 120,
    ...datos,
  }
}

function horas(cambios: Partial<HorasDeBitacora>): HorasDeBitacora {
  return { ...horasEnCero(), ...cambios }
}

const deVuelo = (r: RenglonDeBitacora) => r as RenglonDeVuelo

describe('constantes', () => {
  it('la noche va de 18:00 a 06:00 y las columnas siguen la plantilla (M … X)', () => {
    expect(INICIO_DE_LA_NOCHE).toBe('18:00')
    expect(FIN_DE_LA_NOCHE).toBe('06:00')
    expect(RENGLONES_POR_HOJA).toBe(11)
    expect(COLUMNAS_DE_HORAS).toHaveLength(12)
    expect(COLUMNAS_DE_HORAS[0]).toBe('simulador')
    expect(COLUMNAS_DE_HORAS[11]).toBe('tiempoTotal')
    expect(CLASES_DE_AERONAVE).toEqual(['Bimo', 'Mono'])
  })

  it('las casillas de vuelo son Escuela, Copiloto y Autónomo (sin simulador ni total)', () => {
    expect(COLUMNAS_DE_VUELO).toHaveLength(10)
    expect(COLUMNAS_DE_VUELO).not.toContain('simulador')
    expect(COLUMNAS_DE_VUELO).not.toContain('tiempoTotal')
  })

  it('cada columna tiene su etiqueta para la pantalla', () => {
    expect(etiquetaDeColumna('copilotoNoche')).toBe('Copiloto · Noche')
    expect(etiquetaDeColumna('simulador')).toBe('Simulador · Entrenador')
    expect(etiquetaDeColumna('tiempoTotal')).toBe('Tiempo total')
    expect(COLUMNAS_DE_HORAS.every((c) => etiquetaDeColumna(c).length > 0)).toBe(true)
  })
})

describe('minutosNocturnos', () => {
  it('de día no hay noche', () => {
    expect(minutosNocturnos('08:00', '12:00')).toBe(0)
  })
  it('al atardecer cuenta desde las 18:00', () => {
    expect(minutosNocturnos('17:20', '18:50')).toBe(50)
  })
  it('de madrugada cuenta hasta las 06:00', () => {
    expect(minutosNocturnos('05:10', '06:40')).toBe(50)
  })
  it('cruzando la medianoche todo es noche', () => {
    expect(minutosNocturnos('23:30', '01:00')).toBe(90)
  })
  it('de 17:00 a 07:00 del día siguiente hay 12 h de noche', () => {
    expect(minutosNocturnos('17:00', '07:00')).toBe(720)
  })
  it('sin una de las horas, o con una hora inválida, no se puede calcular', () => {
    expect(minutosNocturnos(null, '09:00')).toBeNull()
    expect(minutosNocturnos('08:00', null)).toBeNull()
    expect(minutosNocturnos('25:00', '09:00')).toBeNull()
  })
})

describe('repartirTiempos: Día + Noche + Instrum = tiempo total', () => {
  it('17:20–18:50, instrumentos 00:20: Noche 00:50, Instrum 00:20, Día 00:20', () => {
    expect(repartirTiempos(90, 20, 50)).toEqual({ dia: 20, noche: 50, instrumentos: 20 })
  })
  it('05:10–06:40 sin instrumentos: Noche 00:50, Día 00:40', () => {
    expect(repartirTiempos(90, 0, 50)).toEqual({ dia: 40, noche: 50, instrumentos: 0 })
  })
  it('19:00–20:00, instrumentos 00:30: toda es noche (primero de Día, luego de Instrum)', () => {
    expect(repartirTiempos(60, 30, 60)).toEqual({ dia: 0, noche: 60, instrumentos: 0 })
  })
  it('si Día no alcanza, el resto de la noche se descuenta de instrumentos', () => {
    expect(repartirTiempos(90, 60, 50)).toEqual({ dia: 0, noche: 50, instrumentos: 40 })
  })
  it('la noche no pasa del tiempo total', () => {
    expect(repartirTiempos(30, 0, 50)).toEqual({ dia: 0, noche: 30, instrumentos: 0 })
  })
})

describe('horasDelVuelo', () => {
  it.each([
    ['17:20', '18:50', 90, 20, { autonomoNoche: 50, autonomoInstrumentos: 20, autonomoDia: 20 }],
    ['05:10', '06:40', 90, 0, { autonomoNoche: 50, autonomoDia: 40 }],
    ['19:00', '20:00', 60, 30, { autonomoNoche: 60 }],
  ])(
    'ejemplo de Darío %s–%s: las casillas suman el tiempo total',
    (enc, apag, total, instr, esperado) => {
      const v = vuelo({
        horaEncendido: enc,
        horaApagado: apag,
        tiempoTotalMin: total,
        tiempoInstrumentosMin: instr,
      })
      expect(horasDelVuelo(v, YO)).toEqual(horas({ ...esperado, tiempoTotal: total }))
    },
  )

  it('como copiloto suma en COPILOTO', () => {
    const v = vuelo({ tiempoInstrumentosMin: 10 })
    expect(horasDelVuelo(v, OTRO)).toEqual(
      horas({ copilotoDia: 70, copilotoInstrumentos: 10, tiempoTotal: 80 }),
    )
  })

  it('sin instrumentos escritos todo el día va a Día', () => {
    const v = vuelo({ tiempoInstrumentosMin: null })
    expect(horasDelVuelo(v, YO)).toEqual(horas({ autonomoDia: 80, tiempoTotal: 80 }))
  })

  it('si se llama con un vuelo sin horas, no inventa noche', () => {
    const v = vuelo({ horaEncendido: null })
    expect(horasDelVuelo(v, YO)).toEqual(horas({ autonomoDia: 80, tiempoTotal: 80 }))
  })

  it('el tiempo total de un renglón es la suma de sus casillas', () => {
    const h = horas({ escuelaSolo: 5, copilotoDia: 10, autonomoNoche: 20, simulador: 999 })
    expect(tiempoTotalDeCasillas(h)).toBe(35)
  })
})

describe('horasDelVuelo: vuelos de entrenamiento van en ESCUELA (Darío, 12-dic-2026)', () => {
  const entrenamiento = (datos: Partial<VueloDeBitacora> = {}) =>
    vuelo({ esEntrenamiento: true, tipoVueloEtiqueta: 'Entrenamiento', ...datos })

  it('diurno: todo en DOBLE COM Día, como piloto o como copiloto; SOLO nunca', () => {
    const esperado = horas({ escuelaDobleComando: 80, tiempoTotal: 80 })
    expect(horasDelVuelo(entrenamiento(), YO)).toEqual(esperado)
    expect(horasDelVuelo(entrenamiento(), OTRO)).toEqual(esperado)
  })

  it('con instrumentos: los instrumentos en INSTRUM. SIM y el resto en DOBLE COM Día', () => {
    expect(horasDelVuelo(entrenamiento({ tiempoInstrumentosMin: 30 }), YO)).toEqual(
      horas({ escuelaDobleComando: 50, escuelaInstrumentosSim: 30, tiempoTotal: 80 }),
    )
  })

  it('nocturno: la noche va en NOCHE de Escuela, descontada primero de Día y luego de Instrum', () => {
    // 17:20–18:50 COL, 01:30 con 00:20 de instrumentos: Noche 00:50, Instrum 00:20, Día 00:20.
    const v = entrenamiento({
      horaEncendido: '17:20',
      horaApagado: '18:50',
      tiempoTotalMin: 90,
      tiempoInstrumentosMin: 20,
    })
    expect(horasDelVuelo(v, OTRO)).toEqual(
      horas({
        escuelaDobleComando: 20,
        escuelaNoche: 50,
        escuelaInstrumentosSim: 20,
        tiempoTotal: 90,
      }),
    )
    // 19:00–20:00 con 00:30 de instrumentos: la noche se come Día y luego Instrum.
    const noche = entrenamiento({
      horaEncendido: '19:00',
      horaApagado: '20:00',
      tiempoTotalMin: 60,
      tiempoInstrumentosMin: 30,
    })
    expect(horasDelVuelo(noche, YO)).toEqual(horas({ escuelaNoche: 60, tiempoTotal: 60 }))
  })

  it('mezclado con un vuelo normal en el mismo renglón: cada uno suma en sus columnas', () => {
    const [renglon, ...resto] = renglonesDeBitacora(
      [
        vuelo({ tipoVueloEtiqueta: 'Ferry', tiempoInstrumentosMin: 10 }),
        entrenamiento({
          origen: 'SKPE',
          destino: 'SKGY',
          horaEncendido: '17:20',
          horaApagado: '18:50',
          tiempoTotalMin: 90,
          tiempoInstrumentosMin: 20,
        }),
      ],
      YO,
    )
    expect(resto).toEqual([])
    expect(deVuelo(renglon).observaciones).toBe('Ferry / Entrenamiento')
    expect(renglon.horas).toEqual(
      horas({
        autonomoDia: 70,
        autonomoInstrumentos: 10,
        escuelaDobleComando: 20,
        escuelaNoche: 50,
        escuelaInstrumentosSim: 20,
        tiempoTotal: 170,
      }),
    )
  })
})

describe('motivoPorVerificar', () => {
  it('un vuelo completo se puede calcular', () => {
    expect(motivoPorVerificar(vuelo())).toBeNull()
    expect(motivoPorVerificar(vuelo({ tiempoInstrumentosMin: 80 }))).toBeNull()
    expect(motivoPorVerificar(vuelo({ tiempoInstrumentosMin: null }))).toBeNull()
  })
  it('sin encendido o sin apagado', () => {
    const texto = 'Falta la hora de encendido o de apagado.'
    expect(motivoPorVerificar(vuelo({ horaEncendido: null }))).toBe(texto)
    expect(motivoPorVerificar(vuelo({ horaApagado: null }))).toBe(texto)
  })
  it('con instrumentos mayores que el tiempo total', () => {
    expect(motivoPorVerificar(vuelo({ tiempoInstrumentosMin: 90 }))).toBe(
      'Instrumentos (01:30) mayor que el tiempo total (01:20).',
    )
  })
})

describe('simulador', () => {
  it('la sesión solo va en ENTRENADOR y no suma en el tiempo total', () => {
    expect(horasDeLaSesion(sesion({ tiempoMin: 45 }))).toEqual(horas({ simulador: 45 }))
  })
})

describe('textoDeEtapas', () => {
  it('encadena las etapas cuando cada vuelo sale de donde llegó el anterior', () => {
    expect(
      textoDeEtapas([
        { origen: 'SKGY', destino: 'SKPE' },
        { origen: 'SKPE', destino: 'SKGY' },
      ]),
    ).toBe('SKGY - SKPE - SKGY')
  })
  it('separa con « / » las etapas no encadenadas', () => {
    expect(
      textoDeEtapas([
        { origen: 'SKGY', destino: 'SKPE' },
        { origen: 'SKAR', destino: 'SKGY' },
      ]),
    ).toBe('SKGY - SKPE / SKAR - SKGY')
  })
  it('sin vuelos queda vacío', () => {
    expect(textoDeEtapas([])).toBe('')
  })
})

describe('textoDeObservaciones', () => {
  it('un tipo', () => {
    expect(textoDeObservaciones([{ tipoVueloEtiqueta: 'Ferry' }])).toBe('Ferry')
  })
  it('varios tipos distintos, sin repetir y en el orden en que se volaron', () => {
    expect(
      textoDeObservaciones([
        { tipoVueloEtiqueta: 'Comercial' },
        { tipoVueloEtiqueta: 'Traslado' },
        { tipoVueloEtiqueta: 'Comercial' },
      ]),
    ).toBe('Comercial / Traslado')
  })
  it('un vuelo sin tipo no agrega nada', () => {
    expect(
      textoDeObservaciones([{ tipoVueloEtiqueta: 'Ferry' }, { tipoVueloEtiqueta: null }]),
    ).toBe('Ferry')
  })
  it('ninguno con tipo: «-»', () => {
    expect(textoDeObservaciones([{ tipoVueloEtiqueta: null }, { tipoVueloEtiqueta: '  ' }])).toBe(
      '-',
    )
  })
  it('sin vuelos: «-»', () => {
    expect(textoDeObservaciones([])).toBe('-')
  })
})

describe('renglonesDeBitacora', () => {
  it('une los vuelos del mismo día y aeronave, ordenados por hora', () => {
    const vuelta = vuelo({
      origen: 'SKPE',
      destino: 'SKGY',
      horaEncendido: '14:00',
      horaApagado: '15:20',
    })
    const ida = vuelo({ horaEncendido: '08:00' })
    const [r] = renglonesDeBitacora([vuelta, ida], YO).map(deVuelo)
    expect(r.tipo).toBe('vuelo')
    expect(r.etapas).toBe('SKGY - SKPE - SKGY')
    expect(r.vueloIds).toEqual([ida.id, vuelta.id])
    expect(r.horas).toEqual(horas({ autonomoDia: 160, tiempoTotal: 160 }))
  })

  it('otra aeronave el mismo día es otro renglón, en el orden de sus horas', () => {
    const tarde = vuelo({ aeronave: CARAVAN, horaEncendido: '15:00', horaApagado: '16:20' })
    const manana = vuelo({ horaEncendido: '07:00', horaApagado: '08:20' })
    const otroDia = vuelo({ fecha: '2026-12-09' })
    const renglones = renglonesDeBitacora([tarde, manana, otroDia], YO).map(deVuelo)
    expect(renglones.map((r) => [r.fecha, r.aeronave.matricula])).toEqual([
      ['2026-12-09', 'HK5000'],
      ['2026-12-10', 'HK5000'],
      ['2026-12-10', 'HK6000'],
    ])
  })

  it('con ambos cargos el mismo día, cada vuelo suma en su columna', () => {
    const comoPiloto = vuelo({ horaEncendido: '08:00' })
    const comoCopiloto = vuelo({
      origen: 'SKPE',
      destino: 'SKGY',
      horaEncendido: '12:00',
      horaApagado: '13:20',
      pilotoId: OTRO,
      copilotoId: YO,
    })
    const [r] = renglonesDeBitacora([comoPiloto, comoCopiloto], YO)
    expect(r.horas).toEqual(horas({ autonomoDia: 80, copilotoDia: 80, tiempoTotal: 160 }))
  })

  it('los vuelos por verificar no entran en los renglones', () => {
    const malo = vuelo({ horaApagado: null })
    const bueno = vuelo({ fecha: '2026-12-11' })
    expect(renglonesDeBitacora([malo, bueno], YO).map((r) => r.fecha)).toEqual(['2026-12-11'])
  })

  it('cada sesión de simulador es su propio renglón, por fecha y después de los vuelos del día', () => {
    const s1 = sesion({ fecha: '2026-12-10', equipo: 'C208', tiempoMin: 60 })
    const s2 = sesion({ fecha: '2026-12-09', equipo: 'PA31', tiempoMin: 30 })
    const s3 = sesion({ fecha: '2026-12-10', equipo: 'PA31', tiempoMin: 15 })
    const v1 = vuelo({ fecha: '2026-12-10' })
    const v2 = vuelo({ fecha: '2026-12-11' })
    const renglones = renglonesDeBitacora([v2, v1], YO, [s1, s2, s3])
    expect(renglones.map((r) => [r.fecha, r.tipo])).toEqual([
      ['2026-12-09', 'simulador'],
      ['2026-12-10', 'vuelo'],
      ['2026-12-10', 'simulador'],
      ['2026-12-10', 'simulador'],
      ['2026-12-11', 'vuelo'],
    ])
    expect(renglones[0]).toEqual({
      tipo: 'simulador',
      fecha: '2026-12-09',
      equipo: 'PA31',
      sesionId: s2.id,
      horas: horas({ simulador: 30 }),
    })
    expect(renglones.slice(2, 4).map((r) => (r.tipo === 'simulador' ? r.sesionId : ''))).toEqual(
      [s1.id, s3.id].sort(),
    )
  })
})

describe('hojasDeBitacora', () => {
  const renglon = (minutos: number): RenglonDeBitacora => ({
    tipo: 'vuelo',
    fecha: '2026-12-01',
    aeronave: NAVAJO,
    etapas: 'SKGY - SKPE',
    observaciones: '-',
    externo: false,
    vueloIds: [],
    horas: horas({ autonomoDia: minutos, tiempoTotal: minutos }),
  })

  it('sin renglones hay una hoja con TOTAL en cero y el anterior', () => {
    const previas = horas({ tiempoTotal: 600 })
    const [hoja, ...resto] = hojasDeBitacora([], previas)
    expect(resto).toHaveLength(0)
    expect(hoja.total).toEqual(horasEnCero())
    expect(hoja.totalAnterior).toEqual(previas)
    expect(hoja.granTotal).toEqual(previas)
  })

  it('con más de 11 renglones agrega hojas y arrastra el GRAN TOTAL como TOTAL ANTERIOR', () => {
    const renglones = Array.from({ length: 23 }, () => renglon(60))
    const hojas = hojasDeBitacora(renglones, horas({ tiempoTotal: 100 }))
    expect(hojas.map((h) => h.renglones.length)).toEqual([11, 11, 1])
    expect(hojas.map((h) => h.total.tiempoTotal)).toEqual([660, 660, 60])
    expect(hojas.map((h) => h.totalAnterior.tiempoTotal)).toEqual([100, 760, 1420])
    expect(hojas.map((h) => h.granTotal.tiempoTotal)).toEqual([760, 1420, 1480])
    expect(hojas[2].granTotal.autonomoDia).toBe(23 * 60)
  })

  it('suma totales de más de 24 h sin perder minutos (1250:30)', () => {
    const hojas = hojasDeBitacora([renglon(75_000)], horas({ tiempoTotal: 30 }))
    expect(hojas[0].granTotal.tiempoTotal).toBe(75_030)
  })
})

describe('bitacoraDelPiloto', () => {
  const previas = {
    fechaCorte: '2026-11-30',
    horas: horas({ autonomoDia: 1000, simulador: 120, escuelaSolo: 30, tiempoTotal: 1200 }),
  }

  it('TOTAL ANTERIOR = última bitácora + vuelos y sesiones después de su fecha y antes del periodo', () => {
    const enElCorte = vuelo({ fecha: '2026-11-30' })
    const antes = vuelo({ fecha: '2026-12-02' })
    const enElPeriodo = vuelo({ fecha: '2026-12-10' })
    const despues = vuelo({ fecha: '2026-12-20' })
    const ajeno = vuelo({ fecha: '2026-12-11', pilotoId: OTRO, copilotoId: null })
    const simEnElCorte = sesion({ fecha: '2026-11-30', tiempoMin: 500 })
    const simAntes = sesion({ fecha: '2026-12-01', tiempoMin: 40 })
    const simEnElPeriodo = sesion({ fecha: '2026-12-06', tiempoMin: 30 })
    const simAjena = sesion({ fecha: '2026-12-07', tripulanteId: OTRO })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [enElCorte, antes, enElPeriodo, despues, ajeno],
      sesiones: [simEnElCorte, simAntes, simEnElPeriodo, simAjena],
      previas,
      desde: '2026-12-05',
      hasta: '2026-12-15',
    })
    expect(b.renglones.map((r) => r.tipo)).toEqual(['simulador', 'vuelo'])
    expect(deVuelo(b.renglones[1]).vueloIds).toEqual([enElPeriodo.id])
    expect(b.totalAnterior).toEqual(
      sumarHoras(sumarHoras(previas.horas, horasDelVuelo(antes, YO)), horas({ simulador: 40 })),
    )
    expect(b.total).toEqual(horas({ autonomoDia: 80, simulador: 30, tiempoTotal: 80 }))
    expect(b.granTotal.tiempoTotal).toBe(1200 + 80 + 80)
    expect(b.granTotal.simulador).toBe(120 + 40 + 30)
    expect(b.hojas).toHaveLength(1)
    expect(b.hojas[0].totalAnterior).toEqual(b.totalAnterior)
    expect(b.porVerificar).toEqual([])
  })

  it('si el periodo empieza el día siguiente a la última bitácora, TOTAL ANTERIOR de la primera hoja = esas horas', () => {
    // Doce días con vuelo en el periodo (dos hojas) y uno y una sesión en la fecha de la bitácora.
    const delPeriodo = Array.from({ length: 12 }, (_, i) =>
      vuelo({ id: `p-${i}`, fecha: `2026-12-${String(i + 1).padStart(2, '0')}` }),
    )
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [vuelo({ id: 'en-el-corte', fecha: '2026-11-30' }), ...delPeriodo],
      sesiones: [sesion({ fecha: '2026-11-30', tiempoMin: 500 })],
      previas,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.totalAnterior).toEqual(previas.horas)
    expect(b.hojas).toHaveLength(2)
    expect(b.hojas[0].totalAnterior).toEqual(previas.horas)
    // La segunda hoja arrastra el GRAN TOTAL de la primera.
    expect(b.hojas[1].totalAnterior).toEqual(b.hojas[0].granTotal)
  })

  it('sin última bitácora ni registros anteriores, TOTAL ANTERIOR queda en 0', () => {
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [vuelo({ fecha: '2026-12-10' })],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.totalAnterior).toEqual(horas({}))
    expect(b.hojas[0].totalAnterior).toEqual(horas({}))
  })

  it('sin última bitácora cuenta todos los vuelos y sesiones anteriores', () => {
    const viejo = vuelo({ fecha: '2020-01-01', pilotoId: OTRO, copilotoId: YO })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [viejo],
      sesiones: [sesion({ fecha: '2020-01-02', tiempoMin: 10 })],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.renglones).toEqual([])
    expect(b.totalAnterior).toEqual(sumarHoras(horasDelVuelo(viejo, YO), horas({ simulador: 10 })))
    expect(b.granTotal).toEqual(b.totalAnterior)
  })

  it('sin sesiones (opcional) solo cuenta los vuelos', () => {
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [vuelo()],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.total).toEqual(horas({ autonomoDia: 80, tiempoTotal: 80 }))
  })

  it('lista los vuelos por verificar (anteriores y del periodo) con su motivo, sin sumarlos', () => {
    const sinApagado = vuelo({ fecha: '2026-12-08', horaEncendido: '09:00', horaApagado: null })
    const sinEncendidoTemprano = vuelo({
      fecha: '2026-12-08',
      horaEncendido: null,
      aeronave: CARAVAN,
      origen: 'SKAR',
    })
    const instrumentosDeMas = vuelo({ fecha: '2026-12-02', tiempoInstrumentosMin: 81 })
    const completo = vuelo({ fecha: '2026-12-09' })
    const despues = vuelo({ fecha: '2026-12-20', horaApagado: null })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [sinApagado, completo, instrumentosDeMas, sinEncendidoTemprano, despues],
      previas,
      desde: '2026-12-05',
      hasta: '2026-12-15',
    })
    const falta = 'Falta la hora de encendido o de apagado.'
    expect(b.porVerificar).toEqual([
      {
        id: instrumentosDeMas.id,
        fecha: '2026-12-02',
        matricula: 'HK5000',
        etapa: 'SKGY - SKPE',
        motivo: 'Instrumentos (01:21) mayor que el tiempo total (01:20).',
        externo: false,
      },
      {
        id: sinApagado.id,
        fecha: '2026-12-08',
        matricula: 'HK5000',
        etapa: 'SKGY - SKPE',
        motivo: falta,
        externo: false,
      },
      {
        id: sinEncendidoTemprano.id,
        fecha: '2026-12-08',
        matricula: 'HK6000',
        etapa: 'SKAR - SKPE',
        motivo: falta,
        externo: false,
      },
    ])
    expect(b.total).toEqual(horas({ autonomoDia: 80, tiempoTotal: 80 }))
    expect(b.totalAnterior).toEqual(previas.horas)
  })
})

describe('periodo', () => {
  it('valida el mes y el rango', () => {
    expect(errorDelPeriodo({ tipo: 'mes', anioMes: '2026-12' })).toBeNull()
    expect(errorDelPeriodo({ tipo: 'mes', anioMes: '' })).toBe('Elige un mes.')
    expect(errorDelPeriodo({ tipo: 'rango', desde: '2026-12-01', hasta: '' })).toBe(
      'Escribe las dos fechas.',
    )
    expect(errorDelPeriodo({ tipo: 'rango', desde: '', hasta: '2026-12-01' })).toBe(
      'Escribe las dos fechas.',
    )
    expect(errorDelPeriodo({ tipo: 'rango', desde: '2026-12-15', hasta: '2026-12-01' })).toBe(
      'La fecha «Desde» no puede ser posterior a «Hasta».',
    )
    expect(errorDelPeriodo({ tipo: 'rango', desde: '2026-12-01', hasta: '2026-12-01' })).toBeNull()
  })

  it('da los límites, el texto, el nombre de la hoja, del archivo y el encabezado', () => {
    const mes = { tipo: 'mes', anioMes: '2026-02' } as const
    const rango = { tipo: 'rango', desde: '2026-12-01', hasta: '2027-01-15' } as const
    expect(limitesDelPeriodo(mes)).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' })
    expect(limitesDelPeriodo(rango)).toEqual({ desde: '2026-12-01', hasta: '2027-01-15' })
    expect(textoDelPeriodo(mes)).toBe('febrero de 2026')
    expect(textoDelPeriodo(rango)).toBe('01/12/2026 a 15/01/2027')
    expect(nombreDeHojaDeBitacora('PRUEBA Piloto', mes, 0)).toBe('PRUEBA Piloto 2026-02')
    expect(nombreDeHojaDeBitacora('PRUEBA Piloto', mes, 1)).toBe('PRUEBA Piloto 2026-02 (2)')
    expect(nombreDeHojaDeBitacora('María José Pérez Gómez', rango, 2)).toBe(
      'María José 01-12 a 15-01-27 (3)',
    )
    expect(nombreDeHojaDeBitacora("O'Neil [Capt.]: a/b", mes, 0)).toBe('ONeil Capt. ab 2026-02')
    expect(nombreDeArchivoDeBitacora('Ána  Pérez', mes)).toBe(
      'BITACORA_HORAS_Ana_Perez_2026-02.xlsx',
    )
    expect(nombreDeArchivoDeBitacora('PRUEBA Piloto', rango)).toBe(
      'BITACORA_HORAS_PRUEBA_Piloto_2026-12-01_a_2027-01-15.xlsx',
    )
    expect(encabezadoDeBitacora('PRUEBA Piloto', mes)).toBe(
      'Bitácora de horas — PRUEBA Piloto — febrero de 2026',
    )
  })
})

describe('textosDelRenglon', () => {
  it('vuelo: características de su aeronave, etapas y sus tipos de vuelo en OBSERVACIONES', () => {
    const [navajo, caravan] = renglonesDeBitacora(
      [
        vuelo({ tipoVueloEtiqueta: 'Ferry' }),
        vuelo({
          aeronave: { ...CARAVAN, marca: null, clase: null, tipo: null, marcaMotor: null },
          tipoVueloEtiqueta: null,
        }),
      ],
      YO,
    )
    expect(textosDelRenglon(navajo)).toEqual({
      marca: 'Piper',
      clase: 'Bimo',
      tipo: 'PA31',
      matricula: 'HK5000',
      marcaMotor: 'Lycoming',
      hp: '350',
      etapas: 'SKGY - SKPE',
      observaciones: 'Ferry',
    })
    // Sin datos de la aeronave: celdas vacías (no «-»); sin tipo de vuelo, OBSERVACIONES = «-».
    expect(textosDelRenglon(caravan)).toEqual({
      marca: '',
      clase: '',
      tipo: '',
      matricula: 'HK6000',
      marcaMotor: '',
      hp: '',
      etapas: 'SKGY - SKPE',
      observaciones: '-',
    })
  })

  it('simulador: «-» en el avión, su descripción en ETAPAS y «Simulador» siempre en OBSERVACIONES', () => {
    const [r] = renglonesDeBitacora([], YO, [sesion({ equipo: 'Simulador estático IFR' })])
    expect(SIN_DATO_DE_SIMULADOR).toBe('-')
    expect(OBSERVACIONES_DE_SIMULADOR).toBe('Simulador')
    expect(textosDelRenglon(r)).toEqual({
      marca: '-',
      clase: '-',
      tipo: '-',
      matricula: '-',
      marcaMotor: '-',
      hp: '-',
      etapas: 'Simulador estático IFR',
      observaciones: 'Simulador',
    })
    // Solo ENTRENADOR: nada en escuela, copiloto, autónomo ni tiempo total.
    expect(r.horas).toEqual(horas({ simulador: r.horas.simulador }))
  })

  it('simulador sin descripción (vacía o null): ETAPAS queda en «-»', () => {
    const [sinTexto] = renglonesDeBitacora([], YO, [sesion({ equipo: '' })])
    const [sinValor] = renglonesDeBitacora([], YO, [sesion({ equipo: null })])
    expect(textosDelRenglon(sinValor)).toEqual(textosDelRenglon(sinTexto))
    const r = sinTexto
    expect(textosDelRenglon(r)).toEqual({
      marca: '-',
      clase: '-',
      tipo: '-',
      matricula: '-',
      marcaMotor: '-',
      hp: '-',
      etapas: '-',
      observaciones: 'Simulador',
    })
  })
})

describe('aeronavesIncompletas', () => {
  it('lista una vez las matrículas sin marca, clase o tipo (el simulador no cuenta)', () => {
    const sinMarca = { ...NAVAJO, id: 'av-3', matricula: 'HK7000', marca: null }
    const sinClase = { ...NAVAJO, id: 'av-4', matricula: 'HK8000', clase: null }
    const sinTipo = { ...NAVAJO, id: 'av-5', matricula: 'HK9000', tipo: '' }
    const renglones = renglonesDeBitacora(
      [
        vuelo({ aeronave: NAVAJO }),
        vuelo({ aeronave: sinMarca }),
        vuelo({ aeronave: sinMarca, fecha: '2026-12-11' }),
        vuelo({ aeronave: sinClase }),
        vuelo({ aeronave: sinTipo }),
      ],
      YO,
      [sesion()],
    )
    expect(aeronavesIncompletas(renglones)).toEqual(['HK7000', 'HK8000', 'HK9000'])
  })
})

describe('referencia horaria (COL o UTC, ADR-0020)', () => {
  /** El mismo vuelo reportado en UTC: cada hora 5 h más (dando la vuelta al día). */
  function enUtc(v: VueloDeBitacora): VueloDeBitacora {
    const mas5 = (h: string | null) =>
      h === null ? null : formatearHora(((parsearHora(h) as number) + 300) % MINUTOS_POR_DIA)
    return {
      ...v,
      horaEncendido: mas5(v.horaEncendido),
      horaApagado: mas5(v.horaApagado),
      referencia: 'UTC',
    }
  }

  it.each([
    ['17:20–18:50 (Darío)', '17:20', '18:50', 90, 20],
    ['05:10–06:40 (Darío)', '05:10', '06:40', 90, 0],
    ['19:00–20:00 (Darío)', '19:00', '20:00', 60, 30],
    ['cruza la medianoche en COL, no en UTC', '23:30', '01:00', 90, 0],
    ['cruza la medianoche en UTC, no en COL', '18:20', '20:10', 110, 20],
    ['de día', '08:00', '09:20', 80, 0],
  ])('%s: las mismas horas con las dos referencias', (_, enc, apag, total, instr) => {
    const col = vuelo({
      horaEncendido: enc,
      horaApagado: apag,
      tiempoTotalMin: total,
      tiempoInstrumentosMin: instr,
    })
    expect(horasDelVuelo(enUtc(col), YO)).toEqual(horasDelVuelo(col, YO))
  })

  it('23:00–11:00 UTC es toda la noche (18:00–06:00 COL)', () => {
    const v = vuelo({
      horaEncendido: '23:00',
      horaApagado: '11:00',
      referencia: 'UTC',
      tiempoTotalMin: 720,
    })
    expect(horasDelVuelo(v, YO).autonomoNoche).toBe(720)
    const deDia = vuelo({
      horaEncendido: '11:00',
      horaApagado: '23:00',
      referencia: 'UTC',
      tiempoTotalMin: 720,
    })
    expect(horasDelVuelo(deDia, YO).autonomoNoche).toBe(0)
  })

  it('el mismo vuelo reportado en COL y en UTC da la misma bitácora', () => {
    const vuelos = [
      vuelo({
        fecha: '2026-11-30',
        horaEncendido: '17:00',
        horaApagado: '19:00',
        tiempoTotalMin: 120,
      }),
      vuelo({ fecha: '2026-12-10', origen: 'SKGY', destino: 'SKPE' }),
      vuelo({
        fecha: '2026-12-10',
        origen: 'SKPE',
        destino: 'SKGY',
        horaEncendido: '17:20',
        horaApagado: '18:50',
        tiempoTotalMin: 90,
        tiempoInstrumentosMin: 20,
      }),
      vuelo({
        fecha: '2026-12-11',
        horaEncendido: '23:30',
        horaApagado: '01:00',
        tiempoTotalMin: 90,
      }),
      vuelo({ fecha: '2026-12-12', horaApagado: null }),
    ]
    const entrada = { tripulanteId: YO, previas: null, desde: '2026-12-01', hasta: '2026-12-31' }
    const enCol = bitacoraDelPiloto({ ...entrada, vuelos })
    const enUtcTodos = bitacoraDelPiloto({ ...entrada, vuelos: vuelos.map(enUtc) })
    const mezclados = bitacoraDelPiloto({
      ...entrada,
      vuelos: vuelos.map((v, i) => (i % 2 === 0 ? enUtc(v) : v)),
    })
    expect(enUtcTodos).toEqual(enCol)
    expect(mezclados).toEqual(enCol)
    expect(deVuelo(enCol.renglones[0]).etapas).toBe('SKGY - SKPE - SKGY')
    expect(enCol.renglones[0].horas).toEqual(
      horas({ autonomoDia: 100, autonomoNoche: 50, autonomoInstrumentos: 20, tiempoTotal: 170 }),
    )
    expect(enCol.renglones[1].horas.autonomoNoche).toBe(90)
    expect(enCol.porVerificar).toHaveLength(1)
  })

  it('ordena por hora Colombia: 02:00 UTC (21:00 COL del día anterior) va antes que 08:00 COL', () => {
    const madrugadaUtc = vuelo({
      id: 'b-utc',
      origen: 'KMIA',
      destino: 'SKBO',
      horaEncendido: '02:00',
      horaApagado: '06:40',
      referencia: 'UTC',
      tiempoTotalMin: 280,
    })
    const mananaCol = vuelo({ id: 'a-col', origen: 'SKBO', destino: 'SKRG' })
    const [renglon] = renglonesDeBitacora([mananaCol, madrugadaUtc], YO).map(deVuelo)
    expect(renglon.vueloIds).toEqual(['b-utc', 'a-col'])
    expect(renglon.etapas).toBe('KMIA - SKBO - SKRG')
    // La fecha es la reportada: no se cambia al convertir.
    expect(renglon.fecha).toBe('2026-12-10')
  })

  describe('orden de un renglón con vuelos COL y UTC: Etapas, Observaciones e ids siguen la hora real', () => {
    // 13:00 UTC = 08:00 COL (Ferry internacional) y 10:00 COL (entrenamiento): el Ferry fue antes.
    const ferryUtc = () =>
      vuelo({
        id: 'ferry',
        origen: 'MKJS',
        destino: 'KFLL',
        horaEncendido: '13:00',
        horaApagado: '16:30',
        referencia: 'UTC',
        tiempoTotalMin: 210,
        tipoVueloEtiqueta: 'Ferry',
      })
    const entrenamientoCol = (encendido: string, apagado: string) =>
      vuelo({
        id: 'entrenamiento',
        origen: 'SKGY',
        destino: 'SKGY',
        horaEncendido: encendido,
        horaApagado: apagado,
        tiempoTotalMin: 60,
        tipoVueloEtiqueta: 'Entrenamiento',
        esEntrenamiento: true,
      })

    it('UTC antes que COL: 13:00 UTC (08:00 COL) va antes que 10:00 COL', () => {
      const [r] = renglonesDeBitacora([entrenamientoCol('10:00', '11:00'), ferryUtc()], YO).map(
        deVuelo,
      )
      expect(r.vueloIds).toEqual(['ferry', 'entrenamiento'])
      expect(r.etapas).toBe('MKJS - KFLL / SKGY - SKGY')
      expect(r.observaciones).toBe('Ferry / Entrenamiento')
    })

    it('COL antes que UTC: 06:00 COL va antes que 13:00 UTC (08:00 COL)', () => {
      const [r] = renglonesDeBitacora([ferryUtc(), entrenamientoCol('06:00', '07:00')], YO).map(
        deVuelo,
      )
      expect(r.vueloIds).toEqual(['entrenamiento', 'ferry'])
      expect(r.etapas).toBe('SKGY - SKGY / MKJS - KFLL')
      expect(r.observaciones).toBe('Entrenamiento / Ferry')
    })

    it('el orden no depende de cómo llegan los vuelos', () => {
      const a = renglonesDeBitacora([ferryUtc(), entrenamientoCol('10:00', '11:00')], YO)
      const b = renglonesDeBitacora([entrenamientoCol('10:00', '11:00'), ferryUtc()], YO)
      expect(a.map(deVuelo)[0].vueloIds).toEqual(b.map(deVuelo)[0].vueloIds)
    })
  })

  it('un vuelo UTC sin apagado también queda por verificar', () => {
    const v = vuelo({ horaApagado: null, referencia: 'UTC' })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [v],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.porVerificar.map((p) => p.id)).toEqual([v.id])
  })
})
