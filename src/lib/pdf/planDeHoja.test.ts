import ExcelJS from 'exceljs'
import { LibroLeido } from './lectorLibro'
import {
  ajustarLineas,
  anchoDeColumnaEnPuntos,
  planDeHoja,
  type MetricasDeTexto,
  type PaginaPlano,
} from './planDeHoja'

/** Medidas fijas: cada letra mide la mitad del tamaño de la letra. */
const METRICAS: MetricasDeTexto = {
  ancho: (texto, _variante, tamano) => texto.length * tamano * 0.5,
  ascenso: (_variante, tamano) => tamano * 0.8,
  descenso: (_variante, tamano) => tamano * 0.2,
}

const PAGINA_PEQUENA = { ancho: 300, alto: 200, margen: 10 }

/** Libro de prueba armado con exceljs (otra librería): lo que el lector debe entender. */
async function libroDePrueba(): Promise<LibroLeido> {
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Prueba')
  for (const c of [1, 2, 3]) hoja.getColumn(c).width = 10
  hoja.getCell('A1').value = 'Texto largo que se desborda'
  hoja.getCell('A2').value = 'Corto pero no cabe'
  hoja.getCell('B2').value = 'X'
  hoja.mergeCells('A3:C3')
  hoja.getCell('A3').value = 'Combinada'
  hoja.getCell('A3').alignment = { horizontal: 'center' }
  hoja.getCell('C4').value = 123456789012
  hoja.getCell('C4').numFmt = '0'
  hoja.getCell('D5').value = 150
  hoja.getCell('D6').value = 50
  hoja.addConditionalFormatting({
    ref: 'D5:D6',
    rules: [
      {
        type: 'cellIs',
        operator: 'greaterThan',
        priority: 1,
        formulae: [100],
        style: {
          fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFF0000' } },
          font: { color: { argb: 'FF000000' } },
        },
      },
    ],
  })
  hoja.addConditionalFormatting({
    ref: 'A10',
    rules: [
      {
        type: 'expression',
        priority: 2,
        formulae: ['ISBLANK(A10)'],
        style: { font: { bold: true } },
      },
    ],
  })
  hoja.getCell('A7').value = 'Amarillo'
  hoja.getCell('A7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }
  const fino = { style: 'thin' as const, color: { argb: 'FF000000' } }
  hoja.getCell('B7').border = { top: fino, left: fino, bottom: fino, right: fino }
  hoja.getCell('B8').value = 'Texto que se reduce hasta ajustar'
  hoja.getCell('B8').alignment = { shrinkToFit: true }
  hoja.getCell('A9').value = 5 / 24
  hoja.getCell('A9').numFmt = 'h:mm'
  for (let r = 10; r <= 60; r++) hoja.getCell(`A${r}`).value = `Fila ${r}`
  const datos = new Uint8Array(await libro.xlsx.writeBuffer())
  return LibroLeido.abrir(datos)
}

const textoDe = (pagina: PaginaPlano, fila: number, columna: number) =>
  pagina.textos.filter((t) => t.fila === fila && t.columna === columna)

describe('planDeHoja: la hoja dibujada como en Excel', () => {
  it('ancho de columna en puntos (ECMA-376, dígito de 7 px)', () => {
    // 10 caracteres → 70 px → 52,5 pt.
    expect(anchoDeColumnaEnPuntos(10)).toBe(52.5)
    expect(anchoDeColumnaEnPuntos(0)).toBe(0)
  })

  it('ajuste de línea por palabras y, si una palabra no cabe, por letras', () => {
    const ancho = (t: string) => t.length * 5
    expect(ajustarLineas('uno dos tres', 20, ancho)).toEqual(['uno', 'dos', 'tres'])
    expect(ajustarLineas('abcdefghij', 20, ancho)).toEqual(['abcd', 'efgh', 'ij'])
  })

  it('una página: desborde, recorte, combinadas, ###, reducir, horas, rellenos y bordes', async () => {
    const libro = await libroDePrueba()
    const hoja = await libro.hoja('Prueba')
    const plan = planDeHoja(
      hoja,
      libro.estilos,
      { hoja: 'Prueba', ultimaFila: 9 },
      { ancho: 792, alto: 612, margen: 22 },
      METRICAS,
    )
    expect(plan.paginas).toHaveLength(1)
    const [p] = plan.paginas
    expect(p.escala).toBe(1)

    // El texto largo sigue sobre las celdas vacías de al lado; el de A2 se corta en B2.
    const [a1] = textoDe(p, 1, 1)
    const [a2] = textoDe(p, 2, 1)
    expect(a1.recorte.ancho).toBeGreaterThan(52.5)
    expect(a2.recorte.ancho).toBeCloseTo(52.5)

    // La combinada A3:C3 dibuja un solo texto, centrado en las tres columnas.
    const combinada = p.textos.filter((t) => t.fila === 3)
    expect(combinada.map((t) => t.texto)).toEqual(['Combinada'])
    const centro = combinada[0].x + METRICAS.ancho('Combinada', 0, combinada[0].tamano) / 2
    expect(centro).toBeCloseTo(22 + (3 * 52.5) / 2)

    // Un número que no cabe se muestra como «###».
    expect(textoDe(p, 4, 3)[0].texto).toMatch(/^#+$/)

    // «Reducir hasta ajustar» achica la letra; las horas van a la derecha con su formato.
    expect(textoDe(p, 8, 2)[0].tamano).toBeLessThan(11)
    const [horas] = textoDe(p, 9, 1)
    expect(horas.texto).toBe('5:00')
    expect(horas.x + METRICAS.ancho('5:00', 0, 11)).toBeCloseTo(22 + 52.5 - 1.5)

    // Relleno amarillo de A7 y el rojo del formato condicional solo en D5 (150 > 100).
    const colores = p.rellenos.map((r) => r.color.join(','))
    expect(colores).toContain('1,1,0')
    expect(colores.filter((c) => c === '1,0,0')).toHaveLength(1)

    // Los cuatro lados finos de B7.
    expect(p.lineas.length).toBeGreaterThanOrEqual(4)
  })

  it('varias páginas: el encabezado se repite arriba de cada una', async () => {
    const libro = await libroDePrueba()
    const hoja = await libro.hoja('Prueba')
    const plan = planDeHoja(
      hoja,
      libro.estilos,
      { hoja: 'Prueba', filasDeEncabezado: 2 },
      PAGINA_PEQUENA,
      METRICAS,
    )
    expect(plan.paginas.length).toBeGreaterThan(1)
    for (const p of plan.paginas) {
      expect(p.filas.slice(0, 2)).toEqual([1, 2])
      expect(textoDe(p, 1, 1)[0].texto).toBe('Texto largo que se desborda')
    }
    // Todas las filas de datos salen una sola vez.
    const datos = plan.paginas.flatMap((p) => p.filas.slice(2))
    expect(datos).toEqual(Array.from({ length: 58 }, (_, i) => i + 3))
    // La regla con ISBLANK no se sabe evaluar: se informa.
    expect(plan.reglasNoSoportadas.join(' ')).toContain('ISBLANK')
  })
})
