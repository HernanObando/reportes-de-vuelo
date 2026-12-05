import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import {
  ErrorDePlantilla,
  LibroExcel,
  letraDeColumna,
  numeroDeColumna,
  parsearXml,
  separarReferencia,
} from './libroExcel'
import { abrirConExcelJs, leerPlantilla, partesXml, rutaDeHoja } from './paraPruebas'

describe('referencias de celda', () => {
  it('convierte columnas entre letras y números', () => {
    expect([1, 26, 27, 32, 33].map(letraDeColumna)).toEqual(['A', 'Z', 'AA', 'AF', 'AG'])
    expect(['A', 'Z', 'AA', 'AF', 'AG'].map(numeroDeColumna)).toEqual([1, 26, 27, 32, 33])
    expect(separarReferencia('AB18')).toEqual({ columna: 28, fila: 18 })
    expect(() => separarReferencia('18AB')).toThrow(RangeError)
  })
})

describe('LibroExcel', () => {
  it('rechaza un archivo que no es .xlsx y un XML inválido', async () => {
    await expect(LibroExcel.abrir(new Uint8Array([1, 2, 3]))).rejects.toThrow(ErrorDePlantilla)
    expect(() => parsearXml('<a><b></a>', 'prueba.xml')).toThrow(
      'El XML de prueba.xml no es válido.',
    )
  })

  it('avisa si falta una hoja', async () => {
    const libro = await LibroExcel.abrir(leerPlantilla('programacion-pilotos'))
    await expect(libro.hoja('NO EXISTE')).rejects.toThrow(
      'La plantilla no tiene la hoja «NO EXISTE».',
    )
  })

  it('copia una hoja con su tabla: id y nombre nuevos, fórmulas renombradas, sin ids de revisión', async () => {
    const libro = await LibroExcel.abrir(leerPlantilla('control-vuelos'))
    await libro.clonarHoja('PIPER NAVAJO HK-5124', 'COPIA', 'PIPER NAVAJO HK-5124')
    await libro.clonarHoja('PIPER NAVAJO HK-5124', 'COPIA 2', 'COPIA')
    const datos = await libro.generar()
    const partes = await partesXml(datos)
    const tablas = [...partes]
      .filter(([ruta]) => ruta.startsWith('xl/tables/'))
      .map(([, xml]) => parsearXml(xml, 'tabla').documentElement)
    const nombres = tablas.map((t) => t.getAttribute('name'))
    expect(nombres).toEqual(expect.arrayContaining(['Tabla243', 'Tabla243_2', 'Tabla243_3']))
    expect(new Set(tablas.map((t) => t.getAttribute('id'))).size).toBe(tablas.length)
    const nueva = tablas.find((t) => t.getAttribute('name') === 'Tabla243_2')!
    expect(nueva.getAttribute('displayName')).toBe('Tabla243_2')
    const xmlTabla = new XMLSerializer().serializeToString(nueva)
    expect(xmlTabla).toContain('TEXT(Tabla243_2[[#This Row],[Fecha ]],"MMMM")')
    expect(xmlTabla).not.toContain('uid=')
    const copia = partes.get(rutaDeHoja(partes, 'COPIA'))!
    expect(copia).toContain(
      'Tabla243_2[[#This Row],[Taxi Out ]]-Tabla243_2[[#This Row],[Taxi In ]]',
    )
    expect(copia).not.toMatch(/Tabla243\[/)
    expect(copia).not.toContain('xr:uid')
    // La hoja original no cambia.
    expect(partes.get(rutaDeHoja(partes, 'PIPER NAVAJO HK-5124'))).toMatch(/Tabla243\[/)
    for (const ruta of [...partes.keys()].filter((r) => r.startsWith('xl/tables/'))) {
      expect(partes.get('[Content_Types].xml')).toContain(`PartName="/${ruta}"`)
    }
    // Como la plantilla, el zip no tiene entradas de carpeta.
    const zip = await JSZip.loadAsync(datos)
    expect(Object.values(zip.files).filter((f) => f.dir)).toEqual([])
    const excel = await abrirConExcelJs(datos)
    expect(excel.worksheets.map((w) => w.name).slice(3, 6)).toEqual([
      'PIPER NAVAJO HK-5124',
      'COPIA',
      'COPIA 2',
    ])
  })

  it('lee y escribe celdas conservando el estilo y la fórmula', async () => {
    const libro = await LibroExcel.abrir(leerPlantilla('horas-pilotos'))
    const hoja = await libro.hoja('DICIEMBRE')
    expect(hoja.estilo('AG10')).toBe(6)
    expect(hoja.formula('AG10')).toBe('SUM(B10:AF10)')
    hoja.valorCalculado('AG10', 0.5)
    expect(hoja.formula('AG10')).toBe('SUM(B10:AF10)')
    expect(hoja.estilo('AG10')).toBe(6)
    hoja.texto('AG10', 'texto')
    expect(hoja.formula('AG10')).toBeNull()
    expect(hoja.estilo('ZZ99')).toBeNull()
    // Vaciar una celda que no existe no la crea.
    hoja.vaciar('ZZ99')
    expect(hoja.estilosDeFila(99).size).toBe(0)
  })
})
