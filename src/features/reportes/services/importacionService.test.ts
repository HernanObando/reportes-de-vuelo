import JSZip from 'jszip'
import { leerArchivo, type CargaDeImportacion } from '@/domain/importacion'
import { ErrorDeDatos } from '@/lib/errores'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import {
  consultarCatalogos,
  deshacerImportacion,
  importarLibro,
  leerArchivoDeExcel,
  listarImportaciones,
  TAMANO_MAXIMO_DEL_LIBRO,
} from './importacionService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900' }])
  controlSimulado.sembrar('tripulantes', [
    { id: 'p1', nombre: 'PRUEBA Piloto' },
    { id: 'p2', nombre: 'PRUEBA Copiloto' },
  ])
  controlSimulado.sembrar('aeropuertos', [{ codigo_oaci: 'SKAR' }, { codigo_oaci: 'SKBO' }])
})

// --- Un libro mínimo de CONTROL DE VUELOS --------------------------------------------------

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const ENCABEZADO = ['Vuelo', 'Hoja N°', 'Fecha', 'Mes', 'Equipo', 'Matricula']

function celdaXml(referencia: string, valor: string | number): string {
  return typeof valor === 'number'
    ? `<c r="${referencia}"><v>${valor}</v></c>`
    : `<c r="${referencia}" t="inlineStr"><is><t>${valor}</t></is></c>`
}

/** Libro con una hoja «B200 HK900»: encabezado en la fila 11 y un vuelo en la 12. */
async function libroDeControl(hoja = 'B200 HK900', matricula = 'HK900'): Promise<Uint8Array> {
  const letras = 'ABCDEFGHIJKLMNOPQR'.split('')
  const vuelo: (string | number)[] = [
    1,
    185,
    46360,
    'diciembre',
    'B200',
    matricula,
    'SKBO',
    'SKAR',
    0.6319444444444444,
    0.7041666666666666,
    0.07222222222222222,
    0.6416666666666667,
    0.7006944444444444,
    0.059027777777777776,
    'Capt. PRUEBA Piloto',
    'Capt. PRUEBA Copiloto',
    'N/A',
    'SURVEY',
  ]
  const fila = (n: number, valores: (string | number)[]) =>
    `<row r="${n}">${valores.map((v, i) => celdaXml(`${letras[i]}${n}`, v)).join('')}</row>`
  const zip = new JSZip()
  zip.file(
    'xl/workbook.xml',
    `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="${hoja}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  )
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  )
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<worksheet xmlns="${NS}"><sheetData>${fila(11, ENCABEZADO)}${fila(12, vuelo)}</sheetData></worksheet>`,
  )
  return zip.generateAsync({ type: 'uint8array' })
}

/** Un «archivo» con lo que usa el servicio (el File de jsdom no trae arrayBuffer en todas las versiones). */
const archivoFalso = (nombre: string, bytes: Uint8Array, tamano = bytes.length): File =>
  ({ name: nombre, size: tamano, arrayBuffer: async () => bytes.slice().buffer }) as unknown as File

describe('leerArchivoDeExcel', () => {
  it('lee un libro de CONTROL DE VUELOS y lo interpreta', async () => {
    const archivo = await leerArchivoDeExcel(archivoFalso('control.xlsx', await libroDeControl()))
    expect(archivo.tipo).toBe('control')
    expect(archivo.vuelos).toHaveLength(1)
    expect(archivo.vuelos[0]).toMatchObject({
      fecha: '2026-12-04',
      matricula: 'HK900',
      origen: 'SKBO',
      destino: 'SKAR',
      encendido: '15:10',
      totalMin: 104,
      operador: '',
    })
  })

  it('H-03: reconoce la hoja de una aeronave de la flota aunque su matrícula no sea «HK» + números', async () => {
    controlSimulado.sembrar('aeronaves', [
      { id: 'a1', matricula: 'HK900' },
      { id: 'a2', matricula: 'N-123AB' },
    ])
    const archivo = await leerArchivoDeExcel(
      archivoFalso('control.xlsx', await libroDeControl('C208 N123AB', 'N123AB')),
    )
    expect(archivo.tipo).toBe('control')
    expect(archivo.vuelos).toHaveLength(1)
    expect(archivo.vuelos[0].matricula).toBe('N123AB')
  })

  it('rechaza lo que no es .xlsx, lo demasiado grande y lo que no es un libro', async () => {
    await expect(
      leerArchivoDeExcel(archivoFalso('datos.csv', new Uint8Array(1))),
    ).rejects.toMatchObject({
      motivo: 'tipo_no_permitido',
    })
    await expect(
      leerArchivoDeExcel(
        archivoFalso('grande.xlsx', new Uint8Array(1), TAMANO_MAXIMO_DEL_LIBRO + 1),
      ),
    ).rejects.toMatchObject({ motivo: 'archivo_grande' })
    await expect(
      leerArchivoDeExcel(archivoFalso('roto.xlsx', new TextEncoder().encode('no soy un zip'))),
    ).rejects.toMatchObject({
      motivo: 'datos_invalidos',
      message: expect.stringContaining('Excel'),
    })
  })

  it('un error que no es de lectura se propaga tal cual', async () => {
    const archivo = {
      name: 'x.xlsx',
      size: 1,
      arrayBuffer: async () => {
        throw new Error('disco')
      },
    } as unknown as File
    await expect(leerArchivoDeExcel(archivo)).rejects.toThrow('disco')
  })
})

