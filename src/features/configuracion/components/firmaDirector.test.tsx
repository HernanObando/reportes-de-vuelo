import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { NOMBRE_FICTICIO_DEL_DIRECTOR, pngDeFirmaFicticia } from '@/test/firmaFicticia'
import { controlSimulado, USUARIOS_PRUEBA, type RolPrueba } from '@/test/supabaseSimulado'
import { ConfiguracionPage } from './ConfiguracionPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// El procesamiento de la imagen (canvas) no existe en jsdom: se prueba en src/domain
// (firmaDirector) y aquí se simula.
const simulado = vi.hoisted(() => ({ prepararImagenDeFirma: vi.fn() }))
vi.mock('../services/firmaService', async (original) => ({
  ...(await original<typeof import('../services/firmaService')>()),
  prepararImagenDeFirma: simulado.prepararImagenDeFirma,
}))

const ESPERA = { timeout: 3000 }
const DIRECTOR = USUARIOS_PRUEBA.director.id
const rutaDeFirma = (dueno: string) => `director/${dueno}/0b9f3f53-7a4e-4f0e-9a51-2f1f3c1d2e10.png`
const RUTA_ANTERIOR = rutaDeFirma(DIRECTOR)
const PNG = pngDeFirmaFicticia(360, 120)

/**
 * `firmaRuta` con su dueño: la carpeta de la ruta es quien la subió (como en la base). El
 * simulador no corre el disparador que, en la base, pone `firma_usuario_id` al subir.
 */
function sembrarCompania(firmaRuta: string | null = null) {
  controlSimulado.sembrar('compania', [
    {
      id: 'c1',
      nombre: 'Compañía de prueba',
      ciudad: 'Bogotá D.C.',
      director_operaciones: NOMBRE_FICTICIO_DEL_DIRECTOR,
      firma_ruta: firmaRuta,
      firma_usuario_id: firmaRuta ? firmaRuta.split('/')[1] : null,
      firma_actualizada_en: firmaRuta ? '2026-12-19T17:00:00Z' : null,
    },
  ])
  if (firmaRuta) controlSimulado.sembrarContenido('firmas', firmaRuta, PNG)
}

function renderizar(rol: RolPrueba = 'director') {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>
          <ConfiguracionPage />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

/** En la app la ruta espera el perfil; aquí se espera a que salga la sección del director. */
async function seccionDelDirector() {
  await screen.findByRole('heading', { name: 'Firma del Director de operaciones' }, ESPERA)
}

function elegirArchivo(archivo: File) {
  const campo = screen.getByLabelText(/Elegir (la imagen de la firma|otra imagen)/)
  fireEvent.change(campo, { target: { files: [archivo] } })
}

async function confirmarConContrasena(titulo: string, contrasena: string, boton: string) {
  const dialogo = await screen.findByRole('dialog', { name: titulo })
  fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
    target: { value: contrasena },
  })
  fireEvent.click(within(dialogo).getByRole('button', { name: boton }))
  return dialogo
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.prepararImagenDeFirma.mockReset()
  simulado.prepararImagenDeFirma.mockResolvedValue({
    png: new Blob([PNG as Uint8Array<ArrayBuffer>], { type: 'image/png' }),
    ancho: 360,
    alto: 120,
  })
  Object.assign(URL, {
    createObjectURL: vi.fn(() => 'blob:vista-previa'),
    revokeObjectURL: vi.fn(),
  })
})

