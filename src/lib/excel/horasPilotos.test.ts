import type ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import type { VueloParaHoras } from '@/domain/horas'
import { festivosDeColombia } from '@/domain/festivos'
import { HOJAS_DE_HORAS, mesesDeHoras, serialDeFecha } from '@/domain/reportesAerocivil'
import { generarLibroHoras } from './horasPilotos'
import { parsearXml } from './libroExcel'
import {
  abrirConExcelJs,
  diasConRojoFijo,
  estructuraDeHoja,
  formatosDeCelda,
  leerPlantilla,
  numeroDe,
  partesXml,
  resultadoDe,
  rutaDeHoja,
} from './paraPruebas'

const encabezado = {
  codigo: '4_XCL_AVI_COL_BOG_012',
  revision: 'Rev. Original',
  fechaRevision: 'Abril de 2025',
}

// 7 pilotos con horas en diciembre de 2026 (más de los 5 que caben en una hoja).
const tripulantes = Array.from({ length: 7 }, (_, i) => ({
  id: `p${i + 1}`,
  nombre: `PILOTO ${i + 1}`,
}))
const vuelos: VueloParaHoras[] = [
  // P1: 10 h el 1 de diciembre (día 111 % → ROJO); también voló en noviembre.
  { fecha: '2026-12-01', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 600 },
  { fecha: '2026-11-03', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 90 },
  // P2: 5 h el 8 (55 % del día → AMBAR).
  { fecha: '2026-12-08', pilotoId: 'p2', copilotoId: null, tiempoTotalMin: 300 },
  // P3 a P7: 1 h (11 % → VERDE); P7 vuela el 31.
  ...['p3', 'p4', 'p5', 'p6'].map((id, i) => ({
    fecha: `2026-12-1${i}`,
    pilotoId: id,
    copilotoId: null,
    tiempoTotalMin: 60,
  })),
  { fecha: '2026-12-31', pilotoId: 'p7', copilotoId: null, tiempoTotalMin: 60 },
]

async function generar(anioMes: string) {
  const resultado = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
    encabezado,
    meses: mesesDeHoras(tripulantes, vuelos, [], anioMes),
  })
  return {
    ...resultado,
    excel: await abrirConExcelJs(resultado.datos),
    partes: await partesXml(resultado.datos),
  }
}

