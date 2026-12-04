import { render, screen } from '@testing-library/react'
import { BarraProgreso } from '.'

describe('BarraProgreso', () => {
  it('expone el valor como texto y como barra de progreso', () => {
    render(
      <BarraProgreso
        etiqueta="Mes"
        valor={45}
        maximo={90}
        nivel="ambar"
        textoValor="45 de 90 (50 %)"
      />,
    )
    const barra = screen.getByRole('progressbar', { name: 'Mes' })
    expect(barra).toHaveAttribute('aria-valuemin', '0')
    expect(barra).toHaveAttribute('aria-valuemax', '90')
    expect(barra).toHaveAttribute('aria-valuenow', '45')
    expect(barra).toHaveAttribute('aria-valuetext', '45 de 90 (50 %)')
    expect(barra.firstElementChild).toHaveStyle({ width: '50%' })
    expect(barra.firstElementChild).toHaveAttribute('data-nivel', 'ambar')
  })

  it('si el valor pasa del máximo, la barra queda llena y no se desborda', () => {
    render(
      <BarraProgreso etiqueta="Día" valor={600} maximo={540} nivel="rojo" textoValor="111 %" />,
    )
    const barra = screen.getByRole('progressbar')
    expect(barra).toHaveAttribute('aria-valuenow', '540')
    expect(barra.firstElementChild).toHaveStyle({ width: '100%' })
  })

  it('un valor negativo no da ancho negativo', () => {
    render(<BarraProgreso etiqueta="X" valor={-5} maximo={10} nivel="verde" textoValor="0" />)
    expect(screen.getByRole('progressbar').firstElementChild).toHaveStyle({ width: '0%' })
  })
})
