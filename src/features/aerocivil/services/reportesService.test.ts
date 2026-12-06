/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { abrirConExcelJs, leerPlantilla, type NombrePlantilla } from '@/lib/excel/paraPruebas'
import { leerPdf } from '@/lib/pdf/paraPruebas'
import { consultarDatosDeReportes, generarArchivo, generarPdf } from './reportesService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const PLANTILLAS: NombrePlantilla[] = ['control-vuelos', 'horas-pilotos', 'programacion-pilotos']

/** Letra (Carlito o Liberation Sans) de src/assets/fuentes según la URL (`…/Carlito-Bold.ttf`). */
function leerLetra(url: string): Uint8Array | null {
  const archivo = /(Carlito|LiberationSans)-[A-Za-z]+\.ttf/.exec(url)?.[0]
  return archivo
    ? new Uint8Array(readFileSync(resolve(process.cwd(), 'src/assets/fuentes', archivo)))
    : null
}

/** fetch del navegador simulado: sirve la plantilla o la letra de src/assets según la URL. */
function servirPlantillas() {
  const pedidas: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      pedidas.push(url)
      const nombre = PLANTILLAS.find((p) => url.includes(p))
      const bytes = nombre ? leerPlantilla(nombre) : leerLetra(url)
      if (!bytes) return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) }
      return { ok: true, arrayBuffer: async () => bytes.slice().buffer }
    }),
  )
  return pedidas
}

function vuelo(id: string, fecha: string, aeronave = 'a1') {
  return {
    id,
    fecha,
    numero_hoja: '7',
    aeronave_id: aeronave,
    origen: 'SKBO',
    destino: 'SKAR',
    hora_encendido: '08:00:00',
    hora_apagado: '09:00:00',
    hora_despegue: '08:10:00',
    hora_aterrizaje: '08:50:00',
    tiempo_total_min: 60,
    tiempo_vuelo_min: 40,
    piloto_id: 't-ana',
    copiloto_id: 't-beto',
    operador: 'OPERADOR',
    observaciones: null,
  }
}

function sembrar() {
  controlSimulado.sembrar('compania', [
    {
      id: 'c1',
      codigo_control_vuelos: 'CV-1',
      revision_control_vuelos: 'Rev. 2',
      fecha_revision_control_vuelos: 'Mayo de 2026',
      codigo_horas: 'H-1',
      revision_horas: 'Rev. H',
      fecha_revision_horas: 'Junio de 2026',
      codigo_programacion: 'P-1',
      revision_programacion: 'Rev. P',
      fecha_revision_programacion: 'Julio de 2026',
    },
  ])
  controlSimulado.sembrar('aeronaves', [
    { id: 'a1', matricula: 'HK900', modelo: 'C208B', activa: true },
    { id: 'a2', matricula: 'HK-5429', modelo: 'C208B', activa: true },
    { id: 'a3', matricula: 'HK901', modelo: 'B200', activa: false },
  ])
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-beto', nombre: 'Beto Copiloto', cargo: 'copiloto', activo: true },
    { id: 't-ana', nombre: 'Ana Piloto', cargo: 'piloto', activo: true },
    { id: 't-oscar', nombre: 'Óscar Operador', cargo: 'operador', activo: true },
    { id: null, nombre: null, cargo: null, activo: null },
  ])
  controlSimulado.sembrar('vuelos', [
    vuelo('v0', '2025-10-31'), // fuera de la ventana
    vuelo('v1', '2025-11-01'), // trimestre de enero
    vuelo('v2', '2026-12-04'),
    vuelo('v3', '2026-12-05', 'a2'),
  ])
  controlSimulado.sembrar('horas_importadas', [
    { id: 'h1', tripulante_id: 't-ana', fecha: '2026-03-02', minutos: 45 },
  ])
  controlSimulado.sembrar('programacion_dias', [
    {
      id: 'p0',
      tripulante_id: 't-ana',
      fecha: '2025-12-31',
      estado_programado: 'libre',
      estado_cumplido: null,
    },
    {
      id: 'p1',
      tripulante_id: 't-ana',
      fecha: '2026-12-02',
      estado_programado: 'vuelo',
      estado_cumplido: 'reserva',
    },
  ])
}

beforeEach(() => {
  controlSimulado.reiniciar()
  vi.unstubAllGlobals()
})

