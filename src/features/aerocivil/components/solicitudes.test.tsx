import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { NOMBRE_FICTICIO_DEL_DIRECTOR, pngDeFirmaFicticia } from '@/test/firmaFicticia'
import { controlSimulado, USUARIOS_PRUEBA, type RolPrueba } from '@/test/supabaseSimulado'
import { DocumentosFirmadosPage } from './DocumentosFirmadosPage'
import { SolicitudesCertificadoPage } from './SolicitudesCertificadoPage'
import { SolicitudesDelPiloto } from './SolicitudesDelPiloto'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// La aprobación completa (generar, registrar, archivar) se prueba en solicitudesService.test.ts.
const simulado = vi.hoisted(() => ({ aprobarSolicitud: vi.fn() }))
vi.mock('../services/solicitudesService', async (original) => ({
  ...(await original<typeof import('../services/solicitudesService')>()),
  aprobarSolicitud: simulado.aprobarSolicitud,
}))

const ESPERA = { timeout: 3000 }
const rutaDeFirma = (dueno: string) => `director/${dueno}/0b9f3f53-7a4e-4f0e-9a51-2f1f3c1d2e10.png`
const PNG = pngDeFirmaFicticia(360, 120)

function renderizar(rol: RolPrueba, pagina: ReactNode) {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>{pagina}</ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

function solicitud(cambios: Record<string, unknown> = {}) {
  return {
    id: 's1',
    tripulante_id: 't-piloto',
    desde: '2031-03-01',
    hasta: '2031-03-31',
    motivo: null,
    estado: 'pendiente',
    motivo_rechazo: null,
    created_at: '2031-04-02T15:00:00Z',
    resuelta_en: null,
    resuelta_por_nombre: null,
    documento_id: null,
    ...cambios,
  }
}

/** `dueno`: quien subió la firma (por defecto, el director de la sesión de prueba). */
function sembrarCompania(conFirma: boolean, dueno: string = USUARIOS_PRUEBA.director.id) {
  const ruta = rutaDeFirma(dueno)
  controlSimulado.sembrar('compania', [
    {
      id: 'c1',
      director_operaciones: NOMBRE_FICTICIO_DEL_DIRECTOR,
      firma_ruta: conFirma ? ruta : null,
      firma_usuario_id: conFirma ? dueno : null,
    },
  ])
  if (conFirma) controlSimulado.sembrarContenido('firmas', ruta, PNG)
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.aprobarSolicitud.mockReset()
})

describe('Mis Datos → solicitudes de certificado firmado', () => {
  it('sin solicitudes; pide una con periodo y motivo, y la ve pendiente', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [])
    renderizar('piloto', <SolicitudesDelPiloto tripulanteId="t-piloto" />)
    expect(
      await screen.findByText('Todavía no has pedido certificados firmados.', {}, ESPERA),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar certificado firmado' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Solicitar certificado firmado' })
    fireEvent.change(within(dialogo).getByLabelText('Desde'), { target: { value: '2031-03-01' } })
    fireEvent.change(within(dialogo).getByLabelText('Hasta'), { target: { value: '2031-03-31' } })
    fireEvent.change(within(dialogo).getByLabelText('Motivo (opcional)'), {
      target: { value: 'Renovación de licencia' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar solicitud' }))
    expect(
      await screen.findByText('Solicitud enviada al Director de operaciones.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('solicitudes_certificado')).toEqual([
      expect.objectContaining({
        tripulante_id: 't-piloto',
        desde: '2031-03-01',
        hasta: '2031-03-31',
        motivo: 'Renovación de licencia',
      }),
    ])
    const tabla = await screen.findByRole('table', {
      name: 'Mis solicitudes de certificado firmado',
    })
    // El estado «pendiente» lo pone la base (valor por defecto); el simulador no tiene valores por
    // defecto, así que aquí solo se comprueba que la solicitud aparece en la tabla.
    expect(within(tabla).getByText('01/03/2031 al 31/03/2031')).toBeInTheDocument()
  })

  it('periodo al revés: avisa y no guarda', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [])
    renderizar('piloto', <SolicitudesDelPiloto tripulanteId="t-piloto" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Solicitar certificado firmado' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Solicitar certificado firmado' })
    fireEvent.change(within(dialogo).getByLabelText('Desde'), { target: { value: '2031-03-31' } })
    fireEvent.change(within(dialogo).getByLabelText('Hasta'), { target: { value: '2031-03-01' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Enviar solicitud' }))
    expect(await within(dialogo).findByRole('alert')).toBeInTheDocument()
    expect(controlSimulado.filas('solicitudes_certificado')).toEqual([])
  })

  it('rechazada muestra el motivo; aprobada deja descargar el certificado firmado', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [
      solicitud({
        id: 's1',
        estado: 'rechazada',
        motivo_rechazo: 'Periodo sin vuelos',
        resuelta_en: '2031-04-03T15:00:00Z',
        resuelta_por_nombre: 'E2E-Director Ficticio',
      }),
      solicitud({
        id: 's2',
        desde: '2031-02-01',
        hasta: '2031-02-28',
        estado: 'aprobada',
        documento_id: 'd1',
        resuelta_en: '2031-04-03T16:00:00Z',
      }),
    ])
    controlSimulado.sembrar('documentos', [
      { id: 'd1', nombre: 'CERT.pdf', ruta: 'documentos/solicitadas/t-piloto/d1/CERT.pdf' },
    ])
    controlSimulado.sembrarArchivos('reportes', ['documentos/solicitadas/t-piloto/d1/CERT.pdf'])
    renderizar('piloto', <SolicitudesDelPiloto tripulanteId="t-piloto" />)
    const tabla = await screen.findByRole(
      'table',
      { name: 'Mis solicitudes de certificado firmado' },
      ESPERA,
    )
    expect(within(tabla).getByText(/Periodo sin vuelos/)).toBeInTheDocument()
    expect(
      within(tabla).getByRole('button', {
        name: 'Descargar el certificado firmado del 01/02/2031 al 28/02/2031',
      }),
    ).toBeInTheDocument()
    expect(within(tabla).getAllByRole('button', { name: /Descargar/ })).toHaveLength(1)
  })
})

