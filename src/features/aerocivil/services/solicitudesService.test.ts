import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import {
  aprobarSolicitud,
  consultarMisSolicitudes,
  consultarSolicitudes,
  crearSolicitud,
  rechazarSolicitud,
} from './solicitudesService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// La certificación con firma se prueba en cartasService y src/lib/pdf; aquí se simula.
const simulado = vi.hoisted(() => ({ generarCertificacion: vi.fn() }))
vi.mock('./cartasService', async (original) => ({
  ...(await original<typeof import('./cartasService')>()),
  generarCertificacion: simulado.generarCertificacion,
}))

const FIRMA = { png: new Uint8Array([137, 80, 78, 71]), ancho: 360, alto: 120 }

function filaSolicitud(cambios: Record<string, unknown> = {}) {
  return {
    id: 's1',
    tripulante_id: 't-ana',
    desde: '2031-03-01',
    hasta: '2031-03-31',
    motivo: null,
    estado: 'pendiente',
    motivo_rechazo: null,
    created_at: '2031-04-02T10:00:00Z',
    resuelta_en: null,
    resuelta_por_nombre: null,
    documento_id: null,
    ...cambios,
  }
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarCertificacion.mockReset()
})

describe('crearSolicitud', () => {
  it('valida el periodo antes de guardar', async () => {
    await expect(
      crearSolicitud('t-ana', { desde: '2031-03-31', hasta: '2031-03-01' }),
    ).rejects.toThrow()
    expect(controlSimulado.filas('solicitudes_certificado')).toEqual([])
  })

  it('guarda la solicitud pendiente con el motivo recortado (o null)', async () => {
    await crearSolicitud('t-ana', { desde: '2031-03-01', hasta: '2031-03-31', motivo: '  Banco ' })
    await crearSolicitud('t-ana', { desde: '2031-02-01', hasta: '2031-02-28', motivo: '   ' })
    expect(controlSimulado.filas('solicitudes_certificado')).toEqual([
      expect.objectContaining({ tripulante_id: 't-ana', desde: '2031-03-01', motivo: 'Banco' }),
      expect.objectContaining({ desde: '2031-02-01', motivo: null }),
    ])
  })

  it('sin permiso → mensaje claro', async () => {
    controlSimulado.fallar('solicitudes_certificado', 'insert', errorPostgrest('42501'))
    await expect(
      crearSolicitud('t-ana', { desde: '2031-03-01', hasta: '2031-03-31' }),
    ).rejects.toThrow('No tienes permiso para pedir un certificado firmado.')
  })
})

describe('consultas', () => {
  it('mis solicitudes: solo las del tripulante, con el certificado aprobado', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [
      filaSolicitud({
        id: 's1',
        estado: 'aprobada',
        documento_id: 'd1',
        resuelta_en: '2031-04-03T10:00:00Z',
        resuelta_por_nombre: 'Director',
      }),
      filaSolicitud({ id: 's2', tripulante_id: 't-otro' }),
    ])
    controlSimulado.sembrar('documentos', [
      { id: 'd1', nombre: 'CERT.pdf', ruta: 'documentos/solicitadas/t-ana/d1/CERT.pdf' },
    ])
    expect(await consultarMisSolicitudes('t-ana')).toEqual([
      {
        id: 's1',
        tripulanteId: 't-ana',
        tripulante: '',
        desde: '2031-03-01',
        hasta: '2031-03-31',
        motivo: null,
        estado: 'aprobada',
        motivoRechazo: null,
        creadaEn: '2031-04-02T10:00:00Z',
        resueltaEn: '2031-04-03T10:00:00Z',
        resueltaPor: 'Director',
        documento: { nombre: 'CERT.pdf', ruta: 'documentos/solicitadas/t-ana/d1/CERT.pdf' },
      },
    ])
  })

  it('todas (director): con el nombre del tripulante', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [filaSolicitud()])
    controlSimulado.sembrar('tripulantes', [{ id: 't-ana', nombre: 'Ana Piloto' }])
    const [s] = await consultarSolicitudes()
    expect([s.tripulante, s.estado, s.documento]).toEqual(['Ana Piloto', 'pendiente', null])
  })

  it('error de la base → se propaga', async () => {
    controlSimulado.fallar('solicitudes_certificado', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarSolicitudes()).rejects.toThrow()
  })
})

