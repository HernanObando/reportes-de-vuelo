import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { generarLibroDeTablas, letraDeColumna } from './libroDeTablas'

async function abrir(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
  )
  return libro
}

describe('letraDeColumna', () => {
  it('convierte índices en letras de Excel', () => {
    expect(letraDeColumna(0)).toBe('A')
    expect(letraDeColumna(25)).toBe('Z')
    expect(letraDeColumna(26)).toBe('AA')
    expect(letraDeColumna(51)).toBe('AZ')
    expect(letraDeColumna(52)).toBe('BA')
    expect(letraDeColumna(701)).toBe('ZZ')
    expect(letraDeColumna(702)).toBe('AAA')
  })
})

describe('generarLibroDeTablas', () => {
  it('escribe una hoja por tabla con encabezado en negrita y los valores en su tipo', async () => {
    const bytes = await generarLibroDeTablas([
      {
        nombre: 'Vuelos',
        columnas: ['Fecha', 'Matrícula', 'Minutos', 'Activo', 'Notas'],
        filas: [
          ['2026-12-01', 'HK900', 90, true, 'Con <símbolos> & "comillas"'],
          ['2026-12-02', 'HK901', 0, false, null],
        ],
      },
      { nombre: 'Aeropuertos', columnas: ['Código'], filas: [['SKAR']] },
    ])
    const libro = await abrir(bytes)
    expect(libro.worksheets.map((h) => h.name)).toEqual(['Vuelos', 'Aeropuertos'])
    const vuelos = libro.getWorksheet('Vuelos')!
    expect(vuelos.getRow(1).values).toEqual([
      undefined,
      'Fecha',
      'Matrícula',
      'Minutos',
      'Activo',
      'Notas',
    ])
    expect(vuelos.getCell('A1').font?.bold).toBe(true)
    expect(vuelos.getCell('A2').font?.bold).not.toBe(true)
    expect(vuelos.getCell('B2').value).toBe('HK900')
    expect(vuelos.getCell('C2').value).toBe(90)
    expect(typeof vuelos.getCell('C2').value).toBe('number')
    expect(vuelos.getCell('D2').value).toBe('Sí')
    expect(vuelos.getCell('D3').value).toBe('No')
    expect(vuelos.getCell('E2').value).toBe('Con <símbolos> & "comillas"')
    expect(vuelos.getCell('E3').value).toBeNull()
    expect(vuelos.getCell('C3').value).toBe(0)
    expect(vuelos.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
    expect(libro.getWorksheet('Aeropuertos')!.getCell('A2').value).toBe('SKAR')
  })

  it('escribe los tiempos como valor de tiempo con formato [h]:mm (suman pasando de 24 h)', async () => {
    const libro = await abrir(
      await generarLibroDeTablas([
        {
          nombre: 'T',
          columnas: ['Tiempo'],
          filas: [[{ duracionMin: 90 }], [{ duracionMin: 3000 }], [null]],
        },
      ]),
    )
    const h = libro.getWorksheet('T')!
    expect(h.getCell('A2').numFmt).toBe('[h]:mm')
    // exceljs devuelve los valores con formato de hora como fecha (origen: 30/12/1899).
    const minutos = (v: unknown) =>
      Math.round(((v as Date).getTime() - Date.UTC(1899, 11, 30)) / 60000)
    expect(minutos(h.getCell('A2').value)).toBe(90)
    expect(minutos(h.getCell('A3').value)).toBe(3000)
    expect(h.getCell('A4').value).toBeNull()
  })

  it('una tabla sin filas deja solo el encabezado', async () => {
    const libro = await abrir(
      await generarLibroDeTablas([{ nombre: 'Vacía', columnas: ['A', 'B'], filas: [] }]),
    )
    expect(libro.getWorksheet('Vacía')!.rowCount).toBe(1)
  })

  it('completa las filas cortas, ignora los números no finitos y quita caracteres inválidos', async () => {
    const libro = await abrir(
      await generarLibroDeTablas([
        {
          nombre: 'T',
          columnas: ['A', 'B', 'C'],
          filas: [['x\u0001y'], [Number.NaN, 5]],
        },
      ]),
    )
    const h = libro.getWorksheet('T')!
    expect(h.getCell('A2').value).toBe('xy')
    expect(h.getCell('B2').value).toBeNull()
    expect(h.getCell('A3').value).toBe('NaN')
    expect(h.getCell('B3').value).toBe(5)
  })

  it('repite los nombres de hoja con un sufijo y respeta los 31 caracteres', async () => {
    const largo = 'a'.repeat(40)
    const libro = await abrir(
      await generarLibroDeTablas([
        { nombre: 'Datos', columnas: ['A'], filas: [] },
        { nombre: 'DATOS', columnas: ['A'], filas: [] },
        { nombre: largo, columnas: ['A'], filas: [] },
        { nombre: largo, columnas: ['A'], filas: [] },
      ]),
    )
    const nombres = libro.worksheets.map((h) => h.name)
    expect(nombres[0]).toBe('Datos')
    expect(nombres[1]).toBe('DATOS (2)')
    expect(nombres[2]).toHaveLength(31)
    expect(nombres[3]).toHaveLength(31)
    expect(nombres[3]).toMatch(/\(2\)$/)
  })

  it('exige al menos una tabla', async () => {
    await expect(generarLibroDeTablas([])).rejects.toThrow(RangeError)
  })
})
