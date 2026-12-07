import { fireEvent, render, screen } from '@testing-library/react'
import { CampoTiempo } from './CampoTiempo'

const BOTON = { name: 'Escribir dos puntos' }

function conCambios(tipo: 'hora' | 'duracion' = 'duracion') {
  const cambios: string[] = []
  const salir = vi.fn()
  render(
    <CampoTiempo
      tipo={tipo}
      etiqueta="Tiempo"
      onChange={(e) => cambios.push(e.target.value)}
      onBlur={salir}
    />,
  )
  return { campo: screen.getByLabelText<HTMLInputElement>('Tiempo'), cambios, salir }
}

describe('CampoTiempo (H-04)', () => {
  it('no pone máscara; al salir muestra HH:MM y avisa el cambio', () => {
    const { campo, cambios, salir } = conCambios()
    expect(campo).toHaveAttribute('inputmode', 'decimal')
    expect(campo).toHaveAttribute('placeholder', 'HH:MM (ej. 10:00)')
    fireEvent.change(campo, { target: { value: '0200' } })
    expect(campo).toHaveValue('0200')
    fireEvent.blur(campo)
    expect(campo).toHaveValue('02:00')
    expect(cambios).toEqual(['0200', '02:00'])

    fireEvent.change(campo, { target: { value: '90' } })
    fireEvent.blur(campo)
    expect(campo).toHaveValue('90')
    expect(salir).toHaveBeenCalledTimes(2)
  })

  it('una hora del día no convierte 1 o 2 dígitos', () => {
    const { campo } = conCambios('hora')
    fireEvent.change(campo, { target: { value: '45' } })
    fireEvent.blur(campo)
    expect(campo).toHaveValue('45')
    fireEvent.change(campo, { target: { value: '800' } })
    fireEvent.blur(campo)
    expect(campo).toHaveValue('08:00')
  })

  it('al tocarlo selecciona todo, para escribir encima', () => {
    render(<CampoTiempo tipo="duracion" etiqueta="Tiempo" defaultValue="1250:30" />)
    const campo = screen.getByLabelText<HTMLInputElement>('Tiempo')
    fireEvent.focus(campo)
    expect([campo.selectionStart, campo.selectionEnd]).toEqual([0, 7])
    // El clic que dio el foco no deshace la selección; los siguientes sí mueven el cursor.
    expect(fireEvent.mouseUp(campo)).toBe(false)
    expect(fireEvent.mouseUp(campo)).toBe(true)
  })

  it('el botón «:» escribe los dos puntos en el cursor, sin repetirlos', () => {
    const { campo, cambios } = conCambios()
    const boton = screen.getByRole('button', BOTON)
    expect(boton).toHaveAccessibleDescription('Tiempo')
    campo.focus()
    fireEvent.change(campo, { target: { value: '10' } })
    // Tocar el botón no le quita el foco al campo.
    expect(fireEvent.mouseDown(boton)).toBe(false)
    fireEvent.click(boton)
    expect(campo).toHaveValue('10:')
    expect(campo.selectionStart).toBe(3)
    expect(campo).toHaveFocus()
    fireEvent.click(boton)
    expect(campo).toHaveValue('10:')
    expect(cambios).toEqual(['10', '10:'])
  })

  it('si el foco pasa al botón no formatea todavía; al irse del botón sí', () => {
    const { campo } = conCambios()
    const boton = screen.getByRole('button', BOTON)
    fireEvent.change(campo, { target: { value: '10' } })
    fireEvent.blur(campo, { relatedTarget: boton })
    expect(campo).toHaveValue('10')
    fireEvent.blur(boton, { relatedTarget: campo })
    expect(campo).toHaveValue('10')
    fireEvent.blur(boton, { relatedTarget: null })
    expect(campo).toHaveValue('00:10')
  })

  it('pasar de solo lectura a editable no vuelve a crear el campo', () => {
    const { rerender } = render(<CampoTiempo tipo="duracion" etiqueta="Tiempo" readOnly />)
    const campo = screen.getByLabelText('Tiempo')
    rerender(<CampoTiempo tipo="duracion" etiqueta="Tiempo" />)
    expect(screen.getByLabelText('Tiempo')).toBe(campo)
    expect(screen.getByRole('button', BOTON)).toBeVisible()
  })

  it('de solo lectura no tiene botón ni se toca', () => {
    render(<CampoTiempo tipo="duracion" etiqueta="Fijo" readOnly defaultValue="0200" />)
    expect(screen.queryByRole('button', BOTON)).not.toBeInTheDocument()
    fireEvent.blur(screen.getByLabelText('Fijo'))
    expect(screen.getByLabelText('Fijo')).toHaveValue('0200')
  })
})
