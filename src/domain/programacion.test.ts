import {
  alternarEstado,
  calcularCumplida,
  candidatosDeProgramacion,
  diasConVueloReportado,
  diasVueloSinVueloReal,
  efectoDeVueloEnProgramada,
  estadoDesdePrototipo,
  letraDelDia,
  maximoAsignacionesConsecutivas,
  proponerProgramacion,
  revisarDescanso,
  revisarProgramacion,
  type DiaProgramacion,
} from './programacion'

/** Construye un mes con bloques: [estado, días] en orden. */
function mes(...bloques: [DiaProgramacion, number][]): DiaProgramacion[] {
  return bloques.flatMap(([estado, n]) => Array<DiaProgramacion>(n).fill(estado))
}

describe('estadoDesdePrototipo', () => {
  it.each([
    ['VUELO', 'vuelo'],
    ['VUELO/ESCUELA', 'vuelo'], // decisión P12
    ['RESERVA', 'reserva'],
    ['LIBRE', 'libre'],
    ['SIMULADOR', 'simulador'],
    ['ESCUELA DE TIERRA', 'escuela_tierra'],
    ['BLANCO', 'blanco'],
    ['VACACIONES', 'vacaciones'],
    ['OPERACIONES', 'operaciones'],
    ['', null],
    [undefined, null],
    [null, null],
    ['OTRA COSA', 'blanco'], // getS: valor desconocido → BLANCO
  ])('%j → %j', (valor, esperado) => expect(estadoDesdePrototipo(valor)).toBe(esperado))
})

describe('revisarDescanso (restCheck)', () => {
  it('3-2-2-2 = 9 días: cumple', () => {
    const d = mes(
      ['vuelo', 5],
      ['libre', 3],
      ['vuelo', 5],
      ['libre', 2],
      ['vuelo', 5],
      ['libre', 2],
      ['vuelo', 4],
      ['libre', 2],
    )
    expect(revisarDescanso(d)).toEqual({ totalLibres: 9, bloques: [3, 2, 2, 2], cumple: true })
  })

  it('un bloque de 4 como "el de 3" no aporta pares; como bloque normal aporta 2', () => {
    // [4,2,2,1]: el de 4 como el de 3 → 0 + 1 + 1 + 0 = 2 pares: NO cumple aunque haya 9 días.
    const a = mes(
      ['libre', 4],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 1],
    )
    expect(revisarDescanso(a)).toMatchObject({ totalLibres: 9, cumple: false })
    // [3,4,2]: el de 3 como el de 3 → 0 + 2 (el de 4) + 1 = 3 pares: cumple.
    const b = mes(['libre', 3], ['vuelo', 1], ['libre', 4], ['vuelo', 1], ['libre', 2])
    expect(revisarDescanso(b)).toMatchObject({ totalLibres: 9, cumple: true })
  })

  it('un bloque de 5 como "el de 3" aporta 1 par: [5,2,2] cumple', () => {
    const d = mes(['libre', 5], ['vuelo', 2], ['libre', 2], ['vuelo', 2], ['libre', 2])
    expect(revisarDescanso(d)).toMatchObject({ bloques: [5, 2, 2], cumple: true })
  })

  it('un solo bloque de 9 cumple (3 + 3 pares); [3,3,3] no (solo 2 pares)', () => {
    expect(revisarDescanso(mes(['libre', 9], ['vuelo', 5])).cumple).toBe(true)
    const d = mes(['libre', 3], ['vuelo', 1], ['libre', 3], ['vuelo', 1], ['libre', 3])
    expect(revisarDescanso(d).cumple).toBe(false)
  })

  it('sin bloque de 3 no cumple aunque haya 9 días', () => {
    const sinTres = mes(
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 1],
    )
    expect(revisarDescanso(sinTres)).toMatchObject({ totalLibres: 9, cumple: false })
  })

  it('con 8 días nunca cumple: el bloque de 3 más 3 pares ya exige 9', () => {
    const ocho = mes(
      ['libre', 3],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 2],
      ['vuelo', 1],
      ['libre', 1],
    )
    expect(revisarDescanso(ocho)).toMatchObject({ totalLibres: 8, cumple: false })
  })

  it('solo LIBRE cuenta: vacaciones, blanco y vacío cortan los bloques', () => {
    const d = mes(
      ['libre', 2],
      ['vacaciones', 1],
      ['libre', 2],
      [null, 1],
      ['libre', 2],
      ['blanco', 1],
      ['libre', 3],
    )
    expect(revisarDescanso(d).bloques).toEqual([2, 2, 2, 3])
  })
})

