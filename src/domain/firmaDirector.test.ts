import { describe, expect, it } from 'vitest'
import {
  encajar,
  errorDelArchivoDeFirma,
  errorDelNombreDelDirector,
  ETIQUETA_DEL_DOCUMENTO_FIRMADO,
  ETIQUETA_DEL_FORMATO,
  LARGO_MAXIMO_DEL_NOMBRE,
  limitesDelTrazo,
  periodoDelMes,
  procesarFirma,
  quitarFondoBlanco,
  recortar,
  TAMANO_MAXIMO_DE_FIRMA,
  tamanoReducido,
  tipoDelLibroFirmado,
  ubicarFirmaEnHoja,
  type Pixeles,
} from './firmaDirector'

/** Imagen de `ancho`×`alto` blanca y opaca, con los píxeles indicados en otro color. */
function imagen(
  ancho: number,
  alto: number,
  pintados: { x: number; y: number; rgba: [number, number, number, number] }[] = [],
): Pixeles {
  const datos = new Uint8ClampedArray(ancho * alto * 4).fill(255)
  for (const p of pintados) datos.set(p.rgba, (p.y * ancho + p.x) * 4)
  return { datos, ancho, alto }
}

const alfa = (p: Pixeles, x: number, y: number) => p.datos[(y * p.ancho + x) * 4 + 3]

describe('errorDelArchivoDeFirma', () => {
  it('acepta PNG y JPG de hasta 2 MB', () => {
    expect(errorDelArchivoDeFirma({ tipo: 'image/png', tamano: 1000 })).toBeNull()
    expect(
      errorDelArchivoDeFirma({ tipo: 'image/jpeg', tamano: TAMANO_MAXIMO_DE_FIRMA }),
    ).toBeNull()
  })

  it('rechaza otros tipos, archivos vacíos y de más de 2 MB', () => {
    expect(errorDelArchivoDeFirma({ tipo: 'image/gif', tamano: 10 })).toBe(
      'La firma debe ser una imagen PNG o JPG.',
    )
    expect(errorDelArchivoDeFirma({ tipo: 'image/png', tamano: 0 })).toBe(
      'El archivo de la firma está vacío.',
    )
    expect(errorDelArchivoDeFirma({ tipo: 'image/png', tamano: TAMANO_MAXIMO_DE_FIRMA + 1 })).toBe(
      'La imagen de la firma pesa más de 2 MB.',
    )
  })
})

describe('errorDelNombreDelDirector', () => {
  it('exige el nombre y limita su largo', () => {
    expect(errorDelNombreDelDirector('  ')).toBe('Escribe el nombre del Director de operaciones.')
    expect(errorDelNombreDelDirector('E2E-Director Ficticio')).toBeNull()
    expect(errorDelNombreDelDirector('x'.repeat(LARGO_MAXIMO_DEL_NOMBRE + 1))).toMatch(/120/)
  })
})

describe('quitarFondoBlanco', () => {
  it('vuelve transparente el blanco y el casi blanco, suaviza el borde y conserva el trazo', () => {
    const original = imagen(4, 1, [
      { x: 0, y: 0, rgba: [240, 238, 250, 255] }, // casi blanco
      { x: 1, y: 0, rgba: [205, 205, 205, 255] }, // en la franja: semitransparente
      { x: 2, y: 0, rgba: [10, 20, 160, 255] }, // tinta azul
    ])
    const resultado = quitarFondoBlanco(original)
    expect(alfa(resultado, 0, 0)).toBe(0)
    expect(alfa(resultado, 1, 0)).toBe(128)
    expect(alfa(resultado, 2, 0)).toBe(255)
    expect(alfa(resultado, 3, 0)).toBe(0) // blanco puro
    // No cambia la imagen original.
    expect(alfa(original, 0, 0)).toBe(255)
  })
})

describe('limitesDelTrazo y recortar', () => {
  it('encuentra el rectángulo del trazo y lo recorta con margen sin salirse', () => {
    const p = quitarFondoBlanco(
      imagen(6, 5, [
        { x: 1, y: 1, rgba: [0, 0, 0, 255] },
        { x: 3, y: 2, rgba: [0, 0, 0, 255] },
      ]),
    )
    const caja = limitesDelTrazo(p)
    expect(caja).toEqual({ x: 1, y: 1, ancho: 3, alto: 2 })
    const recorte = recortar(p, caja!, 2)
    expect({ ancho: recorte.ancho, alto: recorte.alto }).toEqual({ ancho: 6, alto: 5 })
    const justo = recortar(p, caja!)
    expect({ ancho: justo.ancho, alto: justo.alto }).toEqual({ ancho: 3, alto: 2 })
    expect(alfa(justo, 0, 0)).toBe(255)
    expect(alfa(justo, 2, 1)).toBe(255)
    expect(alfa(justo, 1, 0)).toBe(0)
  })

  it('cuenta varios píxeles en la misma fila y filas con trazo más corto', () => {
    const p = quitarFondoBlanco(
      imagen(5, 4, [
        { x: 1, y: 1, rgba: [0, 0, 0, 255] },
        { x: 3, y: 1, rgba: [0, 0, 0, 255] },
        { x: 2, y: 2, rgba: [0, 0, 0, 255] },
      ]),
    )
    expect(limitesDelTrazo(p)).toEqual({ x: 1, y: 1, ancho: 3, alto: 2 })
  })

  it('sin trazo devuelve null', () => {
    expect(limitesDelTrazo(quitarFondoBlanco(imagen(3, 3)))).toBeNull()
  })
})

