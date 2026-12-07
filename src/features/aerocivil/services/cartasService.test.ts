/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { leerPdf } from '@/lib/pdf/paraPruebas'
import type { DatosDeReportes } from '../types'
import {
  consultarTripulantesCertificables,
  estadisticaDeLosDatos,
  generarCartaDeEstadistica,
  generarCertificacion,
} from './cartasService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

/** fetch del navegador simulado: sirve las letras de src/assets/fuentes según la URL. */
function servirLetras() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const archivo = /(Carlito|LiberationSans)-[A-Za-z]+\.ttf/.exec(url)?.[0]
      if (!archivo) return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) }
      const bytes = new Uint8Array(
        readFileSync(resolve(process.cwd(), 'src/assets/fuentes', archivo)),
      )
      return { ok: true, arrayBuffer: async () => bytes.slice().buffer }
    }),
  )
}

const compania = {
  id: 'c1',
  nombre: 'Compañía de Prueba S.A.S.',
  direccion: 'Calle 26 # 100-10',
  web: 'www.prueba.com.co',
  ciudad: 'Bogotá D.C.',
  director_operaciones: 'Capt. Juan Director',
  destinatario_estadistica: null,
}

function sembrar() {
  controlSimulado.sembrar('compania', [compania])
  controlSimulado.sembrar('tripulantes', [
    {
      id: 'p1',
      nombre: 'PRUEBA Piloto',
      cargo: 'piloto',
      documento_identidad: '79.000.000',
      activo: true,
    },
    {
      id: 'p2',
      nombre: 'PRUEBA Copiloto',
      cargo: 'copiloto',
      documento_identidad: null,
      activo: false,
    },
    {
      id: 'o1',
      nombre: 'PRUEBA Operador',
      cargo: 'operador',
      documento_identidad: '1',
      activo: true,
    },
  ])
  controlSimulado.sembrar('tripulante_licencias', [
    { id: 'l1', tripulante_id: 'p1', tipo: 'PCA', numero: '1234', created_at: '2026-01-01' },
    { id: 'l2', tripulante_id: 'o1', tipo: 'X', numero: '9', created_at: '2026-01-01' },
  ])
  controlSimulado.sembrar('aeronaves', [
    { id: 'a1', matricula: 'HK901', modelo: 'C208B', activa: true },
    { id: 'a2', matricula: 'HK900', modelo: 'B200', activa: false },
  ])
  const vuelo = (
    id: string,
    fecha: string,
    piloto: string,
    copiloto: string | null,
    min: number,
    aeronave = 'a1',
  ) => ({
    id,
    fecha,
    aeronave_id: aeronave,
    piloto_id: piloto,
    copiloto_id: copiloto,
    tiempo_total_min: min,
  })
  controlSimulado.sembrar('vuelos', [
    vuelo('v1', '2026-12-01', 'p1', 'p2', 104),
    vuelo('v2', '2026-12-15', 'p2', 'p1', 61, 'a2'),
    vuelo('v3', '2026-11-30', 'p1', null, 500), // fuera del periodo
  ])
}

beforeEach(() => {
  controlSimulado.reiniciar()
  vi.unstubAllGlobals()
})

