/**
 * Vuelos externos (Fase 9.3b, ADR-0021; decisiones de Darío, 14-dic-2026): bitácora (tres cargos,
 * noche, UTC, renglón propio y orden con los vuelos de la compañía), horas y fatiga (sí cuentan)
 * y lo que es de la compañía (flota e indicadores: no cuentan).
 */
import { limitesAlcanzadosConVuelo, horasPreviasSinVuelo } from './avisosVuelo'
import {
  aeronavesIncompletas,
  bitacoraDelPiloto,
  grupoDelVuelo,
  horasDelVuelo,
  horasEnCero,
  renglonesDeBitacora,
  textosDelRenglon,
  vueloExternoEnLaBitacora,
  type AeronaveDeBitacora,
  type HorasDeBitacora,
  type RenglonDeVuelo,
  type SesionDeSimulador,
  type VueloDeBitacora,
  type VueloExternoDeBitacora,
} from './bitacora'
import { calcularControlHoras } from './controlHoras'
import { registrosDeHoras } from './horas'
import {
  calcularPanelHoras,
  pilotosPorAeronave,
  resumenDeHoras,
  tiempoDeLaFlota,
  tiempoPorAeronave,
  type VueloParaPanel,
} from './panelHoras'
import { totalesDelMes, tripulantesEnAlerta } from './resumenOperaciones'
import {
  CARGOS_EXTERNOS,
  esCargoExterno,
  ETIQUETA_DE_CARGO_EXTERNO,
  externosParaHoras,
  observacionesDeVueloExterno,
  vuelosParaFatiga,
  type VueloExternoParaHoras,
} from './vuelosExternos'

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

/** Vuelo de la compañía: YO piloto, encendido 08:00, apagado 09:20 (01:20), sin instrumentos. */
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

/** Vuelo externo de YO como copiloto: 10:00–11:30 COL (01:30), 00:15 de instrumentos. */
function externo(datos: Partial<VueloExternoDeBitacora> = {}): VueloExternoDeBitacora {
  n += 1
  return {
    id: `e-${n}`,
    tripulanteId: YO,
    fecha: '2026-12-10',
    aeronave: {
      matricula: 'N123AB',
      marca: 'Beechcraft',
      clase: 'Bimo',
      tipo: 'BE20',
      marcaMotor: 'PT6A-42',
      hp: 850,
    },
    origen: 'SKBO',
    destino: 'SKRG',
    horaEncendido: '10:00',
    horaApagado: '11:30',
    referencia: 'COL',
    tiempoTotalMin: 90,
    tiempoInstrumentosMin: 15,
    compania: 'Aerotaxi del Sur',
    cargo: 'copiloto',
    ...datos,
  }
}

const horas = (cambios: Partial<HorasDeBitacora>): HorasDeBitacora => ({
  ...horasEnCero(),
  ...cambios,
})

const comoVuelo = (r: unknown) => r as RenglonDeVuelo

describe('cargos y textos', () => {
  it('tiene los tres cargos en el orden del formulario, con su nombre', () => {
    expect(CARGOS_EXTERNOS).toEqual(['copiloto', 'autonomo', 'entrenamiento'])
    expect(ETIQUETA_DE_CARGO_EXTERNO).toEqual({
      copiloto: 'Copiloto',
      autonomo: 'Autónomo (piloto al mando)',
      entrenamiento: 'Entrenamiento',
    })
    expect(esCargoExterno('autonomo')).toBe(true)
    expect(esCargoExterno('piloto')).toBe(false)
    expect(esCargoExterno(null)).toBe(false)
  })

  it('OBSERVACIONES = «Vuelo externo – <compañía>» (sin espacios de más)', () => {
    expect(observacionesDeVueloExterno('  Aerotaxi del Sur ')).toBe(
      'Vuelo externo – Aerotaxi del Sur',
    )
  })
})