describe('consultarDatosDeReportes', () => {
  it('lee la configuración, la flota, los tripulantes y los datos del año', async () => {
    sembrar()
    const datos = await consultarDatosDeReportes(2026)
    expect(datos.encabezados).toEqual({
      control: { codigo: 'CV-1', revision: 'Rev. 2', fechaRevision: 'Mayo de 2026' },
      horas: { codigo: 'H-1', revision: 'Rev. H', fechaRevision: 'Junio de 2026' },
      programacion: { codigo: 'P-1', revision: 'Rev. P', fechaRevision: 'Julio de 2026' },
    })
    expect(datos.aeronaves.map((a) => [a.matricula, a.activa])).toEqual([
      ['HK-5429', true],
      ['HK900', true],
      ['HK901', false],
    ])
    expect(datos.tripulantes.map((t) => t.nombre)).toEqual([
      'Ana Piloto',
      'Beto Copiloto',
      'Óscar Operador',
    ])
    expect(datos.pilotos.map((t) => t.nombre)).toEqual(['Ana Piloto', 'Beto Copiloto'])
    // Desde el 1 de noviembre del año anterior (trimestre de enero).
    expect(datos.vuelos.map((v) => v.fecha)).toEqual(['2025-11-01', '2026-12-04', '2026-12-05'])
    expect(datos.vuelos[0]).toMatchObject({
      numeroHoja: '7',
      horaEncendido: '08:00:00',
      tiempoTotalMin: 60,
      copilotoId: 't-beto',
    })
    expect(datos.importadas).toEqual([{ tripulanteId: 't-ana', fecha: '2026-03-02', minutos: 45 }])
    expect(datos.programacion).toEqual([
      {
        tripulanteId: 't-ana',
        fecha: '2026-12-02',
        estadoProgramado: 'vuelo',
        estadoCumplido: 'reserva',
      },
    ])
  })

  it('datos de la compañía para las cartas y vuelos para la estadística (tipo con su etiqueta)', async () => {
    sembrar()
    const [compania] = controlSimulado.filas('compania')
    controlSimulado.vaciar('compania')
    controlSimulado.sembrar('compania', [
      {
        ...compania,
        nombre: 'Compañía S.A.S.',
        ciudad: 'Bogotá D.C.',
        destinatario_estadistica: 'Aerocivil',
      },
    ])
    const [v0, v1, v2, v3] = controlSimulado.filas('vuelos')
    controlSimulado.vaciar('vuelos')
    controlSimulado.sembrar('vuelos', [
      v0,
      { ...v1, tipo_vuelo: 'ferry', tiempo_visual_min: 30, tiempo_instrumentos_min: 10 },
      { ...v2, tipo_vuelo: 'nuevo_tipo' },
      { ...v3, tipo_vuelo: null },
    ])
    const datos = await consultarDatosDeReportes(2026)
    expect(datos.compania).toEqual({
      nombre: 'Compañía S.A.S.',
      direccion: '',
      web: '',
      ciudad: 'Bogotá D.C.',
      directorOperaciones: '',
      destinatarioEstadistica: 'Aerocivil',
    })
    expect(datos.vuelosParaEstadistica.map((v) => v.tipoVuelo)).toEqual([
      'Ferry',
      'nuevo_tipo',
      null,
    ])
    expect(datos.vuelosParaEstadistica[0]).toEqual({
      fecha: '2025-11-01',
      aeronaveId: 'a1',
      pilotoId: 't-ana',
      copilotoId: 't-beto',
      tiempoTotalMin: 60,
      tiempoVueloMin: 40,
      tiempoVisualMin: 30,
      tiempoInstrumentosMin: 10,
      tipoVuelo: 'Ferry',
    })
  })

  it('sin configuración de la compañía o con error de la base lanza un error en español', async () => {
    sembrar()
    controlSimulado.vaciar('compania')
    await expect(consultarDatosDeReportes(2026)).rejects.toThrow(
      'Falta la configuración de la compañía',
    )
    sembrar()
    controlSimulado.fallar('aeronaves', 'select', errorPostgrest('42501'))
    await expect(consultarDatosDeReportes(2026)).rejects.toMatchObject({ name: 'ErrorDeDatos' })
  })
})

