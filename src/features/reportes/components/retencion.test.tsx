import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { primerDiaDelMesSiguiente } from '@/domain/retencion'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  errorStorage,
  supabaseSimulado,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { AlertasDeRetencion } from './AlertasDeRetencion'

const simulado = vi.hoisted(() => ({ descargarArchivo: vi.fn() }))

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

const MB = 1024 * 1024
const ALERTA = 'Documentos de marzo de 2020 cumplieron 12 meses: 2 archivos, 1,5 MB'

function renderizar(rol: RolPrueba = 'admin') {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>
          <AlertasDeRetencion />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

let archivado: boolean

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.descargarArchivo.mockReset()
  archivado = false
  controlSimulado.sembrar('aeronaves', [{ id: 'av-900', matricula: 'HK900' }])
  controlSimulado.sembrar('tripulantes_directorio', [{ id: 't-ana', nombre: 'Ana Rojas' }])
  controlSimulado.sembrar('vuelos', [
    {
      id: 'v1',
      fecha: '2020-03-14',
      aeronave_id: 'av-900',
      piloto_id: 't-ana',
      copiloto_id: null,
      origen: 'SKAR',
      destino: 'SKBO',
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    { id: 'a1', vuelo_id: 'v1', bucket: 'vuelos-adjuntos', ruta: 'r/a1', nombre_archivo: 'a1.pdf' },
    { id: 'a2', vuelo_id: 'v1', bucket: 'vuelos-adjuntos', ruta: 'r/a2', nombre_archivo: 'a2.pdf' },
  ])
  controlSimulado.sembrarArchivos('vuelos-adjuntos', ['r/a1', 'r/a2'])
  const fila = (id: string, tamano: number) => ({
    adjunto_id: id,
    bucket: 'vuelos-adjuntos',
    ruta: `r/${id}`,
    nombre_archivo: `${id}.pdf`,
    tamano_bytes: tamano,
    vuelo_id: 'v1',
    servicio_id: null,
    certificado_id: null,
    fecha: '2020-03-14',
  })
  controlSimulado.definirFuncion('documentos_archivables', () =>
    archivado ? [] : [fila('a1', MB), fila('a2', MB / 2)],
  )
  controlSimulado.definirFuncion('archivar_documentos', () => {
    archivado = true
    return [
      { bucket: 'vuelos-adjuntos', ruta: 'r/a1' },
      { bucket: 'vuelos-adjuntos', ruta: 'r/a2' },
    ]
  })
})

const paquete = () =>
  controlSimulado.sembrar('paquetes_de_documentos', [
    {
      id: 'p-1',
      mes: '2020-03',
      nombre_archivo: 'documentos-2020-03.zip',
      adjunto_ids: ['a1', 'a2'],
      created_at: '2026-12-10T15:00:00Z',
      created_by: 'u-admin',
      aplicado_en: null,
    },
  ])

const boton = (nombre: string) => screen.getByRole('button', { name: nombre })

it('el piloto no ve la alerta ni se consulta nada', async () => {
  renderizar('piloto')
  await waitFor(() => expect(supabaseSimulado.auth.getSession).toHaveBeenCalled())
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByText(/cumplieron 12 meses/)).not.toBeInTheDocument()
  expect(supabaseSimulado.rpc).not.toHaveBeenCalled()
})

it('el admin ve el mes con sus archivos y «Eliminar» espera la copia', async () => {
  renderizar()
  expect(await screen.findByText(ALERTA)).toBeInTheDocument()
  expect(boton('Descargar copia')).toBeEnabled()
  expect(boton('Eliminar de la app')).toBeDisabled()
  expect(boton('Mantener por ahora')).toBeEnabled()
})

it('el director de operaciones ve la alerta y puede descargar, eliminar y aplazar', async () => {
  controlSimulado.sembrar('paquetes_de_documentos', [
    {
      id: 'p-dir',
      mes: '2020-03',
      nombre_archivo: 'documentos-2020-03.zip',
      adjunto_ids: ['a1', 'a2'],
      created_at: '2026-12-10T15:00:00Z',
      created_by: 'u-director',
      aplicado_en: null,
    },
  ])
  renderizar('director')
  expect(await screen.findByText(ALERTA)).toBeInTheDocument()
  expect(boton('Descargar copia')).toBeEnabled()
  expect(boton('Mantener por ahora')).toBeEnabled()
  expect(boton('Eliminar de la app')).toBeEnabled()
  fireEvent.click(boton('Eliminar de la app'))
  const dialogo = await screen.findByRole('dialog')
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar de la app' }))
  expect(
    await screen.findByText('Se eliminaron 2 documento(s) de marzo de 2020 de la app.'),
  ).toBeInTheDocument()
  expect(supabaseSimulado.rpc).toHaveBeenCalledWith('archivar_documentos', { p_paquete: 'p-dir' })
})

it('si la copia la descargó otra persona, dice quién y solo esa persona puede eliminar', async () => {
  controlSimulado.registrar('director')
  controlSimulado.sembrar('paquetes_de_documentos', [
    {
      id: 'p-dir',
      mes: '2020-03',
      nombre_archivo: 'documentos-2020-03.zip',
      adjunto_ids: ['a1', 'a2'],
      created_at: '2026-12-10T15:00:00Z',
      created_by: 'u-director',
      aplicado_en: null,
    },
  ])
  renderizar('admin')
  await screen.findByText(ALERTA)
  expect(
    await screen.findByText('Copia descargada por Prueba Director el 10/12/2026.'),
  ).toBeInTheDocument()
  expect(boton('Eliminar de la app')).toBeDisabled()
  expect(boton('Eliminar de la app')).toHaveAttribute(
    'title',
    'Solo quien descargó la copia puede eliminar los documentos de la app.',
  )
  // Puede descargar su propia copia.
  expect(boton('Descargar copia')).toBeEnabled()
})

