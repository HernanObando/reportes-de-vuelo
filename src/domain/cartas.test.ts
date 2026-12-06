import {
  asuntoDeCertificacion,
  asuntoDeEstadistica,
  bloquesDeEstadistica,
  cartaDeCertificacion,
  cartaDeEstadistica,
  DESTINATARIO_DE_CERTIFICACION,
  DESTINATARIO_DE_ESTADISTICA,
  errorDelPeriodo,
  estadisticaDelMes,
  fechaLarga,
  horasCertificadas,
  horasPorAeronave,
  lineaDeFecha,
  lineasDeDestinatario,
  nombreDeArchivoDeCertificacion,
  nombreDeArchivoDeEstadistica,
  parrafoDeCertificacion,
  parrafoDeEstadistica,
  SIN_TIPO_DE_VUELO,
  tablaDeCertificacion,
  tablaPorAeronave,
  TEXTO_POR_AERONAVE,
  totalPorAeronave,
  textoDeExpedicion,
  textoDeLicencias,
  type AeronaveDeLaCarta,
  type CompaniaDeLaCarta,
  type VueloCertificado,
  type VueloParaEstadistica,
} from './cartas'
import type { VueloParaHoras } from './horas'

const compania: CompaniaDeLaCarta = {
  nombre: 'Aerolínea de Prueba S.A.S.',
  direccion: 'Calle 26 # 100-10, Bogotá',
  web: 'www.prueba.com.co',
  ciudad: 'Bogotá D.C.',
  directorOperaciones: 'Capt. Juan Director',
}

describe('fechas y destinatario', () => {
  it('fecha larga en español', () => {
    expect(fechaLarga('2026-12-05')).toBe('5 de diciembre de 2026')
    expect(fechaLarga('2027-01-31')).toBe('31 de enero de 2027')
    expect(() => fechaLarga('5/12/2026')).toThrow('Fecha inválida')
    expect(() => fechaLarga('2026-13-01')).toThrow('Fecha inválida')
  })

  it('línea de fecha con la ciudad; sin ciudad, solo la fecha', () => {
    expect(lineaDeFecha('Bogotá D.C.', '2026-12-05')).toBe('Bogotá D.C., 5 de diciembre de 2026')
    expect(lineaDeFecha('  ', '2026-12-05')).toBe('5 de diciembre de 2026')
  })

  it('destinatario: un renglón por línea; vacío → el texto por defecto', () => {
    expect(lineasDeDestinatario(' Señores\n\n Aerocivil \n', 'X')).toEqual(['Señores', 'Aerocivil'])
    expect(lineasDeDestinatario('   ', 'X')).toEqual(['X'])
    expect(lineasDeDestinatario(null, 'X')).toEqual(['X'])
    expect(lineasDeDestinatario(undefined, 'X')).toEqual(['X'])
  })
})

