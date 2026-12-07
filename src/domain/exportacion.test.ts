import { describe, expect, it } from 'vitest'
import {
  duracion,
  esDuracion,
  nombreDeArchivoDeBases,
  nombreDeHojaExcel,
  TABLAS_EXPORTABLES,
  textoDeCelda,
} from './exportacion'

describe('exportación', () => {
  it('lista las seis tablas pedidas', () => {
    expect(TABLAS_EXPORTABLES.map((t) => t.tabla)).toEqual([
      'vuelos',
      'tripulantes',
      'aeronaves',
      'programacion',
      'horas_importadas',
      'aeropuertos',
    ])
  })

  it('limpia el nombre de la hoja para Excel', () => {
    expect(nombreDeHojaExcel('Vuelos')).toBe('Vuelos')
    expect(nombreDeHojaExcel('a/b\\c?d*e[f]g:h')).toBe('a b c d e f g h')
    expect(nombreDeHojaExcel('x'.repeat(40))).toHaveLength(31)
    expect(nombreDeHojaExcel('   ')).toBe('Hoja')
  })

  it('nombra el archivo con la fecha', () => {
    expect(nombreDeArchivoDeBases('2026-12-06')).toBe('bases-de-datos-2026-12-06.xlsx')
  })

  it('escribe las celdas para la pantalla', () => {
    expect(textoDeCelda(null)).toBe('')
    expect(textoDeCelda(true)).toBe('Sí')
    expect(textoDeCelda(false)).toBe('No')
    expect(textoDeCelda(90)).toBe('90')
    expect(textoDeCelda('SKAR')).toBe('SKAR')
    expect(textoDeCelda({ duracionMin: 3000 })).toBe('50:00')
    expect(textoDeCelda({ duracionMin: 5 })).toBe('00:05')
  })

  it('un tiempo es null sin dato y se reconoce como tiempo', () => {
    expect(duracion(null)).toBeNull()
    expect(duracion(undefined)).toBeNull()
    expect(duracion(90)).toEqual({ duracionMin: 90 })
    expect(esDuracion({ duracionMin: 1 })).toBe(true)
    expect(esDuracion(null)).toBe(false)
    expect(esDuracion('x')).toBe(false)
  })
})
