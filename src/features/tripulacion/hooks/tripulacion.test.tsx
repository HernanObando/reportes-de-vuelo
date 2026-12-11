import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  controlSimulado,
  errorPostgrest,
  errorStorage,
  supabaseSimulado,
} from '@/test/supabaseSimulado'
import { TAMANO_MAXIMO_ARCHIVO_BYTES } from '@/shared/utils/archivos'
import { BUCKET_CERTIFICADOS, type DatosCertificado, type Tripulante } from '../types'
import {
  useActualizarTripulante,
  useCrearTripulante,
  useEliminarAdjunto,
  useEliminarTripulante,
  useGuardarCertificado,
  useGuardarLicencia,
  useSubirAdjunto,
  useUrlDeAdjunto,
} from './useMutacionesTripulacion'
import {
  useAlertasDeVencimiento,
  useTripulante,
  useTripulantes,
  useUsuarioVinculado,
} from './useTripulantes'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function crearEnvoltorio() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return function Envoltorio({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
  }
}

function renderizar<T>(hook: () => T) {
  return renderHook(hook, { wrapper: crearEnvoltorio() })
}

/** Ana (piloto) con 2 médicos, 1 licencia y 1 adjunto; Beto (copiloto, inactivo). */
function sembrarDatos() {
  controlSimulado.sembrar('tripulantes', [
    {
      id: 't-ana',
      nombre: 'Ana Rojas',
      cargo: 'piloto',
      documento_identidad: '123',
      fecha_vinculacion: '2020-01-15',
      activo: true,
    },
    {
      id: 't-beto',
      nombre: 'Beto Díaz',
      cargo: 'copiloto',
      documento_identidad: null,
      fecha_vinculacion: null,
      activo: false,
    },
  ])
  controlSimulado.sembrar('tripulante_licencias', [
    { id: 'l-1', tripulante_id: 't-ana', tipo: 'PCA', numero: '9876' },
  ])
  controlSimulado.sembrar('tripulante_certificados', [
    {
      id: 'c-viejo',
      tripulante_id: 't-ana',
      tipo: 'medico',
      fecha: '2024-01-10',
      vigencia_meses: 12,
    },
    {
      id: 'c-nuevo',
      tripulante_id: 't-ana',
      tipo: 'medico',
      fecha: '2025-01-10',
      vigencia_meses: 12,
    },
    {
      id: 'c-crm',
      tripulante_id: 't-beto',
      tipo: 'crm',
      fecha: '2020-01-01',
      vigencia_meses: null,
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'a-1',
      bucket: BUCKET_CERTIFICADOS,
      certificado_id: 'c-nuevo',
      vuelo_id: null,
      ruta: 'c-nuevo/uuid-medico.pdf',
      nombre_archivo: 'médico.pdf',
      tipo_mime: 'application/pdf',
      tamano_bytes: 2048,
    },
    {
      id: 'a-vuelo',
      bucket: 'vuelos-adjuntos',
      certificado_id: null,
      vuelo_id: 'v-1',
      ruta: 'v-1/foto.jpg',
      nombre_archivo: 'foto.jpg',
      tipo_mime: 'image/jpeg',
      tamano_bytes: 10,
    },
  ])
  controlSimulado.sembrarArchivos(BUCKET_CERTIFICADOS, ['c-nuevo/uuid-medico.pdf'])
}

beforeEach(() => controlSimulado.reiniciar())

describe('useTripulantes', () => {
  it('une tripulantes, licencias, certificados (más reciente primero) y adjuntos del bucket', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useTripulantes())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const ana = result.current.data!.find((t) => t.id === 't-ana')!
    expect(ana).toMatchObject({
      nombre: 'Ana Rojas',
      cargo: 'piloto',
      documentoIdentidad: '123',
      fechaVinculacion: '2020-01-15',
      activo: true,
      licencias: [{ id: 'l-1', tipo: 'PCA', numero: '9876' }],
    })
    expect(ana.certificados.map((c) => c.id)).toEqual(['c-nuevo', 'c-viejo'])
    expect(ana.certificados[0].adjuntos).toEqual([
      {
        id: 'a-1',
        certificadoId: 'c-nuevo',
        ruta: 'c-nuevo/uuid-medico.pdf',
        nombreArchivo: 'médico.pdf',
        tipoMime: 'application/pdf',
        tamanoBytes: 2048,
      },
    ])
    // Solo pide los adjuntos del bucket de certificados.
    expect(supabaseSimulado.from).toHaveBeenCalledWith('adjuntos')
  })

  it('useTripulante devuelve uno de la lista o null si no existe', async () => {
    sembrarDatos()
    const { result } = renderizar(() => ({
      beto: useTripulante('t-beto'),
      nadie: useTripulante('t-nadie'),
    }))
    await waitFor(() => expect(result.current.beto.isSuccess).toBe(true))
    expect(result.current.beto.data?.nombre).toBe('Beto Díaz')
    expect(result.current.nadie.data).toBeNull()
  })

  it('sin permiso: mensaje en español', async () => {
    controlSimulado.fallar('tripulantes', 'select', errorPostgrest('42501'))
    const { result } = renderizar(() => useTripulantes())
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('No tienes permiso para ver la tripulación.')
  })

  it('sin conexión: mensaje en español', async () => {
    controlSimulado.fallar(
      'tripulante_certificados',
      'select',
      errorPostgrest('', 'TypeError: Failed to fetch'),
    )
    const { result } = renderizar(() => useTripulantes())
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toMatch(/No hay conexión con el servidor/)
  })
})