describe('certificación de horas', () => {
  it('pilotos y copilotos con documento y licencias (sin operadores)', async () => {
    sembrar()
    expect(await consultarTripulantesCertificables()).toEqual([
      {
        id: 'p2',
        nombre: 'PRUEBA Copiloto',
        cargo: 'copiloto',
        documento: null,
        activo: false,
        licencias: [],
      },
      {
        id: 'p1',
        nombre: 'PRUEBA Piloto',
        cargo: 'piloto',
        documento: '79.000.000',
        activo: true,
        licencias: [{ tipo: 'PCA', numero: '1234' }],
      },
    ])
    controlSimulado.fallar('tripulantes', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarTripulantesCertificables()).rejects.toThrow()
    controlSimulado.fallar('tripulante_licencias', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarTripulantesCertificables()).rejects.toThrow()
  })

  it('PDF con las horas voladas por aeronave (como piloto o copiloto) y su total', async () => {
    sembrar()
    servirLetras()
    const tripulantes = await consultarTripulantesCertificables()
    const archivo = await generarCertificacion(
      { tripulanteId: 'p1', desde: '2026-12-01', hasta: '2026-12-31', destinatario: '' },
      tripulantes,
      new Date('2026-12-05T15:00:00Z'),
    )
    expect(archivo.nombre).toBe('CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-12-01_2026-12-31.pdf')
    const pdf = await leerPdf(archivo.datos)
    expect(pdf.paginas).toBe(1)
    const texto = pdf.textos[0].join(' ')
    for (const parte of [
      'Bogotá D.C., 5 de diciembre de 2026',
      'A quien corresponda',
      'CAPT. PRUEBA PILOTO',
      '79.000.000,',
      'el Capt. PRUEBA PILOTO,',
      'PCA No. 1234,',
      'registró las siguientes horas de vuelo por aeronave entre el 1 de diciembre de 2026',
      'Aeronave Horas voladas (HH:MM)',
      'HK900 · B200 01:01',
      'HK901 · C208B 01:44',
      'Total 02:45',
      'La presente certificación se expide el 5 de diciembre de 2026.',
      'CAPT. JUAN DIRECTOR',
      'www.prueba.com.co',
    ]) {
      expect(texto.replace(/\s+/g, ' ')).toContain(parte)
    }
    expect(texto).not.toMatch(/Capitán|Copiloto|Como piloto|discriminan|vuelo\(s\)|incluye/)
    // Sin vuelos en el periodo: el texto lo dice y no hay cuadro.
    const sinHoras = await generarCertificacion(
      { tripulanteId: 'p1', desde: '2026-10-01', hasta: '2026-10-31', destinatario: '' },
      tripulantes,
      new Date('2026-12-05T15:00:00Z'),
    )
    const textoSinHoras = (await leerPdf(sinHoras.datos)).textos[0].join(' ').replace(/\s+/g, ' ')
    expect(textoSinHoras).toContain(
      'no registró horas de vuelo entre el 1 de octubre de 2026 y el 31 de octubre de 2026',
    )
    expect(textoSinHoras).not.toContain('Horas voladas')
  }, 60_000)

  it('pedida por el tripulante: el mismo PDF más «Generado a solicitud del tripulante.»', async () => {
    sembrar()
    servirLetras()
    const tripulantes = await consultarTripulantesCertificables()
    const pedido = {
      tripulanteId: 'p1',
      desde: '2026-12-01',
      hasta: '2026-12-31',
      destinatario: '',
    }
    const ahora = new Date('2026-12-05T15:00:00Z')
    const delDirector = await generarCertificacion(pedido, tripulantes, ahora)
    const delTripulante = await generarCertificacion(pedido, tripulantes, ahora, {
      solicitadaPorTripulante: true,
    })
    const textos = async (datos: Uint8Array) => (await leerPdf(datos)).textos.flat()
    const nota = 'Generado a solicitud del tripulante.'
    const director = await textos(delDirector.datos)
    const tripulante = await textos(delTripulante.datos)
    expect(delTripulante.nombre).toBe(delDirector.nombre)
    expect(director.join(' ')).not.toContain('solicitud del tripulante')
    expect(tripulante.join(' ')).toContain(nota)
    expect(tripulante.filter((t) => t !== nota).sort()).toEqual([...director].sort())
  }, 60_000)

  it('periodo inválido, sin tripulante o sin configuración: error en español', async () => {
    sembrar()
    const tripulantes = await consultarTripulantesCertificables()
    const pedido = {
      tripulanteId: 'p1',
      desde: '2026-12-31',
      hasta: '2026-12-01',
      destinatario: '',
    }
    await expect(generarCertificacion(pedido, tripulantes, new Date())).rejects.toThrow(
      'La fecha final no puede ser anterior a la inicial.',
    )
    await expect(
      generarCertificacion(
        { ...pedido, desde: '2026-12-01', tripulanteId: 'nadie' },
        tripulantes,
        new Date(),
      ),
    ).rejects.toThrow('Elige el piloto o copiloto.')
    controlSimulado.vaciar('compania')
    await expect(
      generarCertificacion({ ...pedido, desde: '2026-12-01' }, tripulantes, new Date()),
    ).rejects.toThrow('Falta la configuración de la compañía')
    controlSimulado.fallar('compania', 'select', errorPostgrest('08006', 'x'))
    await expect(
      generarCertificacion({ ...pedido, desde: '2026-12-01' }, tripulantes, new Date()),
    ).rejects.toThrow()
    controlSimulado.sembrar('compania', [compania])
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('08006', 'x'))
    await expect(
      generarCertificacion({ ...pedido, desde: '2026-12-01' }, tripulantes, new Date()),
    ).rejects.toThrow()
    controlSimulado.fallar('aeronaves', 'select', errorPostgrest('08006', 'x'))
    await expect(
      generarCertificacion({ ...pedido, desde: '2026-12-01' }, tripulantes, new Date()),
    ).rejects.toThrow()
  })
})

describe('carta de estadística', () => {
  const datos = {
    aeronaves: [{ id: 'a1', matricula: 'HK900', modelo: 'C208B', activa: true }],
    tripulantes: [{ id: 'p1', nombre: 'PRUEBA Piloto' }],
    compania: {
      nombre: 'Compañía de Prueba S.A.S.',
      direccion: '',
      web: '',
      ciudad: 'Bogotá D.C.',
      directorOperaciones: 'Capt. Juan Director',
      destinatarioEstadistica: 'Señores\nAerocivil',
    },
    vuelosParaEstadistica: [
      {
        fecha: '2026-12-04',
        aeronaveId: 'a1',
        pilotoId: 'p1',
        copilotoId: null,
        tiempoTotalMin: 104,
        tiempoVueloMin: 85,
        tiempoVisualMin: 85,
        tiempoInstrumentosMin: 0,
        tipoVuelo: 'Ferry',
      },
    ],
  } as unknown as DatosDeReportes

  it('estadística del mes con matrículas y nombres', () => {
    const e = estadisticaDeLosDatos(datos, '2026-12')
    expect(e.porAeronave.map((f) => f.nombre)).toEqual(['HK900'])
    expect(e.porTripulante.map((f) => f.nombre)).toEqual(['PRUEBA Piloto'])
  })

  it('PDF con el destinatario de Configuración (o el escrito) y los indicadores', async () => {
    servirLetras()
    const carta = await generarCartaDeEstadistica(
      '2026-12',
      datos,
      '  ',
      new Date('2026-12-05T15:00:00Z'),
    )
    expect(carta.nombre).toBe('ESTADISTICA_MENSUAL_2026-12.pdf')
    expect(carta.estadistica.vuelos).toBe(1)
    const texto = (await leerPdf(carta.datos)).textos[0].join(' ').replace(/\s+/g, ' ')
    for (const parte of [
      'Señores',
      'Aerocivil',
      'INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - DICIEMBRE 2026',
      'Vuelos realizados 1',
      'HK900',
      'Ferry',
      'PRUEBA Piloto',
    ]) {
      expect(texto).toContain(parte)
    }
    const otra = await generarCartaDeEstadistica('2026-12', datos, 'Banco X', new Date())
    expect((await leerPdf(otra.datos)).textos[0].join(' ')).toContain('Banco X')
  }, 60_000)
})