describe('Dirección → Solicitudes de certificado', () => {
  function sembrarPendiente() {
    controlSimulado.sembrar('solicitudes_certificado', [solicitud()])
    controlSimulado.sembrar('tripulantes', [{ id: 't-piloto', nombre: 'Ana Piloto' }])
  }
  const NOMBRE_APROBAR = 'Aprobar la solicitud de Ana Piloto del 01/03/2031 al 31/03/2031'
  const NOMBRE_RECHAZAR = 'Rechazar la solicitud de Ana Piloto del 01/03/2031 al 31/03/2031'

  it('sin firma cargada: avisa y no deja aprobar', async () => {
    sembrarCompania(false)
    sembrarPendiente()
    renderizar('director', <SolicitudesCertificadoPage />)
    const aprobar = await screen.findByRole('button', { name: NOMBRE_APROBAR }, ESPERA)
    expect(aprobar).toBeDisabled()
    expect(screen.getByText('Para aprobar, sube tu firma en Configuración.')).toBeInTheDocument()
    expect(screen.getByText(/1 solicitud pendiente\./)).toBeInTheDocument()
  })

  it('firma cargada por otro usuario: no deja aprobar con ella, pero sí rechazar', async () => {
    sembrarCompania(true, 'u-otro-director')
    sembrarPendiente()
    renderizar('director', <SolicitudesCertificadoPage />)
    expect(
      await screen.findByText(
        'La firma cargada pertenece a otro usuario: no puedes aprobar con ella. Puedes rechazar.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: NOMBRE_APROBAR })).toBeDisabled()
    expect(screen.getByRole('button', { name: NOMBRE_RECHAZAR })).toBeEnabled()
    expect(simulado.aprobarSolicitud).not.toHaveBeenCalled()
  })

  it('rechazar exige el motivo y lo guarda', async () => {
    sembrarCompania(true)
    sembrarPendiente()
    renderizar('director', <SolicitudesCertificadoPage />)
    fireEvent.click(await screen.findByRole('button', { name: NOMBRE_RECHAZAR }, ESPERA))
    const dialogo = await screen.findByRole('dialog', { name: 'Rechazar la solicitud' })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Rechazar' }))
    await waitFor(() =>
      expect(within(dialogo).getByLabelText('Motivo del rechazo')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    )
    fireEvent.change(within(dialogo).getByLabelText('Motivo del rechazo'), {
      target: { value: 'Periodo sin vuelos' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Rechazar' }))
    expect(
      await screen.findByText('Solicitud de Ana Piloto rechazada.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('solicitudes_certificado')[0]).toMatchObject({
      estado: 'rechazada',
      motivo_rechazo: 'Periodo sin vuelos',
    })
  })

  it('aprobar pide la contraseña: incorrecta no aprueba; correcta aprueba con la firma', async () => {
    sembrarCompania(true)
    sembrarPendiente()
    simulado.aprobarSolicitud.mockResolvedValue(undefined)
    renderizar('director', <SolicitudesCertificadoPage />)
    const aprobar = await screen.findByRole('button', { name: NOMBRE_APROBAR }, ESPERA)
    await waitFor(() => expect(aprobar).toBeEnabled(), ESPERA)
    fireEvent.click(aprobar)
    const dialogo = await screen.findByRole('dialog', {
      name: 'Aprobar y firmar el certificado de Ana Piloto',
    })
    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'otra' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Contraseña incorrecta')
    expect(simulado.aprobarSolicitud).not.toHaveBeenCalled()

    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'clave-de-prueba' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    expect(
      await screen.findByText('Certificado de Ana Piloto firmado y entregado.', {}, ESPERA),
    ).toBeInTheDocument()
    const [solicitudAprobada, firma] = simulado.aprobarSolicitud.mock.calls[0]
    expect(solicitudAprobada).toMatchObject({ id: 's1', tripulanteId: 't-piloto' })
    expect(firma).toEqual({ png: PNG, ancho: 360, alto: 120 })
  })
})

describe('Dirección → Documentos firmados', () => {
  it('lista el registro, solo lectura', async () => {
    controlSimulado.sembrar('documentos_firmados', [
      {
        id: 'f1',
        tipo: 'horas_pilotos',
        formato: 'pdf',
        para_quien: 'Aerocivil',
        periodo_desde: '2031-03-01',
        periodo_hasta: '2031-03-31',
        nombre_archivo: 'HORAS_PILOTOS_2031-03.pdf',
        firmado_en: '2031-04-03T15:00:00Z',
        firmado_por_nombre: 'E2E-Director Ficticio',
        solicitud_id: null,
      },
    ])
    renderizar('director', <DocumentosFirmadosPage />)
    const tabla = await screen.findByRole('table', {}, ESPERA)
    expect(within(tabla).getByText('HORAS_PILOTOS_2031-03.pdf')).toBeInTheDocument()
    expect(within(tabla).getByText('Aerocivil')).toBeInTheDocument()
    expect(within(tabla).getByText('E2E-Director Ficticio')).toBeInTheDocument()
    expect(within(tabla).queryByRole('button')).not.toBeInTheDocument()
  })
})
