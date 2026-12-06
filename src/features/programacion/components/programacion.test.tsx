import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion, useSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  type FilaSimulada,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { MiProgramacionPage } from './MiProgramacionPage'
import { ProgramacionPage } from './ProgramacionPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const ESPERA = { timeout: 3000 }

function ConSesionActiva({ children }: { children: ReactNode }) {
  const { estado } = useSesion()
  return estado === 'activa' ? children : null
}

function renderizar(
  rol: RolPrueba,
  pagina: ReactNode,
  cambios: Parameters<typeof controlSimulado.conSesion>[1] = {},
) {
  controlSimulado.conSesion(rol, cambios)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <ConSesionActiva>{pagina}</ConSesionActiva>
        </ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

function sembrarDirectorio() {
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-beto', nombre: 'Beto Copiloto', cargo: 'copiloto', activo: true },
    { id: 't-ana', nombre: 'Ana Piloto', cargo: 'piloto', activo: true },
    { id: 't-carla', nombre: 'Carla Inactiva', cargo: 'piloto', activo: false },
    { id: 't-oscar', nombre: 'Óscar Operador', cargo: 'operador', activo: true },
  ])
}

/** Filas de programación de febrero de 2026 a partir de [estado, días] en bloques. */
function mesDe(tripulanteId: string, ...bloques: [string, number][]): FilaSimulada[] {
  const dias = bloques.flatMap(([estado, n]) => Array<string>(n).fill(estado))
  return dias.map((estado, i) => ({
    id: `p-${tripulanteId}-${i + 1}`,
    tripulante_id: tripulanteId,
    fecha: `2026-02-${String(i + 1).padStart(2, '0')}`,
    estado_programado: estado,
    estado_cumplido: null,
  }))
}

const vuelo = (id: string, fecha: string, pilotoId: string): FilaSimulada => ({
  id,
  fecha,
  piloto_id: pilotoId,
  copiloto_id: null,
  tiempo_total_min: 60,
})

async function irAFebrero() {
  fireEvent.change(await screen.findByLabelText('Mes', { selector: 'input' }), {
    target: { value: '2026-02' },
  })
  const [region] = await screen.findAllByRole('region', { name: /de febrero de 2026/ })
  return region
}

const casilla = (nombre: string, dia: number) =>
  screen.getByRole('button', { name: new RegExp(`^${nombre}, día ${dia}: `) })

const fila = (region: HTMLElement, nombre: string) =>
  within(region).getByRole('rowheader', { name: nombre }).closest('tr') as HTMLElement

const filasGuardadas = () => controlSimulado.filas('programacion_dias')

beforeEach(() => controlSimulado.reiniciar())