describe('libro HORAS DIARIAS QUINCENALES MENSUALES PILOTOS', () => {
  it('con 7 pilotos agrega «DICIEMBRE (2)» justo después de DICIEMBRE, sin cambiar el resto', async () => {
    const { excel, avisos } = await generar('2026-12')
    expect(avisos).toEqual([])
    expect(excel.worksheets.map((w) => w.name)).toEqual([
      ...HOJAS_DE_HORAS,
      'DICIEMBRE (2)',
      'LISTA ',
    ])
    const hoja2 = excel.getWorksheet('DICIEMBRE (2)')!
    expect(hoja2.getCell('A10').value).toBe('Capt. PILOTO 6')
    expect(hoja2.getCell('A11').value).toBe('Capt. PILOTO 7')
    expect(hoja2.getCell('A12').value).toBeNull()
    expect(numeroDe(hoja2.getCell('AF11').value)).toBeCloseTo(60 / 1440, 10)
    expect(hoja2.getCell('AF11').numFmt).toBe('h:mm')
  })

  it('escribe minutos por día (h:mm), total del mes y semanas ([h]:mm)', async () => {
    const { excel } = await generar('2026-12')
    const dic = excel.getWorksheet('DICIEMBRE')!
    expect(dic.getCell('A10').value).toBe('Capt. PILOTO 1')
    expect(dic.getCell('A14').value).toBe('Capt. PILOTO 5')
    expect(numeroDe(dic.getCell('B10').value)).toBeCloseTo(600 / 1440, 10)
    expect(dic.getCell('B10').numFmt).toBe('h:mm')
    expect(dic.getCell('C10').value).toBeNull()
    expect((dic.getCell('AG10').value as { formula: string }).formula).toBe('SUM(B10:AF10)')
    expect(numeroDe(dic.getCell('AG10').value)).toBeCloseTo(600 / 1440, 10)
    expect(dic.getCell('AG10').numFmt).toBe('[h]:mm')
    // Semanas 1–4 (filas 18–22): P1 la 1, P2 la 2.
    expect(dic.getCell('A18').value).toBe('Capt. PILOTO 1')
    expect(numeroDe(dic.getCell('B18').value)).toBeCloseTo(600 / 1440, 10)
    expect(numeroDe(dic.getCell('H18').value)).toBe(0)
    expect(numeroDe(dic.getCell('H19').value)).toBeCloseTo(300 / 1440, 10)
    for (const ref of ['B18', 'H18', 'O18', 'V18']) expect(dic.getCell(ref).numFmt).toBe('[h]:mm')
  })

  it('nivel de fatiga con los 5 límites: texto y color verde, ámbar o rojo', async () => {
    const { excel } = await generar('2026-12')
    const dic = excel.getWorksheet('DICIEMBRE')!
    const relleno = (ref: string) => {
      const fill = dic.getCell(ref).fill
      return fill.type === 'pattern' ? fill.fgColor?.argb : undefined
    }
    expect(dic.getCell('AB18').value).toBe('ROJO 111 %')
    expect(relleno('AB18')).toBe('FFFF0000')
    expect(dic.getCell('AB19').value).toBe('AMBAR 55 %')
    expect(relleno('AB19')).toBe('FFFFC000')
    expect(dic.getCell('AB20').value).toBe('VERDE 11 %')
    expect(relleno('AB20')).toBe('FF00B050')
    // Letra negra sobre los tres rellenos (la de la plantilla no tiene color propio).
    for (const ref of ['AB18', 'AB19', 'AB20']) {
      expect(dic.getCell(ref).font.color?.argb).toBe('FF000000')
      expect(dic.getCell(ref).font.size).toBe(11)
    }
  })

  it('horas del día: «Reducir hasta ajustar» sin cambiar el ancho ni la regla roja de más de 7 h', async () => {
    const { excel, partes } = await generar('2026-12')
    const dic = excel.getWorksheet('DICIEMBRE')!
    // 10:00 (cinco caracteres) no cabe en la columna de 4,44: Excel achica la letra.
    expect(dic.getCell('B10').alignment).toMatchObject({ horizontal: 'center', shrinkToFit: true })
    expect(dic.getCell('B11').alignment?.shrinkToFit).toBeUndefined()
    for (const columna of [2, 32]) expect(dic.getColumn(columna).width).toBeCloseTo(4.44140625, 8)
    const xml = partes.get(rutaDeHoja(partes, 'DICIEMBRE'))!
    expect(xml).toContain('<conditionalFormatting sqref="B10:AF14">')
  })

  it('encabezado de Configuración, mes, año y días del mes', async () => {
    const { excel } = await generar('2026-12')
    const dic = excel.getWorksheet('DICIEMBRE')!
    expect(dic.getCell('X2').value).toBe('Rev. Original')
    expect(dic.getCell('X3').value).toBe('Abril de 2025')
    expect(dic.getCell('X4').value).toBe('4_XCL_AVI_COL_BOG_012')
    expect(dic.getCell('B5').value).toBe('Diciembre')
    expect(dic.getCell('H5').value).toBe(2026)
    expect(numeroDe(dic.getCell('C6').value)).toBe(46357)
    expect(numeroDe(dic.getCell('H6').value)).toBe(46387)
    // 1 de diciembre de 2026 es martes.
    expect(resultadoDe(dic.getCell('B8').value)).toBe('mar')
    // Febrero de 2026 tiene 28 días: del 29 en adelante queda vacío.
    const feb = excel.getWorksheet('FEBRERO')!
    expect(numeroDe(feb.getCell('AC9').value)).toBe(46081)
    expect(numeroDe(feb.getCell('AD9').value)).toBeNull()
  })

  it('los meses siguientes al elegido quedan sin pilotos ni datos de ejemplo', async () => {
    const { excel } = await generar('2026-10')
    const nov = excel.getWorksheet('NOVIEMBRE')!
    // La plantilla trae «Piloto 1» y horas de ejemplo en noviembre.
    expect(nov.getCell('A10').value).toBeNull()
    expect(nov.getCell('F10').value).toBeNull()
    expect(nov.getCell('B18').value).toBeNull()
    expect(nov.getCell('AB18').value).toBeNull()
    expect(nov.getCell('B5').value).toBe('Noviembre')
    // Hasta el mes elegido sí hay datos: P1 no voló en octubre; en enero tampoco hay nadie.
    expect(excel.getWorksheet('OCTUBRE')!.getCell('A10').value).toBeNull()
    const conNoviembre = await generar('2026-11')
    const nov2 = conNoviembre.excel.getWorksheet('NOVIEMBRE')!
    expect(nov2.getCell('A10').value).toBe('Capt. PILOTO 1')
    expect(numeroDe(nov2.getCell('D10').value)).toBeCloseTo(90 / 1440, 10)
    // Las celdas de ejemplo «ALTO» de la columna AG quedan vacías y sin relleno.
    for (const nombre of HOJAS_DE_HORAS) {
      for (let fila = 18; fila <= 22; fila++) {
        const celda = conNoviembre.excel.getWorksheet(nombre)!.getCell(`AG${fila}`)
        expect(celda.value).toBeNull()
        const fill = celda.fill as ExcelJS.Fill | undefined
        expect(fill?.type !== 'pattern' || fill.pattern === 'none').toBe(true)
      }
    }
  })

  it('el XML es válido y la estructura y los estilos de la plantilla no cambian', async () => {
    const original = await partesXml(leerPlantilla('horas-pilotos'))
    const { partes } = await generar('2026-12')
    for (const [ruta, xml] of partes) expect(() => parsearXml(xml, ruta)).not.toThrow()
    // Único cambio de estructura: la regla de festivos llega hasta la fila 20 de la lista.
    const conReglaAmpliada = (xml: string) =>
      estructuraDeHoja(xml).replace(
        /('LISTA '!\$B\$2:\$B\$)18/g,
        (_, rango: string) => `${rango}20`,
      )
    for (const nombre of HOJAS_DE_HORAS) {
      const ruta = rutaDeHoja(original, nombre)
      expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, nombre))!)).toBe(
        conReglaAmpliada(original.get(ruta)!),
      )
    }
    // La copia tiene la misma estructura que la hoja de diciembre.
    expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, 'DICIEMBRE (2)'))!)).toBe(
      conReglaAmpliada(original.get(rutaDeHoja(original, 'DICIEMBRE'))!),
    )
    // Los formatos de celda existentes no se modifican: solo se agregan al final.
    const antes = formatosDeCelda(original.get('xl/styles.xml')!)
    const despues = formatosDeCelda(partes.get('xl/styles.xml')!)
    expect(despues.slice(0, antes.length)).toEqual(antes)
    expect(despues.length).toBeGreaterThan(antes.length)
    // Recálculo al abrir y sin cadena de cálculo vieja.
    expect(partes.get('xl/workbook.xml')).toContain('fullCalcOnLoad="1"')
    expect(partes.has('xl/calcChain.xml')).toBe(false)
  })

  it('domingos y festivos: la lista tiene los festivos del año y no queda rojo fijo', async () => {
    const plantilla = await abrirConExcelJs(leerPlantilla('horas-pilotos'))
    const { excel } = await generar('2026-12')
    // La plantilla de prueba trae días en rojo escritos a mano (de otro año).
    expect(HOJAS_DE_HORAS.some((n) => diasConRojoFijo(plantilla.getWorksheet(n)!).length > 0)).toBe(
      true,
    )
    for (const nombre of [...HOJAS_DE_HORAS, 'DICIEMBRE (2)']) {
      expect(diasConRojoFijo(excel.getWorksheet(nombre)!)).toEqual([])
    }
    // El gemelo conserva fuente, borde y relleno: solo cambia el color de la letra.
    for (const nombre of HOJAS_DE_HORAS) {
      for (const ref of diasConRojoFijo(plantilla.getWorksheet(nombre)!)) {
        const antes = plantilla.getWorksheet(nombre)!.getCell(ref)
        const despues = excel.getWorksheet(nombre)!.getCell(ref)
        expect({ ...despues.font, color: undefined }).toEqual({ ...antes.font, color: undefined })
        expect(despues.border).toEqual(antes.border)
        expect(despues.fill).toEqual(antes.fill)
      }
    }
    const lista = excel.getWorksheet('LISTA ')!
    const esperados = festivosDeColombia(2026).map((f) => serialDeFecha(f.fecha))
    expect(esperados).toHaveLength(19)
    esperados.forEach((serial, i) =>
      expect(numeroDe(lista.getCell(`B${i + 2}`).value)).toBe(serial),
    )
    expect(lista.getCell('B21').value).toBeNull() // la plantilla traía un valor viejo aquí
    expect(lista.getCell('A2').value).toBe(plantilla.getWorksheet('LISTA ')!.getCell('A2').value)
  })
})
