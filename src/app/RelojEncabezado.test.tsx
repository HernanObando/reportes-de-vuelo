import { act, render, screen, within } from '@testing-library/react'
import { RelojEncabezado } from './RelojEncabezado'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const reloj = () => screen.getByRole('group', { name: 'Fecha y hora' })

describe('RelojEncabezado', () => {
  it('muestra tres bloques: fecha corta, COL (UTC−5) y UTC con la Z', () => {
    vi.setSystemTime(new Date('2026-12-05T17:51:20Z'))
    render(<RelojEncabezado />)
    expect(within(reloj()).getByText('sáb 5 dic 2026')).toBeInTheDocument()
    expect(reloj()).toHaveTextContent('COL 12:51 (UTC−5)')
    expect(reloj()).toHaveTextContent('UTC 17:51 Z')
    expect(reloj().children).toHaveLength(3)
    // Un ícono decorativo en cada bloque de hora.
    const iconos = reloj().querySelectorAll('svg[aria-hidden="true"]')
    expect(iconos).toHaveLength(2)
  })

  it('los lectores de pantalla reciben el texto completo', () => {
    vi.setSystemTime(new Date('2026-12-05T17:51:20Z'))
    render(<RelojEncabezado />)
    for (const texto of [
      'Fecha sábado 5 de diciembre de 2026',
      'Hora de Colombia 12:51',
      'Hora UTC 17:51',
    ]) {
      expect(within(reloj()).getByText(texto)).toHaveClass('solo-lector')
    }
  })

  it('se actualiza al cambiar el minuto', () => {
    vi.setSystemTime(new Date('2026-12-05T17:51:50Z'))
    render(<RelojEncabezado />)
    expect(reloj()).toHaveTextContent('COL 12:51')
    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    expect(reloj()).toHaveTextContent('COL 12:52')
    expect(reloj()).toHaveTextContent('UTC 17:52 Z')
  })

  it('cuando en UTC ya es otro día lo indica junto a la hora UTC', () => {
    vi.setSystemTime(new Date('2027-01-01T02:30:00Z'))
    render(<RelojEncabezado />)
    expect(reloj()).toHaveTextContent('jue 31 dic 2026')
    expect(reloj()).toHaveTextContent('UTC 02:30 Z (1 ene)')
    expect(within(reloj()).getByText('Hora UTC 02:30 del 1 ene')).toBeInTheDocument()
  })

  it('al desmontar deja de actualizar', () => {
    vi.setSystemTime(new Date('2026-12-05T17:51:00Z'))
    const { unmount } = render(<RelojEncabezado />)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