describe('Programada (director)', () => {
  it('pilotos y copilotos activos en orden alfabético, con los días y su letra', async () => {
    sembrarDirectorio()
    renderizar('director', <ProgramacionPage />)
    const region = await irAFebrero()
    expect(
      within(region)
        .getAllByRole('rowheader')
        .map((c) => c.textContent),
    ).toEqual(['Ana Piloto', 'Beto Copiloto'])
    // 28 días + tripulante + resumen; el 1 de febrero de 2026 es domingo.
    const encabezados = within(region).getAllByRole('columnheader')
    expect(encabezados).toHaveLength(30)
    expect(encabezados[1]).toHaveTextContent('D1')
  })

  it('domingos y festivos de Colombia: encabezado en rojo y dicho en texto', async () => {
    sembrarDirectorio()
    renderizar('director', <ProgramacionPage />)
    fireEvent.change(await screen.findByLabelText('Mes', { selector: 'input' }), {
      target: { value: '2026-12' },
    })
    const [region] = await screen.findAllByRole('region', { name: /de diciembre de 2026/ })
    const encabezados = within(region).getAllByRole('columnheader')
    const delDia = (d: number) => encabezados[d]
    expect(delDia(6)).toHaveTextContent('domingo')
    expect(delDia(8)).toHaveTextContent('festivo: Día de la Inmaculada Concepción')
    expect(delDia(8)).toHaveAttribute('data-festivo', 'true')
    expect(delDia(25)).toHaveTextContent('festivo: Navidad')
    expect(delDia(9)).not.toHaveTextContent(/domingo|festivo/)
    expect(delDia(6).className).toBe(delDia(8).className)
    expect(delDia(9).className).toBe('')
  })

  it('pintar y deshacer: tocar con el mismo estado deja el día vacío; se guarda por lote', async () => {
    sembrarDirectorio()
    renderizar('director', <ProgramacionPage />)
    await irAFebrero()
    fireEvent.click(screen.getByRole('button', { name: 'L LIBRE' }))
    fireEvent.click(casilla('Ana Piloto', 3))
    fireEvent.click(casilla('Ana Piloto', 4))
    expect(casilla('Ana Piloto', 3)).toHaveAccessibleName('Ana Piloto, día 3: LIBRE')
    expect(screen.getByText(/Cambios sin guardar/)).toBeInTheDocument()
    // Nada se guarda en cada clic: todo junto después del último.
    expect(filasGuardadas()).toHaveLength(0)
    await screen.findByText('Todos los cambios están guardados.', undefined, ESPERA)
    expect(filasGuardadas().map((f) => [f.fecha, f.estado_programado])).toEqual([
      ['2026-02-03', 'libre'],
      ['2026-02-04', 'libre'],
    ])

    fireEvent.click(casilla('Ana Piloto', 3))
    expect(casilla('Ana Piloto', 3)).toHaveAccessibleName('Ana Piloto, día 3: Vacío')
    await waitFor(() => expect(filasGuardadas()).toHaveLength(1), ESPERA)
    expect(filasGuardadas()[0].fecha).toBe('2026-02-04')
  })

  it('muestra las reglas en texto: descanso, bloques y máximo de seguidos', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', [
      ...mesDe(
        't-ana',
        ['vuelo', 5],
        ['libre', 3],
        ['vuelo', 5],
        ['libre', 2],
        ['vuelo', 5],
        ['libre', 2],
        ['vuelo', 4],
        ['libre', 2],
      ),
      ...mesDe('t-beto', ['reserva', 6], ['libre', 2]),
    ])
    controlSimulado.sembrar(
      'vuelos',
      [1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 23, 24, 25, 26].map((d) =>
        vuelo(`v${d}`, `2026-02-${String(d).padStart(2, '0')}`, 't-ana'),
      ),
    )
    renderizar('director', <ProgramacionPage />)
    const region = await irAFebrero()
    const ana = fila(region, 'Ana Piloto')
    expect(ana).toHaveTextContent(
      '✔ Cumple el descanso: 9 días contados de 9 de descanso · periodos 3-2-2-2',
    )
    expect(ana).toHaveTextContent('✔ Máximo seguidos: 5')
    const beto = fila(region, 'Beto Copiloto')
    expect(beto).toHaveTextContent(
      '✖ No cumple el descanso: 2 días contados de 2 de descanso · periodos 2 · faltan 7 días en periodos de 2 o más; falta un periodo de 3 o más seguidos',
    )
    expect(beto).toHaveTextContent('✖ Máximo seguidos: 6 (más de 5)')
    expect(screen.getByText('Hay tripulantes que no cumplen.')).toBeInTheDocument()
  })

  it('en la cumplida el descanso solo se menciona si quedó por debajo del mínimo', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', [
      ...mesDe('t-ana', ['libre', 9]),
      ...mesDe('t-beto', ['libre', 4]),
    ])
    renderizar('director', <ProgramacionPage />)
    const programada = await irAFebrero()
    expect(fila(programada, 'Ana Piloto')).toHaveTextContent('✔ Cumple el descanso')
    fireEvent.click(screen.getByRole('tab', { name: 'Cumplida' }))
    const cumplida = await screen.findByRole('region', { name: /cumplida de febrero de 2026/ })
    expect(fila(cumplida, 'Ana Piloto')).not.toHaveTextContent('el descanso')
    expect(fila(cumplida, 'Beto Copiloto')).toHaveTextContent(
      '✖ No cumple el descanso: 4 días contados de 4 de descanso',
    )
  })

  it('señala los VUELO programados ya pasados sin vuelo registrado', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', mesDe('t-beto', ['libre', 9], ['vuelo', 2]))
    controlSimulado.sembrar('vuelos', [vuelo('v1', '2026-02-10', 't-beto')])
    renderizar('director', <ProgramacionPage />)
    const region = await irAFebrero()
    expect(fila(region, 'Beto Copiloto')).toHaveTextContent('VUELO sin vuelo registrado: día 11')
    expect(casilla('Beto Copiloto', 11)).toHaveTextContent('V?')
    expect(casilla('Beto Copiloto', 11)).toHaveAttribute('data-sin-vuelo', 'true')
    expect(casilla('Beto Copiloto', 10)).not.toHaveAttribute('data-sin-vuelo')
  })

  it('propuesta automática: confirma, reemplaza el mes y conserva vacaciones, que son descanso', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', mesDe('t-beto', ['vacaciones', 28]))
    renderizar('director', <ProgramacionPage />)
    await irAFebrero()
    fireEvent.click(screen.getByRole('button', { name: 'Generar propuesta automática' }))
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('se conservan las VACACIONES')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Generar propuesta' }))
    expect(await screen.findByText('Propuesta generada.')).toBeInTheDocument()
    const filas = filasGuardadas()
    expect(filas).toHaveLength(56)
    expect(
      filas
        .filter((f) => f.tripulante_id === 't-beto')
        .every((f) => f.estado_programado === 'vacaciones'),
    ).toBe(true)
    const region = screen.getByRole('region', { name: /de febrero de 2026/ })
    expect(fila(region, 'Ana Piloto')).toHaveTextContent('✔ Cumple el descanso')
    expect(fila(region, 'Ana Piloto')).toHaveTextContent('✔ Máximo seguidos')
    expect(fila(region, 'Beto Copiloto')).toHaveTextContent(
      '✔ Cumple el descanso: 28 días contados de 28 de descanso · periodos 28',
    )
    expect(screen.queryByText('Hay tripulantes que no cumplen.')).not.toBeInTheDocument()
  })

  it('si la base rechaza el lote, muestra el error y vuelve a lo guardado', async () => {
    sembrarDirectorio()
    controlSimulado.fallar('programacion_dias', 'upsert', errorPostgrest('42501', 'rls'))
    renderizar('director', <ProgramacionPage />)
    await irAFebrero()
    fireEvent.click(casilla('Ana Piloto', 1))
    expect(
      await screen.findByText(
        /Solo el director y el administrador pueden cambiar la programación/,
        undefined,
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(casilla('Ana Piloto', 1)).toHaveAccessibleName('Ana Piloto, día 1: Vacío')
  })
})

