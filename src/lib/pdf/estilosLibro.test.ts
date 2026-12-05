import { parsearXml } from '@/lib/excel/libroExcel'
import { estiloDeTabla } from './estilosDeTabla'
import { leerColor } from './estilosLibro'

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
/** Tema mínimo: lt1 blanco, dk1 negro (orden de los índices de los estilos). */
const TEMA = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4']

const color = (atributos: string) =>
  parsearXml(`<color xmlns="${NS}" ${atributos}/>`, 'color').documentElement

describe('colores del libro como los muestra Excel', () => {
  it('rgb, tema, paleta indexada (estándar o propia del libro) y automático', () => {
    expect(leerColor(color('rgb="FFFF0000"'), TEMA)).toEqual([1, 0, 0])
    expect(leerColor(color('theme="1"'), TEMA)).toEqual([0, 0, 0])
    expect(leerColor(color('indexed="10"'), TEMA)).toEqual([1, 0, 0])
    expect(leerColor(color('indexed="10"'), TEMA, new Map([[10, '00FF00']]))).toEqual([0, 1, 0])
    expect(leerColor(color('auto="1"'), TEMA)).toEqual([0, 0, 0])
    expect(leerColor(color(''), TEMA)).toBeNull()
    expect(leerColor(undefined, TEMA)).toBeNull()
  })

  it('el matiz (tint) oscurece o aclara la luminosidad', () => {
    // Blanco con −50 % → gris medio; negro con +50 % → gris medio.
    expect(leerColor(color('theme="0" tint="-0.5"'), TEMA)).toEqual([0.5, 0.5, 0.5])
    expect(leerColor(color('theme="1" tint="0.5"'), TEMA)).toEqual([0.5, 0.5, 0.5])
  })

  it('estilo de tabla integrado TableStyleLight8: encabezado negro con letra blanca en negrita', () => {
    const vacio = parsearXml(`<styleSheet xmlns="${NS}"/>`, 'styles')
    const estilo = estiloDeTabla('TableStyleLight8', TEMA, vacio, [])
    expect(estilo?.headerRow).toMatchObject({
      relleno: [0, 0, 0],
      colorLetra: [1, 1, 1],
      negrita: true,
    })
    expect(estilo?.wholeTable?.borde.arriba?.estilo).toBe('thin')
    expect(estiloDeTabla('EstiloQueNoExiste', TEMA, vacio, [])).toBeNull()
  })
})