describe('useAlertasDeVencimiento', () => {
  it('usa src/domain y omite a los tripulantes inactivos', () => {
    const base: Omit<Tripulante, 'id' | 'nombre' | 'activo'> = {
      cargo: 'piloto',
      documentoIdentidad: null,
      fechaVinculacion: null,
      licencias: [],
      certificados: [
        {
          id: 'c',
          tripulanteId: 'x',
          tipo: 'crm',
          fecha: '2020-01-01',
          vigenciaMeses: null,
          adjuntos: [],
          archivados: [],
        },
      ],
    }
    const tripulantes: Tripulante[] = [
      { ...base, id: 't-1', nombre: 'Activo', activo: true },
      { ...base, id: 't-2', nombre: 'Inactivo', activo: false },
    ]
    const { result } = renderHook(() => useAlertasDeVencimiento(tripulantes, '2026-12-03'))
    expect(result.current).toHaveLength(1)
    expect(result.current[0]).toMatchObject({
      tripulanteId: 't-1',
      etiqueta: 'Curso CRM',
      vence: '2022-01-01',
      estado: 'rojo',
      motivo: 'vencido',
    })
  })
})

describe('useUsuarioVinculado', () => {
  it('devuelve el perfil vinculado o null', async () => {
    controlSimulado.registrar('piloto', { tripulante_id: 't-ana' })
    const { result } = renderizar(() => ({
      ana: useUsuarioVinculado('t-ana'),
      beto: useUsuarioVinculado('t-beto'),
    }))
    await waitFor(() => expect(result.current.ana.isSuccess).toBe(true))
    await waitFor(() => expect(result.current.beto.isSuccess).toBe(true))
    expect(result.current.ana.data).toEqual({
      id: 'u-piloto',
      nombre: 'Prueba Piloto',
      rol: 'piloto',
      activo: true,
    })
    expect(result.current.beto.data).toBeNull()
  })
})

describe('Mutaciones del tripulante', () => {
  it('crear: limpia los datos, devuelve el id y recarga la lista (invalidación)', async () => {
    const { result } = renderizar(() => ({ lista: useTripulantes(), crear: useCrearTripulante() }))
    await waitFor(() => expect(result.current.lista.isSuccess).toBe(true))
    expect(result.current.lista.data).toEqual([])

    let id = ''
    await act(async () => {
      id = await result.current.crear.mutateAsync({
        nombre: '  Carla Gómez ',
        cargo: 'operador',
        documentoIdentidad: '  ',
        fechaVinculacion: '',
        activo: true,
      })
    })
    expect(controlSimulado.filas('tripulantes')).toEqual([
      expect.objectContaining({
        id,
        nombre: 'Carla Gómez',
        cargo: 'operador',
        documento_identidad: null,
        fecha_vinculacion: null,
        activo: true,
      }),
    ])
    await waitFor(() => expect(result.current.lista.data).toHaveLength(1))
  })

  it('actualizar uno que RLS oculta (0 filas): error en vez de éxito silencioso', async () => {
    const { result } = renderizar(() => useActualizarTripulante())
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          id: 't-nadie',
          datos: {
            nombre: 'X',
            cargo: 'piloto',
            documentoIdentidad: null,
            fechaVinculacion: null,
            activo: true,
          },
        }),
      ).rejects.toThrow(
        'No se guardó: el tripulante no existe o no tienes permiso para modificarlo.',
      )
    })
  })

  it('eliminar: borra en cascada y borra sus archivos de Storage', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useEliminarTripulante())
    let resultado
    await act(async () => {
      resultado = await result.current.mutateAsync('t-ana')
    })
    expect(resultado).toEqual({ archivosSinBorrar: 0 })
    expect(controlSimulado.filas('tripulantes').map((t) => t.id)).toEqual(['t-beto'])
    expect(controlSimulado.filas('tripulante_licencias')).toEqual([])
    expect(controlSimulado.filas('tripulante_certificados').map((c) => c.id)).toEqual(['c-crm'])
    expect(controlSimulado.filas('adjuntos').map((a) => a.id)).toEqual(['a-vuelo'])
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual([])
  })

  it('eliminar con vuelos o usuario vinculado (23503): sugiere desactivarlo', async () => {
    sembrarDatos()
    controlSimulado.fallar('tripulantes', 'delete', errorPostgrest('23503'))
    const { result } = renderizar(() => useEliminarTripulante())
    await act(async () => {
      await expect(result.current.mutateAsync('t-ana')).rejects.toThrow(
        /tiene vuelos registrados o un usuario vinculado\. Puedes desactivarlo/,
      )
    })
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual(['c-nuevo/uuid-medico.pdf'])
  })

  it('eliminar: si Storage falla, informa los archivos que quedaron', async () => {
    sembrarDatos()
    controlSimulado.fallarStorage(BUCKET_CERTIFICADOS, 'remove', errorStorage(500))
    const { result } = renderizar(() => useEliminarTripulante())
    let resultado
    await act(async () => {
      resultado = await result.current.mutateAsync('t-ana')
    })
    expect(resultado).toEqual({ archivosSinBorrar: 1 })
  })
})

