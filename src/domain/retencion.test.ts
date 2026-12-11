import {
  agruparPorBucket,
  alertaPospuesta,
  formatearMegabytes,
  limpiarSegmento,
  MESES_DE_CONSERVACION,
  mesDeCorte,
  mesEnLetras,
  mesesVencidos,
  nombreDelPaquete,
  paquetePendiente,
  primerDiaDelMesSiguiente,
  rutaEnElPaquete,
  rutasSinRepetir,
  sumarMeses,
  textoDeAlerta,
  textoDeConfirmacion,
  type PaqueteRegistrado,
} from './retencion'

describe('plazo de conservación', () => {
  it('es de 12 meses calendario (confirmado por Darío)', () => {
    expect(MESES_DE_CONSERVACION).toBe(12)
  })

  it('suma y resta meses cruzando años', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01')
    expect(sumarMeses('2026-01', -1)).toBe('2025-12')
    expect(sumarMeses('2026-12', -12)).toBe('2025-12')
    expect(sumarMeses('2020-03', 0)).toBe('2020-03')
  })

  it('el corte es el inicio del mes de hace 12 meses', () => {
    expect(mesDeCorte('2026-12-10')).toBe('2025-12')
    expect(mesDeCorte('2026-01-31')).toBe('2025-01')
  })

  it('solo vencen los meses anteriores al corte, sin repetir y en orden', () => {
    const fechas = ['2025-12-01', '2025-11-30', '2020-03-14', null, '2025-11-02', '2020-03-01']
    expect(mesesVencidos(fechas, '2026-12-10')).toEqual(['2020-03', '2025-11'])
    expect(mesesVencidos([], '2026-12-10')).toEqual([])
  })
})

describe('textos de la alerta', () => {
  it('escribe el mes en letras', () => {
    expect(mesEnLetras('2020-03')).toBe('marzo de 2020')
    expect(mesEnLetras('2025-12')).toBe('diciembre de 2025')
  })

  it('formatea megabytes con un decimal y coma', () => {
    expect(formatearMegabytes(0)).toBe('0,0 MB')
    expect(formatearMegabytes(1000)).toBe('menos de 0,1 MB')
    expect(formatearMegabytes(1.5 * 1024 * 1024)).toBe('1,5 MB')
    expect(formatearMegabytes(12 * 1024 * 1024)).toBe('12,0 MB')
  })

  it('arma el texto de la alerta en singular y en plural', () => {
    expect(textoDeAlerta('2020-03', 3, 1.5 * 1024 * 1024)).toBe(
      'Documentos de marzo de 2020 cumplieron 12 meses: 3 archivos, 1,5 MB',
    )
    expect(textoDeAlerta('2020-03', 1, 2 * 1024 * 1024)).toBe(
      'Documentos de marzo de 2020 cumplieron 12 meses: 1 archivo, 2,0 MB',
    )
  })

  it('arma el texto de confirmación', () => {
    expect(textoDeConfirmacion(4)).toBe(
      'Se eliminarán 4 documentos de la app. Asegúrate de haber guardado la copia.',
    )
    expect(textoDeConfirmacion(1)).toBe(
      'Se eliminarán 1 documento de la app. Asegúrate de haber guardado la copia.',
    )
  })

  it('nombra el paquete con el mes', () => {
    expect(nombreDelPaquete('2020-03')).toBe('documentos-2020-03.zip')
  })
})

describe('Mantener por ahora', () => {
  it('oculta la alerta hasta el día 1 del mes siguiente', () => {
    expect(primerDiaDelMesSiguiente('2026-12-10')).toBe('2027-01-01')
    expect(primerDiaDelMesSiguiente('2026-02-28')).toBe('2026-03-01')
  })

  it('la alerta está oculta solo antes de esa fecha y solo para ese mes', () => {
    const pospuestas = [{ mes: '2020-03', hasta: '2027-01-01' }]
    expect(alertaPospuesta('2020-03', pospuestas, '2026-12-31')).toBe(true)
    expect(alertaPospuesta('2020-03', pospuestas, '2027-01-01')).toBe(false)
    expect(alertaPospuesta('2020-04', pospuestas, '2026-12-31')).toBe(false)
    expect(alertaPospuesta('2020-03', [], '2026-12-31')).toBe(false)
  })
})