describe('rechazarSolicitud', () => {
  it('exige el motivo', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [filaSolicitud()])
    await expect(rechazarSolicitud('s1', '  ')).rejects.toThrow()
    expect(controlSimulado.filas('solicitudes_certificado')[0]).toMatchObject({
      estado: 'pendiente',
    })
  })

  it('rechaza con el motivo; si ya estaba resuelta, lo dice', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [filaSolicitud()])
    await rechazarSolicitud('s1', ' Periodo sin vuelos ')
    expect(controlSimulado.filas('solicitudes_certificado')[0]).toMatchObject({
      estado: 'rechazada',
      motivo_rechazo: 'Periodo sin vuelos',
    })
    await expect(rechazarSolicitud('s1', 'Otra vez')).rejects.toThrow(
      'La solicitud ya fue resuelta o no existe. Recarga la lista.',
    )
  })
})

describe('aprobarSolicitud', () => {
  function sembrarTripulante() {
    controlSimulado.sembrar('tripulantes', [
      {
        id: 't-ana',
        nombre: 'Ana Piloto',
        cargo: 'piloto',
        documento_identidad: '1',
        activo: true,
      },
    ])
    controlSimulado.sembrar('tripulante_licencias', [])
  }

  it('genera con la firma, registra, guarda como certificado del piloto y marca aprobada', async () => {
    sembrarTripulante()
    controlSimulado.sembrar('solicitudes_certificado', [filaSolicitud()])
    simulado.generarCertificacion.mockResolvedValue({
      nombre: 'CERTIFICACION_ANA.pdf',
      datos: new Uint8Array([1, 2]),
    })
    await aprobarSolicitud(
      { id: 's1', tripulanteId: 't-ana', desde: '2031-03-01', hasta: '2031-03-31' },
      FIRMA,
      new Date('2031-04-03T15:00:00Z'),
    )
    const [pedido, , , opciones] = simulado.generarCertificacion.mock.calls[0]
    expect(pedido).toMatchObject({ tripulanteId: 't-ana', desde: '2031-03-01' })
    expect(opciones).toEqual({ firma: FIRMA })
    expect(controlSimulado.filas('documentos_firmados')).toEqual([
      expect.objectContaining({
        tipo: 'certificacion_horas',
        formato: 'pdf',
        para_quien: 'Ana Piloto',
        tripulante_id: 't-ana',
        solicitud_id: 's1',
        nombre_archivo: 'CERTIFICACION_ANA.pdf',
      }),
    ])
    const [documento] = controlSimulado.filas('documentos')
    expect(documento).toMatchObject({
      tripulante_solicitante_id: 't-ana',
      fecha: '2031-04-03',
      nombre: 'CERTIFICACION_ANA.pdf',
    })
    expect(String(documento.ruta)).toMatch(/^documentos\/solicitadas\/t-ana\//)
    expect(controlSimulado.filas('solicitudes_certificado')[0]).toMatchObject({
      estado: 'aprobada',
      documento_id: documento.id,
    })
  })

  it('si el tripulante ya no está, no genera nada', async () => {
    controlSimulado.sembrar('tripulantes', [])
    controlSimulado.sembrar('tripulante_licencias', [])
    await expect(
      aprobarSolicitud(
        { id: 's1', tripulanteId: 't-ana', desde: '2031-03-01', hasta: '2031-03-31' },
        FIRMA,
        new Date(),
      ),
    ).rejects.toThrow('El tripulante de la solicitud ya no está en la lista.')
    expect(simulado.generarCertificacion).not.toHaveBeenCalled()
  })

  it('si la base rechaza el registro, no guarda el certificado ni aprueba', async () => {
    sembrarTripulante()
    controlSimulado.sembrar('solicitudes_certificado', [filaSolicitud()])
    simulado.generarCertificacion.mockResolvedValue({ nombre: 'C.pdf', datos: new Uint8Array() })
    controlSimulado.fallar('documentos_firmados', 'insert', errorPostgrest('42501'))
    await expect(
      aprobarSolicitud(
        { id: 's1', tripulanteId: 't-ana', desde: '2031-03-01', hasta: '2031-03-31' },
        FIRMA,
        new Date(),
      ),
    ).rejects.toThrow()
    expect(controlSimulado.filas('documentos')).toEqual([])
    expect(controlSimulado.filas('solicitudes_certificado')[0]).toMatchObject({
      estado: 'pendiente',
    })
  })
})