describe('certificación de horas', () => {
  const vuelos: VueloParaHoras[] = [
    { fecha: '2026-11-30', pilotoId: 'p', copilotoId: null, tiempoTotalMin: 999 }, // fuera
    { fecha: '2026-12-01', pilotoId: 'p', copilotoId: 'c', tiempoTotalMin: 104 },
    { fecha: '2026-12-15', pilotoId: 'c', copilotoId: 'p', tiempoTotalMin: 61 },
    { fecha: '2026-12-31', pilotoId: 'p', copilotoId: null, tiempoTotalMin: 30 },
    { fecha: '2027-01-01', pilotoId: 'p', copilotoId: null, tiempoTotalMin: 999 }, // fuera
    { fecha: '2026-12-10', pilotoId: 'otro', copilotoId: 'otro2', tiempoTotalMin: 50 },
  ]
  const diciembre = { desde: '2026-12-01', hasta: '2026-12-31' }

  it('tiempo total como piloto, como copiloto y total, con las fechas del periodo incluidas', () => {
    expect(horasCertificadas(vuelos, 'p', diciembre)).toEqual({
      comoPilotoMin: 134,
      comoCopilotoMin: 61,
      totalMin: 195,
    })
    expect(horasCertificadas(vuelos, 'nadie', diciembre).totalMin).toBe(0)
  })

  it('periodo válido', () => {
    expect(errorDelPeriodo(diciembre)).toBeNull()
    expect(errorDelPeriodo({ desde: '2026-12-01', hasta: '2026-12-01' })).toBeNull()
    expect(errorDelPeriodo({ desde: '', hasta: '2026-12-01' })).toBe(
      'Elige la fecha inicial y la final.',
    )
    expect(errorDelPeriodo({ desde: '2026-02-30', hasta: '2026-12-01' })).toBe(
      'Escribe las fechas como AAAA-MM-DD.',
    )
    expect(errorDelPeriodo({ desde: '2026-12-01', hasta: 'mañana' })).toBe(
      'Escribe las fechas como AAAA-MM-DD.',
    )
    expect(errorDelPeriodo({ desde: '2026-12-02', hasta: '2026-12-01' })).toBe(
      'La fecha final no puede ser anterior a la inicial.',
    )
  })

  it('licencias: tipo y número; se omiten las partes vacías', () => {
    expect(
      textoDeLicencias([
        { tipo: 'PCA', numero: '1234' },
        { tipo: ' ', numero: '99' },
        { tipo: 'PTL', numero: null },
        { tipo: null, numero: '  ' },
      ]),
    ).toBe('PCA No. 1234, No. 99, PTL')
    expect(textoDeLicencias([])).toBe('')
  })

  it('asunto: CAPT. para pilotos y copilotos (como en los Excel), con las fechas largas', () => {
    expect(asuntoDeCertificacion({ nombre: 'PRUEBA Piloto', cargo: 'piloto', ...diciembre })).toBe(
      'CERTIFICACIÓN DE HORAS DE VUELO - CAPT. PRUEBA PILOTO - PERIODO DEL 1 DE DICIEMBRE DE 2026 AL 31 DE DICIEMBRE DE 2026',
    )
    expect(
      asuntoDeCertificacion({ nombre: 'Ana', cargo: 'copiloto', ...diciembre }).split(' - ')[1],
    ).toBe('CAPT. ANA')
  })

  it('párrafo con documento y licencia; sin ellos no se inventa nada', () => {
    const base = {
      compania: compania.nombre,
      nombre: 'PRUEBA Piloto',
      cargo: 'piloto' as const,
      ...diciembre,
    }
    expect(
      parrafoDeCertificacion({
        ...base,
        documento: '79.000.000',
        licencias: [{ tipo: 'PCA', numero: '1234' }],
      }),
    ).toBe(
      'Por medio de la presente, la Dirección de Operaciones de Aerolínea de Prueba S.A.S. certifica que el Capitán PRUEBA PILOTO, identificado(a) con documento de identidad No. 79.000.000, titular de la licencia PCA No. 1234, registró las siguientes horas de vuelo entre el 1 de diciembre de 2026 y el 31 de diciembre de 2026, de acuerdo con los reportes de vuelo de la compañía:',
    )
    const sinDatos = parrafoDeCertificacion({
      ...base,
      compania: ' ',
      cargo: 'copiloto',
      documento: null,
      licencias: [],
    })
    expect(sinDatos).toContain(
      'Operaciones de la compañía certifica que el Copiloto PRUEBA PILOTO, registró',
    )
  })

  describe('horas por aeronave', () => {
    const aeronaves = new Map<string, AeronaveDeLaCarta>([
      ['a900', { matricula: 'HK900', modelo: 'B200' }],
      ['a1000', { matricula: 'HK1000', modelo: '  ' }],
      ['a901', { matricula: 'HK901', modelo: 'C208B' }],
      ['a77', { matricula: 'HK77', modelo: 'PA31' }],
    ])
    const porAeronave: VueloCertificado[] = [
      {
        fecha: '2026-11-30',
        aeronaveId: 'a900',
        pilotoId: 'p',
        copilotoId: null,
        tiempoTotalMin: 999,
      }, // fuera
      {
        fecha: '2026-12-01',
        aeronaveId: 'a901',
        pilotoId: 'p',
        copilotoId: 'c',
        tiempoTotalMin: 104,
      },
      {
        fecha: '2026-12-15',
        aeronaveId: 'a900',
        pilotoId: 'c',
        copilotoId: 'p',
        tiempoTotalMin: 61,
      },
      {
        fecha: '2026-12-31',
        aeronaveId: 'a900',
        pilotoId: 'p',
        copilotoId: null,
        tiempoTotalMin: 30,
      },
      {
        fecha: '2026-12-20',
        aeronaveId: 'a1000',
        pilotoId: 'p',
        copilotoId: null,
        tiempoTotalMin: 45,
      },
      {
        fecha: '2026-12-21',
        aeronaveId: 'sin-registro',
        pilotoId: 'c',
        copilotoId: 'p',
        tiempoTotalMin: 15,
      },
      {
        fecha: '2026-12-10',
        aeronaveId: 'a77',
        pilotoId: 'otro',
        copilotoId: 'otro2',
        tiempoTotalMin: 50,
      }, // sin él
      {
        fecha: '2027-01-01',
        aeronaveId: 'a77',
        pilotoId: 'p',
        copilotoId: null,
        tiempoTotalMin: 999,
      }, // fuera
    ]

    it('solo aeronaves con horas en el periodo, por matrícula, con matrícula · modelo', () => {
      expect(horasPorAeronave(porAeronave, 'p', diciembre, aeronaves)).toEqual([
        {
          aeronave: 'HK900 · B200',
          matricula: 'HK900',
          comoPilotoMin: 30,
          comoCopilotoMin: 61,
          totalMin: 91,
        },
        {
          aeronave: 'HK901 · C208B',
          matricula: 'HK901',
          comoPilotoMin: 104,
          comoCopilotoMin: 0,
          totalMin: 104,
        },
        {
          aeronave: 'HK1000',
          matricula: 'HK1000',
          comoPilotoMin: 45,
          comoCopilotoMin: 0,
          totalMin: 45,
        },
        {
          aeronave: 'sin-registro',
          matricula: 'sin-registro',
          comoPilotoMin: 0,
          comoCopilotoMin: 15,
          totalMin: 15,
        },
      ])
      expect(horasPorAeronave(porAeronave, 'nadie', diciembre, aeronaves)).toEqual([])
    })

    it('el total del cuadro por aeronave coincide con el del primer cuadro', () => {
      for (const tripulante of ['p', 'c', 'otro', 'otro2', 'nadie']) {
        for (const periodo of [diciembre, { desde: '2026-11-01', hasta: '2027-01-31' }]) {
          const filas = horasPorAeronave(porAeronave, tripulante, periodo, aeronaves)
          expect(totalPorAeronave(filas)).toEqual(
            horasCertificadas(porAeronave, tripulante, periodo),
          )
        }
      }
    })

    it('cuadro con aeronave, como piloto, como copiloto y total (en negrita), sin vuelos', () => {
      const filas = horasPorAeronave(porAeronave, 'p', diciembre, aeronaves)
      expect(tablaPorAeronave(filas)).toEqual({
        encabezados: ['Aeronave', 'Como piloto', 'Como copiloto', 'Total'],
        filas: [
          ['HK900 · B200', '0:30', '1:01', '1:31'],
          ['HK901 · C208B', '1:44', '0:00', '1:44'],
          ['HK1000', '0:45', '0:00', '0:45'],
          ['sin-registro', '0:00', '0:15', '0:15'],
          ['Total', '2:59', '1:16', '4:15'],
        ],
        anchos: [0.4, 0.2, 0.2, 0.2],
        alineacion: ['izquierda', 'derecha', 'derecha', 'derecha'],
        ultimaEnNegrita: true,
      })
      expect(TEXTO_POR_AERONAVE).toBe('Las horas registradas se discriminan por aeronave así:')
    })
  })

  it('tabla en H:MM con el total en negrita, expedición y nombre del archivo', () => {
    expect(
      tablaDeCertificacion({ comoPilotoMin: 134, comoCopilotoMin: 61, totalMin: 195 }),
    ).toEqual({
      encabezados: ['Concepto', 'Horas (H:MM)'],
      filas: [
        ['Como piloto', '2:14'],
        ['Como copiloto', '1:01'],
        ['Total', '3:15'],
      ],
      anchos: [0.65, 0.35],
      alineacion: ['izquierda', 'derecha'],
      ultimaEnNegrita: true,
    })
    expect(textoDeExpedicion('2026-12-05')).toBe(
      'La presente certificación se expide el 5 de diciembre de 2026.',
    )
    expect(nombreDeArchivoDeCertificacion(' José Pérez-Ñoño ', diciembre)).toBe(
      'CERTIFICACION_HORAS_JOSE_PEREZ_NONO_2026-12-01_2026-12-31.pdf',
    )
  })

  it('carta completa: fecha, destinatario por defecto, asunto, bloques, firma y pie', () => {
    const c = cartaDeCertificacion(
      compania,
      {
        nombre: 'PRUEBA Piloto',
        cargo: 'piloto',
        documento: null,
        licencias: [],
        ...diciembre,
      },
      { comoPilotoMin: 60, comoCopilotoMin: 0, totalMin: 60 },
      [
        {
          aeronave: 'HK900 · B200',
          matricula: 'HK900',
          comoPilotoMin: 60,
          comoCopilotoMin: 0,
          totalMin: 60,
        },
      ],
      { hoy: '2026-12-05' },
    )
    expect(c.fecha).toBe('Bogotá D.C., 5 de diciembre de 2026')
    expect(c.destinatario).toEqual([DESTINATARIO_DE_CERTIFICACION])
    expect(c.ciudad).toBe('Bogotá D.C.')
    expect(c.asunto).toContain('CAPT. PRUEBA PILOTO')
    expect(c.saludo).toBe('Respetados señores:')
    expect(c.saludoCordial).toBe('Reciba un cordial saludo.')
    expect(c.bloques).toHaveLength(5)
    expect(c.bloques[2]).toEqual({ parrafo: TEXTO_POR_AERONAVE })
    expect(c.bloques[3]).toMatchObject({
      tabla: { encabezados: ['Aeronave', 'Como piloto', 'Como copiloto', 'Total'] },
    })
    expect(JSON.stringify(c)).not.toMatch(/vuelo\(s\)|incluye/)
    expect(c.bloques[4]).toEqual({
      parrafo: 'La presente certificación se expide el 5 de diciembre de 2026.',
    })
    expect(c.atencion).toMatch(/^Quedamos atentos/)
    expect(c.despedida).toBe('Cordialmente,')
    expect(c.firma).toEqual({
      nombre: 'CAPT. JUAN DIRECTOR',
      cargo: 'DIRECTOR DE OPERACIONES',
      compania: 'Aerolínea de Prueba S.A.S.',
    })
    expect(c.pie).toEqual({
      izquierda: 'Aerolínea de Prueba S.A.S.',
      centro: 'Calle 26 # 100-10, Bogotá',
      derecha: 'www.prueba.com.co',
    })
    const otra = cartaDeCertificacion(
      compania,
      { nombre: 'X', cargo: 'piloto', documento: null, licencias: [], ...diciembre },
      { comoPilotoMin: 0, comoCopilotoMin: 0, totalMin: 0 },
      [],
      { hoy: '2026-12-05', destinatario: 'Señores\nBanco' },
    )
    expect(otra.destinatario).toEqual(['Señores', 'Banco'])
    // Sin horas no hay aeronaves: no va el cuadro por aeronave.
    expect(otra.bloques).toHaveLength(3)
  })
})

