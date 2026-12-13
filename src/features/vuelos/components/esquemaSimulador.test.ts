import {
  MENSAJE_CERTIFICADO,
  validarSesionSimulador,
  type ValoresSimulador,
} from './esquemaSimulador'

const valido: ValoresSimulador = {
  tripulanteId: 't-1',
  fecha: '2026-12-10',
  tiempo: '01:30',
  equipo: ' C208 ',
}
const nuevo = { elegido: true, exigirCertificado: true }

describe('validarSesionSimulador', () => {
  it('una sesión válida queda en minutos y con el equipo sin espacios', () => {
    expect(validarSesionSimulador(valido, nuevo)).toEqual({
      ok: true,
      datos: { tripulanteId: 't-1', fecha: '2026-12-10', tiempoMin: 90, equipo: 'C208' },
    })
  })

  it('todo vacío: un mensaje por campo (la descripción es opcional), y el certificado es obligatorio al reportar', () => {
    const r = validarSesionSimulador(
      { tripulanteId: '', fecha: '', tiempo: '', equipo: '  ' },
      { elegido: false, exigirCertificado: true },
    )
    expect(r).toEqual({
      ok: false,
      errores: {
        tripulanteId: 'Elige el tripulante.',
        fecha: 'Elige la fecha de la sesión.',
        tiempo: 'Escribe el tiempo de la sesión (HH:MM).',
        certificado: MENSAJE_CERTIFICADO,
      },
    })
  })

  it('descripción vacía o solo espacios se guarda como null', () => {
    const r = validarSesionSimulador({ ...valido, equipo: '   ' }, nuevo)
    expect(r).toEqual({
      ok: true,
      datos: { tripulanteId: 't-1', fecha: '2026-12-10', tiempoMin: 90, equipo: null },
    })
  })

  it('al editar no exige un certificado nuevo', () => {
    expect(validarSesionSimulador(valido, { elegido: false, exigirCertificado: false }).ok).toBe(
      true,
    )
  })

  it('tiempo con formato inválido y equipo demasiado largo', () => {
    const r = validarSesionSimulador({ ...valido, tiempo: '1:75', equipo: 'X'.repeat(101) }, nuevo)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errores.tiempo).toBeTruthy()
      expect(r.errores.tiempo).not.toBe('Escribe el tiempo de la sesión (HH:MM).')
      expect(r.errores.equipo).toBe('La descripción no puede pasar de 100 caracteres.')
    }
  })
})
