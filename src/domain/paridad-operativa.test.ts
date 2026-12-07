/**
 * PRUEBAS DE PARIDAD (Fase 2.2) con el prototipo (docs/legacy/reportes_vuelo.html).
 * Las funciones de referencia están copiadas literalmente en __legacy__/prototipo-operativo.ts;
 * aquí solo se simula su entorno (estado, DOM, diálogo, guardado y aviso). Donde el
 * comportamiento cambia por una decisión confirmada, la prueba documenta la diferencia.
 */
import { crearPrototipoOperativo } from './__legacy__/prototipo-operativo'
import { registrosDeHoras, type HorasImportadasDia, type VueloParaHoras } from './horas'
import {
  calcularCumplida,
  candidatosDeProgramacion,
  diasConVueloReportado,
  efectoDeVueloEnProgramada,
  estadoDesdePrototipo,
  maximoAsignacionesConsecutivas,
  proponerProgramacion,
  revisarDescanso,
  type DiaProgramacion,
} from './programacion'
import {
  calcularCombustible,
  combustibleDesdePrototipo,
  leerNumeroCombustible,
  tanqueadoDelMes,
  validarCombustible,
  type CombustiblePrototipo,
  type EntradaCombustible,
  type TipoCombustible,
} from './combustible'
import { situacionDeMantenimiento } from './mantenimiento'
import { minutosDeDuracion } from './tiempos'
import {
  alertasDeTripulante,
  certificadosVigentes,
  estadoDeVencimiento,
  fechaDeVencimiento,
  sumarMeses,
  type CertificadoTripulante,
} from './vencimientos'

// ---------- Entorno simulado del prototipo ----------

interface Coleccion<T> {
  [id: string]: T
}
interface EstadoPrototipo {
  ym: string
  hb: string
  D: {
    crew: Coleccion<Record<string, unknown>>
    users: Coleccion<Record<string, unknown>>
    schedule: Coleccion<{ dias: string[] } & Record<string, unknown>>
    flights: Coleccion<Record<string, unknown>>
    hdia: Coleccion<{ ym: string; piloto: string; min: number[] }>
    aircraft: Coleccion<Record<string, unknown>>
  }
}

/** Firmas de las funciones del prototipo que usan estas pruebas (el archivo copiado no tiene tipos). */
interface PrototipoOperativo {
  restCheck(a: string[]): { total: number; blocks: number[]; ok: boolean }
  maxRun(a: string[]): number
  candProg(n: number): string[][]
  autoProg(): Promise<void>
  getC(pid: string): string[]
  cumRaw(ym: string, pid: string): string[]
  fDias(pid: string): Record<string, number>
  syncProg(fecha: string, piloto: string, copiloto: string): Promise<void>
  num(v: string): number | null
  cbCalc(cb: CombustiblePrototipo): {
    tLb: number | null
    aLb: number
    rLb: number
    cLb: number
    tGal: number | null
    aGal: number
    rGal: number
    cGal: number
    pLb: number | null
  } | null
  cbRead(p: string): { cb?: CombustiblePrototipo | null; err?: string }
  fuelMes(ym: string): {
    rows: { mat: string; modelo: string; n: number; lb: number; gal: number }[]
    sin: number
    tot: { n: number; lb: number; gal: number }
  }
  acHours(matricula: string): { tot: number }
  hmIn(t: string): number | null
  addM(fecha: string, meses: number): string
  medVenc(m: Record<string, string>): string
  RV: {
    chq(r: Record<string, string>): string
    sim(r: Record<string, string>): string
    otros(r: Record<string, string>): string
  }
  hoyB(): string
  cwSt(vence: string, modo?: string): { c: string; t: string }
  cwItems(
    c: Record<string, unknown>,
  ): { label: string; v: string; st: { c: string; t: string } | null }[]
}

function crearPrototipo(campos: Record<string, string> = {}) {
  const state: EstadoPrototipo = {
    ym: '2026-03',
    hb: 'total',
    D: { crew: {}, users: {}, schedule: {}, flights: {}, hdia: {}, aircraft: {} },
  }
  const avisos: string[] = []
  const entorno = {
    $: (selector: string) => ({ value: campos[selector.replace('#', '')] ?? '' }),
    askp: async () => true,
    put: async (coleccion: keyof EstadoPrototipo['D'], id: string, objeto: never) => {
      state.D[coleccion][id] = objeto
    },
    toast: (mensaje: string) => avisos.push(mensaje),
  }
  const P = crearPrototipoOperativo(state, entorno) as unknown as PrototipoOperativo
  return { P, state, avisos, campos }
}