it('sin meses vencidos no muestra nada', async () => {
  controlSimulado.vaciar('adjuntos')
  renderizar()
  await waitFor(() => expect(supabaseSimulado.from).toHaveBeenCalledWith('adjuntos'))
  await new Promise((r) => setTimeout(r, 50))
  expect(screen.queryByRole('region', { name: 'Documentos para archivar' })).not.toBeInTheDocument()
})

it('«Descargar copia» registra el paquete y descarga el ZIP', async () => {
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Descargar copia'))
  expect(await screen.findByText(/Copia descargada: documentos-2020-03\.zip\./)).toBeInTheDocument()
  expect(simulado.descargarArchivo).toHaveBeenCalledWith(
    'documentos-2020-03.zip',
    expect.any(Uint8Array),
    'application/zip',
  )
  expect(controlSimulado.filas('paquetes_de_documentos')).toHaveLength(1)
})

it('si la copia falla lo informa y no descarga', async () => {
  controlSimulado.fallarStorage('vuelos-adjuntos', 'download', errorStorage(404))
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Descargar copia'))
  expect(await screen.findByText(/No se encontró «a1\.pdf» en el servidor/)).toBeInTheDocument()
  expect(simulado.descargarArchivo).not.toHaveBeenCalled()
})

it('con la copia descargada, «Eliminar de la app» confirma, archiva y borra los archivos', async () => {
  paquete()
  renderizar()
  await screen.findByText(ALERTA)
  expect(screen.getByText(/Copia descargada el \d\d\/12\/2026 \(documentos-2020-03\.zip\)/))
  fireEvent.click(boton('Eliminar de la app'))
  const dialogo = await screen.findByRole('dialog', { name: 'Eliminar documentos de la app' })
  expect(dialogo).toHaveTextContent(
    'Se eliminarán 2 documentos de la app. Asegúrate de haber guardado la copia.',
  )
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar de la app' }))
  expect(
    await screen.findByText('Se eliminaron 2 documento(s) de marzo de 2020 de la app.'),
  ).toBeInTheDocument()
  expect(supabaseSimulado.rpc).toHaveBeenCalledWith('archivar_documentos', { p_paquete: 'p-1' })
  expect(controlSimulado.archivos('vuelos-adjuntos')).toEqual([])
  await waitFor(() => expect(screen.queryByText(ALERTA)).not.toBeInTheDocument())
})

it('si Storage no borra algún archivo lo informa (lo recoge Limpieza)', async () => {
  paquete()
  controlSimulado.fallarStorage('vuelos-adjuntos', 'remove', errorStorage(500))
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Eliminar de la app'))
  const dialogo = await screen.findByRole('dialog')
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar de la app' }))
  expect(
    await screen.findByText(/2 archivo\(s\) no se pudieron borrar del servidor.*Limpieza/),
  ).toBeInTheDocument()
})

it('si el paquete ya no coincide, muestra el mensaje de la base', async () => {
  paquete()
  controlSimulado.fallarFuncion(
    'archivar_documentos',
    errorPostgrest('P0001', 'El paquete ya no coincide, descárgalo de nuevo'),
  )
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Eliminar de la app'))
  const dialogo = await screen.findByRole('dialog')
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar de la app' }))
  expect(
    await screen.findByText('El paquete ya no coincide, descárgalo de nuevo'),
  ).toBeInTheDocument()
  expect(controlSimulado.archivos('vuelos-adjuntos')).toHaveLength(2)
})

it('cancelar el diálogo no elimina nada', async () => {
  paquete()
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Eliminar de la app'))
  const dialogo = await screen.findByRole('dialog')
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(supabaseSimulado.rpc).not.toHaveBeenCalledWith('archivar_documentos', expect.anything())
})

it('«Mantener por ahora» guarda el aplazamiento en la base y oculta la alerta', async () => {
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Mantener por ahora'))
  const hasta = primerDiaDelMesSiguiente(fechaEnBogota(new Date()))
  const [anio, mes, dia] = hasta.split('-')
  expect(
    await screen.findByText(
      `La alerta de marzo de 2020 volverá a aparecer el ${dia}/${mes}/${anio}.`,
    ),
  ).toBeInTheDocument()
  expect(controlSimulado.filas('retencion_pospuesta')).toEqual([
    expect.objectContaining({ mes: '2020-03', hasta }),
  ])
  await waitFor(() => expect(screen.queryByText(ALERTA)).not.toBeInTheDocument())
})

it('si no se puede aplazar lo informa', async () => {
  controlSimulado.fallar('retencion_pospuesta', 'upsert', errorPostgrest('42501'))
  renderizar()
  await screen.findByText(ALERTA)
  fireEvent.click(boton('Mantener por ahora'))
  expect(
    await screen.findByText(
      'Solo el director de operaciones o el administrador pueden archivar documentos.',
    ),
  ).toBeInTheDocument()
})

it('si la consulta falla muestra el error con «Reintentar»', async () => {
  controlSimulado.fallarFuncion('documentos_archivables', errorPostgrest('42501'))
  renderizar()
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Solo el director de operaciones o el administrador pueden archivar documentos.',
  )
  fireEvent.click(boton('Reintentar'))
  expect(await screen.findByText(ALERTA)).toBeInTheDocument()
})