describe('estadística del mes', () => {
  const v = (o: Partial<VueloParaEstadistica>): VueloParaEstadistica => ({
    fecha: '2026-12-04',
    aeronaveId: 'a1',
    pilotoId: 'p1',
    copilotoId: 'p2',
    tiempoTotalMin: 100,
    tiempoVueloMin: 80,
    tiempoVisualMin: 70,
    tiempoInstrumentosMin: 10,
    tipoVuelo: 'Ferry',
    ...o,
  })
  const vuelos = [
    v({}),
    v({
      aeronaveId: 'a2',
      copilotoId: null,
      tipoVuelo: null,
      tiempoVisualMin: null,
      tiempoInstrumentosMin: null,
    }),
    v({
      pilotoId: 'p2',
      copilotoId: 'p1',
      tipoVuelo: '  ',
      tiempoTotalMin: 50,
      tiempoVueloMin: 40,
    }),
    v({ fecha: '2026-11-30' }), // otro mes
    v({ aeronaveId: 'a9', pilotoId: 'p9', copilotoId: null, tipoVuelo: 'Entrenamiento' }),
  ]
  const nombres = {
    aeronaves: new Map([
      ['a1', 'HK900'],
      ['a2', 'HK901'],
    ]),
    tripulantes: new Map([
      ['p1', 'PRUEBA Piloto'],
      ['p2', 'PRUEBA Copiloto'],
    ]),
  }

  it('indicadores del mes y tablas ordenadas por nombre', () => {
    const e = estadisticaDelMes(vuelos, '2026-12', nombres)
    expect(e).toMatchObject({
      anioMes: '2026-12',
      vuelos: 4,
      tiempoTotalMin: 350,
      tiempoVueloMin: 280,
      tiempoVisualMin: 210,
      tiempoInstrumentosMin: 30,
    })
    expect(e.porAeronave).toEqual([
      { nombre: 'a9', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 }, // sin matrícula: su id
      { nombre: 'HK900', vuelos: 2, tiempoTotalMin: 150, tiempoVueloMin: 120 },
      { nombre: 'HK901', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 },
    ])
    expect(e.porTipoDeVuelo.map((f) => [f.nombre, f.vuelos])).toEqual([
      ['Entrenamiento', 1],
      ['Ferry', 1],
      [SIN_TIPO_DE_VUELO, 2],
    ])
    // Cada vuelo cuenta para el piloto y para el copiloto.
    expect(e.porTripulante).toEqual([
      { nombre: 'p9', vuelos: 1, tiempoTotalMin: 100, tiempoVueloMin: 80 },
      { nombre: 'PRUEBA Copiloto', vuelos: 2, tiempoTotalMin: 150, tiempoVueloMin: 120 },
      { nombre: 'PRUEBA Piloto', vuelos: 3, tiempoTotalMin: 250, tiempoVueloMin: 200 },
    ])
  })

  it('orden por nombre con los números en orden (HK90 antes de HK100)', () => {
    const e = estadisticaDelMes(
      [v({ aeronaveId: 'HK100' }), v({ aeronaveId: 'HK90' })],
      '2026-12',
      nombres,
    )
    expect(e.porAeronave.map((f) => f.nombre)).toEqual(['HK90', 'HK100'])
  })

  it('mes sin vuelos: ceros y sin tablas de detalle', () => {
    const e = estadisticaDelMes([], '2026-09', nombres)
    expect(e.vuelos).toBe(0)
    const bloques = bloquesDeEstadistica(compania.nombre, e)
    expect(bloques).toHaveLength(2)
    expect(() => estadisticaDelMes([], '2026-9', nombres)).toThrow('Mes inválido')
  })

  it('asunto, párrafo, bloques y nombre del archivo', () => {
    expect(asuntoDeEstadistica('2026-12')).toBe(
      'INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - DICIEMBRE 2026',
    )
    expect(parrafoDeEstadistica('', '2026-12')).toBe(
      'Por medio de la presente, la Dirección de Operaciones de la compañía remite la estadística de operaciones de vuelo correspondiente al mes de diciembre de 2026, con base en los reportes de vuelo registrados por la compañía:',
    )
    const bloques = bloquesDeEstadistica(
      compania.nombre,
      estadisticaDelMes(vuelos, '2026-12', nombres),
    )
    expect(
      bloques.map((b) => ('parrafo' in b ? b.parrafo.slice(0, 30) : b.tabla.encabezados[0])),
    ).toEqual([
      'Por medio de la presente, la D',
      'Indicador',
      'Operación por aeronave:',
      'Aeronave',
      'Operación por tipo de vuelo:',
      'Tipo de vuelo',
      'Operación por tripulante:',
      'Tripulante',
    ])
    const indicadores = bloques[1]
    expect('tabla' in indicadores && indicadores.tabla.filas).toEqual([
      ['Vuelos realizados', '4'],
      ['Tiempo total (encendido a apagado)', '5:50'],
      ['Tiempo de vuelo (despegue a aterrizaje)', '4:40'],
      ['Tiempo en condiciones visuales', '3:30'],
      ['Tiempo en condiciones instrumentales', '0:30'],
    ])
    const aeronaves = bloques[3]
    expect('tabla' in aeronaves && aeronaves.tabla.filas[1]).toEqual(['HK900', '2', '2:30', '2:00'])
    expect(nombreDeArchivoDeEstadistica('2026-12')).toBe('ESTADISTICA_MENSUAL_2026-12.pdf')
    expect(() => nombreDeArchivoDeEstadistica('2026')).toThrow('Mes inválido')
  })

  it('carta de estadística: destinatario de Configuración o el de la Aerocivil', () => {
    const e = estadisticaDelMes(vuelos, '2026-12', nombres)
    const c = cartaDeEstadistica(compania, e, { hoy: '2026-12-05', destinatario: null })
    expect(c.destinatario).toEqual([DESTINATARIO_DE_ESTADISTICA])
    expect(c.asunto).toBe('INFORME ESTADÍSTICO MENSUAL DE OPERACIONES DE VUELO - DICIEMBRE 2026')
    expect(
      cartaDeEstadistica(compania, e, { hoy: '2026-12-05', destinatario: 'Aerocivil' })
        .destinatario,
    ).toEqual(['Aerocivil'])
  })
})