describe('Cumplida (director)', () => {
  async function irACumplida() {
    const region = await irAFebrero()
    fireEvent.click(screen.getByRole('tab', { name: 'Cumplida' }))
    await screen.findByRole('region', { name: /cumplida de febrero de 2026/ })
    return region
  }

  it('marca VUELO los días con vuelo; ajustar y volver al valor calculado', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', mesDe('t-ana', ['vuelo', 4], ['libre', 1]))
    controlSimulado.sembrar('vuelos', [vuelo('v1', '2026-02-05', 't-ana')])
    renderizar('director', <ProgramacionPage />)
    await irACumplida()
    const region = screen.getByRole('region', { name: /cumplida/ })
    expect(casilla('Ana Piloto', 5)).toHaveAccessibleName('Ana Piloto, día 5: VUELO')
    expect(fila(region, 'Ana Piloto')).toHaveTextContent(
      'VUELO: 5 cumplidos / 4 programados · 1 cambio',
    )

    fireEvent.click(screen.getByRole('button', { name: 'L LIBRE' }))
    fireEvent.click(casilla('Ana Piloto', 5))
    expect(casilla('Ana Piloto', 5)).toHaveAccessibleName(
      'Ana Piloto, día 5: LIBRE (ajustado; hay vuelo reportado este día)',
    )
    expect(casilla('Ana Piloto', 5)).toHaveTextContent('L!')
    expect(casilla('Ana Piloto', 5)).toHaveAttribute('data-ajustado', 'true')
    await waitFor(
      () =>
        expect(filasGuardadas().find((f) => f.fecha === '2026-02-05')?.estado_cumplido).toBe(
          'libre',
        ),
      ESPERA,
    )
    // La programada no se tocó.
    expect(filasGuardadas().find((f) => f.fecha === '2026-02-05')?.estado_programado).toBe('libre')

    fireEvent.click(casilla('Ana Piloto', 5))
    expect(casilla('Ana Piloto', 5)).toHaveAccessibleName('Ana Piloto, día 5: VUELO')
    await waitFor(
      () =>
        expect(filasGuardadas().find((f) => f.fecha === '2026-02-05')?.estado_cumplido).toBeNull(),
      ESPERA,
    )
  })

  it('restablecer cumplida: confirma y quita todos los ajustes', async () => {
    sembrarDirectorio()
    controlSimulado.sembrar('programacion_dias', [
      {
        id: 'a',
        tripulante_id: 't-ana',
        fecha: '2026-02-01',
        estado_programado: 'vuelo',
        estado_cumplido: 'libre',
      },
      {
        id: 'b',
        tripulante_id: 't-ana',
        fecha: '2026-02-02',
        estado_programado: null,
        estado_cumplido: 'reserva',
      },
      {
        id: 'c',
        tripulante_id: 't-beto',
        fecha: '2026-02-02',
        estado_programado: 'libre',
        estado_cumplido: null,
      },
    ])
    renderizar('director', <ProgramacionPage />)
    await irACumplida()
    expect(casilla('Ana Piloto', 1)).toHaveAttribute('data-ajustado', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer cumplida' }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Restablecer' }))
    expect(await screen.findByText('Programación cumplida restablecida.')).toBeInTheDocument()
    expect(filasGuardadas().map((f) => [f.id, f.estado_programado, f.estado_cumplido])).toEqual([
      ['a', 'vuelo', null],
      ['c', 'libre', null],
    ])
    await waitFor(() => expect(casilla('Ana Piloto', 1)).not.toHaveAttribute('data-ajustado'))
  })
})