describe('bitácora: un vuelo externo con las mismas reglas', () => {
  it('Copiloto → columnas de COPILOTO; suma en TIEMPO TOTAL', () => {
    const v = vueloExternoEnLaBitacora(externo({ cargo: 'copiloto' }))
    expect(grupoDelVuelo(v, YO)).toBe('copiloto')
    expect(horasDelVuelo(v, YO)).toEqual(
      horas({ copilotoDia: 75, copilotoInstrumentos: 15, tiempoTotal: 90 }),
    )
  })

  it('Autónomo → columnas de AUTÓNOMO', () => {
    const v = vueloExternoEnLaBitacora(externo({ cargo: 'autonomo' }))
    expect(grupoDelVuelo(v, YO)).toBe('autonomo')
    expect(horasDelVuelo(v, YO)).toEqual(
      horas({ autonomoDia: 75, autonomoInstrumentos: 15, tiempoTotal: 90 }),
    )
  })

  it('Entrenamiento → ESCUELA: Día → Doble com. día, Noche → Noche, Instrum → Instrum. sim', () => {
    // 17:20–18:50 COL, 00:20 de instrumentos: Día 00:20, Noche 00:50, Instrum 00:20 (ADR-0019).
    const v = vueloExternoEnLaBitacora(
      externo({
        cargo: 'entrenamiento',
        horaEncendido: '17:20',
        horaApagado: '18:50',
        tiempoTotalMin: 90,
        tiempoInstrumentosMin: 20,
      }),
    )
    expect(grupoDelVuelo(v, YO)).toBe('escuela')
    expect(horasDelVuelo(v, YO)).toEqual(
      horas({
        escuelaDobleComando: 20,
        escuelaNoche: 50,
        escuelaInstrumentosSim: 20,
        tiempoTotal: 90,
      }),
    )
  })

  it('noche 18:00–06:00 hora Colombia: se descuenta primero de Día y luego de Instrum', () => {
    // 19:00–20:00 COL, 00:30 de instrumentos: todo es noche (Día 0, Instrum 0).
    const v = vueloExternoEnLaBitacora(
      externo({
        cargo: 'autonomo',
        horaEncendido: '19:00',
        horaApagado: '20:00',
        tiempoTotalMin: 60,
        tiempoInstrumentosMin: 30,
      }),
    )
    expect(horasDelVuelo(v, YO)).toEqual(horas({ autonomoNoche: 60, tiempoTotal: 60 }))
  })

  it('reportado en UTC da lo mismo que en COL (UTC − 5 h)', () => {
    const enCol = externo({
      horaEncendido: '17:20',
      horaApagado: '18:50',
      tiempoInstrumentosMin: 20,
    })
    const enUtc = externo({
      horaEncendido: '22:20',
      horaApagado: '23:50',
      referencia: 'UTC',
      tiempoInstrumentosMin: 20,
    })
    expect(horasDelVuelo(vueloExternoEnLaBitacora(enUtc), YO)).toEqual(
      horasDelVuelo(vueloExternoEnLaBitacora(enCol), YO),
    )
    expect(horasDelVuelo(vueloExternoEnLaBitacora(enUtc), YO)).toEqual(
      horas({ copilotoDia: 20, copilotoNoche: 50, copilotoInstrumentos: 20, tiempoTotal: 90 }),
    )
  })

  it('sin instrumentos (null) todo es Día o Noche', () => {
    const v = vueloExternoEnLaBitacora(externo({ tiempoInstrumentosMin: null }))
    expect(horasDelVuelo(v, YO)).toEqual(horas({ copilotoDia: 90, tiempoTotal: 90 }))
  })

  it('la aeronave escrita a mano tiene un id propio y nunca se une con la flota', () => {
    const e = externo({ aeronave: { ...NAVAJO } })
    const v = vueloExternoEnLaBitacora(e)
    expect(v.aeronave.id).toBe(`externo:${e.id}`)
    expect(v.aeronave.matricula).toBe('HK5000')
    expect(v.tipoVueloEtiqueta).toBe('Vuelo externo – Aerotaxi del Sur')
    expect(v.pilotoId).toBe(YO)
    expect(v.externo).toEqual({ cargo: 'copiloto' })
  })
})