describe('Licencias y certificados', () => {
  it('licencia: crea y luego edita la misma fila', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useGuardarLicencia())
    await act(async () => {
      await result.current.mutateAsync({
        tripulanteId: 't-beto',
        datos: { tipo: ' PCA ', numero: null },
      })
    })
    const nueva = controlSimulado
      .filas('tripulante_licencias')
      .find((l) => l.tripulante_id === 't-beto')!
    expect(nueva).toMatchObject({ tipo: 'PCA', numero: null })
    await act(async () => {
      await result.current.mutateAsync({
        tripulanteId: 't-beto',
        id: nueva.id as string,
        datos: { tipo: 'PCA', numero: '555' },
      })
    })
    expect(
      controlSimulado.filas('tripulante_licencias').find((l) => l.id === nueva.id),
    ).toMatchObject({
      numero: '555',
    })
  })

  it('certificado: solo guarda los campos que admite su tipo (CHECK de la tabla)', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useGuardarCertificado())
    const comun: Omit<DatosCertificado, 'tipo'> = {
      fecha: '2026-06-01',
      vigenciaMeses: 12,
      equipo: 'B200',
      posicion: 'Piloto',
      nombreCurso: 'Primeros auxilios',
    }
    for (const tipo of ['crm', 'chequeo_vuelo', 'otro_curso'] as const) {
      await act(async () => {
        await result.current.mutateAsync({ tripulanteId: 't-beto', datos: { ...comun, tipo } })
      })
    }
    const filas = controlSimulado
      .filas('tripulante_certificados')
      .filter((c) => c.tripulante_id === 't-beto' && c.fecha === '2026-06-01')
    expect(filas).toEqual([
      expect.objectContaining({
        tipo: 'crm',
        vigencia_meses: null,
        equipo: null,
        posicion: null,
        nombre_curso: null,
      }),
      expect.objectContaining({
        tipo: 'chequeo_vuelo',
        vigencia_meses: 12,
        equipo: 'B200',
        posicion: 'Piloto',
        nombre_curso: null,
      }),
      expect.objectContaining({
        tipo: 'otro_curso',
        vigencia_meses: 12,
        equipo: null,
        posicion: null,
        nombre_curso: 'Primeros auxilios',
      }),
    ])
  })
})