describe('maximoAsignacionesConsecutivas (maxRun)', () => {
  it('vuelo, escuela de tierra, simulador y reserva cuentan; operaciones no', () => {
    expect(
      maximoAsignacionesConsecutivas(
        mes(['vuelo', 2], ['escuela_tierra', 1], ['simulador', 1], ['reserva', 2]),
      ),
    ).toBe(6)
    expect(
      maximoAsignacionesConsecutivas(mes(['vuelo', 3], ['operaciones', 1], ['vuelo', 3])),
    ).toBe(3)
  })
  it('libre, blanco, vacaciones y vacío cortan la racha', () => {
    for (const corte of ['libre', 'blanco', 'vacaciones', null] as const) {
      expect(maximoAsignacionesConsecutivas(mes(['vuelo', 4], [corte, 1], ['vuelo', 2]))).toBe(4)
    }
  })
  it('mes vacío = 0', () => expect(maximoAsignacionesConsecutivas([])).toBe(0))
})

describe('revisarProgramacion', () => {
  it('cumple con 5 consecutivas y no con 6', () => {
    const base = mes(
      ['libre', 3],
      ['libre', 0],
      ['vuelo', 5],
      ['libre', 2],
      ['vuelo', 5],
      ['libre', 2],
      ['vuelo', 4],
      ['libre', 2],
      ['vuelo', 5],
    )
    expect(revisarProgramacion(base)).toMatchObject({ maximoConsecutivas: 5, cumple: true })
    const seis = mes(
      ['libre', 3],
      ['vuelo', 6],
      ['libre', 2],
      ['vuelo', 4],
      ['libre', 2],
      ['vuelo', 4],
      ['libre', 2],
      ['vuelo', 5],
    )
    expect(revisarProgramacion(seis)).toMatchObject({ maximoConsecutivas: 6, cumple: false })
  })
})

describe('candidatosDeProgramacion (candProg)', () => {
  it.each([28, 29, 30, 31])('mes de %i días: todos los candidatos cumplen ambas reglas', (n) => {
    const c = candidatosDeProgramacion(n)
    expect(c.length).toBeGreaterThan(0)
    for (const dias of c) {
      expect(dias).toHaveLength(n)
      expect(dias.filter((d) => d === 'libre')).toHaveLength(9)
      expect(revisarProgramacion(dias).cumple).toBe(true)
    }
  })

  it('no hay candidatos si el mes no admite bloques de trabajo de 5 o menos', () => {
    expect(candidatosDeProgramacion(40)).toEqual([])
    expect(candidatosDeProgramacion(9)).toEqual([])
  })
})

