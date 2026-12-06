import { act, render, screen, within } from '@testing-library/react'
import { RelojEncabezado } from './RelojEncabezado'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('RelojEncabezado', () => {
  it('muestra la fecha y hora de Colombia y la hora UTC en 24 h', () => {
    vi.setSystemTime(new Date('2026-12-06T19:35:20Z'))
    render(<RelojEncabezado />)
    const reloj = screen.getByRole('group', { name: 'Fecha y hora' })
    expect(within(reloj).getByText('Colombia')).toBeInTheDocument()
    expect(within(reloj).getByText('06/12/2026')).toBeInTheDocument()
    expect(within(reloj).getByText('14:35')).toBeInTheDocument()
    expect(within(reloj).getByText('UTC')).toBeInTheDocument()
    expect(within(reloj).getByText('19:35')).toBeInTheDocument()
  })

  it('se actualiza al cambiar el minuto', () => {
    vi.setSystemTime(new Date('2026-12-06T19:35:50Z'))
    render(<RelojEncabezado />)
    expect(screen.getByText('14:35')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(15_000)
    })
    expect(screen.getByText('14:36')).toBeInTheDocument()
    expect(screen.getByText('19:36')).toBeInTheDocument()
  })

  it('cuando la fecha UTC ya es otro día lo indica junto a la hora UTC', () => {
    vi.setSystemTime(new Date('2027-01-01T02:30:00Z'))
    render(<RelojEncabezado />)
    expect(screen.getByText('31/12/2026')).toBeInTheDocument()
    expect(screen.getByText('01/01/2027')).toBeInTheDocument()
    expect(screen.getByText('21:30')).toBeInTheDocument()
    expect(screen.getByText('02:30')).toBeInTheDocument()
  })

  it('al desmontar deja de actualizar', () => {
    vi.setSystemTime(new Date('2026-12-06T19:35:00Z'))
    const { unmount } = render(<RelojEncabezado />)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