describe('bitácora: renglones', () => {
  it('cada vuelo externo en su propio renglón, ordenado con los de la compañía por hora Colombia', () => {
    // 10/12: NAVAJO 08:00 y 12:00 (un renglón, empieza 08:00), externo 09:00 COL, CARAVAN 09:30,
    // externo 13:30 UTC (= 08:30 COL) y simulador (al final del día).
    const navajo1 = vuelo({ horaEncendido: '08:00', horaApagado: '09:00', tiempoTotalMin: 60 })
    const navajo2 = vuelo({
      horaEncendido: '12:00',
      horaApagado: '13:00',
      tiempoTotalMin: 60,
      origen: 'SKPE',
      destino: 'SKGY',
    })
    const caravan = vuelo({
      aeronave: CARAVAN,
      horaEncendido: '09:30',
      horaApagado: '10:00',
      tiempoTotalMin: 30,
    })
    const ext9 = externo({ horaEncendido: '09:00', horaApagado: '09:20', tiempoTotalMin: 20 })
    const extUtc = externo({
      referencia: 'UTC',
      horaEncendido: '13:30',
      horaApagado: '13:50',
      tiempoTotalMin: 20,
      tiempoInstrumentosMin: null,
      compania: 'Otra',
    })
    const sim: SesionDeSimulador = {
      id: 's-1',
      tripulanteId: YO,
      fecha: '2026-12-10',
      equipo: null,
      tiempoMin: 60,
    }
    const renglones = renglonesDeBitacora(
      [navajo2, ext9, caravan, navajo1, extUtc].map((v) =>
        'tripulanteId' in v ? vueloExternoEnLaBitacora(v) : v,
      ),
      YO,
      [sim],
    )
    expect(renglones.map((r) => (r.tipo === 'vuelo' ? r.vueloIds : [r.sesionId]))).toEqual([
      [navajo1.id, navajo2.id],
      [extUtc.id],
      [ext9.id],
      [caravan.id],
      ['s-1'],
    ])
    expect(renglones.map((r) => (r.tipo === 'vuelo' ? r.externo : null))).toEqual([
      false,
      true,
      true,
      false,
      null,
    ])
    expect(comoVuelo(renglones[1]).observaciones).toBe('Vuelo externo – Otra')
    expect(comoVuelo(renglones[2]).etapas).toBe('SKBO - SKRG')
  })

  it('dos vuelos externos del mismo día y la misma matrícula no se unen', () => {
    const a = externo({ horaEncendido: '07:00', horaApagado: '08:00', tiempoTotalMin: 60 })
    const b = externo({ horaEncendido: '15:00', horaApagado: '16:00', tiempoTotalMin: 60 })
    const renglones = renglonesDeBitacora([a, b].map(vueloExternoEnLaBitacora), YO)
    expect(renglones).toHaveLength(2)
    expect(renglones.map((r) => comoVuelo(r).vueloIds)).toEqual([[a.id], [b.id]])
  })

  it('textos del renglón: la aeronave escrita a mano, ETAPAS y OBSERVACIONES', () => {
    const [con] = renglonesDeBitacora([vueloExternoEnLaBitacora(externo())], YO)
    expect(textosDelRenglon(con)).toEqual({
      marca: 'Beechcraft',
      clase: 'Bimo',
      tipo: 'BE20',
      matricula: 'N123AB',
      marcaMotor: 'PT6A-42',
      hp: '850',
      etapas: 'SKBO - SKRG',
      observaciones: 'Vuelo externo – Aerotaxi del Sur',
    })
    const sinMotor = externo({
      aeronave: {
        matricula: 'HK7000',
        marca: 'Cessna',
        clase: 'Mono',
        tipo: 'C172',
        marcaMotor: null,
        hp: null,
      },
    })
    const [sin] = renglonesDeBitacora([vueloExternoEnLaBitacora(sinMotor)], YO)
    expect(textosDelRenglon(sin)).toMatchObject({ marcaMotor: '', hp: '', clase: 'Mono' })
  })

  it('no avisa de aeronave incompleta por un vuelo externo (se escribe completa al registrarlo)', () => {
    const incompleta = { ...NAVAJO, id: 'av-9', matricula: 'HK9000', marca: null }
    const renglones = renglonesDeBitacora(
      [
        vuelo({ aeronave: incompleta }),
        vueloExternoEnLaBitacora(
          externo({ aeronave: { ...externo().aeronave, marca: '', matricula: 'N999' } }),
        ),
      ],
      YO,
    )
    expect(aeronavesIncompletas(renglones)).toEqual(['HK9000'])
  })
})