/** Generador pseudoaleatorio con semilla (mulberry32): datos repetibles. */
function aleatorio(semilla: number) {
  let s = semilla >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const elegir = <T>(azar: () => number, lista: readonly T[]) =>
  lista[Math.floor(azar() * lista.length)]
const dd = (n: number) => String(n).padStart(2, '0')
const aNuevo = (dias: readonly string[]) => dias.map((d) => estadoDesdePrototipo(d))

const ESTADOS_PROTOTIPO = [
  'VUELO',
  'VUELO/ESCUELA',
  'RESERVA',
  'LIBRE',
  'SIMULADOR',
  'ESCUELA DE TIERRA',
  'BLANCO',
  'VACACIONES',
  'OPERACIONES',
  '',
]
const MESES_DE_PRUEBA: [string, number][] = [
  ['2026-02', 28],
  ['2028-02', 29],
  ['2026-04', 30],
  ['2026-03', 31],
]

// ---------- Programación ----------

describe('Paridad: regla de descanso y asignaciones consecutivas', () => {
  // La regla de descanso ya no es la del prototipo (decisión de Darío, ADR-0004). Lo que se conserva:
  // todo lo que el prototipo daba por bueno sigue cumpliendo; la regla nueva solo es más amplia.
  it('lo que cumplía en restCheck sigue cumpliendo, y maxRun es igual, en 4000 meses aleatorios', () => {
    const { P } = crearPrototipo()
    const azar = aleatorio(11)
    let cumplianAntes = 0
    for (let k = 0; k < 4000; k++) {
      const n = 28 + Math.floor(azar() * 4)
      // Más LIBRE para que aparezcan casos que cumplen y que no.
      const dias = Array.from({ length: n }, () =>
        azar() < 0.45 ? 'LIBRE' : elegir(azar, ESTADOS_PROTOTIPO),
      )
      const anterior = P.restCheck(dias)
      if (anterior.ok) {
        cumplianAntes++
        expect(revisarDescanso(aNuevo(dias)).cumple).toBe(true)
      }
      expect(maximoAsignacionesConsecutivas(aNuevo(dias))).toBe(P.maxRun(dias))
    }
    expect(cumplianAntes).toBeGreaterThan(0)
  })

  it('candidatosDeProgramacion = candProg para meses de 28 a 31 días (mismo orden)', () => {
    const { P } = crearPrototipo()
    for (const n of [28, 29, 30, 31]) {
      expect(candidatosDeProgramacion(n)).toEqual(P.candProg(n).map((c) => aNuevo(c)))
    }
  })
})

describe('Paridad: propuesta automática (autoProg)', () => {
  it.each(MESES_DE_PRUEBA)(
    'mes %s (%i días), sin vacaciones previas: mismas propuestas que autoProg',
    async (ym, n) => {
      const { P, state, avisos } = crearPrototipo()
      state.ym = ym
      const azar = aleatorio(n * 101)
      const cargos = [
        'Piloto',
        'Copiloto',
        'Operador',
        'Piloto',
        'Despachador',
        'Copiloto',
        'Piloto',
        'Piloto',
      ]
      cargos.forEach((cargo, i) => {
        state.D.crew[`c${i}`] = { id: `c${i}`, nombre: `T${i}`, cargo }
        // Programación previa con otros estados (que se reemplazan). Sin VACACIONES: con ellas la
        // regla de descanso nueva da por buenos más candidatos y la elección difiere a propósito.
        const dias = Array.from({ length: n }, () =>
          elegir(
            azar,
            ESTADOS_PROTOTIPO.filter((e) => e !== 'VACACIONES'),
          ),
        )
        state.D.schedule[`${ym}_c${i}`] = { ym, piloto: `c${i}`, dias }
      })
      const pilotos = Object.values(state.D.crew)
        .filter((c) => c.cargo === 'Piloto' || c.cargo === 'Copiloto')
        .map((c) => ({
          id: c.id as string,
          programadaActual: Array.from({ length: n }, (_, d) =>
            estadoDesdePrototipo(state.D.schedule[`${ym}_${c.id as string}`].dias[d]),
          ),
        }))
      const nuevo = proponerProgramacion(pilotos, n)

      await P.autoProg()

      nuevo.propuestas.forEach((p) => {
        expect(p.dias, p.id).toEqual(aNuevo(state.D.schedule[`${ym}_${p.id}`].dias))
      })
      expect(nuevo.pilotosSinCumplir).toEqual([])
      expect(avisos.some((a) => a.includes('no cumplen'))).toBe(false)
    },
  )
})

describe('Paridad: programación cumplida (getC, cumRaw, fDias)', () => {
  it('cumplida, días con vuelo reportado y versión de reportes coinciden', () => {
    const { P, state } = crearPrototipo()
    const azar = aleatorio(77)
    const pilotos = ['p1', 'p2', 'p3']
    pilotos.forEach((id) => (state.D.crew[id] = { id, nombre: id, cargo: 'Piloto' }))
    const validos = ESTADOS_PROTOTIPO.filter((e) => e !== 'VUELO/ESCUELA')
    let v = 0
    for (const [ym, n] of MESES_DE_PRUEBA) {
      for (const id of pilotos) {
        state.D.schedule[`${ym}_${id}`] = {
          ym,
          piloto: id,
          dias: Array.from({ length: n }, () => elegir(azar, validos)),
        }
        state.D.schedule[`C_${ym}_${id}`] = {
          mes: ym,
          piloto: id,
          cumplida: 1,
          dias: Array.from({ length: n }, () =>
            azar() < 0.15 ? elegir(azar, validos.slice(0, -1)) : '',
          ),
        }
        if (azar() < 0.7) {
          for (let k = 0; k < 6; k++) {
            state.D.flights[`v${v++}`] = {
              fecha: `${ym}-${dd(1 + Math.floor(azar() * n))}`,
              piloto: id,
              copiloto:
                azar() < 0.4
                  ? elegir(
                      azar,
                      pilotos.filter((x) => x !== id),
                    )
                  : '',
              total: Math.floor(azar() * 300),
              vuelo: 0,
            }
          }
        } else {
          state.D.hdia[`${ym}_${id}`] = {
            ym,
            piloto: id,
            min: Array.from({ length: n }, () => (azar() < 0.3 ? 60 : 0)),
          }
        }
      }
    }
    const vuelos: VueloParaHoras[] = Object.values(state.D.flights).map((f) => ({
      fecha: f.fecha as string,
      pilotoId: f.piloto as string,
      copilotoId: (f.copiloto as string) || null,
      tiempoTotalMin: f.total as number,
    }))
    const importadas: HorasImportadasDia[] = Object.values(state.D.hdia).flatMap((d) =>
      d.min.map((minutos, i) => ({
        tripulanteId: d.piloto,
        fecha: `${d.ym}-${dd(i + 1)}`,
        minutos,
      })),
    )

    for (const [ym, n] of MESES_DE_PRUEBA) {
      state.ym = ym
      for (const id of pilotos) {
        const registros = registrosDeHoras(id, vuelos, importadas)
        const diasVuelo = diasConVueloReportado(registros, ym)
        expect(diasVuelo, `${id} ${ym}`).toEqual(
          Object.keys(P.fDias(id))
            .map((k) => Number(k) + 1)
            .sort((a, b) => a - b),
        )
        const ajustes: DiaProgramacion[] = state.D.schedule[`C_${ym}_${id}`].dias.map((x) =>
          x ? estadoDesdePrototipo(x) : null,
        )
        const programada = aNuevo(
          Array.from({ length: n }, (_, i) => state.D.schedule[`${ym}_${id}`].dias[i]),
        )
        const cumplida = calcularCumplida(programada, diasVuelo, ajustes)
        expect(cumplida.dias, `${id} ${ym}`).toEqual(aNuevo(P.getC(id)))
        expect(cumplida.dias).toEqual(aNuevo(P.cumRaw(ym, id)))
      }
    }
  })
})

describe('Paridad: vuelo registrado → programación (syncProg)', () => {
  it.each(ESTADOS_PROTOTIPO)('estado previo %j', async (previo) => {
    const { P, state, avisos } = crearPrototipo()
    state.D.crew.p1 = { id: 'p1', nombre: 'Piloto Uno', cargo: 'Piloto' }
    const dias = Array<string>(31).fill('')
    dias[9] = previo
    state.D.schedule['2026-03_p1'] = { ym: '2026-03', piloto: 'p1', dias }
    await P.syncProg('2026-03-10', 'p1', '')
    const despues = state.D.schedule['2026-03_p1'].dias[9]
    const efecto = efectoDeVueloEnProgramada(estadoDesdePrototipo(previo))
    expect(efecto.estado).toBe(estadoDesdePrototipo(despues))
    expect(efecto.aviso !== null).toBe(avisos.some((a) => a.includes('estaba en')))
  })
})

// ---------- Combustible ----------

const TIPO_PROTOTIPO: Record<string, TipoCombustible> = { 'Jet A1': 'jet_a1', AVGAS: 'avgas' }

describe('Paridad: combustible', () => {
  it('leerNumeroCombustible = num()', () => {
    const { P } = crearPrototipo()
    for (const t of [
      '',
      ' ',
      '0',
      '12',
      '12,5',
      ' 7.25 ',
      '-1',
      'abc',
      '1e3',
      '0,0',
      '100.',
      '.5',
      'Infinity',
    ]) {
      const esperado = P.num(t)
      const obtenido = leerNumeroCombustible(t)
      expect(obtenido, t).toBe(Number.isNaN(esperado) ? 'invalido' : esperado)
    }
  })

  it('combustibleDesdePrototipo + calcularCombustible = cbNorm + cbCalc', () => {
    const { P } = crearPrototipo()
    const azar = aleatorio(5)
    const cant = () =>
      azar() < 0.2 ? null : { v: Math.round(azar() * 2000) / 10, u: azar() < 0.5 ? 'lb' : 'gal' }
    for (let k = 0; k < 3000; k++) {
      const tipo = elegir(azar, ['Jet A1', 'AVGAS', 'AVGAS', undefined])
      const cb: CombustiblePrototipo =
        azar() < 0.15
          ? {
              tipo,
              t: Math.round(azar() * 900),
              r: Math.round(azar() * 300),
              u: elegir(azar, ['lb', 'gal', undefined]),
            }
          : { tipo, t: cant(), a: cant(), r: cant() }
      const esperado = P.cbCalc(cb)
      const obtenido = calcularCombustible(
        combustibleDesdePrototipo(cb) ?? {
          tipo: null,
          tanqueado: null,
          total: null,
          remanente: null,
        },
      )
      if (esperado === null) {
        expect(obtenido).toBeNull()
        continue
      }
      expect(obtenido).not.toBeNull()
      const pares: [number | null, number | null | undefined][] = [
        [esperado.tLb, obtenido?.tanqueadoLb],
        [esperado.aLb, obtenido?.totalLb],
        [esperado.rLb, obtenido?.remanenteLb],
        [esperado.cLb, obtenido?.consumidoLb],
        [esperado.tGal, obtenido?.tanqueadoGal],
        [esperado.aGal, obtenido?.totalGal],
        [esperado.rGal, obtenido?.remanenteGal],
        [esperado.cGal, obtenido?.consumidoGal],
        [esperado.pLb, obtenido?.antesDeTanquearLb],
      ]
      for (const [e, o] of pares) {
        if (e === null) expect(o).toBeNull()
        else expect(o).toBeCloseTo(e, 9)
      }
    }
  })

  it('validarCombustible = cbRead (mismos errores, en el mismo orden)', () => {
    const CODIGO: Record<string, string> = {
      'Combustible: seleccione el tipo (Jet A1 o AVGAS).': 'tipo_requerido',
      'Combustible: ingrese el total en la aeronave y el remanente (números positivos).':
        'total_y_remanente_requeridos',
      'El remanente no puede superar el total en la aeronave.': 'remanente_supera_total',
      'Lo tanqueado no puede superar el total en la aeronave.': 'tanqueado_supera_total',
    }
    const azar = aleatorio(9)
    const textos = ['', '', '0', '10', '100', '250,5', '600', '-3', 'abc', ' 80 ']
    for (let k = 0; k < 4000; k++) {
      const campos = {
        fb: elegir(azar, ['', 'Jet A1', 'AVGAS']),
        ft: elegir(azar, textos),
        ftu: elegir(azar, ['lb', 'gal']),
        fa: elegir(azar, textos),
        fau: elegir(azar, ['lb', 'gal']),
        fr: elegir(azar, textos),
        fru: elegir(azar, ['lb', 'gal']),
      }
      const { P } = crearPrototipo(campos)
      const esperado = P.cbRead('')
      const entrada: EntradaCombustible = {
        tipo: campos.fb ? TIPO_PROTOTIPO[campos.fb] : null,
        tanqueado: { texto: campos.ft, unidad: campos.ftu as 'lb' | 'gal' },
        total: { texto: campos.fa, unidad: campos.fau as 'lb' | 'gal' },
        remanente: { texto: campos.fr, unidad: campos.fru as 'lb' | 'gal' },
      }
      const obtenido = validarCombustible(entrada)
      if (esperado.err) {
        expect(obtenido, JSON.stringify(campos)).toEqual({ ok: false, error: CODIGO[esperado.err] })
      } else {
        expect(obtenido.ok, JSON.stringify(campos)).toBe(true)
        const datos = obtenido.ok ? obtenido.datos : undefined
        expect(datos ?? null).toEqual(esperado.cb ? combustibleDesdePrototipo(esperado.cb) : null)
      }
    }
  })

  it('tanqueadoDelMes = fuelMes (filas, galones sin tipo y totales)', () => {
    const { P, state } = crearPrototipo()
    const azar = aleatorio(21)
    const matriculas = ['HK-5003', 'HK-5001', 'HK-5002']
    matriculas.forEach(
      (m, i) =>
        (state.D.aircraft[`a${i}`] = { id: `a${i}`, matricula: m, modelo: i ? `M${i}` : '' }),
    )
    for (let k = 0; k < 400; k++) {
      const tipo = elegir(azar, ['Jet A1', 'AVGAS', undefined])
      state.D.flights[`v${k}`] = {
        fecha: `2026-0${3 + Math.floor(azar() * 2)}-${dd(1 + Math.floor(azar() * 28))}`,
        avion: elegir(azar, [...matriculas, 'HK-9999']),
        cb:
          azar() < 0.2
            ? null
            : {
                tipo,
                t:
                  azar() < 0.15
                    ? null
                    : { v: Math.round(azar() * 1000) / 10 - 5, u: azar() < 0.5 ? 'lb' : 'gal' },
                a: { v: 900, u: 'lb' },
                r: { v: 100, u: 'lb' },
              },
      }
    }
    const esperado = P.fuelMes('2026-03')
    const obtenido = tanqueadoDelMes(
      Object.values(state.D.aircraft).map((a) => ({
        id: a.matricula as string,
        matricula: a.matricula as string,
        modelo: (a.modelo as string) || null,
      })),
      Object.values(state.D.flights).map((f) => ({
        aeronaveId: f.avion as string,
        fecha: f.fecha as string,
        combustible: combustibleDesdePrototipo(f.cb as CombustiblePrototipo | null),
      })),
      '2026-03',
    )
    expect(obtenido.vuelosEnGalonesSinTipo).toBe(esperado.sin)
    expect(obtenido.vuelosEnGalonesSinTipo).toBeGreaterThan(0)
    expect(obtenido.filas.map((f) => [f.matricula, f.modelo, f.vuelos])).toEqual(
      esperado.rows.map((r) => [r.mat, r.modelo, r.n]),
    )
    obtenido.filas.forEach((f, i) => {
      expect(f.libras).toBeCloseTo(esperado.rows[i].lb, 6)
      expect(f.galones).toBeCloseTo(esperado.rows[i].gal, 6)
    })
    expect(obtenido.total.vuelos).toBe(esperado.tot.n)
    expect(obtenido.total.libras).toBeCloseTo(esperado.tot.lb, 6)
    expect(obtenido.total.galones).toBeCloseTo(esperado.tot.gal, 6)
  })
})

// ---------- Mantenimiento ----------

describe('Paridad: mantenimiento', () => {
  it('horas totales = acHours() (horas iniciales + tiempo de VUELO de sus vuelos)', () => {
    const { P, state } = crearPrototipo()
    const azar = aleatorio(31)
    state.D.aircraft.a1 = {
      id: 'a1',
      matricula: 'HK-5001',
      horasIni: 1250.5,
      servicioBase: 1250.5,
      intervalo: 100,
    }
    let minutosDeVuelo = 0
    for (let k = 0; k < 50; k++) {
      const vuelo = Math.floor(azar() * 300)
      const avion = azar() < 0.8 ? 'HK-5001' : 'HK-OTRA'
      if (avion === 'HK-5001') minutosDeVuelo += vuelo
      state.D.flights[`v${k}`] = { fecha: '2026-03-01', avion, vuelo, total: vuelo + 20 }
    }
    const situacion = situacionDeMantenimiento(
      {
        horasInicialesMin: Math.round(1250.5 * 60),
        servicioBaseMin: Math.round(1250.5 * 60),
        intervaloServicioMin: 6000,
      },
      minutosDeVuelo,
    )
    expect(situacion.totalMin).toBe(P.acHours('HK-5001').tot)
  })

  it('minutosDeDuracion = hmIn() × 60 con H:MM, vacío y textos inválidos', () => {
    const { P } = crearPrototipo()
    for (const t of [
      '',
      '0',
      '1250:30',
      '1250:5',
      '1250:60',
      ' 7:05 ',
      '12.5',
      '12,5',
      '-3',
      'abc',
      '99999:59',
    ]) {
      const horas = P.hmIn(t)
      expect(minutosDeDuracion(t), t).toBe(horas === null ? null : Math.round(horas * 60))
    }
  })

  it('diferencia aprobada (H-04): solo con números, los dos últimos son minutos, no horas', () => {
    const { P } = crearPrototipo()
    expect(P.hmIn('1250')).toBe(1250)
    expect(minutosDeDuracion('1250')).toBe(12 * 60 + 50)
  })
})

// ---------- Vencimientos ----------

describe('Paridad: vencimientos', () => {
  afterEach(() => vi.useRealTimers())

  it('sumarMeses = addM() de 2024 a 2030, de −3 a +36 meses', () => {
    const { P } = crearPrototipo()
    const inicio = Date.UTC(2024, 0, 1)
    for (let d = 0; d < 7 * 366; d += 3) {
      const fecha = new Date(inicio + d * 86400000).toISOString().slice(0, 10)
      for (let k = -3; k <= 36; k++)
        expect(sumarMeses(fecha, k), `${fecha} + ${k}`).toBe(P.addM(fecha, k))
    }
  })

  it('fechaDeVencimiento = medVenc() y RV', () => {
    const { P } = crearPrototipo()
    for (const exp of ['2026-01-31', '2026-02-28', '2028-02-29']) {
      for (const vig of ['6', '12']) {
        expect(fechaDeVencimiento({ tipo: 'medico', fecha: exp, vigenciaMeses: Number(vig) })).toBe(
          P.medVenc({ exp, vig }),
        )
        expect(
          fechaDeVencimiento({ tipo: 'chequeo_vuelo', fecha: exp, vigenciaMeses: Number(vig) }),
        ).toBe(P.RV.chq({ fecha: exp, vig }))
      }
      expect(fechaDeVencimiento({ tipo: 'simulador', fecha: exp, vigenciaMeses: null })).toBe(
        P.RV.sim({ fecha: exp }),
      )
      for (const vig of ['', '0', '18']) {
        expect(
          fechaDeVencimiento({
            tipo: 'otro_curso',
            fecha: exp,
            vigenciaMeses: vig ? Number(vig) : null,
          }) ?? '',
        ).toBe(P.RV.otros({ fecha: exp, vig }))
      }
    }
  })

  it.each(['2026-12-03', '2027-01-31', '2028-02-29'])(
    'estadoDeVencimiento = cwSt() con hoy = %s (reloj simulado)',
    (hoy) => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(`${hoy}T12:00:00-05:00`))
      const { P } = crearPrototipo()
      expect(P.hoyB()).toBe(hoy)
      const COLOR = { rj: 'rojo', am: 'ambar', ok: 'verde' } as const
      const MOTIVO: Record<string, string | null> = {
        vencido: 'vencido',
        'vence en 1 mes o menos': 'vence_1_mes',
        'vence en 2 meses o menos': 'vence_2_meses',
        '': null,
      }
      const base = Date.parse(`${hoy}T00:00:00Z`)
      for (let d = -40; d <= 120; d++) {
        const vence = new Date(base + d * 86400000).toISOString().slice(0, 10)
        for (const [tipo, modo] of [
          ['medico', undefined],
          ['otro_curso', 'otros'],
        ] as const) {
          const e = P.cwSt(vence, modo)
          expect(estadoDeVencimiento(vence, hoy, tipo), `${vence} ${tipo}`).toEqual({
            estado: COLOR[e.c as keyof typeof COLOR],
            motivo: MOTIVO[e.t],
          })
        }
      }
    },
  )

  it('alertasDeTripulante = cwItems() filtrado (sin historial repetido)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-03T12:00:00-05:00'))
    const { P } = crearPrototipo()
    const azar = aleatorio(41)
    const fecha = () =>
      new Date(Date.UTC(2024, 0, 1) + Math.floor(azar() * 1100) * 86400000)
        .toISOString()
        .slice(0, 10)
    const quiza = <T>(v: T) => (azar() < 0.8 ? v : undefined)
    for (let k = 0; k < 300; k++) {
      const c = {
        nombre: `T${k}`,
        cargo: 'Piloto',
        med: { exp: quiza(fecha()) ?? '', vig: elegir(azar, ['6', '12']) },
        chq: [
          { ac: 'C208', pos: 'Piloto', fecha: fecha(), vig: elegir(azar, ['6', '12', '']) },
          { ac: '', pos: '', fecha: fecha(), vig: '12' },
        ],
        sim: [{ equipo: quiza('B1900') ?? '', fecha: fecha() }],
        crm: quiza(fecha()) ?? '',
        dit: quiza(fecha()) ?? '',
        evac: quiza(fecha()) ?? '',
        mp: quiza(fecha()) ?? '',
        otros: [
          {
            curso: quiza('Primeros auxilios') ?? '',
            fecha: fecha(),
            vig: elegir(azar, ['', '0', '6', '18']),
          },
        ],
      }
      const certificados: CertificadoTripulante[] = [
        { tipo: 'medico', fecha: c.med.exp || null, vigenciaMeses: Number(c.med.vig) },
        ...c.chq.map((r) => ({
          tipo: 'chequeo_vuelo' as const,
          fecha: r.fecha,
          vigenciaMeses: r.vig ? Number(r.vig) : null,
          equipo: r.ac,
          posicion: r.pos,
        })),
        ...c.sim.map((r) => ({
          tipo: 'simulador' as const,
          fecha: r.fecha,
          vigenciaMeses: null,
          equipo: r.equipo,
        })),
        { tipo: 'crm', fecha: c.crm || null, vigenciaMeses: null },
        { tipo: 'ditching', fecha: c.dit || null, vigenciaMeses: null },
        { tipo: 'evacuacion', fecha: c.evac || null, vigenciaMeses: null },
        { tipo: 'mercancias_peligrosas', fecha: c.mp || null, vigenciaMeses: null },
        ...c.otros.map((r) => ({
          tipo: 'otro_curso' as const,
          fecha: r.fecha,
          vigenciaMeses: r.vig ? Number(r.vig) : null,
          nombreCurso: r.curso,
        })),
      ]
      const COLOR: Record<string, string> = { rj: 'rojo', am: 'ambar' }
      const esperado = P.cwItems(c)
        .filter((x) => x.st && x.st.c !== 'ok')
        .map((x) => [x.label, x.v, COLOR[x.st?.c ?? '']])
      const obtenido = alertasDeTripulante(
        { id: `t${k}`, nombre: c.nombre, cargo: 'piloto', certificados },
        '2026-12-03',
      ).map((a) => [a.etiqueta, a.vence, a.estado])
      expect(obtenido, c.nombre).toEqual(esperado)
    }
  })

  it('diferencia intencional: con historial solo alerta la fila más reciente (decisión de la Fase 2.2)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-03T12:00:00-05:00'))
    const { P } = crearPrototipo()
    // El prototipo alerta los dos chequeos del C208 (el viejo ya vencido); ahora solo el vigente.
    const c = {
      nombre: 'Ana',
      cargo: 'Piloto',
      med: {},
      chq: [
        { ac: 'C208', pos: 'Piloto', fecha: '2025-06-01', vig: '6' },
        { ac: 'C208', pos: 'Piloto', fecha: '2026-06-10', vig: '6' },
      ],
      sim: [],
      otros: [],
    }
    const prototipo = P.cwItems(c).filter((x) => x.st && x.st.c !== 'ok')
    expect(prototipo).toHaveLength(2)
    const certificados: CertificadoTripulante[] = c.chq.map((r) => ({
      tipo: 'chequeo_vuelo',
      fecha: r.fecha,
      vigenciaMeses: Number(r.vig),
      equipo: r.ac,
      posicion: r.pos,
    }))
    expect(certificadosVigentes(certificados)).toHaveLength(1)
    const nuevo = alertasDeTripulante(
      { id: 'a', nombre: 'Ana', cargo: 'piloto', certificados },
      '2026-12-03',
    )
    expect(nuevo.map((a) => [a.vence, a.estado])).toEqual([['2026-12-10', 'rojo']])
  })
})
