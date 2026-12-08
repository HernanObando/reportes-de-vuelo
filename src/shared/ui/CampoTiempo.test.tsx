import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import type { TipoDeTiempo } from '@/domain/tiempos'
import { partesDelCampo, pegar, valorDelTiempo } from '@/test/tiempo'
import { CampoTiempo, type CampoTiempoProps } from './CampoTiempo'

type Extras = Partial<Omit<CampoTiempoProps, 'value' | 'onChange'>> & { inicial?: string }

function montar(tipo: TipoDeTiempo, { inicial = '', ...extras }: Extras = {}) {
  const cambios: string[] = []
  function Prueba() {
    const [valor, setValor] = useState(inicial)
    return (
      <>
        <CampoTiempo
          etiqueta="Tiempo"
          {...extras}
          tipo={tipo}
          value={valor}
          onChange={(texto) => {
            cambios.push(texto)
            setValor(texto)
          }}
        />
        <button type="button">Fuera</button>
      </>
    )
  }
  render(<Prueba />)
  return { ...partesDelCampo('Tiempo'), cambios }
}

const enfocar = (elemento: HTMLElement) => act(() => elemento.focus())
const salir = () => enfocar(screen.getByRole('button', { name: 'Fuera' }))

/** Teclea sobre lo que tenga el foco, reemplazando lo seleccionado. */
function teclear(teclas: string) {
  for (const tecla of teclas) {
    const input = document.activeElement as HTMLInputElement
    if (!fireEvent.keyDown(input, { key: tecla })) continue
    const desde = input.selectionStart ?? input.value.length
    const hasta = input.selectionEnd ?? input.value.length
    const value = input.value.slice(0, desde) + tecla + input.value.slice(hasta)
    fireEvent.change(input, { target: { value } })
  }
}

/** Pulsa «borrar» en lo que tenga el foco, como el navegador: lo seleccionado o el número anterior. */
function borrar() {
  const input = document.activeElement as HTMLInputElement
  if (!fireEvent.keyDown(input, { key: 'Backspace' })) return
  const hasta = input.selectionEnd ?? input.value.length
  let desde = input.selectionStart ?? hasta
  if (desde === hasta) desde = Math.max(0, desde - 1)
  fireEvent.change(input, {
    target: { value: input.value.slice(0, desde) + input.value.slice(hasta) },
  })
}

