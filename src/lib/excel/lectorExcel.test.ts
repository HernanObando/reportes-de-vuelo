import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import type { VueloParaHoras } from '@/domain/horas'
import { leerArchivo } from '@/domain/importacion'
import type { EstadoProgramacion } from '@/domain/programacion'
import {
  aeronavesDelControl,
  filasDeControl,
  mesesDeHoras,
  mesesDeProgramacion,
  serialDeFecha,
  type AeronaveParaReporte,
  type DiaDeProgramacion,
  type VarianteProgramacion,
  type VueloParaReporte,
} from '@/domain/reportesAerocivil'
import { generarLibroControl } from './controlVuelos'
import { generarLibroHoras } from './horasPilotos'
import { ErrorDeLectura, leerLibro } from './lectorExcel'
import { leerPlantilla } from './paraPruebas'
import { generarLibroProgramacion } from './programacionPilotos'

const encabezado = { codigo: 'X', revision: 'Rev. Original', fechaRevision: 'Abril de 2025' }

const aeronaves: AeronaveParaReporte[] = [
  { id: 'a1', matricula: 'HK5429', modelo: 'C208B', activa: true },
  { id: 'a3', matricula: 'HK900', modelo: 'B200', activa: true },
]
const tripulantes = [
  { id: 'p1', nombre: 'PRUEBA Piloto' },
  { id: 'c1', nombre: 'PRUEBA Copiloto' },
]
const vuelo = (cambios: Partial<VueloParaReporte>): VueloParaReporte => ({
  fecha: '2026-12-04',
  numeroHoja: '185',
  aeronaveId: 'a1',
  origen: 'SKBO',
  destino: 'SKAR',
  horaEncendido: '15:10:00',
  horaApagado: '16:54:00',
  horaDespegue: '15:24:00',
  horaAterrizaje: '16:49:00',
  referenciaHoraria: 'COL',
  tiempoTotalMin: 104,
  tiempoVueloMin: 85,
  pilotoId: 'p1',
  copilotoId: 'c1',
  operador: 'PEDRO MORA',
  observaciones: 'SURVEY',
  ...cambios,
})

async function libroDeControl(): Promise<Uint8Array> {
  const lista = [
    vuelo({ fecha: '2026-01-10', numeroHoja: '100' }),
    vuelo({}),
    vuelo({ fecha: '2026-12-06', aeronaveId: 'a3', operador: null, observaciones: null }),
  ]
  const filas = filasDeControl(lista, aeronaves, tripulantes, '2026-12')
  const { datos } = await generarLibroControl(leerPlantilla('control-vuelos'), {
    encabezado,
    filas,
    aeronaves: aeronavesDelControl(aeronaves, filas),
    generadoSerial: serialDeFecha('2026-12-05'),
    generadoTexto: '05/12/2026 14:30',
  })
  return datos
}