describe('Mi programación (piloto)', () => {
  it('ve su programada y su cumplida en solo lectura', async () => {
    controlSimulado.sembrar('tripulantes_directorio', [
      { id: 't-piloto', nombre: 'PRUEBA Piloto', cargo: 'piloto', activo: true },
    ])
    controlSimulado.sembrar('programacion_dias', [
      {
        id: 'x',
        tripulante_id: 't-piloto',
        fecha: '2026-02-01',
        estado_programado: 'libre',
        estado_cumplido: null,
      },
    ])
    controlSimulado.sembrar('vuelos', [vuelo('v1', '2026-02-02', 't-piloto')])
    renderizar('piloto', <MiProgramacionPage />)
    expect(await screen.findByRole('heading', { name: 'Mi programación' })).toBeInTheDocument()
    await irAFebrero()
    const programada = screen.getByRole('region', {
      name: 'Mi programación programada de febrero de 2026',
    })
    const cumplida = screen.getByRole('region', {
      name: 'Mi programación cumplida de febrero de 2026',
    })
    expect(within(programada).queryAllByRole('button')).toHaveLength(0)
    expect(within(cumplida).queryAllByRole('button')).toHaveLength(0)
    expect(
      within(programada).getByRole('img', { name: 'PRUEBA Piloto, día 1: LIBRE' }),
    ).toBeInTheDocument()
    expect(
      within(cumplida).getByRole('img', { name: 'PRUEBA Piloto, día 2: VUELO' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Generar propuesta|Restablecer/ })).toBeNull()
  })

  it('sin tripulante vinculado lo explica', async () => {
    renderizar('piloto', <MiProgramacionPage />, { tripulante_id: null })
    expect(await screen.findByText(/no está vinculado a un tripulante/)).toBeInTheDocument()
  })
})
