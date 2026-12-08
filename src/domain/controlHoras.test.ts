import {
  alertasDeHoras,
  calcularControlHoras,
  ordenarControl,
  type FilaControl,
} from './controlHoras'
import { acumularHoras, registrosDeHoras, type VueloParaHoras } from './horas'
import { resumenDeHoras } from './panelHoras'

const vuelo = (
  fecha: string,
  pilotoId: string,
  tiempoTotalMin: number,
  copilotoId: string | null = null,
): VueloParaHoras => ({ fecha, pilotoId, copilotoId, tiempoTotalMin })

const tripulantes = [
  { id: 'ana', nombre: 'Ana Rojas' },
  { id: 'beto', nombre: 'Beto Díaz' },
  { id: 'caro', nombre: 'Álvaro Cano' },
]

const vuelos = [
  vuelo('2026-05-20', 'ana', 600),
  vuelo('2026-05-20', 'beto', 300, 'ana'),
  vuelo('2026-05-02', 'beto', 3000),
]

describe('calcularControlHoras', () => {
  const filas = calcularControlHoras(tripulantes, vuelos, [], '2026-05-20')

  it('una fila por tripulante, por nombre y con tilde', () => {
    expect(filas.map((f) => f.nombre)).toEqual(['Álvaro Cano', 'Ana Rojas', 'Beto Díaz'])
  })

  it('cada fila es el resumen de horas del tripulante (misma cuenta que el panel)', () => {
    for (const f of filas) {
      const r = resumenDeHoras(f.tripulanteId, vuelos, [], '2026-05-20')
      expect(f.acumulados).toEqual(r.acumulados)
      expect(f.evaluaciones).toEqual(r.evaluaciones)
      expect(f.nivel).toEqual(r.nivel)
    }
    expect(filas[1].acumulados).toEqual(
      acumularHoras(registrosDeHoras('ana', vuelos, []), '2026-05-20'),
    )
  })

  it('sin vuelos todo es cero y verde', () => {
    expect(filas[0].acumulados.anio).toBe(0)
    expect(filas[0].nivel.estado).toBe('verde')
  })
})

describe('ordenarControl', () => {
  const filas = calcularControlHoras(tripulantes, vuelos, [], '2026-05-20')
  const nombres = (f: readonly FilaControl[]) => f.map((x) => x.tripulanteId)

  it('por nombre, ascendente y descendente', () => {
    expect(nombres(ordenarControl(filas, 'nombre', 'asc'))).toEqual(['caro', 'ana', 'beto'])
    expect(nombres(ordenarControl(filas, 'nombre', 'desc'))).toEqual(['beto', 'ana', 'caro'])
  })

  it('por horas de un periodo', () => {
    // día: ana 900, beto 300, caro 0. mes: beto 3300, ana 900.
    expect(nombres(ordenarControl(filas, 'dia', 'desc'))).toEqual(['ana', 'beto', 'caro'])
    expect(nombres(ordenarControl(filas, 'mes', 'desc'))).toEqual(['beto', 'ana', 'caro'])
    expect(nombres(ordenarControl(filas, 'mes', 'asc'))).toEqual(['caro', 'ana', 'beto'])
  })

  it('por estado: primero el más grave y, a igual estado, el más usado', () => {
    // ana: día 900/540 = rojo; beto: mes 3300/5400 = ámbar (61 %); caro verde.
    expect(nombres(ordenarControl(filas, 'estado', 'desc'))).toEqual(['ana', 'beto', 'caro'])
    expect(nombres(ordenarControl(filas, 'estado', 'asc'))).toEqual(['caro', 'beto', 'ana'])
  })

  it('a igualdad desempata por nombre y no cambia la lista original', () => {
    const copia = [...filas]
    expect(nombres(ordenarControl(filas, 'anio', 'asc'))).toEqual(['caro', 'ana', 'beto'])
    expect(nombres(ordenarControl(filas, 'trimestre', 'desc'))).toEqual(['beto', 'ana', 'caro'])
    expect(filas).toEqual(copia)
  })

  it('con el mismo estado ordena por porcentaje', () => {
    const dos = calcularControlHoras(
      [
        { id: 'x', nombre: 'X' },
        { id: 'y', nombre: 'Y' },
      ],
      [vuelo('2026-05-20', 'x', 300), vuelo('2026-05-20', 'y', 400)],
      [],
      '2026-05-20',
    )
    expect(nombres(ordenarControl(dos, 'estado', 'desc'))).toEqual(['y', 'x'])
  })
})

describe('alertasDeHoras', () => {
  const filas = calcularControlHoras(tripulantes, vuelos, [], '2026-05-20')

  it('solo quien tiene algún límite en ámbar o rojo: primero los rojos', () => {
    expect(alertasDeHoras(filas).map((a) => [a.tripulanteId, a.estado])).toEqual([
      ['ana', 'rojo'],
      ['beto', 'ambar'],
    ])
  })

  it('lista los límites que no están en verde', () => {
    const [ana, beto] = alertasDeHoras(filas)
    expect(ana.limites.map((l) => l.periodo)).toEqual(['dia'])
    expect(beto.limites.map((l) => l.periodo)).toContain('mes')
    expect(beto.limites.every((l) => l.estado !== 'verde')).toBe(true)
  })

  it('a igual estado manda el porcentaje y, si empata, el nombre', () => {
    const alertas = alertasDeHoras(
      calcularControlHoras(
        tripulantes,
        [
          vuelo('2026-05-20', 'ana', 300),
          vuelo('2026-05-20', 'beto', 400),
          vuelo('2026-05-20', 'caro', 300),
        ],
        [],
        '2026-05-20',
      ),
    )
    expect(alertas.map((a) => a.tripulanteId)).toEqual(['beto', 'caro', 'ana'])
  })

  it('sin vuelos no hay alertas', () => {
    expect(alertasDeHoras(calcularControlHoras(tripulantes, [], [], '2026-05-20'))).toEqual([])
  })
})