describe('consultarCatalogos', () => {
  const vueloEnLaBase = (fecha: string, extra = {}) => ({
    aeronave_id: 'a1',
    fecha,
    piloto_id: 'p1',
    copiloto_id: null,
    numero_hoja: '185',
    hora_encendido: '15:10:00',
    origen: 'SKBO',
    destino: 'SKAR',
    tiempo_total_min: 104,
    numero_vuelo_importado: '2026-1',
    ...extra,
  })
  const archivoDe = (tipo: 'control' | 'horas' | 'programacion', fecha: string | null) => ({
    ...leerArchivo('x.xlsx', []),
    tipo,
    vuelos: tipo === 'control' ? [{ fecha } as never] : [],
    horas: tipo === 'horas' && fecha ? [{ fecha } as never] : [],
    dias: tipo === 'programacion' && fecha ? [{ fecha } as never] : [],
  })

  beforeEach(() => {
    controlSimulado.sembrar('vuelos', [vueloEnLaBase('2026-12-04'), vueloEnLaBase('2026-10-04')])
    controlSimulado.sembrar('horas_importadas', [
      { tripulante_id: 'p1', fecha: '2026-12-04', minutos: 90 },
      { tripulante_id: 'p1', fecha: '2026-01-04', minutos: 30 },
    ])
    controlSimulado.sembrar('programacion_dias', [
      {
        tripulante_id: 'p1',
        fecha: '2026-12-04',
        estado_programado: 'libre',
        estado_cumplido: null,
      },
      {
        tripulante_id: 'p1',
        fecha: '2026-01-04',
        estado_programado: 'vuelo',
        estado_cumplido: null,
      },
    ])
  })

  it('CONTROL: trae aeronaves, tripulantes, aeropuertos y los vuelos de los meses del archivo', async () => {
    const c = await consultarCatalogos(archivoDe('control', '2026-12-10'))
    expect(c.aeronaves).toEqual([expect.objectContaining({ id: 'a1', matricula: 'HK900' })])
    expect(c.tripulantes.map((t) => t.nombre)).toEqual(['PRUEBA Piloto', 'PRUEBA Copiloto'])
    expect(c.aeropuertos).toEqual(['SKAR', 'SKBO'])
    expect(c.vuelos).toEqual([
      {
        aeronaveId: 'a1',
        fecha: '2026-12-04',
        pilotoId: 'p1',
        copilotoId: null,
        numeroHoja: '185',
        horaEncendido: '15:10:00',
        origen: 'SKBO',
        destino: 'SKAR',
        tiempoTotalMin: 104,
        numeroVueloImportado: '2026-1',
      },
    ])
    expect(c.horas).toEqual([])
    expect(c.dias).toEqual([])
  })

  it('HORAS: trae las horas ya cargadas y los vuelos del mes', async () => {
    const c = await consultarCatalogos(archivoDe('horas', '2026-12-10'))
    expect(c.horas).toEqual([{ tripulanteId: 'p1', fecha: '2026-12-04', minutos: 90 }])
    expect(c.vuelos).toHaveLength(1)
  })

  it('PROGRAMACIÓN: trae lo ya programado y no consulta vuelos', async () => {
    const c = await consultarCatalogos(archivoDe('programacion', '2026-12-10'))
    expect(c.dias).toEqual([{ tripulanteId: 'p1', fecha: '2026-12-04', estadoProgramado: 'libre' }])
    expect(c.vuelos).toEqual([])
  })

  it('un archivo sin fechas no consulta lo cargado', async () => {
    const c = await consultarCatalogos(archivoDe('control', null))
    expect(c.vuelos).toEqual([])
    expect(c.aeronaves).toHaveLength(1)
  })

  it('traduce un error de lectura', async () => {
    controlSimulado.fallar('aeronaves', 'select', errorPostgrest('42501'))
    await expect(consultarCatalogos(archivoDe('control', null))).rejects.toBeInstanceOf(
      ErrorDeDatos,
    )
  })
})