describe('bitacoraDelPiloto con vuelos externos', () => {
  const previas = {
    fechaCorte: '2026-11-15',
    horas: horas({ autonomoDia: 6000, tiempoTotal: 6000 }),
  }

  it('suma en el periodo y en TOTAL ANTERIOR; ignora los de otros y los de la fecha de corte o antes', () => {
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [vuelo({ fecha: '2026-12-10' })],
      externos: [
        externo({ fecha: '2026-12-11', cargo: 'autonomo' }),
        externo({ fecha: '2026-11-20' }), // antes del periodo, después del corte
        externo({ fecha: '2026-11-15' }), // en la fecha de corte: ya está en la bitácora de papel
        externo({ fecha: '2026-12-12', tripulanteId: OTRO }),
      ],
      previas,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.renglones.map((r) => r.fecha)).toEqual(['2026-12-10', '2026-12-11'])
    expect(b.total).toEqual(
      horas({ autonomoDia: 80 + 75, autonomoInstrumentos: 15, tiempoTotal: 170 }),
    )
    expect(b.totalAnterior).toEqual(
      horas({
        autonomoDia: 6000,
        copilotoDia: 75,
        copilotoInstrumentos: 15,
        tiempoTotal: 6090,
      }),
    )
    expect(b.porVerificar).toEqual([])
  })

  it('un vuelo externo que no se puede calcular sale en «por verificar», marcado como externo', () => {
    const malo = externo({ tiempoInstrumentosMin: 100 })
    const b = bitacoraDelPiloto({
      tripulanteId: YO,
      vuelos: [],
      externos: [malo],
      previas: null,
      desde: '2026-12-01',
      hasta: '2026-12-31',
    })
    expect(b.renglones).toEqual([])
    expect(b.porVerificar).toEqual([
      {
        id: malo.id,
        fecha: '2026-12-10',
        matricula: 'N123AB',
        etapa: 'SKBO - SKRG',
        motivo: 'Instrumentos (01:40) mayor que el tiempo total (01:30).',
        externo: true,
      },
    ])
  })
})

// --- Horas y fatiga ------------------------------------------------------------------------

function vueloPanel(datos: Partial<VueloParaPanel> = {}): VueloParaPanel {
  return {
    fecha: '2026-12-10',
    pilotoId: YO,
    copilotoId: null,
    aeronaveId: 'av-1',
    tiempoTotalMin: 120,
    tiempoVueloMin: 100,
    ...datos,
  }
}

function externoHoras(datos: Partial<VueloExternoParaHoras> = {}): VueloExternoParaHoras {
  return {
    tripulanteId: YO,
    fecha: '2026-12-10',
    tiempoTotalMin: 480,
    matricula: 'N123AB',
    ...datos,
  }
}

