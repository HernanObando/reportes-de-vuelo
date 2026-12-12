import {
  aeronavesIncompletas,
  bitacoraDelPiloto,
  CLASES_DE_AERONAVE,
  COLUMNAS_DE_HORAS,
  encabezadoDeBitacora,
  errorDelPeriodo,
  etiquetaDeColumna,
  FIN_DE_LA_NOCHE,
  hojasDeBitacora,
  horasDelVuelo,
  horasEnCero,
  INICIO_DE_LA_NOCHE,
  limitesDelPeriodo,
  minutosNocturnos,
  nombreDeArchivoDeBitacora,
  nombreDeHojaDeBitacora,
  renglonesDeBitacora,
  RENGLONES_POR_HOJA,
  repartirCondiciones,
  sumarHoras,
  textoDeEtapas,
  textoDelPeriodo,
  type AeronaveDeBitacora,
  type HorasDeBitacora,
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
  marcaMotor: null,
  hp: null,
}

let n = 0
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
    horaDespegue: '08:10',
    horaAterrizaje: '09:10',
    referencia: 'COL',
    tiempoTotalMin: 80,
    tiempoVisualMin: 60,
    tiempoInstrumentosMin: 0,
    ...datos,
  }
}

function horas(cambios: Partial<HorasDeBitacora>): HorasDeBitacora {
  return { ...horasEnCero(), ...cambios }
}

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
    expect(minutosNocturnos('17:30', '18:40')).toBe(40)
  })
  it('de madrugada cuenta hasta las 06:00', () => {
    expect(minutosNocturnos('05:20', '06:30')).toBe(40)
  })
  it('cruzando la medianoche todo es noche', () => {
    expect(minutosNocturnos('23:30', '01:00')).toBe(90)
  })
  it('un vuelo de 17:00 a 07:00 del día siguiente tiene 12 h de noche', () => {
    expect(minutosNocturnos('17:00', '07:00')).toBe(720)
  })
  it('sin despegue o aterrizaje, o con una hora inválida, no se puede calcular', () => {
    expect(minutosNocturnos(null, '09:00')).toBeNull()
    expect(minutosNocturnos('08:00', null)).toBeNull()
    expect(minutosNocturnos('25:00', '09:00')).toBeNull()
  })
})

describe('repartirCondiciones (ejemplos de Darío)', () => {
  it('despega 17:30, aterriza 18:40, todo visual: Día 00:30 y Noche 00:40', () => {
    expect(repartirCondiciones(70, 0, 40)).toEqual({ dia: 30, noche: 40, instrumentos: 0 })
  })
  it('despega 05:20, aterriza 06:30, todo visual: Noche 00:40 y Día 00:30', () => {
    expect(repartirCondiciones(70, 0, 40)).toEqual({ dia: 30, noche: 40, instrumentos: 0 })
  })
  it('50 visual + 20 instrumentos con 40 nocturnos: Día 00:10, Noche 00:40, Instrum 00:20', () => {
    expect(repartirCondiciones(50, 20, 40)).toEqual({ dia: 10, noche: 40, instrumentos: 20 })
  })
  it('si el visual no alcanza, el resto de la noche se descuenta de instrumentos', () => {
    expect(repartirCondiciones(30, 40, 50)).toEqual({ dia: 0, noche: 50, instrumentos: 20 })
  })
  it('la noche va completa aunque visual + instrumentos no alcancen', () => {
    expect(repartirCondiciones(0, 0, 45)).toEqual({ dia: 0, noche: 45, instrumentos: 0 })
  })
})