describe('importarLibro y deshacerImportacion', () => {
  const carga = {
    archivo: 'control.xlsx',
    tipo: 'control',
    vuelos: [],
  } as unknown as CargaDeImportacion

  it('envía la carga a la función de la base y devuelve el id del registro', async () => {
    controlSimulado.definirFuncion('importar_libro', () => 'imp-1')
    expect(await importarLibro(carga)).toBe('imp-1')
    const { supabaseSimulado } = await import('@/test/supabaseSimulado')
    expect(supabaseSimulado.rpc).toHaveBeenCalledWith('importar_libro', { p: carga })
  })

  it('muestra los mensajes en español de la base y traduce los demás errores', async () => {
    controlSimulado.fallarFuncion(
      'importar_libro',
      errorPostgrest('42501', 'No tienes permiso para importar archivos.'),
    )
    await expect(importarLibro(carga)).rejects.toMatchObject({ motivo: 'sin_permiso' })
    controlSimulado.fallarFuncion(
      'importar_libro',
      errorPostgrest('22023', 'El tipo de archivo no es válido.'),
    )
    await expect(importarLibro(carga)).rejects.toThrow('El tipo de archivo no es válido.')
    controlSimulado.fallarFuncion('importar_libro', errorPostgrest('23514'))
    await expect(importarLibro(carga)).rejects.toThrow('No se cargó nada')
    controlSimulado.fallarFuncion('importar_libro', {
      code: '',
      message: 'TypeError: Failed to fetch',
    })
    await expect(importarLibro(carga)).rejects.toMatchObject({ motivo: 'sin_conexion' })
  })

  it('deshacer llama a la función con el id y muestra su mensaje', async () => {
    controlSimulado.definirFuncion('deshacer_importacion', () => null)
    await expect(deshacerImportacion('imp-1')).resolves.toBeUndefined()
    controlSimulado.fallarFuncion(
      'deshacer_importacion',
      errorPostgrest('P0001', 'Antes hay que deshacer las importaciones más recientes.'),
    )
    await expect(deshacerImportacion('imp-1')).rejects.toThrow(
      'Antes hay que deshacer las importaciones más recientes.',
    )
  })
})

describe('listarImportaciones', () => {
  it('lista de la más reciente a la más antigua, con quién importó y lo que creó', async () => {
    controlSimulado.sembrar('perfiles', [
      { id: 'u1', nombre: 'Darío Obando' },
      { id: 'u2', nombre: 'Duvan' },
    ])
    controlSimulado.sembrar('importaciones', [
      {
        id: 'i1',
        archivo: 'vieja.xlsx',
        tipo: 'horas',
        estado: 'deshecha',
        resumen: {},
        created_at: '2026-12-01T10:00:00Z',
        created_by: 'u1',
        deshecha_en: '2026-12-02T10:00:00Z',
        deshecha_por: 'u2',
      },
      {
        id: 'i2',
        archivo: 'nueva.xlsx',
        tipo: 'control',
        estado: 'aplicada',
        resumen: {
          meses: ['2026-11', '2026-12'],
          creados: { tripulantes: 1, vuelos: 12, horas: 0, programacion: 0 },
        },
        created_at: '2026-12-05T10:00:00Z',
        created_by: 'u1',
        deshecha_en: null,
        deshecha_por: null,
      },
      {
        id: 'i3',
        archivo: 'sin-usuario.xlsx',
        tipo: 'programacion',
        estado: 'aplicada',
        resumen: null,
        created_at: '2026-12-03T10:00:00Z',
        created_by: null,
        deshecha_en: null,
        deshecha_por: null,
      },
    ])
    const lista = await listarImportaciones()
    expect(lista.map((i) => i.id)).toEqual(['i2', 'i3', 'i1'])
    expect(lista[0]).toEqual({
      id: 'i2',
      archivo: 'nueva.xlsx',
      tipo: 'control',
      estado: 'aplicada',
      creadaEn: '2026-12-05T10:00:00Z',
      creadaPor: 'Darío Obando',
      deshechaEn: null,
      deshechaPor: null,
      meses: ['2026-11', '2026-12'],
      creados: { tripulantes: 1, vuelos: 12, horas: 0, programacion: 0 },
    })
    expect(lista[1]).toMatchObject({
      creadaPor: null,
      meses: [],
      creados: { tripulantes: 0, vuelos: 0, horas: 0, programacion: 0 },
    })
    expect(lista[2]).toMatchObject({ creadaPor: 'Darío Obando', deshechaPor: 'Duvan' })
  })

  it('sin importaciones devuelve una lista vacía', async () => {
    expect(await listarImportaciones()).toEqual([])
  })
})
