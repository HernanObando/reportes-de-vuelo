/**
 * PRUEBAS DE PARIDAD con el prototipo (docs/legacy/reportes_vuelo.html).
 * Las funciones de referencia están copiadas literalmente en __legacy__/prototipo.ts.
 * Donde el comportamiento cambia por una decisión confirmada (ADR-0002 / ADR-0003), la
 * prueba documenta la diferencia esperada en lugar de exigir igualdad.
 */
import { crearPrototipo } from './__legacy__/prototipo'
import {
  acumularHoras,
  diasDelMes,
  minutosPorDia,
  quincenasDelMes,
  registrosDeHoras,
  type HorasImportadasDia,
  type VueloParaHoras,
} from './horas'
import {
  estadoDeUso,
  evaluarLimite,
  evaluarLimites,
  LIMITES_MIN,
  nivelDeFatiga,
  type EstadoLimite,
} from './limites'
import { diferenciaMinutos, formatearDuracion, formatearHora, parsearHora } from './tiempos'

// ---------- Datos de prueba deterministas (mismos datos para ambos lados) ----------

/** Generador pseudoaleatorio con semilla (mulberry32) para que los datos sean repetibles. */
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

const PILOTOS = ['p1', 'p2', 'p3']
const MESES = Array.from({ length: 17 }, (_, i) => {
  const indice = 2025 * 12 + 9 + i // octubre de 2025 … febrero de 2027
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`
})
const dd = (n: number) => String(n).padStart(2, '0')

interface VueloPrototipo {
  fecha: string
  piloto: string
  copiloto: string
  total: number
  vuelo: number
  avion: string
}
interface HdiaPrototipo {
  ym: string
  piloto: string
  min: number[]
}

function generarDatos() {
  const azar = aleatorio(20261203)
  const flights: Record<string, VueloPrototipo> = {}
  const hdia: Record<string, HdiaPrototipo> = {}
  let id = 0
  for (const ym of MESES) {
    const n = diasDelMes(ym)
    for (const piloto of PILOTOS) {
      // Algunos meses sin vuelos para que entren las horas importadas.
      const conVuelos = azar() < 0.7
      if (conVuelos) {
        const cantidad = 1 + Math.floor(azar() * 12)
        for (let k = 0; k < cantidad; k++) {
          const otro = PILOTOS[Math.floor(azar() * PILOTOS.length)]
          const total = Math.floor(azar() * 600)
          flights[`v${id++}`] = {
            fecha: `${ym}-${dd(1 + Math.floor(azar() * n))}`,
            piloto,
            copiloto: otro !== piloto && azar() < 0.5 ? otro : '',
            total,
            vuelo: Math.floor(total * 0.8),
            avion: 'HK-PRUEBA',
          }
        }
      }
      if (azar() < 0.6) {
        hdia[`${ym}_${piloto}`] = {
          ym,
          piloto,
          min: Array.from({ length: n }, () => (azar() < 0.4 ? Math.floor(azar() * 400) : 0)),
        }
      }
    }
  }
  return { flights, hdia }
}

const datos = generarDatos()
const estadoPrototipo = { hb: 'total', ym: MESES[0], D: datos }
const P = crearPrototipo(estadoPrototipo)

const vuelos: VueloParaHoras[] = Object.values(datos.flights).map((f) => ({
  fecha: f.fecha,
  pilotoId: f.piloto,
  copilotoId: f.copiloto || null,
  tiempoTotalMin: f.total,
}))
const importadas: HorasImportadasDia[] = Object.values(datos.hdia).flatMap((d) =>
  d.min.map((minutos, i) => ({ tripulanteId: d.piloto, fecha: `${d.ym}-${dd(i + 1)}`, minutos })),
)

const ESTADO_DEL_PROTOTIPO: Record<string, EstadoLimite> = { v: 'verde', a: 'ambar', r: 'rojo' }

// ---------- Paridad exacta ----------

describe('Paridad: tiempos', () => {
  it('parsearHora = m() en todas las horas 00:00–23:59 y en textos inválidos', () => {
    const textos: (string | null)[] = []
    for (let h = 0; h < 24; h++) for (let mi = 0; mi < 60; mi++) textos.push(`${dd(h)}:${dd(mi)}`)
    textos.push('24:00', '9:30', '12:60', '', ' 12:00', '12:00 ', '1200', 'ab:cd', null)
    for (const t of textos) expect(parsearHora(t), String(t)).toBe(P.m(t))
  })

  it('diferenciaMinutos = diff() en pares de horas que cruzan y no cruzan la medianoche', () => {
    const horas: string[] = []
    for (let x = 0; x < 1440; x += 13) horas.push(`${dd(Math.floor(x / 60))}:${dd(x % 60)}`)
    for (const a of horas) for (const b of horas) expect(diferenciaMinutos(a, b)).toBe(P.diff(a, b))
    expect(diferenciaMinutos('xx', '10:00')).toBe(P.diff('xx', '10:00'))
  })

  it('formatearDuracion y formatearHora = hmS() en minutos enteros', () => {
    // Diferencia aprobada (H-04): hm() no rellenaba la hora («2:00»); ahora siempre van 2 dígitos.
    for (let x = 0; x <= 200000; x += 7) expect(formatearDuracion(x)).toBe(P.hm(x).padStart(5, '0'))
    for (let x = 0; x <= 3000; x++) expect(formatearHora(x)).toBe(P.hmS(x))
  })

  it('diasDelMes = dim() de 2000 a 2100', () => {
    for (let y = 2000; y <= 2100; y++) {
      for (let mes = 1; mes <= 12; mes++) {
        const ym = `${y}-${dd(mes)}`
        expect(diasDelMes(ym), ym).toBe(P.dim(ym))
      }
    }
  })
})

describe('Paridad: horas por periodo (fh + hAgg + hCalc, base = tiempo total)', () => {
  it('los datos de prueba incluyen vuelos, copilotos y horas importadas que entran y que no', () => {
    expect(vuelos.length).toBeGreaterThan(100)
    expect(vuelos.some((v) => v.copilotoId !== null)).toBe(true)
    const conImportadas = PILOTOS.map((p) => registrosDeHoras(p, vuelos, importadas))
    expect(conImportadas.flat().some((r) => r.origen === 'importada')).toBe(true)
    const total = importadas.filter((h) => h.minutos > 0).length
    const usadas = conImportadas.flat().filter((r) => r.origen === 'importada').length
    expect(usadas).toBeLessThan(total) // algunas se descartan por haber vuelos en el mes
  })

  it('día, quincena, mes, trimestre y año coinciden con hCalc() en cada día del periodo', () => {
    let comparaciones = 0
    for (const piloto of PILOTOS) {
      const registros = registrosDeHoras(piloto, vuelos, importadas)
      for (const ym of MESES) {
        for (let dia = 1; dia <= diasDelMes(ym); dia++) {
          const ref = `${ym}-${dd(dia)}`
          const esperado = P.hCalc(piloto, ref)
          const obtenido = acumularHoras(registros, ref)
          expect(obtenido, `${piloto} ${ref}`).toEqual({
            dia: esperado.dia,
            quincena: esperado.q,
            mes: esperado.mes,
            trimestre: esperado.tri,
            anio: esperado.anio,
          })
          comparaciones++
        }
      }
    }
    const diasDelPeriodo = MESES.reduce((s, ym) => s + diasDelMes(ym), 0) // oct-2025 … feb-2027
    expect(diasDelPeriodo).toBe(516)
    expect(comparaciones).toBe(PILOTOS.length * diasDelPeriodo)
  })

  it('minutosPorDia = hrs() en cada mes', () => {
    for (const piloto of PILOTOS) {
      const registros = registrosDeHoras(piloto, vuelos, importadas)
      for (const ym of MESES) {
        estadoPrototipo.ym = ym
        expect(minutosPorDia(registros, ym), `${piloto} ${ym}`).toEqual(P.hrs(piloto))
      }
    }
  })

  it('los límites tienen los mismos valores que LIM del panel', () => {
    expect(LIMITES_MIN).toEqual({
      dia: P.LIM.dia,
      quincena: P.LIM.q,
      mes: P.LIM.mes,
      trimestre: P.LIM.tri,
      anio: P.LIM.anio,
    })
  })
})

describe('Paridad: nivel de fatiga del Excel (fatiga) con sus mismos 3 límites', () => {
  it('con día máximo, quincenas y mes, el estado y el porcentaje coinciden con fatiga()', () => {
    for (const piloto of PILOTOS) {
      const registros = registrosDeHoras(piloto, vuelos, importadas)
      for (const ym of MESES) {
        estadoPrototipo.ym = ym
        const dias = minutosPorDia(registros, ym)
        const esperado = P.fatiga(P.hrs(piloto), P.dim(ym))
        const [q1, q2] = quincenasDelMes(dias)
        const nivel = nivelDeFatiga([
          evaluarLimite('dia', Math.max(0, ...dias)),
          evaluarLimite('quincena', q1),
          evaluarLimite('quincena', q2),
          evaluarLimite(
            'mes',
            dias.reduce((s, x) => s + x, 0),
          ),
        ])
        expect(nivel.estado, `${piloto} ${ym}`).toBe(ESTADO_DEL_PROTOTIPO[esperado.lv])
        expect(nivel.porcentaje).toBeCloseTo(esperado.r * 100, 9)
      }
    }
  })

  it('casos límite: exactamente 50 % y 100 % se clasifican igual que fatiga()', () => {
    const dias = (minutosDia1: number) => [minutosDia1, ...Array<number>(29).fill(0)]
    for (const [minutos, estado] of [
      [269, 'verde'],
      [270, 'ambar'],
      [539, 'ambar'],
      [540, 'rojo'],
    ] as const) {
      expect(ESTADO_DEL_PROTOTIPO[P.fatiga(dias(minutos), 30).lv]).toBe(estado)
      expect(estadoDeUso(minutos, LIMITES_MIN.dia)).toBe(estado)
    }
  })
})

// ---------- Diferencias intencionales (decisiones confirmadas) ----------

describe('Diferencias intencionales con el prototipo', () => {
  it('panel de horas: el prototipo pasaba a ámbar en 80 %; ahora en 50 % (decisión 2)', () => {
    const CLASE: Record<string, EstadoLimite> = { ok: 'verde', wa: 'ambar', er: 'rojo' }
    for (let usado = 0; usado <= 700; usado++) {
      const porcentaje = P.hPct(usado, P.LIM.dia)
      const antes = CLASE[P.hCls(porcentaje)]
      const ahora = estadoDeUso(usado, LIMITES_MIN.dia)
      if (porcentaje >= 50 && porcentaje < 80) {
        // Diferencia esperada: el prototipo decía verde, ahora es ámbar.
        expect([antes, ahora]).toEqual(['verde', 'ambar'])
      } else {
        expect(ahora, `${usado} min`).toBe(antes)
      }
    }
  })

  it('fatiga: el Excel ignoraba trimestre y año; ahora cuentan (decisión 3)', () => {
    // Mes tranquilo (1 h el día 1) pero 970 h acumuladas en el año → 97 % del límite anual.
    const dias = [60, ...Array<number>(29).fill(0)]
    const antes = P.fatiga(dias, 30)
    expect(antes.lv).toBe('v') // el prototipo: VERDE 11 %

    const ahora = nivelDeFatiga(
      evaluarLimites({ dia: 60, quincena: 60, mes: 60, trimestre: 60, anio: 970 * 60 }),
    )
    expect(ahora).toMatchObject({ periodo: 'anio', estado: 'ambar' })
  })

  it('el prototipo podía usar el tiempo de vuelo (state.hb = "vuelo"); ahora siempre el total (decisión 1)', () => {
    const conBaseVuelo = crearPrototipo({ hb: 'vuelo', ym: '2026-01', D: datos })
    const conBaseTotal = P
    const ref = '2026-03-15'
    const totalPrototipo = conBaseTotal.hCalc('p1', ref).mes
    const totalNuevo = acumularHoras(registrosDeHoras('p1', vuelos, importadas), ref).mes
    expect(totalNuevo).toBe(totalPrototipo)
    // Con base "vuelo" el prototipo daba otro valor (solo si p1 voló ese mes).
    const conVuelo = conBaseVuelo.hCalc('p1', ref).mes
    if (vuelos.some((v) => v.fecha.startsWith('2026-03') && v.pilotoId === 'p1')) {
      expect(conVuelo).not.toBe(totalNuevo)
    }
  })
})