describe('generarArchivo', () => {
  const ahora = new Date('2026-12-05T14:00:00Z') // 09:00 en Bogotá

  it('CONTROL DE VUELOS: nombre, hoja nueva de la aeronave sin hoja y encabezado de Configuración', async () => {
    sembrar()
    const pedidas = servirPlantillas()
    const datos = await consultarDatosDeReportes(2026)
    const archivo = await generarArchivo('control', '2026-12', datos, ahora)
    expect(pedidas[0]).toContain('control-vuelos')
    expect(archivo.nombre).toBe('CONTROL_VUELOS_2026-12.xlsx')
    expect(archivo.avisos).toEqual([
      'Se agregó una hoja para las aeronaves que no tenían: «C208B HK900».',
    ])
    const excel = await abrirConExcelJs(archivo.datos)
    // HK901 está inactiva y no tiene vuelos: no lleva hoja.
    expect(excel.worksheets.map((w) => w.name).slice(-2)).toEqual([
      'PA31T PIPER CHEYENNE HK-5195',
      'C208B HK900',
    ])
    expect(excel.getWorksheet('C208B HK900')!.getCell('F12').value).toBe('HK900')
    const hoja = excel.getWorksheet('TEXTRON GRAND CARAVAN HK-5429')!
    expect(hoja.getCell('I5').value).toBe('CV-1')
    expect(hoja.getCell('I6').value).toBe('Rev. 2 Mayo de 2026')
    expect(hoja.getCell('F12').value).toBe('HK-5429')
    expect(hoja.getCell('O12').value).toBe('Capt. Ana Piloto')
    expect(hoja.getCell('P12').value).toBe('Capt. Beto Copiloto')
    expect(excel.getWorksheet('DASHBOARD')!.getCell('B3').value).toBe(
      'Última actualización: 05/12/2026 09:00',
    )
  })

  async function datosConPlantillas() {
    sembrar()
    servirPlantillas()
    return consultarDatosDeReportes(2026)
  }

  it('HORAS: pilotos del mes y meses anteriores, encabezado de horas', async () => {
    const datos = await datosConPlantillas()
    const horas = await generarArchivo('horas', '2026-12', datos, ahora)
    expect(horas.nombre).toBe('HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.xlsx')
    const libroHoras = await abrirConExcelJs(horas.datos)
    expect(libroHoras.getWorksheet('DICIEMBRE')!.getCell('A10').value).toBe('Capt. Ana Piloto')
    expect(libroHoras.getWorksheet('DICIEMBRE')!.getCell('X4').value).toBe('H-1')
    expect(libroHoras.getWorksheet('MARZO')!.getCell('A10').value).toBe('Capt. Ana Piloto')
  })

  it('PROGRAMACIÓN CUMPLIDA: título y ajuste del director', async () => {
    const datos = await datosConPlantillas()
    const cumplida = await generarArchivo('cumplida', '2026-12', datos, ahora)
    expect(cumplida.nombre).toBe('PROGRAMACION_PILOTOS_CUMPLIDA_2026-12.xlsx')
    const dic = (await abrirConExcelJs(cumplida.datos)).getWorksheet('DIC')!
    expect(dic.getCell('H1').value).toBe('PROGRAMACION CUMPLIDA PILOTOS  DICIEMBRE 2026')
    expect(dic.getCell('C10').value).toBe('R')
  })

  it('PROGRAMACIÓN programada: título, lo programado y el código', async () => {
    const datos = await datosConPlantillas()
    const programada = await generarArchivo('programada', '2026-12', datos, ahora)
    expect(programada.nombre).toBe('PROGRAMACION_PILOTOS_2026-12.xlsx')
    const dicP = (await abrirConExcelJs(programada.datos)).getWorksheet('DIC')!
    expect(dicP.getCell('H1').value).toBe('PROGRAMACION PILOTOS  DICIEMBRE 2026')
    expect(dicP.getCell('C10').value).toBe('V')
    expect(dicP.getCell('X4').value).toBe('Codigo: P-1')
  })

  it('errores de la plantilla: sin conexión, no encontrada o con otro formato', async () => {
    sembrar()
    const datos = await consultarDatosDeReportes(2026)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(generarArchivo('control', '2026-12', datos, ahora)).rejects.toThrow(
      'No se pudo descargar la plantilla. Revisa la conexión',
    )
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    await expect(generarArchivo('horas', '2026-12', datos, ahora)).rejects.toThrow(
      'No se pudo descargar la plantilla del reporte.',
    )
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    )
    await expect(generarArchivo('cumplida', '2026-12', datos, ahora)).rejects.toThrow(
      'La plantilla del reporte no tiene el formato esperado',
    )
  })
})

