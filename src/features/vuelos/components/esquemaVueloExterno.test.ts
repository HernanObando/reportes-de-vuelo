import {
  MENSAJE_CARGO,
  MENSAJE_COMPANIA,
  MENSAJE_MISMA_HORA,
  validarVueloExterno,
  type ValoresVueloExterno,
} from './esquemaVueloExterno'
import { MENSAJE_OACI, MENSAJE_REFERENCIA } from './esquemaVuelo'

const BIEN: ValoresVueloExterno = {
  tripulanteId: 't-ana',
  fecha: '2026-12-10',
  marca: ' Cessna ',
  clase: 'Mono',
  tipo: 'C208',
  matricula: 'hk7000 ',
  motor: '',
  hp: '',
  origen: 'skbo',
  destino: 'SKRG',
  compania: ' Aerotaxi del Sur ',
  cargo: 'copiloto',
  referenciaHoraria: 'UTC',
  horaEncendido: '2330',
  horaApagado: '0100',
  tiempoInstrumentos: '',
}

const errores = (cambios: Partial<ValoresVueloExterno>) => {
  const r = validarVueloExterno({ ...BIEN, ...cambios })
  if (r.ok) throw new Error('Se esperaban errores')
  return r.errores
}

describe('validarVueloExterno', () => {
  it('devuelve el vuelo listo para guardar: limpio, en mayúsculas y con el tiempo total', () => {
    expect(validarVueloExterno(BIEN)).toEqual({
      ok: true,
      datos: {
        tripulanteId: 't-ana',
        fecha: '2026-12-10',
        marca: 'Cessna',
        clase: 'Mono',
        tipo: 'C208',
        matricula: 'HK7000',
        motor: null,
        hp: null,
        origen: 'SKBO',
        destino: 'SKRG',
        compania: 'Aerotaxi del Sur',
        cargo: 'copiloto',
        referenciaHoraria: 'UTC',
        horaEncendido: '23:30',
        horaApagado: '01:00',
        // Cruza la medianoche.
        tiempoTotalMin: 90,
        tiempoInstrumentosMin: null,
      },
    })
  })

  it('motor, H.P. e instrumentos opcionales se guardan si se escriben', () => {
    const r = validarVueloExterno({
      ...BIEN,
      motor: ' PT6A ',
      hp: '675',
      tiempoInstrumentos: '0020',
    })
    expect(r.ok && r.datos).toMatchObject({ motor: 'PT6A', hp: 675, tiempoInstrumentosMin: 20 })
    const cero = validarVueloExterno({ ...BIEN, tiempoInstrumentos: '00:00' })
    expect(cero.ok && cero.datos.tiempoInstrumentosMin).toBeNull()
  })

  it('todo vacío: un mensaje por campo obligatorio', () => {
    const vacio: ValoresVueloExterno = {
      tripulanteId: '',
      fecha: '',
      marca: '',
      clase: '',
      tipo: '',
      matricula: '',
      motor: '',
      hp: '',
      origen: '',
      destino: '',
      compania: '',
      cargo: '',
      referenciaHoraria: '',
      horaEncendido: '',
      horaApagado: '',
      tiempoInstrumentos: '',
    }
    const r = validarVueloExterno(vacio)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.errores).toEqual({
      tripulanteId: 'Elige el tripulante.',
      fecha: 'Elige la fecha del vuelo.',
      marca: 'Escribe la marca de la aeronave.',
      clase: 'Escoge la clase (Bimo o Mono).',
      tipo: 'Escribe el tipo de aeronave (ej. C208).',
      matricula: 'Escribe la matrícula de la aeronave.',
      origen: 'Escribe el código OACI de origen (4 letras, ej. SKBO).',
      destino: 'Escribe el código OACI de destino (4 letras, ej. SKBO).',
      compania: MENSAJE_COMPANIA,
      cargo: MENSAJE_CARGO,
      referenciaHoraria: MENSAJE_REFERENCIA,
      horaEncendido: 'Escribe la hora como HH:MM, por ejemplo 10:00',
      horaApagado: 'Escribe la hora como HH:MM, por ejemplo 10:00',
    })
  })

  it('largos máximos de la base', () => {
    expect(errores({ marca: 'x'.repeat(61) }).marca).toBe(
      'La marca no puede pasar de 60 caracteres.',
    )
    expect(errores({ tipo: 'x'.repeat(31) }).tipo).toBe('El tipo no puede pasar de 30 caracteres.')
    expect(errores({ matricula: 'X'.repeat(21) }).matricula).toBe(
      'La matrícula no puede pasar de 20 caracteres.',
    )
    expect(errores({ motor: 'x'.repeat(61) }).motor).toBe(
      'El motor no puede pasar de 60 caracteres.',
    )
    expect(errores({ compania: 'x'.repeat(101) }).compania).toBe(
      'La compañía no puede pasar de 100 caracteres.',
    )
  })

  it('H.P. entero mayor que 0; OACI de 4 letras', () => {
    for (const hp of ['0', '-5', '12.5', 'abc']) {
      expect(errores({ hp }).hp).toBe('Los H.P. son un número entero mayor que 0.')
    }
    expect(errores({ origen: 'BOG' }).origen).toBe(MENSAJE_OACI)
    expect(errores({ destino: 'SK1A' }).destino).toBe(MENSAJE_OACI)
  })

  it('horas: encendido y apagado iguales no; instrumentos no superan el total', () => {
    expect(errores({ horaApagado: '23:30' }).horaApagado).toBe(MENSAJE_MISMA_HORA)
    expect(errores({ tiempoInstrumentos: '0200' }).tiempoInstrumentos).toBe(
      'Los instrumentos no pueden superar el tiempo total (01:30).',
    )
    expect(errores({ horaEncendido: '2500' }).horaEncendido).toBe('La hora va de 00 a 23')
    expect(errores({ tiempoInstrumentos: '0075' }).tiempoInstrumentos).toBe(
      'Los minutos van de 00 a 59',
    )
    // Con una hora inválida no se compara con el total.
    expect(
      errores({ horaApagado: 'xx', tiempoInstrumentos: '0200' }).tiempoInstrumentos,
    ).toBeUndefined()
  })
})