describe('CampoTiempo [HH] : [MM] (H-04)', () => {
  it('es una casilla con dos partes de solo números, dos puntos fijos y ningún botón propio', () => {
    const { horas, minutos } = montar('hora')
    for (const parte of [horas, minutos]) {
      expect(parte).toHaveAttribute('inputmode', 'numeric')
      expect(parte).toHaveAttribute('pattern', '[0-9]*')
    }
    expect(horas).toHaveAttribute('placeholder', 'HH')
    expect(minutos).toHaveAttribute('placeholder', 'MM')
    expect(screen.getByRole('group', { name: 'Tiempo' })).toHaveTextContent(':')
    expect(screen.getAllByRole('button')).toHaveLength(1) // solo el «Fuera» de la prueba
  })

  it('hora del día: 1 0 0 0 queda 10:00, y al 2.º dígito pasa a los minutos', () => {
    const { horas, minutos } = montar('hora')
    enfocar(horas)
    teclear('1')
    expect(horas).toHaveFocus()
    teclear('0')
    expect(minutos).toHaveFocus()
    teclear('00')
    expect(valorDelTiempo('Tiempo')).toBe('10:00')
  })

  it('no deja un tercer dígito en una parte llena ni letras', () => {
    const { horas, minutos } = montar('hora', { inicial: '10:30' })
    enfocar(minutos)
    minutos.setSelectionRange(2, 2)
    teclear('5')
    expect(minutos).toHaveValue('30')
    enfocar(horas)
    teclear('a')
    expect(horas).toHaveValue('')
  })

  it('duración: las horas aceptan las cifras que haga falta y no saltan solas', () => {
    const { horas, minutos, cambios } = montar('duracion')
    enfocar(horas)
    teclear('25159')
    expect(horas).toHaveFocus()
    expect(horas).toHaveValue('25159')
    enfocar(minutos)
    teclear('16')
    expect(valorDelTiempo('Tiempo')).toBe('25159:16')
    expect(cambios.at(-1)).toBe('25159:16')
  })

  it.each([':', '.', ',', 'Enter'])('«%s» en las horas pasa a los minutos', (tecla) => {
    const { horas, minutos } = montar('duracion')
    enfocar(horas)
    teclear('1250')
    expect(fireEvent.keyDown(horas, { key: tecla })).toBe(false) // no envía ni escribe
    expect(minutos).toHaveFocus()
  })

  it('un separador que llega como texto (sin la tecla) también pasa a los minutos', () => {
    const { horas, minutos } = montar('duracion')
    enfocar(horas)
    fireEvent.change(horas, { target: { value: '1250.' } })
    expect(minutos).toHaveFocus()
    expect(horas).toHaveValue('1250')
    fireEvent.change(minutos, { target: { value: '3,' } })
    expect(minutos).toHaveValue('3')
  })

  it('al salir completa con ceros; pasar de horas a minutos no es salir', () => {
    const onBlur = vi.fn()
    const { horas, minutos } = montar('duracion', { onBlur })
    enfocar(horas)
    teclear('1')
    enfocar(minutos)
    expect(horas).toHaveValue('01')
    expect(minutos).toHaveValue('')
    expect(onBlur).not.toHaveBeenCalled()
    teclear('5')
    salir()
    expect(valorDelTiempo('Tiempo')).toBe('01:05')
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('vacío se queda vacío', () => {
    const { horas, cambios } = montar('hora')
    enfocar(horas)
    salir()
    expect(valorDelTiempo('Tiempo')).toBe('')
    expect(cambios).toEqual([])
  })

  it('borrar en los minutos vacíos regresa a las horas, y de ahí quita un número cada vez', () => {
    const { horas, minutos } = montar('duracion', { inicial: '1250:30' })
    enfocar(minutos)
    borrar() // los minutos, que estaban seleccionados
    expect(minutos).toHaveValue('')
    expect(minutos).toHaveFocus()
    borrar() // vuelve a las horas, sin tocarlas
    expect(horas).toHaveFocus()
    expect(horas).toHaveValue('1250')
    expect([horas.selectionStart, horas.selectionEnd]).toEqual([4, 4])
    for (const queda of ['125', '12', '1', '']) {
      borrar()
      expect(horas).toHaveValue(queda)
    }
  })

  it('después de volver borrando, entrar a las horas otra vez sí las selecciona', () => {
    const { horas, minutos } = montar('hora', { inicial: '10:' })
    enfocar(minutos)
    borrar()
    expect([horas.selectionStart, horas.selectionEnd]).toEqual([2, 2])
    expect(fireEvent.mouseUp(horas)).toBe(true) // un clic mueve el cursor con normalidad
    salir()
    enfocar(horas)
    expect([horas.selectionStart, horas.selectionEnd]).toEqual([0, 2])
  })

  it('al entrar a una parte con valor se selecciona su contenido', () => {
    const { horas, minutos } = montar('duracion', { inicial: '1250:30' })
    enfocar(horas)
    expect([horas.selectionStart, horas.selectionEnd]).toEqual([0, 4])
    // El clic que dio el foco no deshace la selección; los siguientes sí mueven el cursor.
    expect(fireEvent.mouseUp(horas)).toBe(false)
    expect(fireEvent.mouseUp(horas)).toBe(true)
    enfocar(minutos)
    expect([minutos.selectionStart, minutos.selectionEnd]).toEqual([0, 2])
  })

  it('tocar los dos puntos no saca del campo: lleva a los minutos', () => {
    const onBlur = vi.fn()
    const { horas, minutos } = montar('hora', { onBlur })
    enfocar(horas)
    expect(fireEvent.mouseDown(screen.getByText(':'))).toBe(false)
    expect(minutos).toHaveFocus()
    expect(onBlur).not.toHaveBeenCalled()
  })

  describe.each(['horas', 'minutos'] as const)('pegar en la parte de %s', (parte) => {
    it.each([
      ['10:00', '10:00'],
      ['1250:30', '1250:30'],
      ['10.00', '10:00'],
      ['1000', '10:00'],
    ])('%j reparte %s', (texto, esperado) => {
      const campos = montar('duracion', { inicial: '07:07' })
      enfocar(campos[parte])
      pegar(campos[parte], texto)
      salir()
      expect(valorDelTiempo('Tiempo')).toBe(esperado)
    })
  })

  it('pegar 1 o 2 dígitos lo deja al navegador; otra cosa no se pega', () => {
    const { horas, cambios } = montar('hora')
    const portapapeles = (texto: string) => ({ clipboardData: { getData: () => texto } })
    expect(fireEvent.paste(horas, portapapeles('45'))).toBe(true)
    expect(fireEvent.paste(horas, portapapeles('diez'))).toBe(false)
    expect(fireEvent.paste(horas, portapapeles('12.5'))).toBe(false)
    expect(cambios).toEqual([])
  })

  it('un tiempo completo rellenado de golpe (autocompletar) se reparte', () => {
    const { horas } = montar('hora')
    enfocar(horas)
    fireEvent.change(horas, { target: { value: '0830' } })
    expect(valorDelTiempo('Tiempo')).toBe('08:30')
  })

  it.each([
    ['hora', '2500', 'La hora va de 00 a 23'],
    ['hora', '1075', 'Los minutos van de 00 a 59'],
    ['duracion', '125075', 'Los minutos van de 00 a 59'],
  ] as const)('límites (%s %s): al salir avisa «%s»', (tipo, texto, mensaje) => {
    const { horas, minutos } = montar(tipo)
    enfocar(horas)
    pegar(horas, texto)
    expect(screen.queryByText(mensaje)).not.toBeInTheDocument() // mientras escribe, no
    salir()
    expect(screen.getByRole('alert')).toHaveTextContent(mensaje)
    for (const parte of [horas, minutos]) {
      expect(parte).toHaveAttribute('aria-invalid', 'true')
      expect(parte).toHaveAccessibleDescription(expect.stringContaining(mensaje))
    }
  })

  it('el lector de pantalla oye la etiqueta de cada parte y el valor completo', () => {
    const { horas, minutos } = montar('hora', { inicial: '10:00', ayuda: 'En 24 horas' })
    expect(horas).toHaveAccessibleName('Tiempo, horas')
    expect(minutos).toHaveAccessibleName('Tiempo, minutos')
    expect(horas).toHaveAccessibleDescription('10 horas 0 minutos En 24 horas')
  })

  it('muestra el error del formulario asociado al campo', () => {
    const { minutos } = montar('hora', { error: 'Falta la hora.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Falta la hora.')
    expect(minutos).toHaveAttribute('aria-invalid', 'true')
    expect(minutos).toHaveAccessibleDescription('Falta la hora.')
  })

  it('la etiqueta visible lleva a las horas, y la ref también', () => {
    const ref = vi.fn()
    const { horas } = montar('hora', { ref })
    expect(screen.getByText('Tiempo')).toHaveAttribute('for', horas.id)
    expect(ref).toHaveBeenCalledWith(horas)
  })

  it('de solo lectura no cambia ni al pegar ni al salir', () => {
    const { horas, minutos, cambios } = montar('duracion', { inicial: '2:5', readOnly: true })
    expect(horas).toHaveAttribute('readonly')
    expect(minutos).toHaveAttribute('readonly')
    enfocar(horas)
    expect(fireEvent.keyDown(horas, { key: 'Enter' })).toBe(true)
    pegar(horas, '10:00')
    salir()
    expect(cambios).toEqual([])
  })
})
