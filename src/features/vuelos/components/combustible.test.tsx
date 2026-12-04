import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type FilaSimulada } from '@/test/supabaseSimulado'
import { CombustiblePage } from './CombustiblePage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const mes = fechaEnBogota(new Date()).slice(0, 7)

function vuelo(id: string, cambios: FilaSimulada): FilaSimulada {
  return {
    id,
    fecha: `${mes}-02`,
    aeronave_id: 'av-900',
    piloto_id: 't-ana',
    copiloto_id: null,
    operador: null,
    origen: 'SKAR',
    destino: 'SKBO',
    hora_encendido: '08:00',
    hora_apagado: '09:30',
    hora_despegue: '08:05',
    hora_aterrizaje: '09:25',
    tiempo_total_min: 90,
    tiempo_vuelo_min: 80,
    tipo_vuelo: 'ferry',
    combustible_tipo: null,
    combustible_tanqueado: null,
    combustible_tanqueado_unidad: null,
    combustible_total: null,
    combustible_total_unidad: null,
    combustible_remanente: null,
    combustible_remanente_unidad: null,
    ...cambios,
  }
}

function renderizar() {
  controlSimulado.conSesion('director')
  controlSimulado.sembrar('aeronaves', [
    { id: 'av-900', matricula: 'HK900', modelo: 'King Air', activa: true },
    { id: 'av-901', matricula: 'HK901', modelo: null, activa: true },
  ])
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <CombustiblePage />
        </ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

const tabla = () => screen.findByRole('table', { name: 'Tanqueado por aeronave' })
const textoFila = (t: HTMLElement, matricula: string) =>
  within(t)
    .getAllByRole('row')
    .find((f) => f.textContent?.startsWith(matricula))?.textContent

beforeEach(() => controlSimulado.reiniciar())

describe('Combustible tanqueado en el mes', () => {
  it('suma por aeronave, convierte galones con el tipo y muestra el total', async () => {
    controlSimulado.sembrar('vuelos', [
      vuelo('v1', {
        combustible_tipo: 'jet_a1',
        combustible_tanqueado: 100,
        combustible_tanqueado_unidad: 'gal',
      }),
      vuelo('v2', { combustible_tanqueado: 335, combustible_tanqueado_unidad: 'lb' }),
      vuelo('v3', { combustible_tanqueado: null }),
    ])
    renderizar()
    const t = await tabla()
    // HK900: 100 gal Jet A1 = 670 lb + 335 lb sin tipo = 1005 lb; los galones solo cuentan los 100.
    // (Sin separador de miles fijo: depende del idioma del entorno.)
    expect(textoFila(t, 'HK900')).toMatch(/^HK900King Air21[.,]?005100$/)
    expect(textoFila(t, 'HK901')).toContain('—')
    expect(textoFila(t, 'Total')).toMatch(/^Total21[.,]?005100$/)
    expect(screen.queryByText(/galones sin tipo/)).not.toBeInTheDocument()
  })

  it('avisa de los vuelos con galones y sin tipo, que no se suman', async () => {
    controlSimulado.sembrar('vuelos', [
      vuelo('v1', {
        combustible_tanqueado: 50,
        combustible_tanqueado_unidad: 'gal',
        combustible_total: 100,
        combustible_total_unidad: 'lb',
      }),
    ])
    renderizar()
    await tabla()
    expect(screen.getByRole('status')).toHaveTextContent(
      '1 vuelo tiene combustible en galones sin tipo',
    )
  })

  it('cambiar de mes consulta ese mes', async () => {
    controlSimulado.sembrar('vuelos', [
      vuelo('v1', { combustible_tanqueado: 200, combustible_tanqueado_unidad: 'lb' }),
    ])
    renderizar()
    await tabla()
    fireEvent.change(screen.getByLabelText('Mes', { selector: 'input' }), {
      target: { value: '2020-01' },
    })
    const t = await tabla()
    expect(textoFila(t, 'Total')).toContain('0')
    expect(textoFila(t, 'HK900')).not.toContain('200')
  })

  it('muestra el error de la base', async () => {
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('500', 'falló'))
    renderizar()
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})
