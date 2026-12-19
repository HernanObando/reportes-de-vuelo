import { describe, expect, it } from 'vitest'
import type { VueloParaHoras } from '@/domain/horas'
import { PLANTILLA_HORAS, PLANTILLA_PROGRAMACION } from '@/domain/plantillas'
import { mesesDeHoras, mesesDeProgramacion } from '@/domain/reportesAerocivil'
import { LibroLeido } from '@/lib/pdf/lectorLibro'
import { NOMBRE_FICTICIO_DEL_DIRECTOR, pngDeFirmaFicticia } from '@/test/firmaFicticia'
import { caracteresAPuntos, type FirmaParaLibro } from './firmaEnHoja'
import { generarLibroHoras } from './horasPilotos'
import { LibroExcel, separarReferencia } from './libroExcel'
import { generarLibroProgramacion } from './programacionPilotos'
import { abrirConExcelJs, leerPlantilla, partesXml, rutaDeHoja } from './paraPruebas'

const encabezado = { codigo: 'COD', revision: 'Rev. Original', fechaRevision: 'Abril de 2025' }
const firma: FirmaParaLibro = {
  png: pngDeFirmaFicticia(),
  ancho: 360,
  alto: 120,
  nombre: NOMBRE_FICTICIO_DEL_DIRECTOR,
}

// 7 pilotos con horas en mayo de 2031: la hoja del mes y una hoja extra.
const pilotos = Array.from({ length: 7 }, (_, i) => ({
  id: `p${i + 1}`,
  nombre: `PILOTO ${i + 1}`,
}))
const vuelos: VueloParaHoras[] = pilotos.map((p, i) => ({
  fecha: `2031-05-${String(i + 1).padStart(2, '0')}`,
  pilotoId: p.id,
  copilotoId: null,
  tiempoTotalMin: 60,
}))

describe('mapa de la línea de firma (plantillas reales)', () => {
  it.each([
    ['horas-pilotos', PLANTILLA_HORAS],
    ['programacion-pilotos', PLANTILLA_PROGRAMACION],
  ] as const)(
    '%s: guiones en la celda del mapa y «Director de Operacines» dos filas abajo',
    async (archivo, mapa) => {
      const libro = await abrirConExcelJs(leerPlantilla(archivo))
      mapa.hojasDelMes.forEach((nombre, i) => {
        const hoja = libro.getWorksheet(nombre)!
        const { columna, fila } = separarReferencia(mapa.lineaDeFirma[i])
        expect(String(hoja.getCell(fila, columna).value)).toMatch(/^_{10,}$/)
        // Fila del nombre: vacía, o con «Nombre» de ejemplo (HORAS, febrero y diciembre).
        expect([null, 'Nombre']).toContain(hoja.getCell(fila + 1, columna).value ?? null)
        expect(String(hoja.getCell(fila + 2, columna).value)).toBe('Director de Operacines')
      })
    },
  )
})

describe('caracteresAPuntos', () => {
  it('convierte el ancho de columna como Excel (dígito de 7 px)', () => {
    expect(caracteresAPuntos(4.44140625)).toBe(23.25)
  })
})