describe('paquete pendiente', () => {
  const paquete = (id: string, cambios: Partial<PaqueteRegistrado> = {}): PaqueteRegistrado => ({
    id,
    mes: '2020-03',
    nombreArchivo: 'documentos-2020-03.zip',
    creadoEn: '2026-12-10T10:00:00Z',
    creadoPor: 'admin',
    aplicadoEn: null,
    ...cambios,
  })

  it('elige el más reciente del usuario, del mes y sin aplicar', () => {
    const paquetes = [
      paquete('viejo', { creadoEn: '2026-12-09T10:00:00Z' }),
      paquete('nuevo', { creadoEn: '2026-12-10T12:00:00Z' }),
      paquete('medio', { creadoEn: '2026-12-10T11:00:00Z' }),
      paquete('aplicado', { creadoEn: '2026-12-11T00:00:00Z', aplicadoEn: '2026-12-11T00:01:00Z' }),
      paquete('otro-mes', { mes: '2020-04', creadoEn: '2026-12-12T00:00:00Z' }),
      // Más reciente, pero de otra persona: el propio va primero.
      paquete('de-otro', { creadoPor: 'otro', creadoEn: '2026-12-12T00:00:00Z' }),
    ]
    expect(paquetePendiente('2020-03', paquetes, 'admin')?.id).toBe('nuevo')
  })

  it('sin paquete propio, el más reciente de otra persona', () => {
    const paquetes = [
      paquete('director-viejo', { creadoPor: 'director', creadoEn: '2026-12-09T10:00:00Z' }),
      paquete('sin-autor', { creadoPor: null, creadoEn: '2026-12-10T10:00:00Z' }),
      paquete('director-medio', { creadoPor: 'director', creadoEn: '2026-12-09T12:00:00Z' }),
    ]
    expect(paquetePendiente('2020-03', paquetes, 'admin')?.id).toBe('sin-autor')
  })

  it('sin paquetes que sirvan devuelve null', () => {
    expect(
      paquetePendiente('2020-03', [paquete('a', { aplicadoEn: '2026-12-11T00:00:00Z' })], 'admin'),
    ).toBeNull()
  })
})

describe('rutas dentro del ZIP', () => {
  it('limpia los segmentos', () => {
    expect(limpiarSegmento('  Acta: vuelo/1?.pdf ')).toBe('Acta- vuelo-1-.pdf')
    expect(limpiarSegmento('a\u0001b\tc')).toBe('a b c')
    expect(limpiarSegmento('..')).toBe('sin-nombre')
    expect(limpiarSegmento('   ')).toBe('sin-nombre')
  })

  it('arma la carpeta por origen, fecha y aeronave o tripulante', () => {
    expect(
      rutaEnElPaquete({
        origen: 'vuelo',
        fecha: '2020-03-14',
        carpeta: 'HK900',
        nombreArchivo: 'acta.pdf',
      }),
    ).toBe('vuelos/2020-03-14/HK900/acta.pdf')
    expect(
      rutaEnElPaquete({
        origen: 'mantenimiento',
        fecha: '2020-03-02',
        carpeta: 'HK901',
        nombreArchivo: 'orden.pdf',
      }),
    ).toBe('mantenimiento/2020-03-02/HK901/orden.pdf')
    expect(
      rutaEnElPaquete({
        origen: 'certificado',
        fecha: '2020-03-05',
        carpeta: 'Ana / Pérez',
        nombreArchivo: 'curso.png',
      }),
    ).toBe('certificados/2020-03-05/Ana - Pérez/curso.png')
  })

  it('numera las rutas repetidas antes de la extensión', () => {
    expect(
      rutasSinRepetir([
        'vuelos/a/HK900/acta.pdf',
        'vuelos/a/HK900/acta.pdf',
        'vuelos/a/HK900/acta.pdf',
        'vuelos/a/HK900/sin-extension',
        'vuelos/a/HK900/sin-extension',
        'vuelos/a/HK.900/x',
        'vuelos/a/HK.900/x',
        'vuelos/a/HK900/.oculto',
        'vuelos/a/HK900/.oculto',
      ]),
    ).toEqual([
      'vuelos/a/HK900/acta.pdf',
      'vuelos/a/HK900/acta (2).pdf',
      'vuelos/a/HK900/acta (3).pdf',
      'vuelos/a/HK900/sin-extension',
      'vuelos/a/HK900/sin-extension (2)',
      'vuelos/a/HK.900/x',
      'vuelos/a/HK.900/x (2)',
      'vuelos/a/HK900/.oculto',
      'vuelos/a/HK900/.oculto (2)',
    ])
  })

  it('agrupa las rutas por bucket', () => {
    expect(
      agruparPorBucket([
        { bucket: 'vuelos', ruta: 'v/1.pdf' },
        { bucket: 'certificados', ruta: 'c/1.pdf' },
        { bucket: 'vuelos', ruta: 'v/2.pdf' },
      ]),
    ).toEqual(
      new Map([
        ['vuelos', ['v/1.pdf', 'v/2.pdf']],
        ['certificados', ['c/1.pdf']],
      ]),
    )
  })
})
