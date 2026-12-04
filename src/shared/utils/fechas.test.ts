import { describe, expect, it } from 'vitest'
import { fechaParaMostrar } from './fechas'

describe('fechaParaMostrar', () => {
  it('convierte AAAA-MM-DD en DD/MM/AAAA', () => {
    expect(fechaParaMostrar('2027-01-20')).toBe('20/01/2027')
    expect(fechaParaMostrar('2026-12-04')).toBe('04/12/2026')
  })

  it('devuelve igual lo que no es una fecha AAAA-MM-DD', () => {
    expect(fechaParaMostrar('')).toBe('')
    expect(fechaParaMostrar('20/01/2027')).toBe('20/01/2027')
    expect(fechaParaMostrar('2027-01-20T10:00:00Z')).toBe('2027-01-20T10:00:00Z')
  })
})
