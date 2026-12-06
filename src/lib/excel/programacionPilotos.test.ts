import { describe, expect, it } from 'vitest'
import type { VueloParaHoras } from '@/domain/horas'
import { festivosDeColombia } from '@/domain/festivos'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  HOJAS_DE_PROGRAMACION,
  mesesDeProgramacion,
  serialDeFecha,
  type DiaDeProgramacion,
  type VarianteProgramacion,
} from '@/domain/reportesAerocivil'
import { parsearXml } from './libroExcel'
import { generarLibroProgramacion } from './programacionPilotos'
import {
  abrirConExcelJs,
  diasConRojoFijo,
  estructuraDeHoja,
  leerPlantilla,
  numeroDe,
  partesXml,
  rutaDeHoja,
} from './paraPruebas'

const encabezado = {
  codigo: '4_XCL_AVI_COL_BOG_011',
  revision: 'Rev. Original',
  fechaRevision: 'Abril de 2025',
}

const tripulantes = Array.from({ length: 7 }, (_, i) => ({
  id: `p${i + 1}`,
  nombre: `PILOTO ${i + 1}`,
}))

const dia = (
  tripulanteId: string,
  fecha: string,
  estadoProgramado: EstadoProgramacion | null,
  estadoCumplido: EstadoProgramacion | null = null,
): DiaDeProgramacion => ({ tripulanteId, fecha, estadoProgramado, estadoCumplido })

// Diciembre de 2026: los 7 pilotos con programación; p1 con todos los estados.
const dias: DiaDeProgramacion[] = [
  dia('p1', '2026-12-01', 'libre'),
  dia('p1', '2026-12-02', 'vuelo', 'reserva'),
  dia('p1', '2026-12-03', 'blanco'),
  dia('p1', '2026-12-04', 'simulador'),
  dia('p1', '2026-12-05', 'escuela_tierra'),
  dia('p1', '2026-12-06', 'vacaciones'),
  dia('p1', '2026-12-07', 'operaciones'),
  ...['p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((id) => dia(id, '2026-12-31', 'vuelo')),
]
// p1 voló el 1 (programado LIBRE): en la cumplida es VUELO.
const vuelos: VueloParaHoras[] = [
  { fecha: '2026-12-01', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 60 },
]

async function generar(variante: VarianteProgramacion) {
  const resultado = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
    encabezado,
    variante,
    meses: mesesDeProgramacion(tripulantes, dias, vuelos, [], 2026, variante),
  })
  return {
    ...resultado,
    excel: await abrirConExcelJs(resultado.datos),
    partes: await partesXml(resultado.datos),
  }
}

