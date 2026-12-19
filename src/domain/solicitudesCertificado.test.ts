import { describe, expect, it } from 'vitest'
import {
  contarPendientes,
  errorDeLaSolicitud,
  errorDelRechazo,
  ETIQUETA_DEL_ESTADO,
  LARGO_MAXIMO_DEL_MOTIVO,
  motivoONulo,
  ordenarSolicitudes,
  type EstadoDeSolicitud,
} from './solicitudesCertificado'

describe('motivoONulo', () => {
  it('limpia espacios y deja null si queda vacío', () => {
    expect(motivoONulo('  Banco  ')).toBe('Banco')
    expect(motivoONulo('   ')).toBeNull()
    expect(motivoONulo(null)).toBeNull()
    expect(motivoONulo(undefined)).toBeNull()
  })
})

describe('errorDeLaSolicitud', () => {
  it('valida el periodo y el largo del motivo opcional', () => {
    expect(errorDeLaSolicitud({ desde: '2031-03-01', hasta: '2031-03-31' })).toBeNull()
    expect(errorDeLaSolicitud({ desde: '', hasta: '2031-03-31' })).toBe(
      'Elige la fecha inicial y la final.',
    )
    expect(errorDeLaSolicitud({ desde: '2031-03-31', hasta: '2031-03-01' })).toBe(
      'La fecha final no puede ser anterior a la inicial.',
    )
    expect(
      errorDeLaSolicitud({
        desde: '2031-03-01',
        hasta: '2031-03-31',
        motivo: 'x'.repeat(LARGO_MAXIMO_DEL_MOTIVO + 1),
      }),
    ).toMatch(/300/)
    expect(
      errorDeLaSolicitud({ desde: '2031-03-01', hasta: '2031-03-31', motivo: 'Para el banco' }),
    ).toBeNull()
  })
})

describe('errorDelRechazo', () => {
  it('exige el motivo y limita su largo', () => {
    expect(errorDelRechazo('  ')).toBe('Escribe el motivo del rechazo: el piloto lo verá.')
    expect(errorDelRechazo('x'.repeat(LARGO_MAXIMO_DEL_MOTIVO + 1))).toMatch(/300/)
    expect(errorDelRechazo('Periodo sin vuelos')).toBeNull()
  })
})

describe('contarPendientes y ordenarSolicitudes', () => {
  const s = (estado: EstadoDeSolicitud, creadaEn: string) => ({ estado, creadaEn })

  it('cuenta las pendientes', () => {
    expect(contarPendientes([s('pendiente', 'a'), s('aprobada', 'b'), s('pendiente', 'c')])).toBe(2)
  })

  it('pendientes primero (la más antigua arriba) y después resueltas (la más reciente arriba)', () => {
    const orden = ordenarSolicitudes([
      s('aprobada', '2031-03-01'),
      s('pendiente', '2031-03-05'),
      s('rechazada', '2031-03-04'),
      s('pendiente', '2031-03-02'),
    ])
    expect(orden.map((o) => `${o.estado} ${o.creadaEn}`)).toEqual([
      'pendiente 2031-03-02',
      'pendiente 2031-03-05',
      'rechazada 2031-03-04',
      'aprobada 2031-03-01',
    ])
  })

  it('tiene etiqueta para cada estado', () => {
    expect(ETIQUETA_DEL_ESTADO.rechazada).toBe('Rechazada')
  })
})
