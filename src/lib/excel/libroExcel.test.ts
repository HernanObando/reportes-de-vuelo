import { describe, expect, it } from 'vitest'
import {
  ErrorDePlantilla,
  LibroExcel,
  letraDeColumna,
  numeroDeColumna,
  parsearXml,
  separarReferencia,
} from './libroExcel'
import { leerPlantilla } from './paraPruebas'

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

  it('no copia una hoja con una tabla (las tablas no se pueden compartir)', async () => {
    const libro = await LibroExcel.abrir(leerPlantilla('control-vuelos'))
    await expect(
      libro.clonarHoja('PIPER NAVAJO HK-5124', 'COPIA', 'PIPER NAVAJO HK-5124'),
    ).rejects.toThrow('no se puede copiar')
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
