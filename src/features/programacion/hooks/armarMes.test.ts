import type { CambioDeDia, DatosProgramacionMes, FilaProgramacion } from '../types'
import { armarLote, armarMes, claveDeDia } from './armarMes'

const fila = (
  tripulanteId: string,
  fecha: string,
  estadoProgramado: FilaProgramacion['estadoProgramado'],
  estadoCumplido: FilaProgramacion['estadoCumplido'] = null,
): FilaProgramacion => ({
  id: `f-${tripulanteId}-${fecha}`,
  tripulanteId,
  fecha,
  estadoProgramado,
  estadoCumplido,
})

const pendientes = (...cambios: CambioDeDia[]) =>
  new Map(cambios.map((c) => [claveDeDia(c.hoja, c.tripulanteId, c.fecha), c]))

describe('armarMes', () => {
  const datos: DatosProgramacionMes = {
    filas: [fila('ana', '2026-02-01', 'vuelo', 'libre'), fila('ana', '2026-02-03', 'libre')],
    vuelos: [
      { fecha: '2026-02-05', pilotoId: 'beto', copilotoId: 'ana', tiempoTotalMin: 60 },
      { fecha: '2026-03-01', pilotoId: 'ana', copilotoId: null, tiempoTotalMin: 60 },
    ],
    importadas: [{ tripulanteId: 'beto', fecha: '2026-02-07', minutos: 30 }],
  }

  it('arma la programada, los ajustes y los días con vuelo de cada tripulante', () => {
    const [ana, beto] = armarMes(
      '2026-02',
      [
        { id: 'ana', nombre: 'Ana' },
        { id: 'beto', nombre: 'Beto' },
      ],
      datos,
      new Map(),
    )
    expect(ana.programada).toHaveLength(28)
    expect(ana.programada.slice(0, 3)).toEqual(['vuelo', null, 'libre'])
    expect(ana.ajustes.slice(0, 2)).toEqual(['libre', null])
    expect(ana.diasConVuelo).toEqual([5])
    // Beto voló el 5; sus horas importadas no cuentan porque tiene vuelos ese mes (fh()).
    expect(beto.diasConVuelo).toEqual([5])
  })

  it('los cambios sin guardar mandan sobre lo guardado', () => {
    const [ana] = armarMes(
      '2026-02',
      [{ id: 'ana', nombre: 'Ana' }],
      datos,
      pendientes(
        { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-01', estado: null },
        { hoja: 'cumplida', tripulanteId: 'ana', fecha: '2026-02-02', estado: 'reserva' },
      ),
    )
    expect(ana.programada[0]).toBeNull()
    expect(ana.ajustes[1]).toBe('reserva')
  })
})

describe('armarLote', () => {
  const guardadas = [
    fila('ana', '2026-02-01', 'vuelo'),
    fila('ana', '2026-02-02', 'vuelo', 'libre'),
    fila('ana', '2026-02-03', null, 'libre'),
  ]

  it('poner un estado es un upsert de su columna', () => {
    expect(
      armarLote(
        guardadas,
        pendientes(
          { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-09', estado: 'libre' },
          { hoja: 'cumplida', tripulanteId: 'ana', fecha: '2026-02-01', estado: 'reserva' },
        ),
      ),
    ).toEqual({
      programada: [{ tripulanteId: 'ana', fecha: '2026-02-09', estado: 'libre' }],
      cumplida: [{ tripulanteId: 'ana', fecha: '2026-02-01', estado: 'reserva' }],
      borrar: [],
    })
  })

  it('vaciar con la otra columna llena es un upsert con null; sin nada, se borra la fila', () => {
    expect(
      armarLote(
        guardadas,
        pendientes(
          { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-02', estado: null },
          { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-01', estado: null },
          { hoja: 'cumplida', tripulanteId: 'ana', fecha: '2026-02-03', estado: null },
        ),
      ),
    ).toEqual({
      programada: [{ tripulanteId: 'ana', fecha: '2026-02-02', estado: null }],
      cumplida: [],
      borrar: [
        { tripulanteId: 'ana', fecha: '2026-02-01' },
        { tripulanteId: 'ana', fecha: '2026-02-03' },
      ],
    })
  })

  it('tiene en cuenta los cambios pendientes de la otra columna', () => {
    const lote = armarLote(
      guardadas,
      pendientes(
        // Las dos columnas quedan vacías: se borra una sola vez.
        { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-02', estado: null },
        { hoja: 'cumplida', tripulanteId: 'ana', fecha: '2026-02-02', estado: null },
        // Fila nueva: vaciar la programada no se envía; la crea el ajuste.
        { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-20', estado: null },
        { hoja: 'cumplida', tripulanteId: 'ana', fecha: '2026-02-20', estado: 'libre' },
        // Fila que no existe y queda vacía: no hay nada que hacer.
        { hoja: 'programada', tripulanteId: 'ana', fecha: '2026-02-21', estado: null },
      ),
    )
    expect(lote).toEqual({
      programada: [],
      cumplida: [{ tripulanteId: 'ana', fecha: '2026-02-20', estado: 'libre' }],
      borrar: [{ tripulanteId: 'ana', fecha: '2026-02-02' }],
    })
  })
})
