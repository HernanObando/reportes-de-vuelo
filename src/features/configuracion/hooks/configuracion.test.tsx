import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { DATOS_COMPANIA_INICIALES, type DatosCompania } from '../types'
import { useCompania, useGuardarCompania } from './useCompania'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function renderizar<T>(hook: () => T) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
    ),
  })
}

const FILA_COMPANIA = {
  id: 'cia',
  unica: true,
  nombre: 'Aerolínea de Prueba S.A.S.',
  direccion: 'Calle 26 # 100-50',
  web: 'www.ejemplo.co',
  ciudad: 'Bogotá D.C.',
  director_operaciones: 'Juan Pérez',
  destinatario_estadistica: 'Aerocivil',
  codigo_control_vuelos: '4_XCL_AVI_BOG_COL_018',
  revision_control_vuelos: 'Rev. 1',
  fecha_revision_control_vuelos: 'Mayo de 2026',
  codigo_horas: '4_XCL_AVI_COL_BOG_012',
  revision_horas: 'Rev. Original',
  fecha_revision_horas: 'Abril de 2025',
  codigo_programacion: '4_XCL_AVI_COL_BOG_011',
  revision_programacion: 'Rev. Original',
  fecha_revision_programacion: 'Abril de 2025',
}

const datos = (cambios: Partial<DatosCompania> = {}): DatosCompania => ({
  ...DATOS_COMPANIA_INICIALES,
  nombre: 'Aerolínea de Prueba S.A.S.',
  ...cambios,
})

beforeEach(() => controlSimulado.reiniciar())

describe('useCompania', () => {
  it('null si todavía no hay datos guardados', async () => {
    const { result } = renderizar(() => useCompania())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('convierte la fila a los datos del módulo', async () => {
    controlSimulado.sembrar('compania', [FILA_COMPANIA])
    const { result } = renderizar(() => useCompania())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({
      id: 'cia',
      nombre: 'Aerolínea de Prueba S.A.S.',
      direccion: 'Calle 26 # 100-50',
      web: 'www.ejemplo.co',
      ciudad: 'Bogotá D.C.',
      directorOperaciones: 'Juan Pérez',
      destinatarioEstadistica: 'Aerocivil',
      codigoControlVuelos: '4_XCL_AVI_BOG_COL_018',
      revisionControlVuelos: 'Rev. 1',
      fechaRevisionControlVuelos: 'Mayo de 2026',
      codigoHoras: '4_XCL_AVI_COL_BOG_012',
      revisionHoras: 'Rev. Original',
      fechaRevisionHoras: 'Abril de 2025',
      codigoProgramacion: '4_XCL_AVI_COL_BOG_011',
      revisionProgramacion: 'Rev. Original',
      fechaRevisionProgramacion: 'Abril de 2025',
      firmaRuta: null,
      firmaUsuarioId: null,
      firmaActualizadaEn: null,
    })
  })

  it('error al leer → mensaje en español', async () => {
    controlSimulado.fallar('compania', 'select', errorPostgrest('42501'))
    const { result } = renderizar(() => useCompania())
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('No tienes permiso para hacer esta acción.')
  })
})

describe('useGuardarCompania', () => {
  it('sin id crea la fila: recorta espacios y deja null los opcionales vacíos', async () => {
    const { result } = renderizar(() => useGuardarCompania())
    await act(() =>
      result.current.mutateAsync({
        id: null,
        datos: datos({
          nombre: '  Aerolínea  ',
          web: '  ',
          ciudad: ' Medellín ',
          codigoHoras: ' COD-H ',
        }),
      }),
    )
    expect(controlSimulado.filas('compania')).toEqual([
      expect.objectContaining({
        nombre: 'Aerolínea',
        direccion: null,
        web: null,
        ciudad: 'Medellín',
        destinatario_estadistica: 'Unidad Administrativa Especial de Aeronáutica Civil',
        codigo_horas: 'COD-H',
        codigo_control_vuelos: '4_XCL_AVI_BOG_COL_018',
        fecha_revision_programacion: 'Abril de 2025',
      }),
    ])
  })

  it('con id actualiza la misma fila', async () => {
    controlSimulado.sembrar('compania', [FILA_COMPANIA])
    const { result } = renderizar(() => useGuardarCompania())
    await act(() =>
      result.current.mutateAsync({ id: 'cia', datos: datos({ revisionHoras: 'Rev. 2' }) }),
    )
    expect(controlSimulado.filas('compania')).toEqual([
      expect.objectContaining({ id: 'cia', revision_horas: 'Rev. 2' }),
    ])
  })

  it('actualizar sin filas afectadas (no admin: RLS) avisa que no se guardó', async () => {
    const { result } = renderizar(() => useGuardarCompania())
    await act(async () => {
      await expect(result.current.mutateAsync({ id: 'cia', datos: datos() })).rejects.toThrow(
        'No se guardó. Solo el administrador puede cambiar los datos de la compañía.',
      )
    })
  })

  it.each([
    ['42501', 'Solo el administrador puede cambiar los datos de la compañía.'],
    [
      '23505',
      'Los datos de la compañía ya estaban guardados. Recarga la página e inténtalo de nuevo.',
    ],
  ])('crear con error %s → %s', async (codigo, mensaje) => {
    controlSimulado.fallar('compania', 'insert', errorPostgrest(codigo))
    const { result } = renderizar(() => useGuardarCompania())
    await act(async () => {
      await expect(result.current.mutateAsync({ id: null, datos: datos() })).rejects.toThrow(
        mensaje,
      )
    })
  })
})