describe('lectura de libros de Excel', () => {
  it('lee CONTROL DE VUELOS (hojas, fechas, horas y nombres) y el dominio lo reconoce', async () => {
    const hojas = await leerLibro(await libroDeControl())
    expect(hojas.map((h) => h.nombre)).toContain('TEXTRON GRAND CARAVAN HK-5429')
    expect(hojas.map((h) => h.nombre)).toContain('B200 HK900')
    const archivo = leerArchivo('control.xlsx', hojas)
    expect(archivo.tipo).toBe('control')
    expect(archivo.problema).toBeNull()
    expect(archivo.vuelos).toHaveLength(3)
    const [enero, diciembre] = archivo.vuelos.filter((v) => v.matricula === 'HK5429')
    expect(enero).toMatchObject({ fecha: '2026-01-10', numeroHoja: '100', numero: '1' })
    expect(diciembre).toMatchObject({
      fecha: '2026-12-04',
      numero: '2',
      origen: 'SKBO',
      destino: 'SKAR',
      encendido: '15:10',
      apagado: '16:54',
      despegue: '15:24',
      aterrizaje: '16:49',
      totalMin: 104,
      vueloMin: 85,
      piloto: 'Capt. PRUEBA Piloto',
      copiloto: 'Capt. PRUEBA Copiloto',
      operador: 'PEDRO MORA',
      observaciones: 'SURVEY',
      problemas: [],
    })
    // Las hojas que no son de aeronave (DASHBOARD…) se ignoran.
    expect(archivo.hojas.find((h) => h.nombre === 'DASHBOARD')?.nota).toMatch(/ignora/)
    // «Resumen Vuelos» repite todos los vuelos: no se lee dos veces.
    expect(archivo.hojas.find((h) => h.nombre === 'Resumen Vuelos')?.nota).toMatch(/matrícula/)
  })

  it('lee HORAS DIARIAS (minutos por piloto y día; sin leer el resumen semanal)', async () => {
    const pilotos = [
      { id: 'p1', nombre: 'PRUEBA Piloto' },
      { id: 'c1', nombre: 'PRUEBA Copiloto' },
    ]
    const vuelos: VueloParaHoras[] = [
      { fecha: '2026-12-04', pilotoId: 'p1', copilotoId: 'c1', tiempoTotalMin: 660 },
      { fecha: '2026-12-31', pilotoId: 'p1', copilotoId: null, tiempoTotalMin: 90 },
    ]
    const { datos } = await generarLibroHoras(leerPlantilla('horas-pilotos'), {
      encabezado,
      meses: mesesDeHoras(pilotos, vuelos, [], '2026-12'),
    })
    const archivo = leerArchivo('horas.xlsx', await leerLibro(datos))
    expect(archivo.tipo).toBe('horas')
    const ordenadas = [...archivo.horas].sort(
      (a, b) => a.nombre.localeCompare(b.nombre) || a.fecha.localeCompare(b.fecha),
    )
    expect(ordenadas).toMatchObject([
      {
        hoja: 'DICIEMBRE',
        nombre: 'Capt. PRUEBA Copiloto',
        fecha: '2026-12-04',
        minutos: 660,
      },
      {
        hoja: 'DICIEMBRE',
        nombre: 'Capt. PRUEBA Piloto',
        fecha: '2026-12-04',
        minutos: 660,
      },
      {
        hoja: 'DICIEMBRE',
        nombre: 'Capt. PRUEBA Piloto',
        fecha: '2026-12-31',
        minutos: 90,
      },
    ])
    expect(archivo.hojas.find((h) => h.nombre === 'DICIEMBRE')).toMatchObject({
      anioMes: '2026-12',
      cantidad: 3,
    })
    expect(archivo.hojas.find((h) => h.nombre === 'LISTA ')?.tipo).toBeNull()
  })

  const dia = (
    tripulanteId: string,
    fecha: string,
    estadoProgramado: EstadoProgramacion | null,
  ): DiaDeProgramacion => ({ tripulanteId, fecha, estadoProgramado, estadoCumplido: null })

  async function libroDeProgramacion(variante: VarianteProgramacion): Promise<Uint8Array> {
    const { datos } = await generarLibroProgramacion(leerPlantilla('programacion-pilotos'), {
      encabezado,
      variante,
      meses: mesesDeProgramacion(
        [{ id: 'p1', nombre: 'PRUEBA Piloto' }],
        [dia('p1', '2026-12-01', 'libre'), dia('p1', '2026-12-02', 'vuelo')],
        [],
        [],
        2026,
        variante,
      ),
    })
    return datos
  }

  it('lee PROGRAMACIÓN PILOTOS (un estado por piloto y día)', async () => {
    const archivo = leerArchivo(
      'programacion.xlsx',
      await leerLibro(await libroDeProgramacion('programada')),
    )
    expect(archivo.tipo).toBe('programacion')
    expect(archivo.dias).toEqual([
      {
        hoja: 'DIC',
        fila: 10,
        nombre: 'Capt. PRUEBA Piloto',
        fecha: '2026-12-01',
        estado: 'libre',
      },
      {
        hoja: 'DIC',
        fila: 10,
        nombre: 'Capt. PRUEBA Piloto',
        fecha: '2026-12-02',
        estado: 'vuelo',
      },
    ])
    expect(archivo.hojas.find((h) => h.nombre === 'LISTA FESTIVOS ')?.tipo).toBeNull()
  })

  it('reconoce la programación cumplida y no la importa', async () => {
    const archivo = leerArchivo(
      'cumplida.xlsx',
      await leerLibro(await libroDeProgramacion('cumplida')),
    )
    expect(archivo.tipo).toBe('programacion')
    expect(archivo.dias).toEqual([])
    expect(archivo.hojas.find((h) => h.nombre === 'DIC')?.nota).toMatch(/cumplida/)
  })

  it('rechaza un archivo que no es un libro de Excel', async () => {
    await expect(leerLibro(new TextEncoder().encode('no soy un zip'))).rejects.toThrow(
      ErrorDeLectura,
    )
    const zipVacio = await new JSZip().generateAsync({ type: 'uint8array' })
    await expect(leerLibro(zipVacio)).rejects.toThrow('no es un libro de Excel')
  })

  it('rechaza un libro con una parte XML dañada', async () => {
    const zip = new JSZip()
    zip.file('xl/workbook.xml', '<workbook><sheets')
    await expect(leerLibro(await zip.generateAsync({ type: 'uint8array' }))).rejects.toThrow(
      'partes dañadas',
    )
  })

  it('lee cadenas compartidas, texto en línea, booleanos, errores, fechas y celdas fuera de límite', async () => {
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    const zip = new JSZip()
    zip.file(
      'xl/workbook.xml',
      `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/><sheet name="Sin parte" sheetId="2" r:id="rId2"/><sheet name="Sin relación" sheetId="3" r:id="rId9"/></sheets></workbook>`,
    )
    zip.file(
      'xl/_rels/workbook.xml.rels',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/falta.xml"/></Relationships>',
    )
    zip.file(
      'xl/sharedStrings.xml',
      `<sst xmlns="${ns}"><si><t>Hola</t></si><si><r><t>Pa</t></r><r><t>rte</t></r><rPh><t>x</t></rPh></si></sst>`,
    )
    zip.file(
      'xl/worksheets/sheet1.xml',
      `<worksheet xmlns="${ns}"><sheetData><row r="2">` +
        '<c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" t="s"><v>99</v></c>' +
        '<c r="D2" t="inlineStr"><is><t>en línea</t></is></c><c r="E2" t="inlineStr"/>' +
        '<c r="F2" t="b"><v>1</v></c><c r="G2" t="b"><v>0</v></c><c r="H2" t="e"><v>#N/A</v></c>' +
        '<c r="I2" t="str"><v>fórmula</v></c><c r="J2" t="d"><v>2026-12-01</v></c>' +
        '<c r="K2"><v>0.5</v></c><c r="L2"><v>no es número</v></c><c r="M2"/>' +
        '<c t="s"><v>0</v></c><c r="CZ2"><v>7</v></c><c r="A30000"><v>7</v></c>' +
        '</row></sheetData></worksheet>',
    )
    const hojas = await leerLibro(await zip.generateAsync({ type: 'uint8array' }))
    expect(hojas).toHaveLength(1)
    expect(hojas[0].nombre).toBe('Datos')
    expect(hojas[0].filas[0]).toEqual([])
    expect(hojas[0].filas[1]).toEqual([
      'Hola',
      'Parte',
      null,
      'en línea',
      null,
      true,
      false,
      null,
      'fórmula',
      '2026-12-01',
      0.5,
    ])
  })

  it('sin relaciones del libro no encuentra hojas', async () => {
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    const zip = new JSZip()
    zip.file(
      'xl/workbook.xml',
      `<workbook xmlns="${ns}"><sheets><sheet name="A"/></sheets></workbook>`,
    )
    expect(await leerLibro(await zip.generateAsync({ type: 'uint8array' }))).toEqual([])
  })
})