describe('libro PROGRAMACIÓN PILOTOS', () => {
  it('programada: título, letras de la plantilla y días sin asignar vacíos', async () => {
    const { excel, avisos } = await generar('programada')
    expect(avisos).toEqual([])
    const dic = excel.getWorksheet('DIC')!
    expect(dic.getCell('H1').value).toBe('PROGRAMACION PILOTOS  DICIEMBRE 2026')
    expect(dic.getCell('A10').value).toBe('Capt. PILOTO 1')
    expect(
      ['B10', 'C10', 'D10', 'E10', 'F10', 'G10', 'H10', 'I10'].map((r) => dic.getCell(r).value),
    ).toEqual(['L', 'V', 'B', 'S', 'E', 'VA', 'O', null])
    // La plantilla traía letras de ejemplo en la fila 11 hasta el día 31.
    expect(dic.getCell('A11').value).toBe('Capt. PILOTO 2')
    expect(dic.getCell('B11').value).toBeNull()
    expect(dic.getCell('AF11').value).toBe('V')
  })

  it('cumplida: título «PROGRAMACION CUMPLIDA PILOTOS» y la regla de la app', async () => {
    const { excel } = await generar('cumplida')
    const dic = excel.getWorksheet('DIC')!
    expect(dic.getCell('H1').value).toBe('PROGRAMACION CUMPLIDA PILOTOS  DICIEMBRE 2026')
    // Día 1: vuelo reportado → V; día 2: ajuste del director → R.
    expect(dic.getCell('B10').value).toBe('V')
    expect(dic.getCell('C10').value).toBe('R')
  })

  it('con 7 pilotos agrega «DIC (2)» después de DIC; los demás meses quedan vacíos', async () => {
    const { excel } = await generar('cumplida')
    expect(excel.worksheets.map((w) => w.name)).toEqual([
      ...HOJAS_DE_PROGRAMACION.slice(0, 10),
      'DIC',
      'DIC (2)',
      'NOV',
      'LISTA FESTIVOS ',
      'Hoja1',
    ])
    const extra = excel.getWorksheet('DIC (2)')!
    expect(extra.getCell('H1').value).toBe('PROGRAMACION CUMPLIDA PILOTOS  DICIEMBRE 2026')
    expect(extra.getCell('A10').value).toBe('Capt. PILOTO 6')
    expect(extra.getCell('A11').value).toBe('Capt. PILOTO 7')
    expect(extra.getCell('AF10').value).toBe('V')
    expect(extra.getCell('A12').value).toBeNull()
    const nov = excel.getWorksheet('NOV')!
    expect(nov.getCell('H1').value).toBe('PROGRAMACION CUMPLIDA PILOTOS  NOVIEMBRE 2026')
    expect(nov.getCell('A10').value).toBeNull()
  })

  it('encabezado de Configuración, mes, año y días', async () => {
    const { excel } = await generar('programada')
    const dic = excel.getWorksheet('DIC')!
    expect(dic.getCell('X2').value).toBe('Rev. Original')
    expect(dic.getCell('X3').value).toBe('Abril de 2025')
    expect(dic.getCell('X4').value).toBe('Codigo: 4_XCL_AVI_COL_BOG_011')
    expect(dic.getCell('B5').value).toBe('Diciembre')
    expect(dic.getCell('H5').value).toBe(2026)
    expect(numeroDe(dic.getCell('B9').value)).toBe(46357)
    expect(numeroDe(excel.getWorksheet('ENE')!.getCell('B9').value)).toBe(46023)
  })

  it('el XML es válido y la estructura (colores del formato condicional) no cambia', async () => {
    const original = await partesXml(leerPlantilla('programacion-pilotos'))
    const { partes } = await generar('cumplida')
    for (const [ruta, xml] of partes) expect(() => parsearXml(xml, ruta)).not.toThrow()
    // Único cambio de estructura: la regla de festivos llega hasta la fila 20 de la lista.
    const conReglaAmpliada = (xml: string) =>
      estructuraDeHoja(xml).replace(
        /('LISTA FESTIVOS '!\$B\$2:\$B\$)18/g,
        (_, rango: string) => `${rango}20`,
      )
    for (const nombre of HOJAS_DE_PROGRAMACION) {
      expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, nombre))!)).toBe(
        conReglaAmpliada(original.get(rutaDeHoja(original, nombre))!),
      )
    }
    expect(estructuraDeHoja(partes.get(rutaDeHoja(partes, 'DIC (2)'))!)).toBe(
      conReglaAmpliada(original.get(rutaDeHoja(original, 'DIC'))!),
    )
    // Los formatos de celda existentes no cambian (los días sin rojo usan gemelos que ya están).
    expect(partes.get('xl/styles.xml')).toBe(original.get('xl/styles.xml'))
  })

  it('domingos y festivos: lista del año, sin rojo fijo y tabla «FESTIVOS» del mes', async () => {
    const plantilla = await abrirConExcelJs(leerPlantilla('programacion-pilotos'))
    const { excel, avisos } = await generar('cumplida')
    expect(avisos).toEqual([])
    expect(
      HOJAS_DE_PROGRAMACION.some((n) => diasConRojoFijo(plantilla.getWorksheet(n)!).length > 0),
    ).toBe(true)
    for (const nombre of [...HOJAS_DE_PROGRAMACION, 'DIC (2)']) {
      expect(diasConRojoFijo(excel.getWorksheet(nombre)!)).toEqual([])
    }
    const lista = excel.getWorksheet('LISTA FESTIVOS ')!
    festivosDeColombia(2026).forEach((f, i) =>
      expect(numeroDe(lista.getCell(`B${i + 2}`).value)).toBe(serialDeFecha(f.fecha)),
    )

    const tabla = (hoja: string) =>
      [18, 19, 20, 21].map((fila) => {
        const h = excel.getWorksheet(hoja)!
        return [h.getCell(`B${fila}`).value, h.getCell(`C${fila}`).value]
      })
    expect(tabla('DIC')).toEqual([
      [8, 'Día de la Inmaculada Concepción'],
      [25, 'Navidad'],
      [null, null],
      [null, null],
    ])
    expect(tabla('DIC (2)')).toEqual(tabla('DIC'))
    expect(tabla('JUN')).toEqual([
      [8, 'Corpus Christi'],
      [15, 'Sagrado Corazón de Jesús'],
      [29, 'San Pedro y San Pablo'],
      [null, null],
    ])
    expect(tabla('SEP')).toEqual([
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ])
    // El día de la tercera fila toma el formato (con borde) de la primera.
    const jun = excel.getWorksheet('JUN')!
    expect(jun.getCell('B20').border).toEqual(jun.getCell('B18').border)
  })
})