describe('Adjuntos', () => {
  const pdf = () => new File(['%PDF-1.4'], 'Certificado médico.pdf', { type: 'application/pdf' })

  it('subir: archivo en <certificado_id>/<uuid>-<nombre seguro> y fila en adjuntos', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await result.current.mutateAsync({ certificadoId: 'c-viejo', archivo: pdf() })
    })
    const fila = controlSimulado.filas('adjuntos').find((a) => a.certificado_id === 'c-viejo')!
    expect(fila).toMatchObject({
      bucket: BUCKET_CERTIFICADOS,
      nombre_archivo: 'Certificado médico.pdf',
      tipo_mime: 'application/pdf',
      tamano_bytes: 8,
    })
    expect(fila.ruta).toMatch(/^c-viejo\/[0-9a-f-]{36}-Certificado-medico\.pdf$/)
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toContain(fila.ruta)
  })

  it.each([
    ['notas.txt', 'text/plain'],
    ['foto.gif', 'image/gif'],
    ['foto.heic', 'image/heic'],
  ])('subir: rechaza %s (%s) sin tocar Storage', async (nombre, type) => {
    const { result } = renderizar(() => useSubirAdjunto())
    const archivo = new File(['hola'], nombre, { type })
    await act(async () => {
      await expect(
        result.current.mutateAsync({ certificadoId: 'c-viejo', archivo }),
      ).rejects.toThrow('Solo se aceptan archivos PDF, JPG o PNG.')
    })
    expect(supabaseSimulado.storage.from).not.toHaveBeenCalled()
  })

  it.each([
    ['foto.jpg', 'image/jpeg'],
    ['foto.png', 'image/png'],
  ])('subir: acepta %s (%s)', async (nombre, type) => {
    sembrarDatos()
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await result.current.mutateAsync({
        certificadoId: 'c-viejo',
        archivo: new File(['x'], nombre, { type }),
      })
    })
    expect(controlSimulado.filas('adjuntos')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ nombre_archivo: nombre, tipo_mime: type }),
      ]),
    )
  })

  it('subir: rechaza más de 10 MB sin tocar Storage; 10 MB exactos se aceptan', async () => {
    sembrarDatos()
    const conTamano = (bytes: number) => {
      const archivo = pdf()
      Object.defineProperty(archivo, 'size', { value: bytes })
      return archivo
    }
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          certificadoId: 'c-viejo',
          archivo: conTamano(TAMANO_MAXIMO_ARCHIVO_BYTES + 1),
        }),
      ).rejects.toThrow('El archivo supera el límite de 10 MB.')
    })
    expect(supabaseSimulado.storage.from).not.toHaveBeenCalled()

    await act(async () => {
      await result.current.mutateAsync({
        certificadoId: 'c-viejo',
        archivo: conTamano(TAMANO_MAXIMO_ARCHIVO_BYTES),
      })
    })
    expect(
      controlSimulado.filas('adjuntos').find((a) => a.certificado_id === 'c-viejo'),
    ).toMatchObject({ tamano_bytes: 10 * 1024 * 1024 })
  })

  it.each([
    ['HTTP 413', errorStorage(413)],
    ['HTTP 400 con statusCode "413"', errorStorage(400, 'The object exceeded', '413')],
  ])('subir: si el bucket rechaza el tamaño (%s), muestra el límite', async (_, error) => {
    sembrarDatos()
    controlSimulado.fallarStorage(BUCKET_CERTIFICADOS, 'upload', error)
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({ certificadoId: 'c-viejo', archivo: pdf() }),
      ).rejects.toThrow('El archivo supera el límite de 10 MB.')
    })
  })

  it('subir: si el bucket rechaza el tipo (statusCode "415"), muestra los tipos permitidos', async () => {
    sembrarDatos()
    controlSimulado.fallarStorage(
      BUCKET_CERTIFICADOS,
      'upload',
      errorStorage(400, 'mime type application/pdf is not supported', '415'),
    )
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({ certificadoId: 'c-viejo', archivo: pdf() }),
      ).rejects.toThrow('Solo se aceptan archivos PDF, JPG o PNG.')
    })
  })

  it('subir: si la fila falla, borra el archivo recién subido', async () => {
    sembrarDatos()
    controlSimulado.fallar('adjuntos', 'insert', errorPostgrest('42501'))
    const { result } = renderizar(() => useSubirAdjunto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({ certificadoId: 'c-viejo', archivo: pdf() }),
      ).rejects.toThrow('No tienes permiso para adjuntar archivos.')
    })
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual(['c-nuevo/uuid-medico.pdf'])
  })

  it('quitar: borra la fila y el archivo', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useEliminarAdjunto())
    await act(async () => {
      await result.current.mutateAsync({ id: 'a-1', ruta: 'c-nuevo/uuid-medico.pdf' })
    })
    expect(controlSimulado.filas('adjuntos').map((a) => a.id)).toEqual(['a-vuelo'])
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual([])
  })

  it('URL firmada de 60 s para ver, y con nombre para descargar', async () => {
    sembrarDatos()
    const { result } = renderizar(() => useUrlDeAdjunto())
    let ver = ''
    let descargar = ''
    await act(async () => {
      ver = await result.current.mutateAsync({ ruta: 'c-nuevo/uuid-medico.pdf' })
      descargar = await result.current.mutateAsync({
        ruta: 'c-nuevo/uuid-medico.pdf',
        nombreDescarga: 'médico.pdf',
      })
    })
    expect(ver).toContain('expira=60')
    expect(ver).not.toContain('download')
    expect(descargar).toContain('download=médico.pdf')
  })

  it('URL de un archivo que ya no existe: mensaje claro', async () => {
    const { result } = renderizar(() => useUrlDeAdjunto())
    await act(async () => {
      await expect(result.current.mutateAsync({ ruta: 'c-x/no.pdf' })).rejects.toThrow(
        'El archivo ya no existe.',
      )
    })
  })
})