describe('procesarFirma', () => {
  it('quita el fondo y los márgenes vacíos', () => {
    const p = imagen(20, 10, [{ x: 10, y: 5, rgba: [0, 0, 0, 255] }])
    const firma = procesarFirma(p)!
    expect({ ancho: firma.ancho, alto: firma.alto }).toEqual({ ancho: 5, alto: 5 })
    expect(alfa(firma, 2, 2)).toBe(255)
    expect(alfa(firma, 0, 0)).toBe(0)
  })

  it('una imagen en blanco no tiene firma', () => {
    expect(procesarFirma(imagen(5, 5))).toBeNull()
  })
})

describe('tamanoReducido y encajar', () => {
  it('reduce sin agrandar y conservando la proporción', () => {
    expect(tamanoReducido({ ancho: 2400, alto: 600 })).toEqual({ ancho: 1200, alto: 300 })
    expect(tamanoReducido({ ancho: 1000, alto: 1200 })).toEqual({ ancho: 500, alto: 600 })
    expect(tamanoReducido({ ancho: 300, alto: 100 })).toEqual({ ancho: 300, alto: 100 })
    expect(tamanoReducido({ ancho: 10000, alto: 1 }, { ancho: 100, alto: 100 })).toEqual({
      ancho: 100,
      alto: 1,
    })
  })

  it('encaja en la caja agrandando o achicando', () => {
    expect(encajar({ ancho: 100, alto: 50 }, { ancho: 50, alto: 50 })).toEqual({
      ancho: 50,
      alto: 25,
    })
    expect(encajar({ ancho: 10, alto: 10 }, { ancho: 100, alto: 40 })).toEqual({
      ancho: 40,
      alto: 40,
    })
  })
})

describe('ubicarFirmaEnHoja', () => {
  // Línea de firma de HORAS: W25:AE25, 9 columnas de 4,44 caracteres (≈ 27,75 pt), filas de 14,4 pt.
  const anchos = Array.from({ length: 9 }, () => 27.75)

  it('centra la firma en la línea y la sube por las filas de arriba', () => {
    const u = ubicarFirmaEnHoja({
      anchos,
      altoDeLaLinea: 14.4,
      altosArriba: [14.4, 14.4, 14.4, 14.4],
      imagen: { ancho: 400, alto: 100 },
    })
    // Alto máximo 40 pt → 160 × 40; centrada en 249,75 pt: empieza a 44,875 pt.
    expect(u.tamano).toEqual({ ancho: 160, alto: 40 })
    expect(u.columna).toBe(1)
    expect(u.dx).toBeCloseTo(17.125)
    // Pie a 11,52 pt dentro de la línea: arriba quedan 28,48 pt → dos filas arriba.
    expect(u.filasArriba).toBe(2)
    expect(u.dy).toBeCloseTo(0.32)
  })

  it('limita el ancho al 80 % de la línea y no sube más filas de las que hay', () => {
    const u = ubicarFirmaEnHoja({
      anchos: [50, 50],
      altoDeLaLinea: 10,
      altosArriba: [5],
      imagen: { ancho: 1000, alto: 100 },
      altoMaximo: 100,
    })
    expect(u.tamano).toEqual({ ancho: 80, alto: 8 })
    expect(u.columna).toBe(0)
    expect(u.dx).toBe(10)
    expect(u.filasArriba).toBe(0)
    expect(u.dy).toBe(0)

    const alta = ubicarFirmaEnHoja({
      anchos: [10],
      altoDeLaLinea: 10,
      altosArriba: [5],
      imagen: { ancho: 1, alto: 10 },
      altoMaximo: 100,
    })
    expect(alta.filasArriba).toBe(1)
    expect(alta.dy).toBe(0)
    expect(alta.columna).toBe(0)
  })
})

describe('registro de documentos firmados', () => {
  it('tiene etiqueta para cada tipo y formato', () => {
    expect(ETIQUETA_DEL_DOCUMENTO_FIRMADO.certificacion_horas).toBe('Certificación de horas')
    expect(ETIQUETA_DEL_FORMATO.excel).toBe('Excel')
  })

  it('traduce el libro de la Aerocivil a su tipo', () => {
    expect(tipoDelLibroFirmado('horas')).toBe('horas_pilotos')
    expect(tipoDelLibroFirmado('cumplida')).toBe('programacion_cumplida')
    expect(tipoDelLibroFirmado('programada')).toBe('programacion_programada')
  })

  it('periodo del mes con su último día', () => {
    expect(periodoDelMes('2031-02')).toEqual({ desde: '2031-02-01', hasta: '2031-02-28' })
    expect(periodoDelMes('2032-02')).toEqual({ desde: '2032-02-01', hasta: '2032-02-29' })
    expect(periodoDelMes('2031-03')).toEqual({ desde: '2031-03-01', hasta: '2031-03-31' })
  })
})