describe('Configuración → Firma del Director de operaciones', () => {
  it('el director ve solo su sección (no los datos de la compañía)', async () => {
    sembrarCompania()
    renderizar('director')
    expect(
      await screen.findByRole('heading', { name: 'Firma del Director de operaciones' }, ESPERA),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre del Director de Operaciones')).toHaveValue(
      NOMBRE_FICTICIO_DEL_DIRECTOR,
    )
    expect(screen.queryByLabelText('Nombre de la compañía')).not.toBeInTheDocument()
    expect(screen.getByText(/Todavía no has subido tu firma\./)).toBeInTheDocument()
  })

  it('el admin no ve la sección de la firma', async () => {
    sembrarCompania()
    renderizar('admin')
    expect(await screen.findByLabelText('Nombre de la compañía', {}, ESPERA)).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Firma del Director de operaciones' }),
    ).not.toBeInTheDocument()
  })

  it('sin datos de la compañía, explica que primero el admin debe guardarlos', async () => {
    renderizar('director')
    expect(
      await screen.findByText(/Primero el administrador debe guardar/, {}, ESPERA),
    ).toBeInTheDocument()
  })

  it('guarda el nombre (lo valida antes)', async () => {
    sembrarCompania()
    renderizar('director')
    await seccionDelDirector()
    const campo = screen.getByLabelText('Nombre del Director de Operaciones')
    fireEvent.change(campo, { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    await waitFor(() => expect(campo).toHaveAttribute('aria-invalid', 'true'))
    fireEvent.change(campo, { target: { value: '  E2E-Otro Nombre  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }))
    expect(await screen.findByText('Nombre guardado.', {}, ESPERA)).toBeInTheDocument()
    expect(controlSimulado.filas('compania')[0]).toMatchObject({
      director_operaciones: 'E2E-Otro Nombre',
    })
  })

  it('rechaza un archivo que no es PNG ni JPG, sin procesarlo', async () => {
    sembrarCompania()
    renderizar('director')
    await seccionDelDirector()
    elegirArchivo(new File(['x'], 'firma.gif', { type: 'image/gif' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(simulado.prepararImagenDeFirma).not.toHaveBeenCalled()
  })

  it('vista previa; guardar pide la contraseña: incorrecta no sube, correcta sube y guarda la ruta', async () => {
    sembrarCompania()
    renderizar('director')
    await seccionDelDirector()
    elegirArchivo(new File([PNG as Uint8Array<ArrayBuffer>], 'firma.png', { type: 'image/png' }))
    expect(
      await screen.findByRole('img', { name: 'Vista previa de la firma (fondo transparente)' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar firma' }))

    const dialogo = await confirmarConContrasena('Guardar la firma', 'otra', 'Guardar')
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Contraseña incorrecta')
    expect(controlSimulado.archivos('firmas')).toEqual([])

    await confirmarConContrasena('Guardar la firma', 'clave-de-prueba', 'Guardar')
    expect(await screen.findByText('Firma guardada.', {}, ESPERA)).toBeInTheDocument()
    const [ruta] = controlSimulado.archivos('firmas')
    // La imagen va en la carpeta de quien la sube; la app solo manda la ruta: el dueño y la
    // fecha los pone la base (disparador de compania).
    expect(ruta).toMatch(new RegExp(`^director/${DIRECTOR}/[0-9a-f-]{36}\\.png$`))
    // El simulador no corre el disparador: si la app hubiera mandado el dueño o la fecha, estarían.
    expect(controlSimulado.filas('compania')[0]).toMatchObject({
      firma_ruta: ruta,
      firma_usuario_id: null,
      firma_actualizada_en: null,
    })
  })

  it('reemplazar borra la imagen anterior; eliminar la quita', async () => {
    sembrarCompania(RUTA_ANTERIOR)
    renderizar('director')
    expect(await screen.findByText(/Firma cargada el/, {}, ESPERA)).toBeInTheDocument()
    elegirArchivo(new File([PNG as Uint8Array<ArrayBuffer>], 'firma.png', { type: 'image/png' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reemplazar firma' }))
    await confirmarConContrasena('Reemplazar la firma', 'clave-de-prueba', 'Guardar')
    expect(await screen.findByText('Firma reemplazada.', {}, ESPERA)).toBeInTheDocument()
    const rutas = controlSimulado.archivos('firmas')
    expect(rutas).toHaveLength(1)
    expect(rutas[0]).not.toBe(RUTA_ANTERIOR)

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar firma' }, ESPERA))
    await confirmarConContrasena('Eliminar la firma', 'clave-de-prueba', 'Eliminar')
    expect(await screen.findByText('Firma eliminada.', {}, ESPERA)).toBeInTheDocument()
    expect(controlSimulado.archivos('firmas')).toEqual([])
    expect(controlSimulado.filas('compania')[0]).toMatchObject({ firma_ruta: null })
  })

  it('firma cargada por otro usuario: lo avisa y no deja reemplazarla ni eliminarla', async () => {
    sembrarCompania(rutaDeFirma('u-otro-director'))
    renderizar('director')
    expect(
      await screen.findByText(
        'La firma cargada pertenece a otro usuario: solo esa persona la puede reemplazar o eliminar, y no puedes usarla en tus documentos.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Elegir otra imagen para reemplazarla')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Eliminar firma' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reemplazar firma' })).not.toBeInTheDocument()
    // El nombre sí lo puede editar cualquier director de operaciones.
    expect(screen.getByLabelText('Nombre del Director de Operaciones')).toBeEnabled()
  })
})