describe('firma en HORAS', () => {
  it('pone la imagen y el nombre solo en las hojas del mes firmado (con su hoja extra)', async () => {
    const meses = mesesDeHoras(pilotos, vuelos, [], '2031-05')
    const { datos } = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
      encabezado,
      meses,
      firma: { anioMes: '2031-05', firma },
    })
    const libro = await abrirConExcelJs(datos)
    expect(libro.getWorksheet('MAYO')!.getCell('W26').value).toBe(NOMBRE_FICTICIO_DEL_DIRECTOR)
    expect(libro.getWorksheet('MAYO (2)')!.getCell('W26').value).toBe(NOMBRE_FICTICIO_DEL_DIRECTOR)
    expect(libro.getWorksheet('ABRIL')!.getCell('W26').value ?? null).toBeNull()

    // El PDF (que se dibuja desde el libro) encuentra la imagen sobre la línea de W25:AE25.
    const leido = await LibroLeido.abrir(datos)
    for (const nombre of ['MAYO', 'MAYO (2)']) {
      const hoja = await leido.hoja(nombre)
      const imagen = hoja.imagenes.find((i) => i.hasta === null && i.tipo === 'png')
      expect(imagen?.datos).toEqual(firma.png)
      expect(imagen?.desde.fila).toBe(22) // fila 23 (dos filas arriba de la 25)
      expect(imagen?.desde.columna).toBe(23) // X: la firma centrada empieza en la 2.ª columna
      expect(imagen?.tamano?.alto).toBeCloseTo(40)
      expect(imagen?.tamano?.ancho).toBeCloseTo(120)
    }
    const abril = await leido.hoja('ABRIL')
    expect(
      abril.imagenes.some(
        (i) => i.ruta.includes('media/image') && i.datos.length === firma.png.length,
      ),
    ).toBe(false)

    // Partes del paquete: la imagen con su tipo de contenido.
    const partes = await partesXml(datos)
    expect(partes.get('[Content_Types].xml')).toMatch(/Extension="png"/)
  })

  it('sin firma el libro no cambia', async () => {
    const meses = mesesDeHoras(pilotos, vuelos, [], '2031-05')
    const { datos } = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
      encabezado,
      meses,
    })
    const libro = await abrirConExcelJs(datos)
    expect(libro.getWorksheet('MAYO')!.getCell('W26').value ?? null).toBeNull()
  })
})

describe('firma en PROGRAMACIÓN (hojas sin dibujo)', () => {
  it('crea el dibujo de la hoja, enlaza la imagen y pone el nombre', async () => {
    const meses = mesesDeProgramacion(pilotos, [], vuelos, [], 2031, 'cumplida')
    const { datos } = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
      encabezado,
      variante: 'cumplida',
      meses,
      firma: { anioMes: '2031-05', firma },
    })
    const partes = await partesXml(datos)
    const ruta = rutaDeHoja(partes, 'MAY')
    const hojaXml = partes.get(ruta)!
    expect(hojaXml).toMatch(/<drawing r:id="rId\d+"\/>/)
    // <drawing> va antes de <tableParts>/<extLst> si los hay (orden del esquema de Excel).
    const posDibujo = hojaXml.indexOf('<drawing')
    for (const despues of ['<tableParts', '<extLst']) {
      const pos = hojaXml.indexOf(despues)
      if (pos >= 0) expect(posDibujo).toBeLessThan(pos)
    }
    expect(partes.get('[Content_Types].xml')).toMatch(
      /application\/vnd\.openxmlformats-officedocument\.drawing\+xml/,
    )

    const libro = await abrirConExcelJs(datos)
    expect(libro.getWorksheet('MAY')!.getCell('Y23').value).toBe(NOMBRE_FICTICIO_DEL_DIRECTOR)
    expect(libro.getWorksheet('MAY (2)')!.getCell('Y23').value).toBe(NOMBRE_FICTICIO_DEL_DIRECTOR)

    const leido = await LibroLeido.abrir(datos)
    const hoja = await leido.hoja('MAY')
    expect(hoja.imagenes).toHaveLength(1)
    expect(hoja.imagenes[0].datos).toEqual(firma.png)
    expect(hoja.imagenes[0].desde.fila).toBe(19) // dos filas arriba de la 22
    const junio = await leido.hoja('JUN')
    expect(junio.imagenes).toHaveLength(0)
  })
})

describe('LibroExcel', () => {
  it('lee alto de fila, ancho de columna y celdas combinadas de la hoja', async () => {
    const libro = await LibroExcel.abrir(leerPlantilla('horas-pilotos'))
    const hoja = await libro.hoja('ENERO')
    expect(hoja.altoDeFila(28)).toBe(15)
    expect(hoja.altoDeFila(24)).toBe(14.4)
    expect(hoja.caracteresDeColumna(23)).toBeCloseTo(4.44140625)
    // AH (34) no está en <cols>: baseColWidth 10 + 5 px.
    expect(hoja.caracteresDeColumna(34)).toBeCloseTo(10 + 5 / 7)
    expect(hoja.rangoCombinado('W25')).toEqual({ c1: 23, r1: 25, c2: 31, r2: 25 })
    expect(hoja.rangoCombinado('A100')).toEqual({ c1: 1, r1: 100, c2: 1, r2: 100 })
  })
})