describe('horas y fatiga: los vuelos externos SÍ cuentan', () => {
  it('se pasan a vuelos para horas, marcados como externos', () => {
    expect(externosParaHoras([externoHoras()])).toEqual([
      { fecha: '2026-12-10', pilotoId: YO, copilotoId: null, tiempoTotalMin: 480, externo: true },
    ])
    expect(vuelosParaFatiga([vueloPanel()], [externoHoras()])).toHaveLength(2)
  })

  it('cuentan en el día, la quincena, el mes, el trimestre y el año, con su tiempo total', () => {
    const todos = vuelosParaFatiga([vueloPanel()], [externoHoras()])
    const r = resumenDeHoras(YO, todos, [], '2026-12-10')
    expect(r.acumulados).toEqual({
      dia: 600,
      quincena: 600,
      mes: 600,
      trimestre: 600,
      anio: 600,
    })
    // 10 h en el día: pasa el límite diario de 9 h (rojo).
    expect(r.nivel.estado).toBe('rojo')
    // Sin los externos, 2 h: verde.
    expect(resumenDeHoras(YO, [vueloPanel()], [], '2026-12-10').nivel.estado).toBe('verde')
  })

  it('el panel y el control de horas los suman', () => {
    const todos = vuelosParaFatiga([vueloPanel()], [externoHoras()])
    expect(calcularPanelHoras(YO, todos, [], '2026-12-10').diasSobreLimite).toEqual([
      { fecha: '2026-12-10', minutos: 600 },
    ])
    const [fila] = calcularControlHoras([{ id: YO, nombre: 'Yo' }], todos, [], '2026-12-10')
    expect(fila.acumulados.dia).toBe(600)
  })

  it('no anulan las horas importadas de su mes (propuesta aceptada por Darío, 14-dic-2026)', () => {
    const importadas = [{ tripulanteId: YO, fecha: '2026-12-02', minutos: 60 }]
    const registros = registrosDeHoras(YO, externosParaHoras([externoHoras()]), importadas)
    expect(registros.map((r) => r.origen).sort()).toEqual(['importada', 'vuelo'])
    // Un vuelo de la compañía en el mes sí las anula (regla de siempre).
    expect(
      registrosDeHoras(YO, [vueloPanel(), ...externosParaHoras([externoHoras()])], importadas).map(
        (r) => r.origen,
      ),
    ).toEqual(['vuelo', 'vuelo'])
  })

  it('el aviso al registrar un vuelo los cuenta (origen «externo» de horas_para_limites)', () => {
    const alcanzados = limitesAlcanzadosConVuelo({
      fecha: '2026-12-10',
      tiempoTotalMin: 120,
      tripulantes: [YO],
      horasPrevias: [
        { tripulanteId: YO, fecha: '2026-12-10', minutos: 480, origen: 'externo' },
        { tripulanteId: YO, fecha: '2026-12-02', minutos: 60, origen: 'importada' },
      ],
    })
    expect(alcanzados.map((a) => a.evaluacion.periodo)).toEqual(['dia'])
  })

  it('al editar un vuelo de la compañía no se descuenta nada de los externos', () => {
    const previas = [
      { tripulanteId: YO, fecha: '2026-12-10', minutos: 480, origen: 'externo' as const },
    ]
    expect(
      horasPreviasSinVuelo(previas, { fecha: '2026-12-10', tiempoTotalMin: 60, tripulantes: [YO] }),
    ).toEqual(previas)
  })

  it('indicadores: cuentan en los tripulantes en alerta (fatiga)', () => {
    const vuelos = [vueloPanel()]
    const externos = [externoHoras()]
    expect(tripulantesEnAlerta([YO], vuelos, [], '2026-12', '2026-12-31')).toEqual({
      ambar: 0,
      rojo: 0,
    })
    expect(
      tripulantesEnAlerta([YO], vuelosParaFatiga(vuelos, externos), [], '2026-12', '2026-12-31'),
    ).toEqual({ ambar: 0, rojo: 1 })
  })

  it('tiempo por aeronave del piloto: una fila por matrícula externa, marcada y sin tiempo de vuelo', () => {
    const r = tiempoPorAeronave(YO, [vueloPanel()], [], 'mes', '2026-12-10', [
      externoHoras({ matricula: 'N2', tiempoTotalMin: 60 }),
      externoHoras({ matricula: 'N1', tiempoTotalMin: 60 }),
      externoHoras({ matricula: 'N3', tiempoTotalMin: 60 }),
      externoHoras({ matricula: 'N1', tiempoTotalMin: 30 }),
      externoHoras({ matricula: 'N9', tripulanteId: OTRO }),
      externoHoras({ matricula: 'N8', fecha: '2026-11-30' }),
    ])
    expect(r.filas).toEqual([
      { aeronaveId: 'av-1', matriculaExterna: null, totalMin: 120, vueloMin: 100 },
      { aeronaveId: null, matriculaExterna: 'N1', totalMin: 90, vueloMin: null },
      { aeronaveId: null, matriculaExterna: 'N2', totalMin: 60, vueloMin: null },
      // Empate con N2: por matrícula.
      { aeronaveId: null, matriculaExterna: 'N3', totalMin: 60, vueloMin: null },
    ])
    expect(r.totalMin).toBe(330)
    expect(r.vueloMin).toBe(100)
  })
})

describe('lo que es de la compañía: los vuelos externos NO cuentan', () => {
  // Las pantallas de la compañía reciben solo `vuelos` (tabla vuelos); los externos van aparte
  // (`DatosDeHoras.externos`) y solo se suman con `vuelosParaFatiga`.
  const datos = { vuelos: [vueloPanel()], externos: [externoHoras()], importadas: [] }

  it('horas de la flota y piloto por aeronave: solo vuelos de la compañía', () => {
    expect(tiempoDeLaFlota(datos.vuelos, 'mes', '2026-12-10').totalMin).toBe(120)
    expect(
      pilotosPorAeronave(
        [{ id: YO, nombre: 'Yo' }],
        datos.vuelos,
        datos.importadas,
        'mes',
        '2026-12-10',
      ),
    ).toEqual([
      {
        tripulanteId: YO,
        nombre: 'Yo',
        porAeronave: { 'av-1': 120 },
        importadoMin: 0,
        totalMin: 120,
      },
    ])
  })

  it('indicadores del mes (vuelos y tiempos): solo vuelos de la compañía', () => {
    expect(totalesDelMes(datos.vuelos, '2026-12')).toEqual({
      vuelos: 1,
      tiempoTotalMin: 120,
      tiempoVueloMin: 100,
    })
  })
})