describe('horasDelVuelo', () => {
  it('como piloto suma en AUTÓNOMO y el tiempo total es el del reporte', () => {
    const v = vuelo({ horaDespegue: '17:30', horaAterrizaje: '18:40', tiempoVisualMin: 70 })
    expect(horasDelVuelo(v, YO)).toEqual(
      horas({ autonomoDia: 30, autonomoNoche: 40, tiempoTotal: 80 }),
    )
  })
  it('como copiloto suma en COPILOTO', () => {
    const v = vuelo({ tiempoVisualMin: 50, tiempoInstrumentosMin: 10 })
    expect(horasDelVuelo(v, OTRO)).toEqual(
      horas({ copilotoDia: 50, copilotoInstrumentos: 10, tiempoTotal: 80 }),
    )
  })
  it('sin visual ni instrumentos escritos, ni horas de despegue: solo el tiempo total', () => {
    const v = vuelo({
      tiempoVisualMin: null,
      tiempoInstrumentosMin: null,
      horaDespegue: null,
      horaAterrizaje: null,
    })
    expect(horasDelVuelo(v, YO)).toEqual(horas({ tiempoTotal: 80 }))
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

describe('renglonesDeBitacora', () => {
  it('une los vuelos del mismo día y aeronave, ordenados por hora', () => {
    const vuelta = vuelo({ origen: 'SKPE', destino: 'SKGY', horaEncendido: '14:00' })
    const ida = vuelo({ horaEncendido: '08:00' })
    const [r] = renglonesDeBitacora([vuelta, ida], YO)
    expect(r.etapas).toBe('SKGY - SKPE - SKGY')
    expect(r.vueloIds).toEqual([ida.id, vuelta.id])
    expect(r.horas).toEqual(horas({ autonomoDia: 120, tiempoTotal: 160 }))
  })

  it('otra aeronave el mismo día es otro renglón, en el orden de sus horas', () => {
    const tarde = vuelo({ aeronave: CARAVAN, horaEncendido: '15:00' })
    const manana = vuelo({ horaEncendido: '07:00' })
    const otroDia = vuelo({ fecha: '2026-12-09', horaEncendido: '18:00' })
    const renglones = renglonesDeBitacora([tarde, manana, otroDia], YO)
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
      pilotoId: OTRO,
      copilotoId: YO,
    })
    const [r] = renglonesDeBitacora([comoPiloto, comoCopiloto], YO)
    expect(r.horas).toEqual(horas({ autonomoDia: 60, copilotoDia: 60, tiempoTotal: 160 }))
  })

  it('sin hora de encendido ordena por despegue, y sin ninguna va al final', () => {
    const sinHoras = vuelo({
      origen: 'SKAR',
      destino: 'SKGY',
      horaEncendido: null,
      horaDespegue: null,
      horaAterrizaje: null,
    })
    const conDespegue = vuelo({ horaEncendido: null, horaDespegue: '09:00' })
    const [r] = renglonesDeBitacora([sinHoras, conDespegue], YO)
    expect(r.vueloIds).toEqual([conDespegue.id, sinHoras.id])
  })
})

describe('hojasDeBitacora', () => {
  const renglon = (minutos: number) => ({
    fecha: '2026-12-01',
    aeronave: NAVAJO,
    etapas: 'SKGY - SKPE',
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

  it('TOTAL ANTERIOR = horas previas + vuelos después del corte y antes del periodo', () => {
    const enElCorte = vuelo({ fecha: '2026-11-30' })
    const antes = vuelo({ fecha: '2026-12-02' })
    const enElPeriodo = vuelo({ fecha: '2026-12-10' })
    const despues = vuelo({ fecha: '2026-12-20' })
    const ajeno = vuelo({ fecha: '2026-12-11', pilotoId: OTRO, copilotoId: null })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [enElCorte, antes, enElPeriodo, despues, ajeno],
      previas,
      desde: '2026-12-05',
      hasta: '2026-12-15',
    })
    expect(b.renglones.map((r) => r.vueloIds)).toEqual([[enElPeriodo.id]])
    expect(b.totalAnterior).toEqual(sumarHoras(previas.horas, horasDelVuelo(antes, YO)))
    expect(b.total).toEqual(horas({ autonomoDia: 60, tiempoTotal: 80 }))
    expect(b.granTotal.tiempoTotal).toBe(1200 + 80 + 80)
    expect(b.granTotal.simulador).toBe(120)
    expect(b.hojas).toHaveLength(1)
    expect(b.hojas[0].totalAnterior).toEqual(b.totalAnterior)
    expect(b.porVerificar).toEqual([])
  })

  it('sin horas previas ni fecha de corte cuenta todos los vuelos anteriores', () => {
    const viejo = vuelo({ fecha: '2020-01-01', pilotoId: OTRO, copilotoId: YO })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [viejo],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.renglones).toEqual([])
    expect(b.totalAnterior).toEqual(horasDelVuelo(viejo, YO))
    expect(b.granTotal).toEqual(b.totalAnterior)
  })

  it('lista los vuelos sin despegue o aterrizaje (anteriores y del periodo) por fecha', () => {
    const sinHorasPeriodo = vuelo({ fecha: '2026-12-08', horaDespegue: null })
    const sinHorasTemprano = vuelo({
      fecha: '2026-12-08',
      horaEncendido: '06:00',
      horaDespegue: null,
      aeronave: CARAVAN,
      origen: 'SKAR',
    })
    const sinHorasAntes = vuelo({ fecha: '2026-12-02', horaAterrizaje: null })
    const completo = vuelo({ fecha: '2026-12-09' })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [sinHorasPeriodo, completo, sinHorasAntes, sinHorasTemprano],
      previas,
      desde: '2026-12-05',
      hasta: '2026-12-15',
    })
    expect(b.porVerificar).toEqual([
      { id: sinHorasAntes.id, fecha: '2026-12-02', matricula: 'HK5000', etapa: 'SKGY - SKPE' },
      { id: sinHorasTemprano.id, fecha: '2026-12-08', matricula: 'HK6000', etapa: 'SKAR - SKPE' },
      { id: sinHorasPeriodo.id, fecha: '2026-12-08', matricula: 'HK5000', etapa: 'SKGY - SKPE' },
    ])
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

describe('aeronavesIncompletas', () => {
  it('lista una vez las matrículas sin marca, clase o tipo', () => {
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
      horaDespegue: mas5(v.horaDespegue),
      horaAterrizaje: mas5(v.horaAterrizaje),
      referencia: 'UTC',
    }
  }

  it.each([
    ['17:30–18:40 (Darío)', '17:20', '17:30', '18:40', 70, 0],
    ['05:20–06:30 (Darío)', '05:10', '05:20', '06:30', 70, 0],
    ['cruza la medianoche en COL, no en UTC', '23:30', '23:40', '00:50', 0, 0],
    ['cruza la medianoche en UTC, no en COL', '18:20', '18:30', '20:00', 50, 20],
    ['de día', '08:00', '08:10', '09:10', 60, 0],
  ])(
    '%s: la misma noche y las mismas horas con las dos referencias',
    (_, enc, desp, ate, vis, ins) => {
      const col = vuelo({
        horaEncendido: enc,
        horaDespegue: desp,
        horaAterrizaje: ate,
        tiempoVisualMin: vis,
        tiempoInstrumentosMin: ins,
      })
      expect(horasDelVuelo(enUtc(col), YO)).toEqual(horasDelVuelo(col, YO))
    },
  )

  it('23:00–11:00 UTC es toda la noche (18:00–06:00 COL)', () => {
    const v = vuelo({ horaDespegue: '23:00', horaAterrizaje: '11:00', referencia: 'UTC' })
    expect(horasDelVuelo(v, YO).autonomoNoche).toBe(720)
    const deDia = vuelo({ horaDespegue: '11:00', horaAterrizaje: '23:00', referencia: 'UTC' })
    expect(horasDelVuelo(deDia, YO).autonomoNoche).toBe(0)
  })

  it('el mismo vuelo reportado en COL y en UTC da la misma bitácora', () => {
    const vuelos = [
      vuelo({ fecha: '2026-11-30', horaDespegue: '17:00', horaAterrizaje: '19:00' }),
      vuelo({ fecha: '2026-12-10', origen: 'SKGY', destino: 'SKPE' }),
      vuelo({
        fecha: '2026-12-10',
        origen: 'SKPE',
        destino: 'SKGY',
        horaEncendido: '17:20',
        horaDespegue: '17:30',
        horaAterrizaje: '18:40',
        tiempoVisualMin: 70,
      }),
      vuelo({
        fecha: '2026-12-11',
        horaEncendido: '23:30',
        horaDespegue: '23:40',
        horaAterrizaje: '00:50',
        tiempoVisualMin: 0,
      }),
      vuelo({ fecha: '2026-12-12', horaDespegue: null, horaAterrizaje: null }),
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
    expect(enCol.renglones[0].etapas).toBe('SKGY - SKPE - SKGY')
    expect(enCol.renglones[0].horas.autonomoNoche).toBe(40)
  })

  it('ordena por hora Colombia: 02:00 UTC (21:00 COL del día anterior) va antes que 08:00 COL', () => {
    const madrugadaUtc = vuelo({
      id: 'b-utc',
      origen: 'KMIA',
      destino: 'SKBO',
      horaEncendido: '02:00',
      horaDespegue: '02:10',
      horaAterrizaje: '06:30',
      referencia: 'UTC',
    })
    const mananaCol = vuelo({ id: 'a-col', origen: 'SKBO', destino: 'SKRG' })
    const [renglon] = renglonesDeBitacora([mananaCol, madrugadaUtc], YO)
    expect(renglon.vueloIds).toEqual(['b-utc', 'a-col'])
    expect(renglon.etapas).toBe('KMIA - SKBO - SKRG')
    // La fecha es la reportada: no se cambia al convertir.
    expect(renglon.fecha).toBe('2026-12-10')
  })

  it('un vuelo UTC sin despegue también queda por verificar', () => {
    const v = vuelo({ horaDespegue: null, referencia: 'UTC' })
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