describe('proponerProgramacion (autoProg)', () => {
  const pilotos = (cantidad: number, n: number) =>
    Array.from({ length: cantidad }, (_, i) => ({
      id: `p${i}`,
      programadaActual: Array<DiaProgramacion>(n).fill(null),
    }))

  it.each([28, 29, 30, 31])(
    'mes de %i días: todas las propuestas cumplen descanso y máximo de 5 consecutivas',
    (n) => {
      const r = proponerProgramacion(pilotos(12, n), n)
      expect(r.pilotosSinCumplir).toEqual([])
      for (const p of r.propuestas) {
        expect(p.dias).toHaveLength(n)
        expect(p.cumple).toBe(true)
        expect(revisarProgramacion(p.dias).cumple).toBe(true)
      }
    },
  )

  it('es determinista y reparte distinto entre pilotos', () => {
    const a = proponerProgramacion(pilotos(6, 30), 30)
    const b = proponerProgramacion(pilotos(6, 30), 30)
    expect(a).toEqual(b)
    const distintas = new Set(a.propuestas.map((p) => JSON.stringify(p.dias)))
    expect(distintas.size).toBeGreaterThan(1)
  })

  it('convierte en RESERVA los días VUELO con (día0 + índice) mod 7 = 3', () => {
    const r = proponerProgramacion(pilotos(3, 31), 31)
    r.propuestas.forEach((p, i) => {
      p.dias.forEach((d, dia0) => {
        if ((dia0 + i) % 7 === 3) expect(d).not.toBe('vuelo')
        if (d === 'reserva') expect((dia0 + i) % 7).toBe(3)
      })
    })
  })

  it('conserva las VACACIONES y, si no hay forma de cumplir, lo reporta', () => {
    const n = 30
    const conVacaciones = Array<DiaProgramacion>(n).fill(null)
    for (let d = 10; d < 13; d++) conVacaciones[d] = 'vacaciones'
    const imposible = Array<DiaProgramacion>(n).fill('vacaciones')
    const r = proponerProgramacion(
      [
        { id: 'a', programadaActual: conVacaciones },
        { id: 'b', programadaActual: imposible },
      ],
      n,
    )
    expect(r.propuestas[0].dias.slice(10, 13)).toEqual(['vacaciones', 'vacaciones', 'vacaciones'])
    expect(r.propuestas[0].cumple).toBe(true)
    expect(r.propuestas[1].cumple).toBe(false)
    expect(r.pilotosSinCumplir).toEqual(['b'])
    expect(r.propuestas[1].dias.every((d) => d === 'vacaciones')).toBe(true)
  })

  it.each([28, 29, 30, 31])(
    'mes de %i días con vacaciones al inicio, en medio y al final: todas cumplen ambas reglas',
    (n) => {
      const vacaciones = (desde: number, dias: number) => {
        const a = Array<DiaProgramacion>(n).fill(null)
        for (let d = desde; d < desde + dias; d++) a[d] = 'vacaciones'
        return a
      }
      const r = proponerProgramacion(
        [
          { id: 'inicio', programadaActual: vacaciones(0, 3) },
          { id: 'medio', programadaActual: vacaciones(12, 4) },
          { id: 'final', programadaActual: vacaciones(n - 3, 3) },
          { id: 'corta', programadaActual: vacaciones(7, 1) },
          { id: 'sin', programadaActual: Array<DiaProgramacion>(n).fill(null) },
        ],
        n,
      )
      expect(r.pilotosSinCumplir).toEqual([])
      for (const p of r.propuestas) {
        expect(revisarDescanso(p.dias).cumple).toBe(true)
        expect(maximoAsignacionesConsecutivas(p.dias)).toBeLessThanOrEqual(5)
      }
      expect(r.propuestas[1].dias.slice(12, 16)).toEqual(Array(4).fill('vacaciones'))
    },
  )

  it('sin candidatos (mes imposible) deja todo en BLANCO y reporta a los pilotos', () => {
    const r = proponerProgramacion([{ id: 'x', programadaActual: [] }], 9)
    expect(r.propuestas[0].dias).toEqual(Array(9).fill('blanco'))
    expect(r.pilotosSinCumplir).toEqual(['x'])
  })
})