describe('generarPdf (Fase 7.2)', () => {
  const ahora = new Date('2026-12-05T14:00:00Z')
  const ESPERA = 60_000

  // Va primero: la letra se guarda después de la primera descarga buena.
  it(
    'errores al descargar la letra: sin conexión o no encontrada',
    async () => {
      sembrar()
      servirPlantillas()
      const datos = await consultarDatosDeReportes(2026)
      const plantillas = vi.mocked(fetch).getMockImplementation()!
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) =>
          url.includes('Carlito')
            ? Promise.reject(new TypeError('Failed to fetch'))
            : plantillas(url),
        ),
      )
      await expect(generarPdf('horas', '2026-12', datos, ahora)).rejects.toThrow(
        'No se pudo descargar la letra del PDF. Revisa la conexión e inténtalo de nuevo.',
      )
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string) => (url.includes('Carlito') ? { ok: false } : plantillas(url))),
      )
      await expect(generarPdf('horas', '2026-12', datos, ahora)).rejects.toThrow(
        'No se pudo descargar la letra del PDF.',
      )
    },
    ESPERA,
  )

  it(
    'sin datos del mes: mensaje claro y no descarga la letra',
    async () => {
      sembrar()
      const pedidas = servirPlantillas()
      const datos = await consultarDatosDeReportes(2026)
      expect(await generarPdf('control', '2026-06', datos, ahora)).toEqual({
        tipo: 'sin_datos',
        mensaje:
          'No hay vuelos registrados de enero a junio de 2026 en ninguna aeronave: no se generó el PDF de control de vuelos.',
      })
      expect(await generarPdf('horas', '2026-06', datos, ahora)).toEqual({
        tipo: 'sin_datos',
        mensaje:
          'Ningún piloto tiene horas en junio de 2026: no se generó el PDF de horas de pilotos.',
      })
      expect(await generarPdf('cumplida', '2026-06', datos, ahora)).toEqual({
        tipo: 'sin_datos',
        mensaje:
          'No hay programación cumplida en junio de 2026: no se generó el PDF de programación cumplida.',
      })
      expect(pedidas.some((u) => u.includes('Carlito'))).toBe(false)
    },
    ESPERA,
  )

  it(
    'CONTROL: una sección por aeronave con vuelos, en A3, con los avisos del Excel',
    async () => {
      sembrar()
      servirPlantillas()
      const datos = await consultarDatosDeReportes(2026)
      const resultado = await generarPdf('control', '2026-12', datos, ahora)
      if (resultado.tipo !== 'archivo') throw new Error('Se esperaba un archivo')
      const { archivo } = resultado
      expect(archivo.nombre).toBe('CONTROL_VUELOS_2026-12.pdf')
      expect(archivo.avisos).toEqual([
        'Se agregó una hoja para las aeronaves que no tenían: «C208B HK900».',
      ])
      const pdf = await leerPdf(archivo.datos)
      // HK-5429 y HK900 tienen vuelos; las demás hojas de la plantilla no salen.
      expect(pdf.paginas).toBe(2)
      expect(pdf.tamanos[0]).toEqual({ ancho: 1190.55, alto: 841.89 })
      const textos = pdf.textos.map((t) => t.join(' '))
      expect(textos[0]).toContain('HK-5429')
      expect(textos[1]).toContain('HK900')
      expect(textos[0]).toContain('CV-1')
      expect(textos[0]).toContain('Capt. Ana Piloto')
    },
    ESPERA,
  )

  it(
    'HORAS y PROGRAMACIÓN CUMPLIDA: la hoja del mes en carta horizontal',
    async () => {
      sembrar()
      servirPlantillas()
      const datos = await consultarDatosDeReportes(2026)
      const horas = await generarPdf('horas', '2026-12', datos, ahora)
      if (horas.tipo !== 'archivo') throw new Error('Se esperaba un archivo')
      expect(horas.archivo.nombre).toBe('HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf')
      const pdfHoras = await leerPdf(horas.archivo.datos)
      expect(pdfHoras.paginas).toBe(1)
      expect(pdfHoras.tamanos[0]).toEqual({ ancho: 792, alto: 612 })
      expect(pdfHoras.textos[0].join(' ')).toContain('Capt. Ana Piloto')
      expect(pdfHoras.textos[0].join(' ')).toContain('H-1')

      const cumplida = await generarPdf('cumplida', '2026-12', datos, ahora)
      if (cumplida.tipo !== 'archivo') throw new Error('Se esperaba un archivo')
      expect(cumplida.archivo.nombre).toBe('PROGRAMACION_PILOTOS_CUMPLIDA_2026-12.pdf')
      const pdfCumplida = await leerPdf(cumplida.archivo.datos)
      expect(pdfCumplida.paginas).toBe(1)
      expect(pdfCumplida.textos[0].join(' ')).toContain('PROGRAMACION CUMPLIDA PILOTOS')
      expect(pdfCumplida.textos[0].join(' ')).toContain('Capt. Ana Piloto')
    },
    ESPERA,
  )
})
