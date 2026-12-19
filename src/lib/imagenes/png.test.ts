import { describe, expect, it } from 'vitest'
import { pngDeFirmaFicticia } from '@/test/firmaFicticia'
import { tamanoDePng } from './png'

describe('tamanoDePng', () => {
  it('lee el ancho y el alto de la cabecera', () => {
    expect(tamanoDePng(pngDeFirmaFicticia(360, 120))).toEqual({ ancho: 360, alto: 120 })
  })

  it('devuelve null si no es un PNG o viene incompleto', () => {
    expect(tamanoDePng(new Uint8Array([1, 2, 3]))).toBeNull()
    const png = pngDeFirmaFicticia(10, 10)
    expect(tamanoDePng(png.subarray(0, 20))).toBeNull()
    const sinIhdr = png.slice()
    sinIhdr[12] = 0x41
    expect(tamanoDePng(sinIhdr)).toBeNull()
    const ceros = png.slice()
    ceros.fill(0, 16, 20)
    expect(tamanoDePng(ceros)).toBeNull()
    const jpg = new Uint8Array(30).fill(0xff)
    expect(tamanoDePng(jpg)).toBeNull()
  })
})