describe('diasConVueloReportado (fDias)', () => {
  it('días del mes con algún registro de horas, sin repetir y ordenados', () => {
    const r = [
      { fecha: '2026-03-15', minutos: 10, origen: 'vuelo' as const },
      { fecha: '2026-03-02', minutos: 0, origen: 'vuelo' as const },
      { fecha: '2026-03-15', minutos: 5, origen: 'vuelo' as const },
      { fecha: '2026-04-01', minutos: 5, origen: 'vuelo' as const },
      { fecha: '2026-03-20', minutos: 60, origen: 'importada' as const },
    ]
    expect(diasConVueloReportado(r, '2026-03')).toEqual([2, 15, 20])
  })
})

describe('calcularCumplida (getC)', () => {
  const programada: DiaProgramacion[] = ['vuelo', 'libre', 'reserva', null, 'libre']

  it('ajuste manual > vuelo reportado > programado; marca "!" y cuenta cambios', () => {
    // Vuelo reportado los días 2 y 4; ajuste del director: día 2 → simulador, día 5 → operaciones.
    const ajustes: DiaProgramacion[] = [null, 'simulador', null, null, 'operaciones']
    const c = calcularCumplida(programada, [2, 4], ajustes)
    expect(c.dias).toEqual(['vuelo', 'simulador', 'reserva', 'vuelo', 'operaciones'])
    expect(c.diasAjustados).toEqual([2, 5])
    expect(c.diasConVueloCambiados).toEqual([2]) // día 2 tenía vuelo y el ajuste lo cambió
    expect(c.cambios).toBe(3) // días 2, 4 y 5 difieren de lo programado
    expect(c.diasVueloCumplida).toBe(2)
    expect(c.diasVueloProgramada).toBe(1)
  })

  it('sin vuelos ni ajustes la cumplida es la programada', () => {
    const c = calcularCumplida(programada, [], [])
    expect(c.dias).toEqual(programada)
    expect(c.cambios).toBe(0)
    expect(c.diasConVueloCambiados).toEqual([])
  })
})

describe('efectoDeVueloEnProgramada (syncProg)', () => {
  it.each([
    ['vuelo', false, null],
    ['libre', true, 'libre'],
    ['vacaciones', true, 'vacaciones'],
    ['reserva', true, null],
    ['operaciones', true, null],
    [null, true, null],
  ] as const)('antes %j: cambio %s, aviso %j', (antes, cambio, aviso) => {
    expect(efectoDeVueloEnProgramada(antes)).toEqual({ estado: 'vuelo', cambio, aviso })
  })
})

describe('alternarEstado (paint / paintC)', () => {
  it('pone el estado del pincel y, con el mismo estado, deja el día vacío', () => {
    expect(alternarEstado(null, 'libre')).toBe('libre')
    expect(alternarEstado('vuelo', 'libre')).toBe('libre')
    expect(alternarEstado('libre', 'libre')).toBeNull()
  })
})

describe('letraDelDia (wdl)', () => {
  it('da la letra del día de la semana', () => {
    // 1 de diciembre de 2026 es martes; 6 es domingo; 2 es miércoles (X).
    expect(letraDelDia('2026-12', 1)).toBe('M')
    expect(letraDelDia('2026-12', 2)).toBe('X')
    expect(letraDelDia('2026-12', 6)).toBe('D')
    expect(letraDelDia('2026-12', 7)).toBe('L')
    expect(letraDelDia('2028-02', 29)).toBe('M')
  })
})

describe('diasVueloSinVueloReal', () => {
  it('señala VUELO programado sin vuelo, solo antes de hoy', () => {
    const programada = mes(['vuelo', 4], ['libre', 1], ['vuelo', 2])
    // Día 2 con vuelo; hoy es el 6: se señalan 1, 3 y 4 (el 6 es hoy y el 7 futuro).
    expect(diasVueloSinVueloReal(programada, [2], '2026-12', '2026-12-06')).toEqual([1, 3, 4])
    expect(diasVueloSinVueloReal(programada, [], '2026-12', '2026-11-30')).toEqual([])
  })
})
