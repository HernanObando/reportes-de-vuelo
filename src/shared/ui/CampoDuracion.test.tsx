import { fireEvent, render, screen } from '@testing-library/react'
import { CampoDuracion } from './CampoDuracion'

describe('CampoDuracion (H-04)', () => {
  it('al salir formatea, avisa el cambio y respeta lo que no es válido', () => {
    const cambios: string[] = []
    const salir = vi.fn()
    render(
      <CampoDuracion
        etiqueta="Tiempo"
        onChange={(e) => cambios.push(e.target.value)}
        onBlur={salir}
      />,
    )
    const campo = screen.getByLabelText('Tiempo')
    expect(campo).toHaveAttribute('inputmode', 'decimal')
    expect(campo).toHaveAttribute('placeholder', 'H:MM')

    fireEvent.change(campo, { target: { value: '0200' } })
    expect(campo).toHaveValue('0200')
    fireEvent.blur(campo)
    expect(campo).toHaveValue('2:00')
    expect(cambios).toEqual(['0200', '2:00'])

    fireEvent.change(campo, { target: { value: '90' } })
    fireEvent.blur(campo)
    expect(campo).toHaveValue('90')
    expect(cambios).toEqual(['0200', '2:00', '90'])
    expect(salir).toHaveBeenCalledTimes(2)
  })

  it('de solo lectura no se toca; sin manejadores también formatea', () => {
    render(
      <>
        <CampoDuracion etiqueta="Fijo" readOnly defaultValue="0200" />
        <CampoDuracion etiqueta="Libre" defaultValue="130" />
      </>,
    )
    fireEvent.blur(screen.getByLabelText('Fijo'))
    fireEvent.blur(screen.getByLabelText('Libre'))
    expect(screen.getByLabelText('Fijo')).toHaveValue('0200')
    expect(screen.getByLabelText('Libre')).toHaveValue('1:30')
  })
})
