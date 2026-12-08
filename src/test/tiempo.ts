// Apoyo de pruebas para CampoTiempo: sus dos partes se llaman «<etiqueta>, horas» y «…, minutos».
import { act, fireEvent, screen, within } from '@testing-library/react'

export function partesDelCampo(etiqueta: string, dentroDe?: HTMLElement) {
  const consultas = dentroDe ? within(dentroDe) : screen
  return {
    horas: consultas.getByLabelText<HTMLInputElement>(`${etiqueta}, horas`),
    minutos: consultas.getByLabelText<HTMLInputElement>(`${etiqueta}, minutos`),
  }
}

/** Lo que muestra el campo: "HH:MM", o "" si las dos partes están vacías. */
export function valorDelTiempo(etiqueta: string, dentroDe?: HTMLElement): string {
  const { horas, minutos } = partesDelCampo(etiqueta, dentroDe)
  return horas.value === '' && minutos.value === '' ? '' : `${horas.value}:${minutos.value}`
}

export function pegar(parte: HTMLElement, texto: string) {
  fireEvent.paste(parte, { clipboardData: { getData: () => texto } })
}

/** Pone un tiempo completo (como al pegarlo) y sale del campo; "" borra las dos partes. */
export function escribirTiempo(etiqueta: string, texto: string, dentroDe?: HTMLElement) {
  const { horas, minutos } = partesDelCampo(etiqueta, dentroDe)
  if (texto === '') {
    fireEvent.change(horas, { target: { value: '' } })
    fireEvent.change(minutos, { target: { value: '' } })
    return
  }
  pegar(horas, texto)
  act(() => minutos.blur())
}
